(function (global) {
  'use strict';

  class AudioCaptureEngine {
    constructor() {
      this.ctx = null;
      this.stream = null;
      this.source = null;
      this.hpFilter = null;
      this.lpFilter = null;
      this.analyser = null;
      this.processor = null;
      this.zeroGain = null;
      this.sampleRate = 48000;
      this.ringSeconds = 8;
      this.ringBuffer = null;
      this.ringWritePos = 0;
      this.ringFilled = 0;
      this.mutedForTts = false;
      this.currentRms = 0;
      this.freqData = null;
      this.onLevel = null;

      // Real-time adaptive Voice Activity Detection (VAD)
      this.vadEnabled = false;
      this.noiseFloor = 0.008;
      this.speechActive = false;
      this.voicedChunks = [];
      this.preRollChunks = [];
      this.speechStartTs = 0;
      this.lastVoicedTs = 0;
      this.onSpeechStart = null;
      this.onUtterance = null;
    }

    async init() {
      const trackEnded = this.stream && this.stream.getAudioTracks().some((t) => t.readyState === 'ended');
      if (this.ctx && !trackEnded) {
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        return;
      }
      if (this.ctx && trackEnded) {
        try { await this.ctx.close(); } catch (_) {}
        this.ctx = null;
      }

      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.sampleRate = this.ctx.sampleRate;
      this.ringBuffer = new Float32Array(this.sampleRate * this.ringSeconds);
      this.ringWritePos = 0;
      this.ringFilled = 0;

      this.source = this.ctx.createMediaStreamSource(this.stream);

      // Voice-band pre-filtering: strip low-frequency rumble (<85 Hz) and high hiss (>3.9 kHz)
      this.hpFilter = this.ctx.createBiquadFilter();
      this.hpFilter.type = 'highpass';
      this.hpFilter.frequency.value = 85;
      this.hpFilter.Q.value = 0.707;

      this.lpFilter = this.ctx.createBiquadFilter();
      this.lpFilter.type = 'lowpass';
      this.lpFilter.frequency.value = 3900;
      this.lpFilter.Q.value = 0.707;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.75;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.processor = this.ctx.createScriptProcessor(2048, 1, 1);
      this.zeroGain = this.ctx.createGain();
      this.zeroGain.gain.value = 0;

      this.processor.onaudioprocess = (ev) => {
        if (this.mutedForTts) {
          this.currentRms = 0;
          this.resetVadState();
          return;
        }

        const input = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        const len = this.ringBuffer.length;
        for (let i = 0; i < input.length; i++) {
          const s = input[i];
          sumSq += s * s;
          this.ringBuffer[this.ringWritePos] = s;
          this.ringWritePos = (this.ringWritePos + 1) % len;
        }
        this.ringFilled = Math.min(len, this.ringFilled + input.length);
        const rms = Math.sqrt(sumSq / input.length);
        this.currentRms = rms;
        if (this.onLevel) this.onLevel(rms);

        if (this.vadEnabled) {
          this.processVadFrame(input, rms);
        }
      };

      this.source.connect(this.hpFilter);
      this.hpFilter.connect(this.lpFilter);
      this.lpFilter.connect(this.analyser);
      this.analyser.connect(this.processor);
      this.processor.connect(this.zeroGain);
      this.zeroGain.connect(this.ctx.destination);
    }

    resetVadState() {
      this.speechActive = false;
      this.voicedChunks = [];
      this.preRollChunks = [];
      this.speechStartTs = 0;
      this.lastVoicedTs = 0;
    }

    setVadEnabled(enabled) {
      this.vadEnabled = Boolean(enabled);
      if (!this.vadEnabled) this.resetVadState();
    }

    processVadFrame(input, rms) {
      const now = performance.now();
      const copy = new Float32Array(input);
      const triggerThresh = Math.max(0.005, Math.min(0.04, this.noiseFloor * 2.15));

      if (!this.speechActive) {
        this.preRollChunks.push(copy);
        if (this.preRollChunks.length > 4) this.preRollChunks.shift();

        if (rms > triggerThresh) {
          this.speechActive = true;
          this.speechStartTs = now;
          this.lastVoicedTs = now;
          this.voicedChunks = this.preRollChunks.slice();
          if (this.onSpeechStart) this.onSpeechStart();
        } else {
          this.noiseFloor = 0.94 * this.noiseFloor + 0.06 * rms;
        }
        return;
      }

      this.voicedChunks.push(copy);
      if (rms > triggerThresh * 0.72) {
        this.lastVoicedTs = now;
      }

      const silenceMs = now - this.lastVoicedTs;
      const totalMs = now - this.speechStartTs;

      if ((silenceMs >= 440 && totalMs >= 300) || totalMs >= 9500) {
        const merged = this.mergeChunks(this.voicedChunks);
        this.resetVadState();
        if (totalMs >= 320 && this.onUtterance) {
          const pcm16k = this.resampleTo16k(merged, this.sampleRate);
          const wav = this.encodeWav16k(pcm16k, 16000);
          this.onUtterance(merged, this.sampleRate, wav, pcm16k);
        }
      }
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

    mergeChunks(chunks) {
      let total = 0;
      for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
      const out = new Float32Array(total);
      let off = 0;
      for (let i = 0; i < chunks.length; i++) {
        out.set(chunks[i], off);
        off += chunks[i].length;
      }
      return out;
    }

    encodeWav16k(samples, fromRate) {
      const pcm = fromRate === 16000 ? samples : this.resampleTo16k(samples, fromRate);
      const dataLen = pcm.length * 2;
      const buf = new ArrayBuffer(44 + dataLen);
      const view = new DataView(buf);
      const writeStr = (off, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataLen, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 16000, true);
      view.setUint32(28, 32000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataLen, true);

      let offset = 44;
      for (let i = 0; i < pcm.length; i++) {
        const clamped = Math.max(-1, Math.min(1, pcm[i]));
        view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
        offset += 2;
      }
      return buf;
    }

    setMutedForTts(muted) {
      this.mutedForTts = muted;
      if (muted) this.resetVadState();
    }

    getSpectrumBytes() {
      if (!this.analyser || !this.freqData) return null;
      this.analyser.getByteFrequencyData(this.freqData);
      return this.freqData;
    }

    getRecentAudio(durationSec) {
      if (!this.ringBuffer || this.ringFilled === 0) {
        return { samples: new Float32Array(0), sampleRate: this.sampleRate };
      }
      const wanted = Math.min(this.ringFilled, Math.floor(this.sampleRate * durationSec));
      const out = new Float32Array(wanted);
      const len = this.ringBuffer.length;
      const start = (this.ringWritePos - wanted + len) % len;
      if (start + wanted <= len) {
        out.set(this.ringBuffer.subarray(start, start + wanted));
      } else {
        const firstPart = len - start;
        out.set(this.ringBuffer.subarray(start, len), 0);
        out.set(this.ringBuffer.subarray(0, wanted - firstPart), firstPart);
      }
      return { samples: out, sampleRate: this.sampleRate };
    }

    async captureFixedSample(durationMs, onProgress) {
      await this.init();
      const totalSamples = Math.floor((this.sampleRate * durationMs) / 1000);
      const startTime = performance.now();
      return new Promise((resolve) => {
        const timer = setInterval(() => {
          const elapsed = performance.now() - startTime;
          const pct = Math.min(1, elapsed / durationMs);
          if (onProgress) onProgress(pct);
          if (elapsed >= durationMs) {
            clearInterval(timer);
            const data = this.getRecentAudio(durationMs / 1000);
            resolve({
              samples: data.samples.slice(0, totalSamples),
              sampleRate: this.sampleRate
            });
          }
        }, 50);
      });
    }
  }

  global.SandhyaAudioCapture = new AudioCaptureEngine();
})(window);
