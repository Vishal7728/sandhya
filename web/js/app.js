(function () {
  'use strict';

  const getAvatar3D = () => window.Sandhya3D || null;
  const specCanvas = document.getElementById('spectrumCanvas');
  const specCtx = specCanvas.getContext('2d');

  const orbStateText = document.getElementById('orbStateText');
  const voiceStatusBanner = document.getElementById('voiceStatusBanner');
  const voiceLockPill = document.getElementById('voiceLockPill');
  const voiceLockLabel = document.getElementById('voiceLockLabel');
  const modelBadge = document.getElementById('modelBadge');
  const similarityPct = document.getElementById('similarityPct');
  const similarityBar = document.getElementById('similarityBar');
  const pitchStat = document.getElementById('pitchStat');
  const thresholdStat = document.getElementById('thresholdStat');
  const appsCountStat = document.getElementById('appsCountStat');
  const windowsCountStat = document.getElementById('windowsCountStat');
  const serverDot = document.getElementById('serverDot');
  const ttsLabel = document.getElementById('ttsLabel');
  const asrLabel = document.getElementById('asrLabel');

  const enrollCard = document.getElementById('enrollCard');
  const enrollStepLabel = document.getElementById('enrollStepLabel');
  const enrollPhrase = document.getElementById('enrollPhrase');
  const btnCaptureSample = document.getElementById('btnCaptureSample');

  const btnToggleListen = document.getElementById('btnToggleListen');
  const listenBtnLabel = document.getElementById('listenBtnLabel');
  const btnSpeakOnce = document.getElementById('btnSpeakOnce');
  const btnSandhyaExplain = document.getElementById('btnSandhyaExplain');
  const btnStopSpeaking = document.getElementById('btnStopSpeaking');
  const btnRecalibrate = document.getElementById('btnRecalibrate');
  const orbTrigger = document.getElementById('orbTrigger');

  // Settings drawer controls
  const btnSettings = document.getElementById('btnSettings');
  const btnCloseDrawer = document.getElementById('btnCloseDrawer');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const settingsDrawer = document.getElementById('settingsDrawer');
  const voiceSelect = document.getElementById('voiceSelect');
  const strictnessRange = document.getElementById('strictnessRange');
  const strictnessVal = document.getElementById('strictnessVal');
  const llmProviderSelect = document.getElementById('llmProviderSelect');
  const ollamaField = document.getElementById('ollamaField');
  const ollamaModelInput = document.getElementById('ollamaModelInput');
  const apiKeyField = document.getElementById('apiKeyField');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const autoStartToggle = document.getElementById('autoStartToggle');
  const btnSaveSettings = document.getElementById('btnSaveSettings');
  const btnResetVoiceprint = document.getElementById('btnResetVoiceprint');

  let currentPhase = 'idle'; // idle | enrolling | scanning | listening | hearing | verifying | executing | speaking | rejected

  function setAvatarActivity(act) {
    const clean = String(act || 'idle').trim().toLowerCase();
    const av = getAvatar3D();
    if (av && typeof av.setActivity === 'function') {
      av.setActivity(clean, true);
    }
  }

  function setStatus(phase, bannerText) {
    currentPhase = phase;
    const av = getAvatar3D();
    if (av && typeof av.setPhase === 'function') {
      av.setPhase(phase);
    }
    if (bannerText) voiceStatusBanner.textContent = bannerText;
    const labels = {
      idle: 'Tap Sandhya to Wake',
      enrolling: 'Scan Voice',
      scanning: 'Scanning Voice...',
      listening: 'Listening to You',
      hearing: 'Hearing Your Voice...',
      verifying: 'Verifying Voice Lock',
      executing: 'Executing Task',
      speaking: 'Sandhya Speaking',
      rejected: 'Voice Locked',
      error: 'Check Mic'
    };
    orbStateText.textContent = labels[phase] || 'Ready';
    const isActive = window.SandhyaSpeechAgent.listening;
    btnToggleListen.classList.toggle('active', isActive);
    listenBtnLabel.textContent = isActive ? 'Pause Voice Session' : 'Start Voice Session';
  }

  function updateAgentNode(agentName, status, detail) {
    const el = document.getElementById('node' + agentName);
    const card = document.querySelector('.agent-node[data-agent="' + agentName + '"]');
    if (el && detail) el.textContent = detail;
    if (card) {
      card.classList.remove('running', 'success', 'failed');
      if (status === 'running' || status === 'retry') card.classList.add('running');
      else if (status === 'success') card.classList.add('success');
      else if (status === 'failed') card.classList.add('failed');
    }
  }

  function applyLockUi(profile) {
    if (profile && profile.enrolled) {
      voiceLockPill.classList.add('locked');
      voiceLockPill.classList.remove('rejected');
      voiceLockLabel.textContent = 'Locked to Owner Voice';
      enrollCard.classList.add('hidden');
      if (profile.pitchMedianHz) {
        pitchStat.textContent = profile.pitchMedianHz + ' Hz';
      }
      thresholdStat.textContent = Math.round((profile.strictness || 0.62) * 100) + '%';
    } else {
      voiceLockPill.classList.remove('locked');
      voiceLockLabel.textContent = 'Voice Scan Required';
      enrollCard.classList.remove('hidden');
    }
  }

  async function initSystem() {
    // 1. Load backend health, female voices, and config
    try {
      const [healthRes, voicesRes, cfgRes, autoRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/voices'),
        fetch('/api/config'),
        fetch('/api/autostart')
      ]);
      if (autoRes && autoRes.ok) {
        const a = await autoRes.json();
        autoStartToggle.checked = Boolean(a.enabled);
      }
      if (healthRes.ok) {
        const h = await healthRes.json();
        serverDot.classList.add('online');
        appsCountStat.textContent = h.appsIndexed ?? '--';
        windowsCountStat.textContent = h.openWindows ?? '--';
        if (h.isolatedDesktop) {
          voiceStatusBanner.textContent = 'Running in isolated background desktop (' + h.desktop + '). Launch Start-Sandhya.bat from Explorer for full screen control.';
        }
      }
      if (voicesRes.ok) {
        const vData = await voicesRes.json();
        const voices = vData.voices || [];
        voiceSelect.innerHTML = '';
        voices.forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.Id;
          opt.textContent = v.Label;
          voiceSelect.appendChild(opt);
        });
      }
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg.selectedVoice) {
          voiceSelect.value = cfg.selectedVoice;
          window.SandhyaVoice.selectedVoice = cfg.selectedVoice;
          const selText = voiceSelect.options[voiceSelect.selectedIndex]?.textContent || cfg.selectedVoice;
          ttsLabel.textContent = selText.split('(')[0].trim() + ' · Mature 30s';
        }
        if (cfg.lockStrictness) {
          strictnessRange.value = cfg.lockStrictness;
          strictnessVal.textContent = Math.round(cfg.lockStrictness * 100) + '%';
          thresholdStat.textContent = Math.round(cfg.lockStrictness * 100) + '%';
        }
        if (cfg.llmProvider) llmProviderSelect.value = cfg.llmProvider;
        if (cfg.ollamaModel) ollamaModelInput.value = cfg.ollamaModel;
        if (cfg.apiKeyMasked) apiKeyInput.value = cfg.apiKeyMasked;
        toggleLlmFields();
      }
    } catch (_) {}

    // 2. Initialize Dual-Engine Voiceprint Lock (ONNX + DSP)
    const lockInfo = await window.SandhyaVoiceLock.init();
    modelBadge.textContent = lockInfo.onnxReady ? 'NeXt-TDNN + DSP' : 'Acoustic DSP Lock';
    applyLockUi(lockInfo.profile);

    // 3. Connect live Agent Swarm SSE stream
    try {
      const sse = new EventSource('/api/events');
      sse.onmessage = (ev) => {
        try {
          const log = JSON.parse(ev.data);
          const agent = log.Agent || log.agent;
          const status = log.Status || log.status;
          const detail = log.Detail || log.detail || log.Action || log.action;
          if (agent) updateAgentNode(agent, status, detail);
        } catch (_) {}
      };
    } catch (_) {}

    window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
    if (asrLabel && window.SandhyaSpeechAgent.whisperStatusText) {
      asrLabel.textContent = window.SandhyaSpeechAgent.whisperStatusText;
    }

    // 4. Periodic system telemetry refresh
    setInterval(async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) {
          const h = await res.json();
          serverDot.classList.add('online');
          appsCountStat.textContent = h.appsIndexed ?? '--';
          windowsCountStat.textContent = h.openWindows ?? '--';
        }
      } catch (_) {
        serverDot.classList.remove('online');
      }
    }, 5000);

    window.SandhyaVoice.onStateChange = (speaking) => {
      if (speaking) {
        setStatus('speaking', voiceStatusBanner.textContent);
      } else if (window.SandhyaSpeechAgent.listening) {
        setStatus('listening', 'Listening for owner voice...');
      }
    };
  }

  function getAgentCallbacks() {
    return {
      onAsrReady: (name, detail) => {
        if (asrLabel) {
          asrLabel.textContent = 'ASR: ' + name;
          if (detail) asrLabel.title = detail;
        }
      },
      onStatus: setStatus,
      onEnrollmentStep: (idx, total, phrase) => {
        enrollCard.classList.remove('hidden');
        enrollStepLabel.textContent = 'Voice Texture Calibration · Sample ' + (idx + 1) + ' of ' + total;
        enrollPhrase.textContent = '"' + phrase + '"';
        btnCaptureSample.disabled = false;
        btnCaptureSample.textContent = 'Tap to Scan Voice (' + (idx + 1) + '/' + total + ')';
      },
      onEnrollmentComplete: (profile) => {
        applyLockUi(profile);
        updateAgentNode('VoiceLock', 'success', 'Locked to owner voice (' + (profile.pitchMedianHz || '--') + ' Hz)');
      },
      onVerification: (v) => {
        const pct = Math.round((v.similarity || 0) * 100);
        similarityPct.textContent = pct + '%';
        similarityBar.style.width = pct + '%';
        if (v.pitchHz) pitchStat.textContent = v.pitchHz + ' Hz';
        if (v.verified) {
          voiceLockPill.classList.add('locked');
          voiceLockPill.classList.remove('rejected');
          updateAgentNode('VoiceLock', 'success', 'Authorized (' + pct + '% match)');
        } else {
          voiceLockPill.classList.remove('locked');
          voiceLockPill.classList.add('rejected');
          updateAgentNode('VoiceLock', 'failed', 'Blocked (' + pct + '% < ' + Math.round(v.threshold * 100) + '%)');
        }
      },
      onTaskResult: (data) => {
        const anim = data.AnimationAction || data.animationAction;
        if (anim) setAvatarActivity(anim);
        const steps = data.Steps || data.steps || [];
        steps.forEach((s) => {
          updateAgentNode(s.Agent || s.agent, s.Status || s.status, s.Detail || s.detail);
        });
      }
    };
  }

  async function toggleSession() {
    if (window.SandhyaSpeechAgent.listening) {
      window.SandhyaSpeechAgent.stopSession();
      window.SandhyaVoice.stop();
    } else {
      await window.SandhyaSpeechAgent.startSession(getAgentCallbacks());
    }
  }

  orbTrigger.addEventListener('click', () => {
    const av = getAvatar3D();
    if (av && typeof av.triggerBlinkNow === 'function') av.triggerBlinkNow();
    toggleSession();
  });
  window.addEventListener('pointermove', (ev) => {
    const nx = (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    const av = getAvatar3D();
    if (av && typeof av.setPointerNormalized === 'function') {
      av.setPointerNormalized(nx, ny);
    }
  });
  btnToggleListen.addEventListener('click', toggleSession);
  btnSpeakOnce.addEventListener('click', async () => {
    await window.SandhyaSpeechAgent.captureSingleCommand(getAgentCallbacks());
  });

  btnCaptureSample.addEventListener('click', async () => {
    btnCaptureSample.disabled = true;
    await window.SandhyaSpeechAgent.captureNextEnrollmentSample((pct) => {
      btnCaptureSample.textContent = 'Scanning Voice Texture... ' + Math.round(pct * 100) + '%';
    });
  });

  btnRecalibrate.addEventListener('click', async () => {
    await window.SandhyaAudioCapture.init();
    window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
    await window.SandhyaSpeechAgent.beginEnrollment();
  });

  btnSandhyaExplain.addEventListener('click', async () => {
    await window.SandhyaVoice.speak(
      'I am Sandhya, your voice-locked desktop assistant. Because I scan and lock onto your unique voice texture, nobody else can assign tasks to your laptop. Just speak naturally to open any application, write and save documents, search the web or YouTube, manage windows, check your system health, or organize your files. I will figure out the paths automatically and explain everything to you by voice.'
    );
  });

  btnStopSpeaking.addEventListener('click', () => {
    window.SandhyaVoice.stop();
  });

  function openDrawer() {
    drawerBackdrop.classList.remove('hidden');
    settingsDrawer.classList.remove('hidden');
  }
  function closeDrawer() {
    drawerBackdrop.classList.add('hidden');
    settingsDrawer.classList.add('hidden');
  }
  function toggleLlmFields() {
    const val = llmProviderSelect.value;
    ollamaField.classList.toggle('hidden', val !== 'ollama' && val !== 'auto');
    apiKeyField.classList.toggle('hidden', val !== 'gemini' && val !== 'openai');
  }

  btnSettings.addEventListener('click', openDrawer);
  btnCloseDrawer.addEventListener('click', closeDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);
  llmProviderSelect.addEventListener('change', toggleLlmFields);
  strictnessRange.addEventListener('input', () => {
    strictnessVal.textContent = Math.round(Number(strictnessRange.value) * 100) + '%';
  });

  btnSaveSettings.addEventListener('click', async () => {
    const strictness = Number(strictnessRange.value);
    const voice = voiceSelect.value;
    window.SandhyaVoice.selectedVoice = voice;
    window.SandhyaVoiceLock.setStrictness(strictness);
    thresholdStat.textContent = Math.round(strictness * 100) + '%';
    const selText = voiceSelect.options[voiceSelect.selectedIndex]?.textContent || voice;
    ttsLabel.textContent = selText.split('(')[0].trim() + ' · Mature 30s';

    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selectedVoice: voice,
        lockStrictness: strictness,
        llmProvider: llmProviderSelect.value,
        ollamaModel: ollamaModelInput.value.trim(),
        apiKey: apiKeyInput.value.trim()
      })
    });
    await fetch('/api/autostart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: Boolean(autoStartToggle.checked) })
    });
    closeDrawer();
    await window.SandhyaVoice.speak('Your voice and agent preferences have been updated.');
  });

  btnResetVoiceprint.addEventListener('click', async () => {
    await window.SandhyaVoiceLock.clearProfile();
    applyLockUi(window.SandhyaVoiceLock.profile);
    closeDrawer();
    window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
    await window.SandhyaAudioCapture.init();
    await window.SandhyaSpeechAgent.beginEnrollment();
  });

  // 60 FPS Voice Texture Spectrum (Sandhya 3D renders independently in sandhya3d.js)
  let phaseTime = 0;
  function renderLoop() {
    phaseTime += 0.025;

    // Spectrum bar visualizer
    const spec = window.SandhyaAudioCapture.getSpectrumBytes();
    specCtx.clearRect(0, 0, specCanvas.width, specCanvas.height);
    const bars = 32;
    const barW = specCanvas.width / bars;
    const ttsOut = window.SandhyaVoice.getOutputLevel ? window.SandhyaVoice.getOutputLevel() : 0;
    for (let i = 0; i < bars; i++) {
      const val = spec
        ? spec[i * 2] / 255
        : (ttsOut > 0.02
          ? Math.min(1, ttsOut * (0.65 + 0.55 * Math.abs(Math.sin(phaseTime * 4 + i * 0.45))))
          : (0.12 + 0.08 * Math.sin(phaseTime * 2 + i * 0.4)));
      const bh = Math.max(4, val * (specCanvas.height - 12));
      specCtx.fillStyle = currentPhase === 'rejected' ? '#ef4444' : '#f59e0b';
      specCtx.fillRect(i * barW + 2, specCanvas.height - bh - 4, barW - 4, bh);
    }

    requestAnimationFrame(renderLoop);
  }

  initSystem();
  requestAnimationFrame(renderLoop);
})();
