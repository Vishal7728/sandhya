(function (global) {
  'use strict';

  class SandhyaVoicePlayer {
    constructor() {
      this.isSpeaking = false;
      this.selectedVoice = 'hi-IN-SwaraNeural';
      this.audioCtx = null;
      this.analyser = null;
      this.freqData = null;
      this.currentSource = null;
      this.currentAudioEl = null;
      this.onStateChange = null;
      this.tailTimeout = null;
      this.syntheticSpeechPulse = false;
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.getVoices(); } catch (_) {}
      }
    }

    async ensureContext() {
      if (!this.audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new Ctx();
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 128;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.connect(this.audioCtx.destination);
      }
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
    }

    getNaturalFemaleBrowserVoice() {
      if (!('speechSynthesis' in window)) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      const wantedKey = (this.selectedVoice || 'Neerja').split('-').pop().replace('Neural', '').replace('Expressive', '').replace('Multilingual', '');
      const naturalFemale = /online.*natural|natural.*online/i;
      const femaleNames = /neerja|ava|jenny|aria|sonia|libby|natasha|heera|zira|hazel|susan|female|woman/i;
      return voices.find((v) => naturalFemale.test(v.name) && v.name.toLowerCase().includes(wantedKey.toLowerCase()) && femaleNames.test(v.name))
        || voices.find((v) => naturalFemale.test(v.name) && femaleNames.test(v.name) && v.lang.startsWith('en'))
        || null;
    }

    getOutputLevel() {
      if (!this.isSpeaking) return 0;
      if (this.syntheticSpeechPulse) {
        const t = performance.now() * 0.008;
        return 0.25 + 0.18 * Math.abs(Math.sin(t) * Math.cos(t * 0.43));
      }
      if (!this.analyser || !this.freqData) return 0;
      this.analyser.getByteFrequencyData(this.freqData);
      let sum = 0;
      for (let i = 0; i < this.freqData.length; i++) sum += this.freqData[i];
      return sum / (this.freqData.length * 255);
    }

    getVocalArticulation() {
      if (!this.isSpeaking) return { level: 0, open: 0, width: 0 };
      if (this.syntheticSpeechPulse || !this.analyser || !this.freqData) {
        const t = performance.now() * 0.011;
        const syll = Math.max(0, Math.sin(t) * 0.6 + Math.sin(t * 1.73) * 0.4);
        return {
          level: 0.22 + 0.28 * syll,
          open: 0.15 + 0.72 * syll,
          width: 0.35 + 0.4 * Math.abs(Math.cos(t * 0.8))
        };
      }
      this.analyser.getByteFrequencyData(this.freqData);
      const bins = this.freqData.length;
      let lowMid = 0;
      let highMid = 0;
      for (let i = 1; i < Math.min(18, bins); i++) lowMid += this.freqData[i];
      for (let i = 18; i < Math.min(44, bins); i++) highMid += this.freqData[i];
      const lNorm = Math.min(1, (lowMid / (17 * 255)) * 2.4);
      const hNorm = Math.min(1, (highMid / (26 * 255)) * 2.8);
      const level = Math.min(1, lNorm * 0.65 + hNorm * 0.35);
      return {
        level,
        open: Math.min(1, lNorm * 1.15),
        width: Math.min(1, 0.25 + hNorm * 0.85)
      };
    }

    stop() {
      this.speakSessionId = (this.speakSessionId || 0) + 1;
      if (this.tailTimeout) {
        clearTimeout(this.tailTimeout);
        this.tailTimeout = null;
      }
      if (this.currentSource) {
        try { this.currentSource.stop(); } catch (_) {}
        this.currentSource = null;
      }
      if (this.currentAudioEl) {
        try {
          this.currentAudioEl.pause();
          this.currentAudioEl.src = '';
        } catch (_) {}
        this.currentAudioEl = null;
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      this.finishSpeaking();
    }

    beginSpeaking() {
      if (this.tailTimeout) {
        clearTimeout(this.tailTimeout);
        this.tailTimeout = null;
      }
      this.isSpeaking = true;
      if (global.SandhyaAudioCapture) {
        global.SandhyaAudioCapture.setMutedForTts(true);
      }
      if (this.onStateChange) this.onStateChange(true);
    }

    finishSpeaking() {
      this.isSpeaking = false;
      this.syntheticSpeechPulse = false;
      this.tailTimeout = setTimeout(() => {
        if (global.SandhyaAudioCapture) {
          global.SandhyaAudioCapture.setMutedForTts(false);
        }
        if (this.onStateChange) this.onStateChange(false);
      }, 380);
    }

    async fetchTtsChunk(sentence) {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sentence, voice: this.selectedVoice })
      });
      const engine = res.headers.get('x-sandhya-tts-engine') || '';
      const contentType = res.headers.get('content-type') || '';
      if (engine === 'sapi-female' && this.getNaturalFemaleBrowserVoice()) {
        return { mode: 'browser', text: sentence };
      }
      if (res.ok && contentType.includes('audio/')) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 256) {
          return { mode: 'buffer', buf };
        }
      }
      return { mode: 'browser', text: sentence };
    }

    splitIntoSentences(text) {
      const parts = text.match(/[^.!?]+[.!?]*/g) || [text];
      const merged = [];
      for (const raw of parts) {
        const s = raw.trim();
        if (!s) continue;
        if (merged.length > 0 && merged[merged.length - 1].length < 45) {
          merged[merged.length - 1] += ' ' + s;
        } else {
          merged.push(s);
        }
      }
      return merged.length > 0 ? merged : [text];
    }

    async speak(text) {
      if (!text || !text.trim()) return;
      this.stop();
      this.speakSessionId = (this.speakSessionId || 0) + 1;
      const sessionId = this.speakSessionId;
      this.beginSpeaking();

      const sentences = this.splitIntoSentences(text.trim());
      try {
        let nextPromise = this.fetchTtsChunk(sentences[0]);
        for (let i = 0; i < sentences.length; i++) {
          if (this.speakSessionId !== sessionId) return;
          const chunk = await nextPromise;
          if (i + 1 < sentences.length) {
            nextPromise = this.fetchTtsChunk(sentences[i + 1]);
          }
          if (this.speakSessionId !== sessionId) return;

          const keepMutedAfter = (i + 1 < sentences.length);
          if (chunk.mode === 'buffer') {
            await this.playAudioBuffer(chunk.buf, keepMutedAfter);
          } else {
            await this.speakBrowserFemale(chunk.text, this.getNaturalFemaleBrowserVoice(), keepMutedAfter);
          }
        }
      } catch (_) {
        await this.speakBrowserFemale(text.trim(), this.getNaturalFemaleBrowserVoice(), false);
      }
    }

    async playAudioBuffer(arrayBuffer, keepSpeakingFlag) {
      await this.ensureContext();
      try {
        const audioBuf = await this.audioCtx.decodeAudioData(arrayBuffer.slice(0));
        const maxWaitMs = Math.max(2500, Math.ceil((audioBuf.duration || 3) * 1000) + 1500);
        await new Promise((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            this.currentSource = null;
            if (!keepSpeakingFlag) this.finishSpeaking();
            resolve();
          };
          const watchdog = setTimeout(done, maxWaitMs);
          const src = this.audioCtx.createBufferSource();
          src.buffer = audioBuf;
          src.connect(this.analyser);
          this.currentSource = src;
          src.onended = done;
          src.start(0);
        });
      } catch (_) {
        const blob = new Blob([arrayBuffer], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);
        await new Promise((resolve) => {
          let settled = false;
          const audio = new Audio(url);
          this.currentAudioEl = audio;
          const done = () => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            URL.revokeObjectURL(url);
            this.currentAudioEl = null;
            if (!keepSpeakingFlag) this.finishSpeaking();
            resolve();
          };
          const watchdog = setTimeout(done, 14000);
          audio.onended = done;
          audio.onerror = done;
          audio.play().catch(done);
        });
      }
    }

    speakBrowserFemale(text, preferredVoice, keepSpeakingFlag) {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) {
          if (!keepSpeakingFlag) this.finishSpeaking();
          resolve();
          return;
        }
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          if (!keepSpeakingFlag) this.finishSpeaking();
          resolve();
        };
        const watchdog = setTimeout(done, Math.max(3500, text.length * 95 + 2000));
        this.syntheticSpeechPulse = true;
        const utter = new SpeechSynthesisUtterance(text);
        const isHindi = /[\u0900-\u097F]/.test(text);
        utter.lang = isHindi ? 'hi-IN' : 'en-IN';
        const voices = window.speechSynthesis.getVoices() || [];
        const femalePattern = /swara|neerja|heera|zira|jenny|aria|ava|sonia|hazel|susan|libby|natasha|kalpana|female|woman/i;
        const femaleVoice = isHindi
          ? (voices.find((v) => v.lang.startsWith('hi') && femalePattern.test(v.name)) || voices.find((v) => v.lang.startsWith('hi')))
          : (preferredVoice
            || voices.find((v) => femalePattern.test(v.name) && v.lang.startsWith('en'))
            || voices.find((v) => femalePattern.test(v.name))
            || voices.find((v) => v.lang.startsWith('en-IN'))
            || voices[0]);

        if (femaleVoice) utter.voice = femaleVoice;
        utter.pitch = 0.91;
        utter.rate = 0.95;
        utter.onend = done;
        utter.onerror = done;
        try {
          window.speechSynthesis.speak(utter);
        } catch (_) {
          done();
        }
      });
    }
  }

  global.SandhyaVoice = new SandhyaVoicePlayer();
})(window);
