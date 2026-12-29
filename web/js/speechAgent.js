(function (global) {
  'use strict';

  const ENROLLMENT_PHRASES = [
    'Hello Sandhya, lock this laptop strictly to my voice texture.',
    'Open my applications, figure out the path, and finish every task.',
    'Confirm my vocal signature and listen only when I speak to you.'
  ];

  class SandhyaSpeechAgent {
    constructor() {
      this.recognition = null;
      this.browserSrBroken = false;
      this.listening = false;
      this.enrolling = false;
      this.enrollIndex = 0;
      this.enrollSamples = [];
      this.busyExecuting = false;
      this.lastBrowserFinalAt = 0;
      this.lastMismatchSpokenAt = 0;
      this.callbacks = {};

      // Local OpenAI Whisper-tiny.en Web Worker
      this.whisperWorker = null;
      this.whisperReady = false;
      this.whisperStatusText = 'ASR: Warming Whisper...';
      this.whisperCounter = 0;
      this.whisperPending = new Map();
      this.initWhisperWorker();
    }

    initWhisperWorker() {
      try {
        this.whisperWorker = new Worker('/js/whisperWorker.js', { type: 'module' });
        this.whisperWorker.onerror = (err) => {
          this.whisperStatusText = 'ASR: Windows Offline STT';
          if (this.callbacks.onAsrReady) this.callbacks.onAsrReady('Windows Offline STT', String(err.message || 'worker error'));
        };
        this.whisperWorker.onmessage = (ev) => {
          const msg = ev.data || {};
          if (msg.type === 'ready') {
            this.whisperReady = true;
            this.whisperStatusText = 'ASR: Whisper Multilingual (HI/EN)';
            if (this.callbacks.onAsrReady) this.callbacks.onAsrReady('Whisper Multilingual (HI/EN)');
          } else if (msg.type === 'init-error') {
            this.whisperReady = false;
            this.whisperStatusText = 'ASR: Windows Offline STT';
            if (this.callbacks.onAsrReady) this.callbacks.onAsrReady('Windows Offline STT', msg.error);
          } else if (msg.type === 'result' && this.whisperPending.has(msg.id)) {
            const resolver = this.whisperPending.get(msg.id);
            this.whisperPending.delete(msg.id);
            resolver(msg);
          }
        };
      } catch (e) {
        this.whisperWorker = null;
        this.whisperStatusText = 'ASR: Windows Offline STT';
      }
    }

    transcribeWithWhisper(pcm16k, timeoutMs) {
      if (!this.whisperWorker || !this.whisperReady || !pcm16k || pcm16k.length < 1600) {
        return Promise.resolve({ text: '', fallback: true });
      }
      const id = ++this.whisperCounter;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.whisperPending.delete(id);
          resolve({ text: '', timeout: true });
        }, timeoutMs || 6500);

        this.whisperPending.set(id, (res) => {
          clearTimeout(timer);
          resolve(res || { text: '' });
        });

        const copy = new Float32Array(pcm16k);
        this.whisperWorker.postMessage({ type: 'transcribe', id, audio16k: copy }, [copy.buffer]);
      });
    }

    isSupported() {
      return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    }

    async startSession(callbacks) {
      this.callbacks = callbacks || {};
      if (this.whisperReady && this.callbacks.onAsrReady) {
        this.callbacks.onAsrReady('Whisper-tiny.en');
      }
      await global.SandhyaAudioCapture.init();

      if (!global.SandhyaVoiceLock.profile.enrolled) {
        await this.beginEnrollment();
        return;
      }

      this.startListeningPipeline();
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('listening', 'Listening for owner voice...');
      }
      await global.SandhyaVoice.speak('Voice lock active. I am listening only to you. Tell me what you need.');
    }

    stopSession() {
      this.listening = false;
      global.SandhyaAudioCapture.setVadEnabled(false);
      if (this.recognition) {
        try { this.recognition.stop(); } catch (_) {}
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('idle', 'Session paused. Tap the orb to wake me.');
      }
    }

    async beginEnrollment() {
      this.stopSession();
      this.enrolling = true;
      this.enrollIndex = 0;
      this.enrollSamples = [];

      if (this.callbacks.onEnrollmentStep) {
        this.callbacks.onEnrollmentStep(0, ENROLLMENT_PHRASES.length, ENROLLMENT_PHRASES[0]);
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('enrolling', 'Voice scan required — tap Scan and read Phrase 1 aloud.');
      }
      await global.SandhyaVoice.speak(
        'Hello, I am Sandhya. Before I take control of your laptop, I need to scan and lock onto your voice texture so nobody else can command me. Please tap Scan Voice and read the first phrase aloud.'
      );
    }

    async captureNextEnrollmentSample(onProgress) {
      if (!this.enrolling) return;
      if (global.SandhyaVoice.isSpeaking) {
        global.SandhyaVoice.stop();
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('scanning', 'Scanning vocal harmonics... please speak now.');
      }

      const sample = await global.SandhyaAudioCapture.captureFixedSample(3400, onProgress);
      const check = await global.SandhyaVoiceLock.extractVoiceSignature(sample.samples, sample.sampleRate);
      if (!check) {
        if (this.callbacks.onStatus) {
          this.callbacks.onStatus('enrolling', 'Voice was too quiet. Please speak closer to the mic and try again.');
        }
        await global.SandhyaVoice.speak('I could barely hear you. Please tap Scan Voice and speak clearly.');
        return;
      }

      this.enrollSamples.push(sample);
      this.enrollIndex++;

      if (this.enrollIndex < ENROLLMENT_PHRASES.length) {
        const nextPhrase = ENROLLMENT_PHRASES[this.enrollIndex];
        if (this.callbacks.onEnrollmentStep) {
          this.callbacks.onEnrollmentStep(this.enrollIndex, ENROLLMENT_PHRASES.length, nextPhrase);
        }
        await global.SandhyaVoice.speak('Got it. Now please tap Scan Voice and read phrase ' + (this.enrollIndex + 1) + '.');
        return;
      }

      try {
        const profile = await global.SandhyaVoiceLock.enrollFromSamples(this.enrollSamples);
        this.enrolling = false;
        if (this.callbacks.onEnrollmentComplete) {
          this.callbacks.onEnrollmentComplete(profile);
        }
        this.startListeningPipeline();
        await global.SandhyaVoice.speak(
          'Your voice texture is now locked in. From this moment on, I will execute tasks only when I hear your voice. Tell me what you would like me to do.'
        );
      } catch (err) {
        this.enrollIndex = 0;
        this.enrollSamples = [];
        if (this.callbacks.onEnrollmentStep) {
          this.callbacks.onEnrollmentStep(0, ENROLLMENT_PHRASES.length, ENROLLMENT_PHRASES[0]);
        }
        await global.SandhyaVoice.speak('Calibration needs clearer audio. Let us try scanning your voice once more.');
      }
    }

    startListeningPipeline() {
      this.listening = true;

      global.SandhyaAudioCapture.onSpeechStart = () => {
        if (!this.listening || this.enrolling || global.SandhyaVoice.isSpeaking || this.busyExecuting) return;
        if (this.callbacks.onStatus) {
          this.callbacks.onStatus('hearing', 'Hearing your voice...');
        }
      };

      global.SandhyaAudioCapture.onUtterance = (samples, sampleRate, wavBuffer, pcm16k) => {
        if (!this.listening || this.enrolling || global.SandhyaVoice.isSpeaking || this.busyExecuting) return;
        const isEmbeddedWebview = /Electron|Antigravity/i.test(navigator.userAgent || '');
        const useWhisperDirect = this.whisperReady || isEmbeddedWebview || this.browserSrBroken || !this.isSupported();
        const waitMs = useWhisperDirect ? 25 : 420;

        setTimeout(() => {
          if (!this.listening || this.enrolling || global.SandhyaVoice.isSpeaking || this.busyExecuting) return;
          if (Date.now() - this.lastBrowserFinalAt < 1600) return;
          this.handleUtterancePipeline(samples, sampleRate, wavBuffer, pcm16k);
        }, waitMs);
      };

      global.SandhyaAudioCapture.setVadEnabled(true);

      const isEmbeddedWebview = /Electron|Antigravity/i.test(navigator.userAgent || '');
      if (!isEmbeddedWebview && !this.whisperReady && this.isSupported() && !this.browserSrBroken) {
        this.startBrowserSpeechRecognition();
      } else if (isEmbeddedWebview) {
        this.browserSrBroken = true;
      }
    }

    startBrowserSpeechRecognition() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (this.recognition) {
        try { this.recognition.stop(); } catch (_) {}
      }

      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-IN';
      rec.maxAlternatives = 1;

      rec.onresult = async (event) => {
        if (!this.listening || this.enrolling || global.SandhyaVoice.isSpeaking || this.busyExecuting) {
          return;
        }
        const latest = event.results[event.results.length - 1];
        if (!latest) return;
        const transcript = (latest[0].transcript || '').trim();
        if (!transcript) return;

        if (!latest.isFinal) {
          if (this.callbacks.onStatus) {
            this.callbacks.onStatus('hearing', 'Listening & analyzing voice texture...');
          }
          return;
        }

        this.lastBrowserFinalAt = Date.now();
        await this.handleFinalTranscript(transcript);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'network' || ev.error === 'service-not-allowed' || ev.error === 'language-not-supported') {
          this.browserSrBroken = true;
          try { rec.stop(); } catch (_) {}
        } else if (ev.error === 'not-allowed') {
          this.listening = false;
          if (this.callbacks.onStatus) {
            this.callbacks.onStatus('error', 'Microphone permission blocked in browser.');
          }
        }
      };

      rec.onend = () => {
        if (this.listening && !this.enrolling && !this.browserSrBroken) {
          setTimeout(() => {
            if (this.listening && !this.enrolling && !this.browserSrBroken) {
              try { rec.start(); } catch (_) {}
            }
          }, 260);
        }
      };

      this.recognition = rec;
      try { rec.start(); } catch (_) { this.browserSrBroken = true; }
    }

    async handleFinalTranscript(transcript) {
      this.busyExecuting = true;
      try {
        if (this.callbacks.onStatus) {
          this.callbacks.onStatus('verifying', 'Verifying speaker voice texture...');
        }

        const audioSeg = global.SandhyaAudioCapture.getRecentAudio(3.2);
        const verification = await global.SandhyaVoiceLock.verifySegment(audioSeg.samples, audioSeg.sampleRate);

        if (this.callbacks.onVerification) {
          this.callbacks.onVerification(verification);
        }

        if (!verification.verified) {
          await this.rejectMismatchedVoice(verification);
          return;
        }

        await this.dispatchVerifiedTask(transcript, verification.similarity);
      } catch (err) {
        await global.SandhyaVoice.speak('I ran into a hiccup connecting to my desktop driver. Please try again.');
      } finally {
        this.busyExecuting = false;
        if (this.listening && !this.enrolling && this.callbacks.onStatus) {
          this.callbacks.onStatus('listening', 'Listening for owner voice...');
        }
      }
    }

    async captureSingleCommand(callbacks) {
      if (callbacks) this.callbacks = callbacks;
      if (this.busyExecuting) return;
      if (global.SandhyaVoice.isSpeaking) global.SandhyaVoice.stop();
      await global.SandhyaAudioCapture.init();
      if (!global.SandhyaVoiceLock.profile.enrolled) {
        await this.beginEnrollment();
        return;
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('hearing', 'Listening closely — speak your task now...');
      }
      const seg = await global.SandhyaAudioCapture.captureFixedSample(3600);
      const pcm16k = global.SandhyaAudioCapture.resampleTo16k(seg.samples, seg.sampleRate);
      const wav = global.SandhyaAudioCapture.encodeWav16k(pcm16k, 16000);
      await this.handleUtterancePipeline(seg.samples, seg.sampleRate, wav, pcm16k);
    }

    async handleUtterancePipeline(samples, sampleRate, wavBuffer, pcm16k) {
      this.busyExecuting = true;
      try {
        if (this.callbacks.onStatus) {
          this.callbacks.onStatus('verifying', 'Isolating owner voice from background noise...');
        }

        const extraction = await global.SandhyaVoiceLock.extractOwnerVoiceSegment(samples, sampleRate);
        if (this.callbacks.onVerification) {
          this.callbacks.onVerification(extraction);
        }

        if (!extraction.verified) {
          await this.rejectMismatchedVoice(extraction);
          return;
        }

        const ownerAudio16k = (extraction.extracted16k && extraction.extracted16k.length >= 1600)
          ? extraction.extracted16k
          : pcm16k;

        const pct = Math.round(extraction.similarity * 100);
        const isolatedTag = (extraction.totalWindows > 1 && extraction.keptWindows < extraction.totalWindows)
          ? (' [isolated ' + extraction.keptWindows + '/' + extraction.totalWindows + ' segments]')
          : '';
        if (this.callbacks.onStatus) {
          this.callbacks.onStatus('executing', 'Owner verified (' + pct + '%' + isolatedTag + ') — understanding...');
        }

        // 1. Primary: Local Multilingual Whisper-base Web Worker on isolated owner audio
        let transcript = '';
        if (this.whisperReady && ownerAudio16k) {
          const wRes = await this.transcribeWithWhisper(ownerAudio16k, 7500);
          transcript = (wRes && wRes.text) ? wRes.text.trim() : '';
        }

        if (transcript && transcript.length >= 2) {
          await this.dispatchVerifiedTask(transcript, extraction.similarity);
          return;
        }

        // 2. Fallback: Offline Windows System.Speech STT on clean owner WAV
        const cleanWav = ownerAudio16k
          ? global.SandhyaAudioCapture.encodeWav16k(ownerAudio16k, 16000)
          : wavBuffer;
        const res = await fetch('/api/stt-task', {
          method: 'POST',
          headers: {
            'Content-Type': 'audio/wav',
            'X-Voice-Verified': 'true',
            'X-Voice-Similarity': String(extraction.similarity.toFixed(4))
          },
          body: cleanWav
        });

        const data = await res.json();
        const heard = data.Transcript || data.transcript || '';
        if (heard && this.callbacks.onStatus) {
          this.callbacks.onStatus('executing', 'Heard: "' + heard + '"');
        }
        await this.deliverTaskResponse(data);
      } catch (err) {
        await global.SandhyaVoice.speak('I could not process that audio command. Please try again.');
      } finally {
        this.busyExecuting = false;
        if (this.listening && !this.enrolling && this.callbacks.onStatus) {
          this.callbacks.onStatus('listening', 'Listening for owner voice...');
        }
      }
    }

    detectLanguage(text) {
      if (!text) return 'en';
      if (/[\u0900-\u097F]/.test(text)) return 'hi';
      if (/\b(kholo|chalao|gaana|batao|samjhao|likho|awaz|badhao|kam karo|band karo|kya hai|kaun hai|kaise|kitni|samay)\b/i.test(text)) {
        return 'hi';
      }
      return 'en';
    }

    async dispatchVerifiedTask(transcript, similarity) {
      const pct = Math.round((similarity || 0) * 100);
      const language = this.detectLanguage(transcript);
      if (this.callbacks.onExpressionText) {
        this.callbacks.onExpressionText(transcript, 'user');
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('executing', 'Heard (' + pct + '% lock): "' + transcript + '"');
      }

      const res = await fetch('/api/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          language,
          voiceVerified: true,
          similarity: similarity || 0
        })
      });

      const data = await res.json();
      await this.deliverTaskResponse(data);
    }

    async rejectMismatchedVoice(verification) {
      const pct = Math.round((verification.similarity || 0) * 100);
      const thr = Math.round((verification.threshold || 0.56) * 100);
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('rejected', 'Voice lock blocked (' + pct + '% < ' + thr + '%).');
      }
      if (Date.now() - this.lastMismatchSpokenAt > 2500) {
        this.lastMismatchSpokenAt = Date.now();
        await global.SandhyaVoice.speak(
          'Voice texture mismatch. I am locked exclusively to my owner\'s voice and will not execute this task.'
        );
      }
    }

    async deliverTaskResponse(data) {
      const reply = data.spokenResponse || data.SpokenResponse || 'Done.';
      if (this.callbacks.onExpressionText) {
        this.callbacks.onExpressionText(reply, 'assistant');
      }
      if (this.callbacks.onTaskResult) {
        this.callbacks.onTaskResult(data);
      }
      if (this.callbacks.onStatus) {
        this.callbacks.onStatus('speaking', 'Sandhya: ' + reply);
      }
      await global.SandhyaVoice.speak(reply);
    }
  }

  global.SandhyaSpeechAgent = new SandhyaSpeechAgent();
})(window);
