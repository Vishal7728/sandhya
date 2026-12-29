import { SandhayaAvatar } from './sandhaya-avatar.js';
import { SandhayaSelfLearner } from './self-learning.js';
import { ConversationEngine } from './conversation-engine.js';
import { matchSituationExpression } from './situation-expressions.js';

const AI_SETTINGS_KEY = 'sandhya_unified_ai_settings_v1';

const EMOTION_RGB = {
  calm: [107, 204, 255],
  warm: [255, 190, 107],
  happy: [255, 157, 122],
  playful: [255, 116, 198],
  curious: [70, 240, 255],
  thoughtful: [143, 136, 255],
  focused: [94, 180, 255],
  empathetic: [215, 144, 255],
  concerned: [255, 135, 100],
  surprised: [166, 251, 255],
};

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

// DOM References
const dotCanvas = document.getElementById('sandhaya-canvas');
const stage3dEl = document.getElementById('sandhya3dStage');
const specCanvas = document.getElementById('spectrumCanvas');
const specCtx = specCanvas.getContext('2d');

const serverDot = document.getElementById('serverDot');
const presenceState = document.getElementById('presenceState');
const voiceLockPill = document.getElementById('voiceLockPill');
const voiceLockLabel = document.getElementById('voiceLockLabel');
const expressionLabel = document.getElementById('expressionLabel');
const asrLabel = document.getElementById('asrLabel');
const ttsLabel = document.getElementById('ttsLabel');
const modelBadge = document.getElementById('modelBadge');
const hudModeBadge = document.getElementById('hudModeBadge');

const similarityPct = document.getElementById('similarityPct');
const similarityBar = document.getElementById('similarityBar');
const pitchStat = document.getElementById('pitchStat');
const thresholdStat = document.getElementById('thresholdStat');
const appsCountStat = document.getElementById('appsCountStat');
const windowsCountStat = document.getElementById('windowsCountStat');

const hudPresenceKv = document.getElementById('hudPresenceKv');
const hudLearnedKv = document.getElementById('hudLearnedKv');
const hudRewardKv = document.getElementById('hudRewardKv');
const hudBlinkKv = document.getElementById('hudBlinkKv');
const hudMouthKv = document.getElementById('hudMouthKv');
const hudRenderKv = document.getElementById('hudRenderKv');
const visemeBars = document.getElementById('visemeBars');

const btnViewMode = document.getElementById('btnViewMode');
const btnMesh = document.getElementById('btnMesh');
const btnLearning = document.getElementById('btnLearning');
const btnTranscript = document.getElementById('btnTranscript');
const btnRecalibrate = document.getElementById('btnRecalibrate');
const btnSettings = document.getElementById('btnSettings');

const orbTrigger = document.getElementById('orbTrigger');
const subtitleBox = document.getElementById('subtitleBox');
const subtitleText = document.getElementById('subtitleText');
const subtitleInterim = document.getElementById('subtitleInterim');
const feedbackRow = document.getElementById('feedbackRow');
const btnFbUp = document.getElementById('btnFbUp');
const btnFbDown = document.getElementById('btnFbDown');
const voiceStatusBanner = document.getElementById('voiceStatusBanner');

const enrollCard = document.getElementById('enrollCard');
const enrollStepLabel = document.getElementById('enrollStepLabel');
const enrollPhrase = document.getElementById('enrollPhrase');
const btnCaptureSample = document.getElementById('btnCaptureSample');

const chatForm = document.getElementById('chatForm');
const textInput = document.getElementById('textInput');
const btnToggleListen = document.getElementById('btnToggleListen');
const listenBtnLabel = document.getElementById('listenBtnLabel');
const btnRouteMode = document.getElementById('btnRouteMode');
const btnVoiceOut = document.getElementById('btnVoiceOut');
const btnStopSpeaking = document.getElementById('btnStopSpeaking');

// Drawers
const drawerBackdrop = document.getElementById('drawerBackdrop');
const learningDrawer = document.getElementById('learningDrawer');
const btnCloseLearning = document.getElementById('btnCloseLearning');
const mlRetrainBadge = document.getElementById('mlRetrainBadge');
const mlStepsGrid = document.getElementById('mlStepsGrid');
const policyList = document.getElementById('policyList');
const teachFactInput = document.getElementById('teachFactInput');
const btnTeachFact = document.getElementById('btnTeachFact');
const learnedCountLabel = document.getElementById('learnedCountLabel');
const factList = document.getElementById('factList');
const btnRetrainNow = document.getElementById('btnRetrainNow');
const btnResetMemory = document.getElementById('btnResetMemory');

const transcriptDrawer = document.getElementById('transcriptDrawer');
const btnCloseTranscript = document.getElementById('btnCloseTranscript');
const transcriptList = document.getElementById('transcriptList');

const settingsDrawer = document.getElementById('settingsDrawer');
const btnCloseDrawer = document.getElementById('btnCloseDrawer');
const cfgMode = document.getElementById('cfgMode');
const groupGemini = document.getElementById('groupGemini');
const cfgGeminiKey = document.getElementById('cfgGeminiKey');
const groupOpenai = document.getElementById('groupOpenai');
const cfgOpenaiKey = document.getElementById('cfgOpenaiKey');
const cfgOpenaiModel = document.getElementById('cfgOpenaiModel');
const groupGroq = document.getElementById('groupGroq');
const cfgGroqKey = document.getElementById('cfgGroqKey');
const cfgGroqModel = document.getElementById('cfgGroqModel');
const groupCustom = document.getElementById('groupCustom');
const cfgCustomUrl = document.getElementById('cfgCustomUrl');
const cfgCustomFormat = document.getElementById('cfgCustomFormat');
const cfgCustomKey = document.getElementById('cfgCustomKey');
const cfgExpressiveness = document.getElementById('cfgExpressiveness');
const valExp = document.getElementById('valExp');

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

// ---------------------------------------------------------------------------
// 1. Initialize Calibrated RGB Light-Dot Face (Default) + Lazy 3D Saree Mode
// ---------------------------------------------------------------------------
const avatar = new SandhayaAvatar(dotCanvas, {
  imageSrc: '/assets/sandhaya-face.jpg',
});
window.SandhyaAvatarInstance = avatar;

let avatar3D = null;
let viewMode = 'rgb'; // 'rgb' | 'blue' | '3d'
let hudMeshEnabled = true;
let routeMode = 'auto'; // 'auto' | 'chat' | 'task'
let voiceOutputEnabled = true;
let currentPhase = 'idle';
let lastTurnId = null;
let pendingTurn = false;

async function ensure3DLoaded() {
  if (avatar3D) return avatar3D;
  const mod = await import('/js/sandhya3d.js');
  avatar3D = new mod.Sandhya3DEngine(stage3dEl);
  window.Sandhya3D = avatar3D;
  return avatar3D;
}

async function applyViewMode(next) {
  viewMode = next;
  if (next === 'rgb') {
    dotCanvas.classList.remove('hidden');
    stage3dEl.classList.add('hidden');
    avatar.setFaceprintMode(true);
    btnViewMode.querySelector('span').textContent = 'RGB Dots';
    btnViewMode.classList.add('active');
    hudRenderKv.textContent = 'RGB DOTS';
  } else if (next === 'blue') {
    dotCanvas.classList.remove('hidden');
    stage3dEl.classList.add('hidden');
    avatar.setFaceprintMode(false);
    btnViewMode.querySelector('span').textContent = 'Blue Dots';
    btnViewMode.classList.add('active');
    hudRenderKv.textContent = 'BLUE DOTS';
  } else {
    dotCanvas.classList.add('hidden');
    stage3dEl.classList.remove('hidden');
    btnViewMode.querySelector('span').textContent = '3D Saree';
    btnViewMode.classList.add('active');
    hudRenderKv.textContent = '3D SAREE';
    const av3 = await ensure3DLoaded();
    av3.setSituation(avatar.situationId || 'calm_neutral', 0.88);
  }
}

function setLiveSituation(idOrMood, intensity = 0.86) {
  avatar.setSituation(idOrMood, intensity);
  if (avatar3D && typeof avatar3D.setSituation === 'function') {
    avatar3D.setSituation(idOrMood, intensity);
  }
}

function reactToLiveText(userText = '', replyText = '', fallbackMood = 'calm', intensity = 0.88) {
  const sit = matchSituationExpression(userText, replyText, fallbackMood);
  setLiveSituation(sit.id, intensity);
  return sit;
}

function syncLedCssFromEmotion(emotion) {
  const rgb = EMOTION_RGB[emotion] || EMOTION_RGB.calm;
  const root = document.documentElement;
  root.style.setProperty('--led-mood-rgb', `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`);
  root.style.setProperty('--led-mood-hex', rgbToHex(rgb));
}

// ---------------------------------------------------------------------------
// 2. Initialize 6-Step Self-Learning Engine & Fluent AI Conversation Engine
// ---------------------------------------------------------------------------
const learner = new SandhayaSelfLearner((phase) => {
  renderLearningMetrics(phase);
});

const brain = new ConversationEngine({
  onAssistantText: (text, mood, isPartial, turnId) => {
    const sit = reactToLiveText('', text, mood || 'calm', 0.84);
    showSubtitle(text, '', turnId || null);
    if (!isPartial) {
      appendMessage('sandhaya', text);
      renderLearningMetrics();
    }
    if (expressionLabel && sit) {
      expressionLabel.textContent = `${sit.label} · ${sit.baseMood.toUpperCase()}`;
    }
  },
}, learner);

function renderLearningMetrics(activePhase = learner.currentPhase) {
  const m = learner.getMetrics();
  const totalLearned = (m.factsCount || 0) + (m.rulesCount || 0);
  if (hudLearnedKv) hudLearnedKv.textContent = `${totalLearned} FACTS`;
  if (hudRewardKv) hudRewardKv.textContent = (m.avgReward ?? 0.75).toFixed(2);
  if (mlRetrainBadge) mlRetrainBadge.textContent = `Retrains: ${m.retrainCount || 0}`;
  if (learnedCountLabel) learnedCountLabel.textContent = String(totalLearned);

  if (mlStepsGrid) {
    mlStepsGrid.querySelectorAll('.ml-step').forEach((node) => {
      node.classList.toggle('active', node.dataset.phase === activePhase);
    });
  }
  if (policyList && m.stylePolicy) {
    policyList.innerHTML = '';
    for (const [style, entry] of Object.entries(m.stylePolicy)) {
      const row = document.createElement('div');
      row.className = 'policy-row';
      const pct = Math.max(5, Math.min(100, Math.round((entry.q || 0.5) * 100)));
      row.innerHTML = `<span>${style}</span><div class="policy-bar"><span style="width:${pct}%"></span></div><span>${(entry.q || 0.5).toFixed(2)}</span>`;
      policyList.appendChild(row);
    }
  }
  if (factList) {
    factList.innerHTML = '';
    for (const f of m.facts || []) {
      const item = document.createElement('div');
      item.className = 'fact-item';
      const span = document.createElement('span');
      span.textContent = f.text;
      const del = document.createElement('button');
      del.className = 'fact-del';
      del.type = 'button';
      del.textContent = '×';
      del.onclick = () => {
        learner.removeFact(f.id);
        renderLearningMetrics();
      };
      item.append(span, del);
      factList.appendChild(item);
    }
  }
}

function appendMessage(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.textContent = text;
  transcriptList.appendChild(div);
  transcriptList.scrollTop = transcriptList.scrollHeight;
  return div;
}

function showSubtitle(text, interim = '', turnId = null) {
  const hasAny = Boolean((text && text.trim()) || (interim && interim.trim()));
  subtitleBox.classList.toggle('hidden', !hasAny);
  subtitleText.textContent = text || '';
  subtitleInterim.textContent = interim ? `Listening: "${interim}"` : '';
  if (turnId) {
    lastTurnId = turnId;
    btnFbUp.classList.remove('voted-up');
    btnFbDown.classList.remove('voted-down');
    feedbackRow.classList.remove('hidden');
  } else if (!text) {
    feedbackRow.classList.add('hidden');
  }
}

function setStatus(phase, bannerText) {
  currentPhase = phase;
  const stateMap = {
    idle: 'idle',
    enrolling: 'listening',
    scanning: 'listening',
    listening: 'listening',
    hearing: 'listening',
    verifying: 'thinking',
    executing: 'thinking',
    speaking: 'speaking',
    rejected: 'idle',
    error: 'idle',
  };
  avatar.setState(stateMap[phase] || 'idle');
  if (avatar3D && typeof avatar3D.setPhase === 'function') avatar3D.setPhase(phase);

  if (phase === 'listening') setLiveSituation('attentive_waiting', 0.72);
  else if (phase === 'hearing') setLiveSituation('raised_brow_question', 0.78);
  else if (phase === 'verifying') setLiveSituation('deep_concentration', 0.82);
  else if (phase === 'rejected') setLiveSituation('serious_bad_news', 0.90);

  if (bannerText) voiceStatusBanner.textContent = bannerText;
  const labelMap = {
    idle: 'READY',
    enrolling: 'ENROLL',
    scanning: 'SCAN',
    listening: 'LISTENING',
    hearing: 'HEARING',
    verifying: 'VERIFY',
    executing: 'THINKING',
    speaking: 'SPEAKING',
    rejected: 'LOCKED',
    error: 'ERROR',
  };
  const label = labelMap[phase] || 'READY';
  hudPresenceKv.textContent = label;
  presenceState.textContent = `Unified Core • ${label[0] + label.slice(1).toLowerCase()}`;
  serverDot.classList.remove('speaking', 'listening', 'thinking');
  if (phase === 'speaking') serverDot.classList.add('speaking');
  else if (phase === 'listening' || phase === 'hearing') serverDot.classList.add('listening');
  else if (phase === 'verifying' || phase === 'executing') serverDot.classList.add('thinking');

  const isActive = window.SandhyaSpeechAgent.listening;
  btnToggleListen.classList.toggle('listening', isActive);
  listenBtnLabel.textContent = isActive ? 'Mic Live' : 'Mic Off';
}

function updateAgentNode(agentName, status, detail) {
  const el = document.getElementById('node' + agentName);
  const card = document.querySelector(`.agent-node[data-agent="${agentName}"]`);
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
    if (profile.pitchMedianHz) pitchStat.textContent = `${profile.pitchMedianHz} Hz`;
    thresholdStat.textContent = `${Math.round((profile.strictness || 0.56) * 100)}%`;
  } else {
    voiceLockPill.classList.remove('locked');
    voiceLockLabel.textContent = 'Voice Scan Required';
  }
}

function isPcActionCommand(text) {
  return /\b(open|launch|start|close|minimize|maximize|screenshot|volume|mute|unmute|brightness|lock screen|shutdown|restart|sleep pc|play on youtube|search google|create file|notepad|calculator|chrome|edge|explorer|settings|kholo|band karo|chalao|awaz|badhao|kam karo)\b/i.test(text);
}

async function handleUnifiedPrompt(rawText) {
  const clean = (rawText || '').trim();
  if (!clean || pendingTurn) return;
  pendingTurn = true;
  appendMessage('user', clean);
  reactToLiveText(clean, '', 'calm', 0.90);
  setStatus('executing', `Processing: "${clean}"`);

  try {
    const usePcTask = routeMode === 'task' || (routeMode === 'auto' && isPcActionCommand(clean));
    if (usePcTask) {
      const res = await fetch('/api/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: clean, language: 'en', voiceVerified: true, similarity: 1.0 }),
      });
      const data = await res.json();
      const reply = data.spokenResponse || data.SpokenResponse || 'Done.';
      if (data.AnimationAction && avatar3D) avatar3D.setActivity(data.AnimationAction, true);
      (data.Steps || data.steps || []).forEach((s) => {
        updateAgentNode(s.Agent || s.agent, s.Status || s.status, s.Detail || s.detail);
      });
      reactToLiveText(clean, reply, 'calm', 0.86);
      appendMessage('sandhaya', reply);
      showSubtitle(reply);
      if (voiceOutputEnabled) await window.SandhyaVoice.speak(reply);
      else setStatus('idle', reply);
    } else {
      const res = await brain.sendTextTurn(clean);
      if (res && res.text) {
        reactToLiveText(clean, res.text, res.mood || 'calm', 0.86);
        appendMessage('sandhaya', res.text);
        showSubtitle(res.text, '', res.turnId || null);
        renderLearningMetrics();
        if (voiceOutputEnabled) {
          setStatus('speaking', 'Sandhya speaking...');
          await window.SandhyaVoice.speak(res.text);
        }
        setStatus('idle', 'Ready for your next question or command.');
      }
    }
  } catch (err) {
    setStatus('error', err?.message || 'Could not process request.');
  } finally {
    pendingTurn = false;
  }
}

// ---------------------------------------------------------------------------
// 3. Settings Persistence & Drawers
// ---------------------------------------------------------------------------
function toggleAiConfigGroups() {
  const m = cfgMode.value;
  groupGemini.classList.toggle('hidden', m !== 'gemini-rest');
  groupOpenai.classList.toggle('hidden', m !== 'openai');
  groupGroq.classList.toggle('hidden', m !== 'groq');
  groupCustom.classList.toggle('hidden', m !== 'custom');
  hudModeBadge.textContent = m.toUpperCase();
}

function toggleBackendLlmFields() {
  const val = llmProviderSelect.value;
  ollamaField.classList.toggle('hidden', val !== 'ollama' && val !== 'auto');
  apiKeyField.classList.toggle('hidden', val !== 'gemini' && val !== 'openai');
}

function loadAiSettings() {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch { return {}; }
}

function applyAiSettings(s) {
  cfgMode.value = s.mode || 'fluent-auto';
  if (s.geminiKey) cfgGeminiKey.value = s.geminiKey;
  if (s.openaiKey) cfgOpenaiKey.value = s.openaiKey;
  if (s.openaiModel) cfgOpenaiModel.value = s.openaiModel;
  if (s.groqKey) cfgGroqKey.value = s.groqKey;
  if (s.groqModel) cfgGroqModel.value = s.groqModel;
  if (s.customUrl) cfgCustomUrl.value = s.customUrl;
  if (s.customFormat) cfgCustomFormat.value = s.customFormat;
  if (s.customKey) cfgCustomKey.value = s.customKey;
  if (s.expressiveness) {
    cfgExpressiveness.value = s.expressiveness;
    valExp.textContent = Number(s.expressiveness).toFixed(1);
    avatar.setExpressiveness(Number(s.expressiveness));
  }
  brain.configure({
    mode: cfgMode.value,
    geminiKey: cfgGeminiKey.value.trim(),
    openaiKey: cfgOpenaiKey.value.trim(),
    openaiModel: cfgOpenaiModel.value.trim(),
    groqKey: cfgGroqKey.value.trim(),
    groqModel: cfgGroqModel.value.trim(),
    customUrl: cfgCustomUrl.value.trim(),
    customFormat: cfgCustomFormat.value,
    customKey: cfgCustomKey.value.trim(),
  });
  toggleAiConfigGroups();
}

function saveAiSettings() {
  const s = {
    mode: cfgMode.value,
    geminiKey: cfgGeminiKey.value.trim(),
    openaiKey: cfgOpenaiKey.value.trim(),
    openaiModel: cfgOpenaiModel.value.trim(),
    groqKey: cfgGroqKey.value.trim(),
    groqModel: cfgGroqModel.value.trim(),
    customUrl: cfgCustomUrl.value.trim(),
    customFormat: cfgCustomFormat.value,
    customKey: cfgCustomKey.value.trim(),
    expressiveness: Number(cfgExpressiveness.value),
  };
  try { localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(s)); } catch {}
  applyAiSettings(s);
}

function closeAllDrawers() {
  drawerBackdrop.classList.add('hidden');
  learningDrawer.classList.add('hidden');
  transcriptDrawer.classList.add('hidden');
  settingsDrawer.classList.add('hidden');
}

function openDrawer(drawerEl) {
  closeAllDrawers();
  drawerBackdrop.classList.remove('hidden');
  drawerEl.classList.remove('hidden');
}

// ---------------------------------------------------------------------------
// 4. VoiceLock + Agent Swarm Callbacks
// ---------------------------------------------------------------------------
function getAgentCallbacks() {
  return {
    onAsrReady: (name, detail) => {
      if (asrLabel) {
        asrLabel.textContent = `ASR: ${name}`;
        if (detail) asrLabel.title = detail;
      }
    },
    onStatus: setStatus,
    onEnrollmentStep: (idx, total, phrase) => {
      enrollCard.classList.remove('hidden');
      enrollStepLabel.textContent = `Voice Texture Calibration · Sample ${idx + 1} of ${total}`;
      enrollPhrase.textContent = `"${phrase}"`;
      btnCaptureSample.disabled = false;
      btnCaptureSample.textContent = `Tap to Scan Voice (${idx + 1}/${total})`;
    },
    onEnrollmentComplete: (profile) => {
      applyLockUi(profile);
      updateAgentNode('VoiceLock', 'success', `Locked (${profile.pitchMedianHz || '--'} Hz)`);
    },
    onVerification: (v) => {
      const pct = Math.round((v.similarity || 0) * 100);
      similarityPct.textContent = `${pct}%`;
      similarityBar.style.width = `${pct}%`;
      if (v.pitchHz) pitchStat.textContent = `${v.pitchHz} Hz`;
      if (v.verified) {
        voiceLockPill.classList.add('locked');
        voiceLockPill.classList.remove('rejected');
        updateAgentNode('VoiceLock', 'success', `Authorized (${pct}% match)`);
      } else {
        voiceLockPill.classList.remove('locked');
        voiceLockPill.classList.add('rejected');
        updateAgentNode('VoiceLock', 'failed', `Blocked (${pct}%)`);
      }
    },
    onExpressionText: (text, role) => {
      if (text && text.trim()) {
        if (role === 'assistant') reactToLiveText('', text, avatar.emotion, 0.86);
        else reactToLiveText(text, '', 'calm', 0.90);
      }
    },
    onTaskResult: (data) => {
      const anim = data.AnimationAction || data.animationAction;
      if (anim && avatar3D) avatar3D.setActivity(anim, true);
      (data.Steps || data.steps || []).forEach((s) => {
        updateAgentNode(s.Agent || s.agent, s.Status || s.status, s.Detail || s.detail);
      });
    },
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

// ---------------------------------------------------------------------------
// 5. Event Bindings
// ---------------------------------------------------------------------------
btnViewMode.addEventListener('click', () => {
  const order = ['rgb', 'blue', '3d'];
  const next = order[(order.indexOf(viewMode) + 1) % order.length];
  applyViewMode(next);
});

btnMesh.addEventListener('click', () => {
  hudMeshEnabled = !hudMeshEnabled;
  avatar.setHudMesh(hudMeshEnabled);
  btnMesh.classList.toggle('active', hudMeshEnabled);
});

btnLearning.addEventListener('click', () => { renderLearningMetrics(); openDrawer(learningDrawer); });
btnCloseLearning.addEventListener('click', closeAllDrawers);
btnTranscript.addEventListener('click', () => openDrawer(transcriptDrawer));
btnCloseTranscript.addEventListener('click', closeAllDrawers);
btnSettings.addEventListener('click', () => openDrawer(settingsDrawer));
btnCloseDrawer.addEventListener('click', closeAllDrawers);
drawerBackdrop.addEventListener('click', closeAllDrawers);

btnTeachFact.addEventListener('click', () => {
  const val = teachFactInput.value.trim();
  if (!val) return;
  learner.addFact(val, 'user');
  teachFactInput.value = '';
  renderLearningMetrics();
});
btnRetrainNow.addEventListener('click', () => { learner.retrainNow(); renderLearningMetrics(); });
btnResetMemory.addEventListener('click', () => { learner.resetMemory(); renderLearningMetrics(); });

btnFbUp.addEventListener('click', () => {
  if (!lastTurnId) return;
  learner.applyFeedback(lastTurnId, 1.0, 'thumbs_up');
  btnFbUp.classList.add('voted-up');
  btnFbDown.classList.remove('voted-down');
  setLiveSituation('proud_achievement', 0.85);
  renderLearningMetrics();
});
btnFbDown.addEventListener('click', () => {
  if (!lastTurnId) return;
  learner.applyFeedback(lastTurnId, -0.5, 'thumbs_down');
  btnFbDown.classList.add('voted-down');
  btnFbUp.classList.remove('voted-up');
  setLiveSituation('confused_clarify', 0.80);
  renderLearningMetrics();
});

orbTrigger.addEventListener('click', () => {
  if (avatar3D) avatar3D.triggerBlinkNow();
  toggleSession();
});
btnToggleListen.addEventListener('click', toggleSession);

btnCaptureSample.addEventListener('click', async () => {
  btnCaptureSample.disabled = true;
  await window.SandhyaSpeechAgent.captureNextEnrollmentSample((pct) => {
    btnCaptureSample.textContent = `Scanning Voice... ${Math.round(pct * 100)}%`;
  });
});

btnRecalibrate.addEventListener('click', async () => {
  await window.SandhyaAudioCapture.init();
  window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
  await window.SandhyaSpeechAgent.beginEnrollment();
});

btnRouteMode.addEventListener('click', () => {
  const order = ['auto', 'chat', 'task'];
  routeMode = order[(order.indexOf(routeMode) + 1) % order.length];
  const labels = { auto: 'Auto', chat: 'AI Chat', task: 'PC Task' };
  btnRouteMode.querySelector('span').textContent = labels[routeMode];
});

btnVoiceOut.addEventListener('click', () => {
  voiceOutputEnabled = !voiceOutputEnabled;
  btnVoiceOut.classList.toggle('active', voiceOutputEnabled);
  btnVoiceOut.querySelector('span').textContent = voiceOutputEnabled ? 'Voice On' : 'Voice Off';
  if (!voiceOutputEnabled) window.SandhyaVoice.stop();
});

btnStopSpeaking.addEventListener('click', () => window.SandhyaVoice.stop());

// Live typing reactions (100 situational expressions in real time!)
let typingTimer = null;
textInput.addEventListener('focus', () => {
  if (!pendingTurn && !textInput.value.trim()) {
    setLiveSituation('raised_brow_question', 0.72);
  }
});
textInput.addEventListener('input', () => {
  clearTimeout(typingTimer);
  const val = textInput.value.trim();
  if (!val) return;
  typingTimer = setTimeout(() => {
    reactToLiveText(val, '', 'calm', 0.90);
  }, 110);
});

chatForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const text = textInput.value;
  if (!text.trim()) return;
  textInput.value = '';
  await handleUnifiedPrompt(text);
});

window.addEventListener('pointermove', (ev) => {
  const nx = (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ny = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  if (avatar3D && typeof avatar3D.setPointerNormalized === 'function') {
    avatar3D.setPointerNormalized(nx, ny);
  }
});

cfgMode.addEventListener('change', toggleAiConfigGroups);
cfgExpressiveness.addEventListener('input', () => {
  valExp.textContent = Number(cfgExpressiveness.value).toFixed(1);
  avatar.setExpressiveness(Number(cfgExpressiveness.value));
});
llmProviderSelect.addEventListener('change', toggleBackendLlmFields);
strictnessRange.addEventListener('input', () => {
  strictnessVal.textContent = `${Math.round(Number(strictnessRange.value) * 100)}%`;
});

btnSaveSettings.addEventListener('click', async () => {
  saveAiSettings();
  const strictness = Number(strictnessRange.value);
  const voice = voiceSelect.value;
  window.SandhyaVoice.selectedVoice = voice;
  window.SandhyaVoiceLock.setStrictness(strictness);
  thresholdStat.textContent = `${Math.round(strictness * 100)}%`;
  const selText = voiceSelect.options[voiceSelect.selectedIndex]?.textContent || voice;
  ttsLabel.textContent = selText.split('(')[0].trim();

  try {
    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selectedVoice: voice,
        lockStrictness: strictness,
        llmProvider: llmProviderSelect.value,
        ollamaModel: ollamaModelInput.value.trim(),
        apiKey: apiKeyInput.value.trim(),
      }),
    });
    await fetch('/api/autostart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: Boolean(autoStartToggle.checked) }),
    });
  } catch {}
  closeAllDrawers();
});

btnResetVoiceprint.addEventListener('click', async () => {
  await window.SandhyaVoiceLock.clearProfile();
  applyLockUi(window.SandhyaVoiceLock.profile);
  closeAllDrawers();
  window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
  await window.SandhyaAudioCapture.init();
  await window.SandhyaSpeechAgent.beginEnrollment();
});

// ---------------------------------------------------------------------------
// 6. Boot System & 60 FPS Telemetry + Edge TTS Lip-Sync Bridge
// ---------------------------------------------------------------------------
async function initSystem() {
  applyAiSettings(loadAiSettings());
  renderLearningMetrics();

  try {
    const [healthRes, voicesRes, cfgRes, autoRes] = await Promise.all([
      fetch('/api/health'),
      fetch('/api/voices'),
      fetch('/api/config'),
      fetch('/api/autostart'),
    ]);
    if (autoRes.ok) {
      const a = await autoRes.json();
      autoStartToggle.checked = Boolean(a.enabled);
    }
    if (healthRes.ok) {
      const h = await healthRes.json();
      serverDot.classList.add('online');
      appsCountStat.textContent = h.appsIndexed ?? '--';
      windowsCountStat.textContent = h.openWindows ?? '--';
    }
    if (voicesRes.ok) {
      const vData = await voicesRes.json();
      voiceSelect.innerHTML = '';
      (vData.voices || []).forEach((v) => {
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
        ttsLabel.textContent = selText.split('(')[0].trim();
      }
      if (cfg.lockStrictness) {
        strictnessRange.value = cfg.lockStrictness;
        strictnessVal.textContent = `${Math.round(cfg.lockStrictness * 100)}%`;
        thresholdStat.textContent = `${Math.round(cfg.lockStrictness * 100)}%`;
      }
      if (cfg.llmProvider) llmProviderSelect.value = cfg.llmProvider;
      if (cfg.ollamaModel) ollamaModelInput.value = cfg.ollamaModel;
      if (cfg.apiKeyMasked) apiKeyInput.value = cfg.apiKeyMasked;
      toggleBackendLlmFields();
    }
  } catch {}

  const lockInfo = await window.SandhyaVoiceLock.init();
  modelBadge.textContent = lockInfo.onnxReady ? 'NeXt-TDNN + DSP' : 'Acoustic DSP Lock';
  applyLockUi(lockInfo.profile);

  try {
    const sse = new EventSource('/api/events');
    sse.onmessage = (ev) => {
      try {
        const log = JSON.parse(ev.data);
        const agent = log.Agent || log.agent;
        if (agent) updateAgentNode(agent, log.Status || log.status, log.Detail || log.detail || log.Action || log.action);
      } catch {}
    };
  } catch {}

  window.SandhyaSpeechAgent.callbacks = getAgentCallbacks();
  if (asrLabel && window.SandhyaSpeechAgent.whisperStatusText) {
    asrLabel.textContent = window.SandhyaSpeechAgent.whisperStatusText;
  }

  window.SandhyaVoice.onStateChange = (speaking) => {
    if (speaking) setStatus('speaking', 'Sandhya speaking...');
    else if (window.SandhyaSpeechAgent.listening) setStatus('listening', 'Listening for owner voice...');
    else setStatus('idle', 'Ready for your next question or command.');
  };

  setInterval(async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const h = await res.json();
        serverDot.classList.add('online');
        appsCountStat.textContent = h.appsIndexed ?? '--';
        windowsCountStat.textContent = h.openWindows ?? '--';
      }
    } catch {
      serverDot.classList.remove('online');
    }
  }, 5000);
}

let phaseTime = 0;
function renderLoop(now) {
  phaseTime += 0.025;

  // Bridge Edge TTS vocal articulation -> Calibrated Light-Dot Face lip-sync
  const vocal = window.SandhyaVoice && window.SandhyaVoice.getVocalArticulation
    ? window.SandhyaVoice.getVocalArticulation()
    : { level: 0, open: 0, width: 0 };
  if (window.SandhyaVoice && window.SandhyaVoice.isSpeaking) {
    avatar.driveSpeechEnvelope(vocal.open || vocal.level, (vocal.width || 0.5) * 2 - 1, 0, true);
  } else {
    avatar.driveSpeechEnvelope(0, 0, 0, false);
  }

  const tel = avatar.getTelemetry();
  syncLedCssFromEmotion(tel.emotion);
  if (expressionLabel) {
    expressionLabel.textContent = `${tel.situationLabel || tel.emotion} · ${String(tel.emotion || 'calm').toUpperCase()}`;
  }
  if (hudMouthKv) hudMouthKv.textContent = tel.mouthOpen.toFixed(2);
  if (hudBlinkKv) hudBlinkKv.textContent = tel.blink > 0.25 ? 'BLINK' : 'NATURAL';

  if (visemeBars) {
    const bars = visemeBars.children;
    const t = now / 1000;
    for (let i = 0; i < bars.length; i++) {
      const wave = 0.45 + 0.55 * Math.abs(Math.sin(t * (7 + i * 1.4) + i));
      bars[i].style.height = `${Math.round(4 + tel.mouthOpen * 26 * wave)}px`;
    }
  }

  // Spectrum bar visualizer synced to LED mood color
  const spec = window.SandhyaAudioCapture.getSpectrumBytes();
  specCtx.clearRect(0, 0, specCanvas.width, specCanvas.height);
  const bars = 32;
  const barW = specCanvas.width / bars;
  const ttsOut = window.SandhyaVoice.getOutputLevel ? window.SandhyaVoice.getOutputLevel() : 0;
  const barColor = currentPhase === 'rejected'
    ? '#ef4444'
    : (getComputedStyle(document.documentElement).getPropertyValue('--led-mood-hex').trim() || '#6bccff');
  for (let i = 0; i < bars; i++) {
    const val = spec
      ? spec[i * 2] / 255
      : (ttsOut > 0.02
        ? Math.min(1, ttsOut * (0.65 + 0.55 * Math.abs(Math.sin(phaseTime * 4 + i * 0.45))))
        : (0.10 + 0.07 * Math.sin(phaseTime * 2 + i * 0.4)));
    const bh = Math.max(4, val * (specCanvas.height - 10));
    specCtx.fillStyle = barColor;
    specCtx.fillRect(i * barW + 2, specCanvas.height - bh - 3, barW - 4, bh);
  }

  requestAnimationFrame(renderLoop);
}

initSystem();
requestAnimationFrame(renderLoop);
