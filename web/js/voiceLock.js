(function (global) {
  'use strict';

  /**
   * Radix-2 Cooley-Tukey FFT (ported from node-speaker-verification).
   */
  class Radix2FFT {
    constructor(size) {
      this.size = size;
      const log2Size = Math.log2(size);
      this.cosTable = new Float32Array(size / 2);
      this.sinTable = new Float32Array(size / 2);
      for (let i = 0; i < size / 2; i++) {
        const angle = (2 * Math.PI * i) / size;
        this.cosTable[i] = Math.cos(angle);
        this.sinTable[i] = Math.sin(angle);
      }
      this.reverseTable = new Uint32Array(size);
      const shift = 32 - log2Size;
      for (let i = 0; i < size; i++) {
        this.reverseTable[i] = this.reverseBits(i) >>> shift;
      }
    }

    reverseBits(x) {
      x = ((x & 0x55555555) << 1) | ((x & 0xaaaaaaaa) >>> 1);
      x = ((x & 0x33333333) << 2) | ((x & 0xcccccccc) >>> 2);
      x = ((x & 0x0f0f0f0f) << 4) | ((x & 0xf0f0f0f0) >>> 4);
      x = ((x & 0x00ff00ff) << 8) | ((x & 0xff00ff00) >>> 8);
      x = ((x & 0x0000ffff) << 16) | ((x & 0xffff0000) >>> 16);
      return x;
    }

    forward(real, imag) {
      const n = this.size;
      for (let i = 0; i < n; i++) {
        const j = this.reverseTable[i];
        if (j > i) {
          let tmp = real[i]; real[i] = real[j]; real[j] = tmp;
          tmp = imag[i]; imag[i] = imag[j]; imag[j] = tmp;
        }
      }
      for (let size = 2; size <= n; size *= 2) {
        const half = size / 2;
        const step = n / size;
        for (let i = 0; i < n; i += size) {
          for (let j = i, k = 0; j < i + half; j++, k += step) {
            const l = j + half;
            const cos = this.cosTable[k];
            const sin = this.sinTable[k];
            const tReal = real[l] * cos - imag[l] * sin;
            const tImag = real[l] * sin + imag[l] * cos;
            real[l] = real[j] - tReal;
            imag[l] = imag[j] - tImag;
            real[j] += tReal;
            imag[j] += tImag;
          }
        }
      }
    }
  }

  /**
   * Dual-Engine Voice Texture Biometrics:
   * 1) NeXt-TDNN ONNX Neural Speaker Embedding (ported from node-speaker-verification)
   * 2) Acoustic DSP Texture Vector (MFCC + Pitch F0 + Spectral Centroid/Rolloff/Flatness)
   */
  class VoiceLockEngine {
    constructor() {
      this.sampleRate = 16000;
      this.nFft = 512;
      this.winLength = 400;
      this.hopLength = 160;
      this.nMels = 80;
      this.targetSamples = 48240; // 300 frames
      this.fft = new Radix2FFT(this.nFft);
      this.melFilterBank = this.buildMelFilterBank();
      this.hammingWindow = new Float32Array(this.winLength);
      for (let i = 0; i < this.winLength; i++) {
        this.hammingWindow[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (this.winLength - 1));
      }
      this.session = null;
      this.onnxReady = false;
      this.profile = {
        enrolled: false,
        ownerName: 'Owner',
        strictness: 0.62,
        neuralEmbedding: null,
        sampleEmbeddings: [],
        acousticVector: null,
        sampleAcousticVectors: [],
        pitchMedianHz: 0,
        pitchStdHz: 0
      };
    }

    buildMelFilterBank() {
      const fftBins = Math.floor(this.nFft / 2) + 1;
      const hzToMel = (hz) => 2595 * Math.log10(1 + hz / 700);
      const melToHz = (mel) => 700 * (Math.pow(10, mel / 2595) - 1);
      const melMin = hzToMel(20);
      const melMax = hzToMel(7600);
      const binPoints = new Int32Array(this.nMels + 2);
      for (let i = 0; i < this.nMels + 2; i++) {
        const mel = melMin + ((melMax - melMin) * i) / (this.nMels + 1);
        const hz = melToHz(mel);
        binPoints[i] = Math.min(fftBins - 1, Math.floor(((this.nFft + 1) * hz) / this.sampleRate));
      }
      const bank = [];
      for (let i = 0; i < this.nMels; i++) {
        const filter = new Float32Array(fftBins);
        const startBin = binPoints[i];
        const centerBin = binPoints[i + 1];
        const endBin = binPoints[i + 2];
        for (let j = startBin; j < centerBin; j++) {
          filter[j] = (j - startBin) / Math.max(1, centerBin - startBin);
        }
        for (let j = centerBin; j < endBin; j++) {
          filter[j] = (endBin - j) / Math.max(1, endBin - centerBin);
        }
        bank.push(filter);
      }
      return bank;
    }

    async init() {
      await this.loadProfile();
      if (typeof window.ort !== 'undefined') {
        try {
          window.ort.env.wasm.wasmPaths = '/vendor/ort/';
          window.ort.env.wasm.numThreads = 1;
          window.ort.env.wasm.simd = true;
          this.session = await window.ort.InferenceSession.create(
            '/vendor/models/NeXt_TDNN_light_C128_B3_K65.onnx',
            { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }
          );
          this.onnxReady = true;
          return { onnxReady: true, profile: this.profile };
        } catch (err) {
          console.warn('ONNX init fallback to acoustic DSP:', err);
        }
      }
      return { onnxReady: false, profile: this.profile };
    }

    async loadProfile() {
      try {
        const res = await fetch('/api/voiceprint');
        if (res.ok) {
          const data = await res.json();
          if (data && (data.enrolled || data.Enrolled)) {
            this.profile = {
              enrolled: true,
              ownerName: data.ownerName || data.OwnerName || 'Owner',
              strictness: data.strictness || data.Strictness || 0.62,
              neuralEmbedding: data.neuralEmbedding || data.NeuralEmbedding || null,
              sampleEmbeddings: data.sampleEmbeddings || data.SampleEmbeddings || [],
              acousticVector: data.acousticVector || data.AcousticVector || null,
              sampleAcousticVectors: data.sampleAcousticVectors || data.SampleAcousticVectors || [],
              pitchMedianHz: data.pitchMedianHz || data.PitchMedianHz || 0,
              pitchStdHz: data.pitchStdHz || data.PitchStdHz || 0
            };
            return;
          }
        }
      } catch (_) {}

      const cached = localStorage.getItem('sandhya_voiceprint_v1');
      if (cached) {
        try {
          this.profile = JSON.parse(cached);
        } catch (_) {}
      }
    }

    async saveProfile() {
      localStorage.setItem('sandhya_voiceprint_v1', JSON.stringify(this.profile));
      try {
        await fetch('/api/voiceprint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.profile)
        });
      } catch (_) {}
    }

    async clearProfile() {
      this.profile = {
        enrolled: false,
        ownerName: 'Owner',
        strictness: this.profile.strictness || 0.62,
        neuralEmbedding: null,
        sampleEmbeddings: [],
        acousticVector: null,
        sampleAcousticVectors: [],
        pitchMedianHz: 0,
        pitchStdHz: 0
      };
      localStorage.removeItem('sandhya_voiceprint_v1');
      try {
        await fetch('/api/voiceprint', { method: 'DELETE' });
      } catch (_) {}
    }

    setStrictness(val) {
      this.profile.strictness = Math.max(0.45, Math.min(0.85, Number(val) || 0.62));
      if (this.profile.enrolled) this.saveProfile();
    }

    resampleTo16k(samples, fromRate) {
      if (fromRate === 16000) return samples;
      const ratio = fromRate / 16000;
      const outLen = Math.floor(samples.length / ratio);
      const out = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = samples[idx] || 0;
        const s1 = samples[Math.min(samples.length - 1, idx + 1)] || s0;
        out[i] = s0 + (s1 - s0) * frac;
      }
      return out;
    }

    trimSilenceAndTile(samples16k) {
      const frameLen = 320; // 20 ms
      const energies = [];
      let maxE = 0;
      for (let i = 0; i + frameLen <= samples16k.length; i += frameLen) {
        let e = 0;
        for (let j = 0; j < frameLen; j++) {
          const v = samples16k[i + j];
          e += v * v;
        }
        e = Math.sqrt(e / frameLen);
        energies.push(e);
        if (e > maxE) maxE = e;
      }

      if (maxE < 0.004) {
        return { voiced: new Float32Array(0), rms: maxE };
      }

      const thresh = Math.max(0.006, maxE * 0.14);
      const kept = [];
      for (let f = 0; f < energies.length; f++) {
        if (energies[f] >= thresh) {
          const start = f * frameLen;
          for (let j = 0; j < frameLen; j++) kept.push(samples16k[start + j]);
        }
      }

      if (kept.length < 2400) {
        return { voiced: new Float32Array(0), rms: maxE };
      }

      const voiced = new Float32Array(kept);
      // Peak-normalize gently so mic distance doesn't distort DSP
      let peak = 0;
      for (let i = 0; i < voiced.length; i++) {
        const a = Math.abs(voiced[i]);
        if (a > peak) peak = a;
      }
      if (peak > 0.001) {
        const scale = 0.85 / peak;
        for (let i = 0; i < voiced.length; i++) voiced[i] *= scale;
      }
      return { voiced, rms: maxE };
    }

    padOrTileToTarget(voiced16k) {
      const out = new Float32Array(this.targetSamples);
      if (voiced16k.length === 0) return out;
      if (voiced16k.length >= this.targetSamples) {
        out.set(voiced16k.subarray(voiced16k.length - this.targetSamples));
        return out;
      }
      // Tile voiced audio so short utterances fill 300 rich frames instead of zero silence
      let offset = 0;
      while (offset < this.targetSamples) {
        const take = Math.min(voiced16k.length, this.targetSamples - offset);
        out.set(voiced16k.subarray(0, take), offset);
        offset += take;
      }
      return out;
    }

    computeMelSpectrogram(signal16k) {
      const emphasized = new Float32Array(signal16k.length);
      emphasized[0] = signal16k[0];
      for (let i = 1; i < signal16k.length; i++) {
        emphasized[i] = signal16k[i] - 0.97 * signal16k[i - 1];
      }

      const numFrames = Math.floor((emphasized.length - this.winLength) / this.hopLength) + 1;
      const melSpec = new Float32Array(this.nMels * numFrames);
      const halfNfft = Math.floor(this.nFft / 2) + 1;
      const real = new Float32Array(this.nFft);
      const imag = new Float32Array(this.nFft);
      const mag = new Float32Array(halfNfft);

      for (let f = 0; f < numFrames; f++) {
        const start = f * this.hopLength;
        real.fill(0);
        imag.fill(0);
        for (let i = 0; i < this.winLength; i++) {
          real[i] = emphasized[start + i] * this.hammingWindow[i];
        }
        this.fft.forward(real, imag);
        for (let i = 0; i < halfNfft; i++) {
          mag[i] = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
        }

        for (let m = 0; m < this.nMels; m++) {
          const filter = this.melFilterBank[m];
          let energy = 0;
          for (let i = 0; i < halfNfft; i++) {
            energy += mag[i] * mag[i] * filter[i];
          }
          melSpec[m * numFrames + f] = Math.log(Math.max(0, energy) + 1e-6);
        }
      }

      // CMN per mel bin
      for (let m = 0; m < this.nMels; m++) {
        let sum = 0;
        for (let f = 0; f < numFrames; f++) sum += melSpec[m * numFrames + f];
        const mean = sum / numFrames;
        for (let f = 0; f < numFrames; f++) melSpec[m * numFrames + f] -= mean;
      }

      return { melSpec, numFrames };
    }

    async extractNeuralEmbedding(voiced16k) {
      if (!this.onnxReady || !this.session) return null;
      const fixed = this.padOrTileToTarget(voiced16k);
      const { melSpec, numFrames } = this.computeMelSpectrogram(fixed);
      const inputName = this.session.inputNames[0];
      const outputName = this.session.outputNames[0];
      const tensor = new window.ort.Tensor('float32', melSpec, [1, this.nMels, numFrames]);
      const results = await this.session.run({ [inputName]: tensor });
      const output = results[outputName];
      const raw = output.data;
      let emb;
      if (output.dims.length === 2) {
        emb = new Float32Array(raw);
      } else {
        const hiddenDim = output.dims[1];
        const timeFrames = output.dims[2];
        emb = new Float32Array(hiddenDim);
        for (let h = 0; h < hiddenDim; h++) {
          let s = 0;
          for (let t = 0; t < timeFrames; t++) s += raw[h * timeFrames + t];
          emb[h] = s / timeFrames;
        }
      }
      return Array.from(this.l2Normalize(emb));
    }

    extractAcousticFeatures(voiced16k) {
      const pitches = [];
      const mfccAccum = new Float64Array(16);
      let centroidSum = 0;
      let rolloffSum = 0;
      let flatnessSum = 0;
      let zcrSum = 0;
      let framesUsed = 0;

      const frameSize = 512;
      const hop = 256;
      const real = new Float32Array(frameSize);
      const imag = new Float32Array(frameSize);
      const mag = new Float32Array(frameSize / 2 + 1);

      for (let start = 0; start + frameSize <= voiced16k.length; start += hop) {
        let energy = 0;
        let zcr = 0;
        for (let i = 0; i < frameSize; i++) {
          const s = voiced16k[start + i];
          energy += s * s;
          if (i > 0 && ((s >= 0 && voiced16k[start + i - 1] < 0) || (s < 0 && voiced16k[start + i - 1] >= 0))) {
            zcr++;
          }
          const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1));
          real[i] = s * w;
          imag[i] = 0;
        }
        if (Math.sqrt(energy / frameSize) < 0.02) continue;

        this.fft.forward(real, imag);
        let magSum = 0;
        let weightedFreq = 0;
        let logGeomSum = 0;
        for (let k = 1; k < mag.length; k++) {
          const m = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]);
          mag[k] = m;
          magSum += m;
          weightedFreq += k * m;
          logGeomSum += Math.log(m + 1e-8);
        }
        if (magSum < 1e-5) continue;

        const centroid = weightedFreq / magSum;
        let cum = 0;
        let rolloff = 0;
        for (let k = 1; k < mag.length; k++) {
          cum += mag[k];
          if (cum >= 0.85 * magSum) { rolloff = k; break; }
        }
        const geom = Math.exp(logGeomSum / (mag.length - 1));
        const arith = magSum / (mag.length - 1);

        centroidSum += centroid / (mag.length - 1);
        rolloffSum += rolloff / (mag.length - 1);
        flatnessSum += geom / (arith + 1e-8);
        zcrSum += zcr / frameSize;

        // 24 log-mel bands -> 16 DCT coefficients (MFCC-like timbre signature)
        const bands = 24;
        const logMel = new Float64Array(bands);
        for (let b = 0; b < bands; b++) {
          const mIdx = Math.min(this.nMels - 1, Math.floor((b * this.nMels) / bands));
          const filter = this.melFilterBank[mIdx];
          let be = 0;
          for (let k = 0; k < mag.length; k++) be += mag[k] * mag[k] * filter[k];
          logMel[b] = Math.log(be + 1e-6);
        }
        for (let c = 0; c < 16; c++) {
          let sum = 0;
          for (let b = 0; b < bands; b++) {
            sum += logMel[b] * Math.cos((Math.PI * c * (b + 0.5)) / bands);
          }
          mfccAccum[c] += sum;
        }

        const f0 = this.estimatePitchAutocorr(voiced16k, start, frameSize);
        if (f0 > 65 && f0 < 360) pitches.push(f0);
        framesUsed++;
      }

      if (framesUsed === 0) {
        return { vector: new Array(20).fill(0), pitchMedian: 0 };
      }

      const vec = [];
      for (let c = 1; c < 16; c++) vec.push(mfccAccum[c] / framesUsed); // skip C0 energy
      vec.push((centroidSum / framesUsed) * 3.5);
      vec.push((rolloffSum / framesUsed) * 3.5);
      vec.push((flatnessSum / framesUsed) * 1.5);
      vec.push((zcrSum / framesUsed) * 2.5);

      pitches.sort((a, b) => a - b);
      const pitchMedian = pitches.length > 0 ? pitches[Math.floor(pitches.length / 2)] : 0;
      vec.push((pitchMedian / 100) * 2.5);

      const norm = this.l2Normalize(new Float32Array(vec));
      return { vector: Array.from(norm), pitchMedian };
    }

    estimatePitchAutocorr(samples, offset, len) {
      const minLag = Math.floor(16000 / 350); // ~45
      const maxLag = Math.floor(16000 / 70);  // ~228
      let bestLag = 0;
      let bestCorr = 0;
      let zeroCorr = 0;
      for (let i = 0; i < len - maxLag; i++) {
        zeroCorr += samples[offset + i] * samples[offset + i];
      }
      if (zeroCorr < 1e-5) return 0;

      for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        for (let i = 0; i < len - maxLag; i++) {
          corr += samples[offset + i] * samples[offset + i + lag];
        }
        const normCorr = corr / zeroCorr;
        if (normCorr > bestCorr) {
          bestCorr = normCorr;
          bestLag = lag;
        }
      }
      return bestCorr > 0.42 && bestLag > 0 ? 16000 / bestLag : 0;
    }

    l2Normalize(arr) {
      let norm = 0;
      for (let i = 0; i < arr.length; i++) norm += arr[i] * arr[i];
      norm = Math.sqrt(norm) || 1;
      const out = new Float32Array(arr.length);
      for (let i = 0; i < arr.length; i++) out[i] = arr[i] / norm;
      return out;
    }

    cosineSimilarity(a, b) {
      if (!a || !b || a.length !== b.length) return 0;
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
      }
      const denom = Math.sqrt(na) * Math.sqrt(nb);
      return denom > 0 ? Math.max(-1, Math.min(1, dot / denom)) : 0;
    }

    async extractVoiceSignature(rawSamples, sampleRate) {
      const s16 = this.denoiseSegment16k(this.resampleTo16k(rawSamples, sampleRate));
      const { voiced, rms } = this.trimSilenceAndTile(s16);
      if (voiced.length === 0) return null;
      const neural = await this.extractNeuralEmbedding(voiced);
      const acoustic = this.extractAcousticFeatures(voiced);
      return {
        neural,
        acoustic: acoustic.vector,
        pitchMedian: acoustic.pitchMedian,
        rms
      };
    }

    async enrollFromSamples(sampleList) {
      const neuralList = [];
      const acousticList = [];
      const pitches = [];

      for (const item of sampleList) {
        const sig = await this.extractVoiceSignature(item.samples, item.sampleRate);
        if (!sig) continue;
        if (sig.neural) neuralList.push(sig.neural);
        if (sig.acoustic) acousticList.push(sig.acoustic);
        if (sig.pitchMedian > 0) pitches.push(sig.pitchMedian);
      }

      if (acousticList.length === 0) {
        throw new Error('Could not detect clear speech in the calibration samples.');
      }

      const avgNeural = neuralList.length > 0 ? this.averageVectors(neuralList) : null;
      const avgAcoustic = this.averageVectors(acousticList);
      pitches.sort((a, b) => a - b);
      const pitchMedian = pitches.length > 0 ? pitches[Math.floor(pitches.length / 2)] : 0;

      this.profile = {
        enrolled: true,
        ownerName: 'Owner',
        strictness: this.profile.strictness || 0.62,
        neuralEmbedding: avgNeural,
        sampleEmbeddings: neuralList,
        acousticVector: avgAcoustic,
        sampleAcousticVectors: acousticList,
        pitchMedianHz: Math.round(pitchMedian),
        pitchStdHz: 35
      };

      await this.saveProfile();
      return this.profile;
    }

    averageVectors(vectors) {
      const dim = vectors[0].length;
      const avg = new Float32Array(dim);
      for (const v of vectors) {
        for (let i = 0; i < dim; i++) avg[i] += v[i];
      }
      return Array.from(this.l2Normalize(avg));
    }

    async verifySegment(rawSamples, sampleRate) {
      if (!this.profile.enrolled) {
        return { verified: false, similarity: 0, pitchHz: 0, reason: 'not-enrolled' };
      }

      const sig = await this.extractVoiceSignature(rawSamples, sampleRate);
      if (!sig) {
        return { verified: false, similarity: 0, pitchHz: 0, reason: 'too-quiet' };
      }

      let neuralScore = null;
      if (sig.neural && this.profile.neuralEmbedding) {
        const centSim = this.cosineSimilarity(sig.neural, this.profile.neuralEmbedding);
        let maxSim = centSim;
        for (const s of (this.profile.sampleEmbeddings || [])) {
          maxSim = Math.max(maxSim, this.cosineSimilarity(sig.neural, s));
        }
        neuralScore = 0.55 * maxSim + 0.45 * centSim;
      }

      let acousticScore = 0;
      if (sig.acoustic && this.profile.acousticVector) {
        const centAc = this.cosineSimilarity(sig.acoustic, this.profile.acousticVector);
        let maxAc = centAc;
        for (const s of (this.profile.sampleAcousticVectors || [])) {
          maxAc = Math.max(maxAc, this.cosineSimilarity(sig.acoustic, s));
        }
        acousticScore = 0.5 * maxAc + 0.5 * centAc;
      }

      let pitchFactor = 1.0;
      if (sig.pitchMedian > 0 && this.profile.pitchMedianHz > 0) {
        const diff = Math.abs(sig.pitchMedian - this.profile.pitchMedianHz);
        if (diff > 55) {
          pitchFactor = Math.exp(-Math.pow((diff - 45) / 75, 2));
        }
      }

      const rawCombined = neuralScore !== null
        ? (0.62 * neuralScore + 0.38 * acousticScore)
        : acousticScore;

      const finalScore = Math.max(0, Math.min(1, rawCombined * pitchFactor));
      const threshold = this.profile.strictness || 0.56;

      return {
        verified: finalScore >= threshold,
        similarity: finalScore,
        neuralScore: neuralScore,
        acousticScore: acousticScore,
        pitchHz: Math.round(sig.pitchMedian || 0),
        threshold
      };
    }

    /**
     * Adaptive frame-level noise suppression for 16 kHz speech before ASR & VoiceLock.
     */
    denoiseSegment16k(samples16k) {
      if (!samples16k || samples16k.length < 640) return samples16k;
      const frameLen = 320; // 20 ms
      const energies = [];
      for (let i = 0; i + frameLen <= samples16k.length; i += frameLen) {
        let e = 0;
        for (let j = 0; j < frameLen; j++) {
          const v = samples16k[i + j];
          e += v * v;
        }
        energies.push(Math.sqrt(e / frameLen));
      }
      if (energies.length < 4) return samples16k;

      const sorted = energies.slice().sort((a, b) => a - b);
      const noiseEst = sorted[Math.floor(sorted.length * 0.2)] || 0.002;
      const peakEst = sorted[sorted.length - 1] || 0.01;
      const out = new Float32Array(samples16k);

      // Gentle soft-knee noise gate that preserves voiced speech and attenuates background noise
      const lowKnee = Math.max(0.003, noiseEst * 1.4);
      const highKnee = Math.max(lowKnee * 2.2, peakEst * 0.16);
      for (let f = 0; f < energies.length; f++) {
        const e = energies[f];
        let gain = 1.0;
        if (e < lowKnee) {
          gain = 0.08;
        } else if (e < highKnee) {
          const t = (e - lowKnee) / Math.max(1e-6, highKnee - lowKnee);
          gain = 0.08 + 0.92 * t * t * (3 - 2 * t);
        }
        const start = f * frameLen;
        for (let j = 0; j < frameLen; j++) {
          out[start + j] *= gain;
        }
      }
      return out;
    }

    /**
     * Multi-voice / noisy environment speaker extraction:
     * Scores overlapping 1.0s windows and extracts ONLY windows matching the Owner's voice texture.
     */
    async extractOwnerVoiceSegment(rawSamples, sampleRate) {
      if (!this.profile.enrolled) {
        return { verified: false, similarity: 0, pitchHz: 0, extracted16k: new Float32Array(0), reason: 'not-enrolled' };
      }

      const raw16k = this.resampleTo16k(rawSamples, sampleRate);
      const clean16k = this.denoiseSegment16k(raw16k);

      // Short single-speaker utterances (< 1.9s) go through fast single-pass verification
      if (clean16k.length <= 30400) {
        const res = await this.verifySegment(clean16k, 16000);
        return {
          verified: res.verified,
          similarity: res.similarity,
          pitchHz: res.pitchHz,
          threshold: res.threshold,
          extracted16k: clean16k,
          keptWindows: res.verified ? 1 : 0,
          totalWindows: 1
        };
      }

      // Sliding-window speaker extraction for multi-speaker / noisy recordings
      const winSamples = 16000; // 1.0s
      const hopSamples = 8000;  // 0.5s
      const strictness = this.profile.strictness || 0.56;
      const windowThreshold = Math.max(0.48, strictness - 0.05);

      const totalWindows = Math.floor((clean16k.length - winSamples) / hopSamples) + 1;
      const keepMask = new Uint8Array(clean16k.length);
      let keptCount = 0;
      let activeCount = 0;
      let bestSim = 0;
      let bestPitch = 0;

      for (let w = 0; w < totalWindows; w++) {
        const start = w * hopSamples;
        const slice = clean16k.subarray(start, start + winSamples);
        let sq = 0;
        for (let i = 0; i < slice.length; i++) sq += slice[i] * slice[i];
        if (Math.sqrt(sq / slice.length) < 0.008) continue;

        activeCount++;
        const v = await this.verifySegment(slice, 16000);
        if (v.similarity > bestSim) {
          bestSim = v.similarity;
          bestPitch = v.pitchHz;
        }
        if (v.similarity >= windowThreshold) {
          keptCount++;
          for (let i = start; i < start + winSamples; i++) keepMask[i] = 1;
        }
      }

      if (keptCount === 0) {
        // Fallback check on whole segment in case splitting broke a continuous phrase
        const whole = await this.verifySegment(clean16k, 16000);
        return {
          verified: whole.verified,
          similarity: whole.similarity,
          pitchHz: whole.pitchHz,
          threshold: whole.threshold,
          extracted16k: clean16k,
          keptWindows: whole.verified ? 1 : 0,
          totalWindows: activeCount || 1
        };
      }

      // Reconstruct ONLY owner-matched audio samples cleanly
      const keptSamples = [];
      for (let i = 0; i < clean16k.length; i++) {
        if (keepMask[i]) keptSamples.push(clean16k[i]);
      }
      const extracted = new Float32Array(keptSamples);
      const finalCheck = await this.verifySegment(extracted, 16000);
      const finalSim = Math.max(finalCheck.similarity, bestSim * 0.96);

      return {
        verified: finalSim >= strictness,
        similarity: finalSim,
        pitchHz: finalCheck.pitchHz || bestPitch,
        threshold: strictness,
        extracted16k: extracted,
        keptWindows: keptCount,
        totalWindows: activeCount || totalWindows
      };
    }
  }

  global.SandhyaVoiceLock = new VoiceLockEngine();
})(window);
