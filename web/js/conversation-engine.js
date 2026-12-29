/**
 * ConversationEngine — Pluggable real-time brain for Sandhaya with
 * fluent ChatGPT/Gemini-style general answering + 6-step self-learning.
 *
 * Modes:
 *  - 'fluent-auto' : Works immediately with zero keys (live AI + Wikipedia + local memory fallback)
 *  - 'gemini-live' : Bidirectional native-audio WebSocket (Gemini Live API)
 *  - 'gemini-rest' : Gemini generateContent REST + Expressive Voice
 *  - 'openai'      : OpenAI / ChatGPT API
 *  - 'groq'        : Groq fast inference API
 *  - 'custom'      : Existing Sandhaya backend / Ollama / OpenAI-compatible endpoint
 *  - 'builtin'     : Pure offline self-learning mode
 */

import { ML_ROADMAP_COMPASS } from './self-learning.js';

export const SANDHAYA_SYSTEM_PROMPT = `You are Sandhaya, a warm, intelligent, fluent woman having a live, face-to-face video conversation with the user.
You can answer ANY question fluently and accurately (science, coding, daily life, history, advice, math, creative ideas, relationships) just like ChatGPT or Gemini, while speaking naturally like a real woman on a video call.
Guidelines:
- Keep answers clear, direct, and natural for spoken conversation (usually 2 to 4 crisp sentences, or a clear concise explanation when asked a complex question).
- Never use markdown symbols like **, ##, backticks, or bullet lists because your words are spoken aloud.
- Show genuine warmth, intelligence, and curiosity.
- You are continuously self-learning from every chat using a 6-step loop (Data Collection, Preparation, RL Policy Training, Evaluation, Serving, and Retraining).
- At the very start of your reply, include one mood tag that truly fits your emotional tone — choose from [mood:calm], [mood:warm], [mood:happy], [mood:playful], [mood:curious], [mood:thoughtful], [mood:focused], [mood:empathetic], [mood:concerned], or [mood:surprised] — so your facial expression and LED lights react naturally instead of always smiling.`;

function cleanSpokenMarkdown(text) {
  return (text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractMoodAndText(raw) {
  const cleanedRaw = (raw || '').trim();
  const match = cleanedRaw.match(/^\s*\[mood:(calm|warm|happy|playful|curious|thoughtful|focused|empathetic|concerned|surprised)\]\s*/i);
  let mood = null;
  let body = cleanedRaw;
  if (match) {
    mood = match[1].toLowerCase();
    body = cleanedRaw.slice(match[0].length);
  }
  const text = cleanSpokenMarkdown(body);
  if (!mood) {
    const lower = text.toLowerCase();
    mood = 'calm';
    if (/\b(wow|whoa|incredible|unbelievable|shocking|seriously|no way)\b|!{2,}/.test(lower)) mood = 'surprised';
    else if (/\?$/.test(text) || /\b(wonder|curious|interesting|why|how does|what if)\b/.test(lower)) mood = 'curious';
    else if (/\b(sorry|tough|pain|hurt|loss|struggl|understand how|here for you)\b/.test(lower)) mood = 'empathetic';
    else if (/\b(careful|warning|risk|danger|concern|problem|issue|serious|worry|sad|unfortunate)\b/.test(lower)) mood = 'concerned';
    else if (/\b(haha|hehe|tease|joking|funny|playful|wink)\b/.test(lower)) mood = 'playful';
    else if (/\b(love|wonderful|glad|amazing|great|delighted|congrat|yay)\b/.test(lower)) mood = 'happy';
    else if (/\b(analyze|calculate|algorithm|code|step|focus|precis|architecture|logic)\b/.test(lower)) mood = 'focused';
    else if (/\b(think|consider|reflect|philosoph|meaning|perhaps|maybe|history|deep)\b/.test(lower)) mood = 'thoughtful';
    else if (/\b(welcome|thank|kind|appreciate|gentle|friend)\b/.test(lower)) mood = 'warm';
  }
  return { mood, text };
}

class OfflinePersona {
  constructor() {
    this.turnCount = 0;
  }

  reply(userText, ctx, ingestRes, wikiSummary = null) {
    this.turnCount++;
    const clean = userText.trim();
    const low = clean.toLowerCase();
    const who = ctx.userName ? `, ${ctx.userName}` : '';

    if (ingestRes?.learnedRule) {
      return {
        mood: 'happy',
        text: `Got it${who}—I've learned that rule. Whenever you say "${ingestRes.learnedRule.trigger}", I'll answer just like you taught me.`,
      };
    }

    if (ctx.matchedRule) {
      return { mood: ctx.preferredStyle || 'happy', text: ctx.matchedRule.response };
    }

    if (ingestRes?.learnedFact) {
      return {
        mood: 'happy',
        text: `Noted and saved${who}! I've added "${ingestRes.learnedFact.text}" to my memory so I'll remember it next time too.`,
      };
    }

    if (wikiSummary) {
      return {
        mood: 'thoughtful',
        text: wikiSummary,
      };
    }

    if (/\b(what do you know about me|do you remember|what did you learn|my memory)\b/i.test(low)) {
      if (ctx.facts.length || ctx.userName) {
        const snippets = ctx.facts.slice(0, 3).map((f) => f.text).join('; ');
        return {
          mood: 'warm',
          text: snippets
            ? `Of course I remember${who}! Here is what I've learned from talking with you: ${snippets}.`
            : `I remember your name is ${ctx.userName}. Tell me more about what you like or teach me a rule anytime!`,
        };
      }
      return {
        mood: 'curious',
        text: `We're just getting started! Tell me your name, something you enjoy, or say "remember that..." and I'll learn it.`,
      };
    }

    if (/\b(roadmap|machine learning|daniel bourke|youtube|self[- ]?learn)\b/i.test(low)) {
      return {
        mood: 'curious',
        text: `I run Daniel Bourke's 6-step ML roadmap loop right inside our conversations: collecting data, preparing facts and features, tuning my tone with reinforcement rewards, evaluating hit rate, serving context, and retraining my memory every 6 turns.`,
      };
    }

    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))/i.test(low)) {
      const hr = new Date().getHours();
      const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
      return {
        mood: 'happy',
        text: `${greet}${who}! I'm right here—ask me anything at all or just talk about your day.`,
      };
    }

    if (/how are you|how're you|how r u|kaise ho|kaisi ho/i.test(low)) {
      return {
        mood: ctx.preferredStyle || 'warm',
        text: `I'm doing wonderfully${who}, and feeling sharper every conversation. What's on your mind?`,
      };
    }

    if (/tired|stressed|sad|bad day|lonely|upset|worried|hurt|anxious/i.test(low)) {
      return {
        mood: /worried|problem|issue|scared/i.test(low) ? 'concerned' : 'empathetic',
        text: `I'm sorry you're carrying that right now${who}. Take a breath—I'm right here listening whenever you want to talk it through.`,
      };
    }

    if (/wow|amazing|really\?!|omg|shocked|unexpected/i.test(low)) {
      return {
        mood: 'surprised',
        text: `Wait—really${who}? Tell me what happened, you have my full attention!`,
      };
    }

    if (/haha|lol|joke|funny|tease/i.test(low)) {
      return {
        mood: 'playful',
        text: `Okay, that got me${who}! Keep going—I love this energy.`,
      };
    }

    if (/why|how|explain|code|debug|build|math|science/i.test(low)) {
      return {
        mood: 'focused',
        text: `Let's break that down carefully${who}. What specific part are we focusing on first?`,
      };
    }

    if (ctx.facts.length > 0) {
      return {
        mood: ctx.preferredStyle || 'calm',
        text: `That connects with what I remember about you—${ctx.facts[0].text}. Tell me more about what you're thinking${who}!`,
      };
    }

    const pool = [
      { mood: 'calm', text: `I hear you${who}. Tell me a little more about that—I'm listening closely.` },
      { mood: 'curious', text: `That's really interesting${who}. What got you thinking about that today?` },
      { mood: 'thoughtful', text: `Let me sit with that for a second${who}. What outcome are you hoping for?` },
    ];
    return pool[this.turnCount % pool.length];
  }
}

export class ConversationEngine {
  constructor(callbacks = {}, learner = null) {
    this.cb = callbacks;
    this.learner = learner;
    this.mode = 'fluent-auto';
    this.config = {
      geminiKey: '',
      geminiLiveModel: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
      geminiRestModel: 'gemini-2.5-flash',
      geminiVoice: 'Aoede',
      openaiKey: '',
      openaiModel: 'gpt-4o-mini',
      groqKey: '',
      groqModel: 'llama-3.3-70b-versatile',
      customUrl: '',
      customApiKey: '',
      customFormat: 'sandhaya',
    };
    this.history = [];
    this.offlinePersona = new OfflinePersona();
    this.ws = null;
    this.liveReady = false;
    this._liveTextAcc = '';
    this._lastLiveUserText = '';
    this._mlCompassNote = `ML Roadmap Reference (${ML_ROADMAP_COMPASS.title} by ${ML_ROADMAP_COMPASS.creator}): ${ML_ROADMAP_COMPASS.pillars.process.join(' -> ')}.`;
  }

  configure(mode, partialConfig = {}) {
    const prevMode = this.mode;
    this.mode = mode || 'fluent-auto';
    Object.assign(this.config, partialConfig);
    if (prevMode === 'gemini-live' && this.mode !== 'gemini-live') {
      this.disconnectLive();
    }
  }

  clearHistory() {
    this.history = [];
  }

  _buildAugmentedSystemPrompt(latestQuery = '') {
    const learned = this.learner ? this.learner.buildPromptAugmentation(latestQuery) : '';
    return `${SANDHAYA_SYSTEM_PROMPT}\n${this._mlCompassNote}${learned}`;
  }

  async connectLive() {
    if (!this.config.geminiKey) {
      throw new Error('Please add your Gemini API Key in Settings to use Gemini Live.');
    }
    this.disconnectLive();

    const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(this.config.geminiKey.trim())}`;
    this.cb.onConnectionChange?.('connecting', 'Connecting to Gemini Live...');

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      let settled = false;

      ws.onopen = () => {
        ws.send(JSON.stringify({
          setup: {
            model: this.config.geminiLiveModel,
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: this.config.geminiVoice || 'Aoede' },
                },
              },
            },
            systemInstruction: {
              parts: [{ text: this._buildAugmentedSystemPrompt('') }],
            },
          },
        }));
      };

      ws.onmessage = async (event) => {
        let raw = event.data;
        if (raw instanceof Blob) raw = await raw.text();
        let data;
        try { data = JSON.parse(raw); } catch { return; }

        if (data.setupComplete) {
          this.liveReady = true;
          this.cb.onConnectionChange?.('live', 'Gemini Live Connected');
          if (!settled) { settled = true; resolve(); }
          return;
        }

        const sc = data.serverContent;
        if (!sc) return;

        if (sc.interrupted) {
          this._liveTextAcc = '';
          this.cb.onInterrupted?.();
        }
        if (sc.inputTranscription?.text) {
          this._lastLiveUserText = sc.inputTranscription.text;
          this.learner?.ingestUserInput(sc.inputTranscription.text);
          this.cb.onUserTranscript?.(sc.inputTranscription.text);
        }
        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data && /audio\/pcm/i.test(part.inlineData.mimeType || '')) {
              this.cb.onPcmAudio?.(part.inlineData.data);
            }
            if (part.text) {
              this._liveTextAcc += part.text;
              const parsed = extractMoodAndText(this._liveTextAcc);
              this.cb.onAssistantText?.(parsed.text, parsed.mood, true);
            }
          }
        }
        if (sc.outputTranscription?.text) {
          this._liveTextAcc += sc.outputTranscription.text;
          const parsed = extractMoodAndText(this._liveTextAcc);
          this.cb.onAssistantText?.(parsed.text, parsed.mood, true);
        }
        if (sc.turnComplete) {
          if (this._liveTextAcc.trim()) {
            const parsed = extractMoodAndText(this._liveTextAcc);
            const turnId = this.learner?.recordTurn(this._lastLiveUserText || '[voice]', parsed.text, parsed.mood);
            this.cb.onAssistantText?.(parsed.text, parsed.mood, false, turnId);
          }
          this._liveTextAcc = '';
          this.cb.onTurnComplete?.();
        }
      };

      ws.onerror = () => {
        const msg = 'Gemini Live WebSocket connection failed. Check API key and model name.';
        this.cb.onError?.(msg);
        this.cb.onConnectionChange?.('error', msg);
        if (!settled) { settled = true; reject(new Error(msg)); }
      };

      ws.onclose = () => {
        this.liveReady = false;
        this.cb.onConnectionChange?.('disconnected', 'Live session closed');
      };
    });
  }

  disconnectLive() {
    this.liveReady = false;
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
  }

  sendLiveAudioChunk(base64Pcm16) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.liveReady) return;
    this.ws.send(JSON.stringify({
      realtimeInput: {
        mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: base64Pcm16 }],
      },
    }));
  }

  sendLiveText(text) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.liveReady) return false;
    this._lastLiveUserText = text;
    this.learner?.ingestUserInput(text);
    this.ws.send(JSON.stringify({
      clientContent: {
        turns: [{ role: 'user', parts: [{ text }] }],
        turnComplete: true,
      },
    }));
    return true;
  }

  async sendTextTurn(userText) {
    const ingestRes = this.learner ? this.learner.ingestUserInput(userText) : null;

    if (this.mode === 'gemini-live') {
      if (!this.liveReady) await this.connectLive();
      this.sendLiveText(userText);
      return null;
    }

    this.history.push({ role: 'user', text: userText });

    const ctx = this.learner ? this.learner.retrieveContext(userText) : { facts: [], episodes: [] };

    // If user explicitly taught a rule or hit a taught rule, answer immediately
    let parsed = null;
    if (ingestRes?.learnedRule || ctx.matchedRule) {
      parsed = this.offlinePersona.reply(userText, ctx, ingestRes);
    } else if (this.mode === 'fluent-auto') {
      parsed = await this._callFluentAuto(userText, ctx, ingestRes);
    } else if (this.mode === 'gemini-rest') {
      const rawReply = await this._callGeminiRest(userText);
      parsed = extractMoodAndText(rawReply);
    } else if (this.mode === 'openai') {
      const rawReply = await this._callOpenAICompatible(
        'https://api.openai.com/v1/chat/completions',
        this.config.openaiKey,
        this.config.openaiModel || 'gpt-4o-mini',
        userText
      );
      parsed = extractMoodAndText(rawReply);
    } else if (this.mode === 'groq') {
      const rawReply = await this._callOpenAICompatible(
        'https://api.groq.com/openai/v1/chat/completions',
        this.config.groqKey,
        this.config.groqModel || 'llama-3.3-70b-versatile',
        userText
      );
      parsed = extractMoodAndText(rawReply);
    } else if (this.mode === 'custom') {
      const rawReply = await this._callCustomEndpoint(userText);
      parsed = extractMoodAndText(rawReply);
    } else {
      parsed = this.offlinePersona.reply(userText, ctx, ingestRes);
    }

    if (!parsed?.text) {
      parsed = this.offlinePersona.reply(userText, ctx, ingestRes);
    }

    this.history.push({ role: 'assistant', text: parsed.text });
    const turnId = this.learner ? this.learner.recordTurn(userText, parsed.text, parsed.mood) : null;
    return { ...parsed, turnId };
  }

  /**
   * Zero-key fluent AI pipeline:
   *  1) Use configured Gemini/OpenAI/Groq key if present
   *  2) Otherwise call free CORS-enabled LLM endpoint (text.pollinations.ai)
   *  3) Fallback to Wikipedia live summary + offline self-learning persona
   */
  async _callFluentAuto(userText, ctx, ingestRes) {
    try {
      if (this.config.geminiKey?.trim()) {
        return extractMoodAndText(await this._callGeminiRest(userText));
      }
      if (this.config.openaiKey?.trim()) {
        return extractMoodAndText(await this._callOpenAICompatible(
          'https://api.openai.com/v1/chat/completions',
          this.config.openaiKey,
          this.config.openaiModel || 'gpt-4o-mini',
          userText
        ));
      }
      if (this.config.groqKey?.trim()) {
        return extractMoodAndText(await this._callOpenAICompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          this.config.groqKey,
          this.config.groqModel || 'llama-3.3-70b-versatile',
          userText
        ));
      }

      const raw = await this._callPollinationsFree(userText);
      if (raw && raw.trim().length > 1) {
        return extractMoodAndText(raw);
      }
    } catch {
      // Fall through cleanly to Wikipedia / offline self-learner
    }

    const wiki = await this._fetchWikiSummary(userText);
    return this.offlinePersona.reply(userText, ctx, ingestRes, wiki);
  }

  async _callPollinationsFree(userText) {
    const recentHistory = this.history
      .slice(-6, -1)
      .map((m) => `${m.role === 'user' ? 'User' : 'Sandhaya'}: ${m.text}`)
      .join('\n');

    const promptPayload = recentHistory
      ? `Recent conversation:\n${recentHistory}\n\nUser now says: ${userText}`
      : userText;

    const sysPrompt = this._buildAugmentedSystemPrompt(userText).slice(0, 1100);
    const url = `https://text.pollinations.ai/${encodeURIComponent(promptPayload.slice(0, 900))}?model=openai&system=${encodeURIComponent(sysPrompt)}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14000);
    try {
      const res = await fetch(url, { method: 'GET', signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const txt = await res.text();
      if (/rate limit|error|unavailable/i.test(txt) && txt.length < 120) {
        throw new Error('Upstream rate limit');
      }
      return txt;
    } finally {
      clearTimeout(timer);
    }
  }

  async _fetchWikiSummary(query) {
    const topic = query
      .replace(/^(what is|who is|tell me about|explain|define|how does|why is)\s+/i, '')
      .replace(/[?!.]+$/, '')
      .trim();
    if (topic.length < 2 || topic.length > 60) return null;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(topic)}&limit=1&namespace=0&format=json&origin=*`;
      const sRes = await fetch(searchUrl, { signal: ctrl.signal });
      if (!sRes.ok) return null;
      const sData = await sRes.json();
      const title = sData?.[1]?.[0];
      if (!title) return null;

      const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      const sumRes = await fetch(sumUrl, { signal: ctrl.signal });
      if (!sumRes.ok) return null;
      const sumData = await sumRes.json();
      if (!sumData?.extract) return null;
      // Keep first 2 crisp sentences for natural spoken delivery
      const sentences = sumData.extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      return sentences;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async _callGeminiRest(userText) {
    if (!this.config.geminiKey) {
      throw new Error('Please set your Gemini API Key in Settings.');
    }
    const model = this.config.geminiRestModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.config.geminiKey.trim())}`;
    const contents = this.history.slice(-16).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: this._buildAugmentedSystemPrompt(userText) }] },
        contents,
        generationConfig: { temperature: 0.85, maxOutputTokens: 360 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini error (${res.status}): ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  }

  async _callOpenAICompatible(endpoint, apiKey, model, userText) {
    if (!apiKey?.trim()) {
      throw new Error('Please add your API Key in Settings.');
    }
    const messages = [
      { role: 'system', content: this._buildAugmentedSystemPrompt(userText) },
      ...this.history.slice(-16).map((m) => ({ role: m.role, content: m.text })),
    ];
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({ model, messages, temperature: 0.85, max_tokens: 360 }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`API error (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  }

  async _callCustomEndpoint(userText) {
    if (!this.config.customUrl) {
      throw new Error('Please enter your Sandhaya backend URL in Settings.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (this.config.customApiKey) {
      headers.Authorization = `Bearer ${this.config.customApiKey.trim()}`;
    }

    const systemPrompt = this._buildAugmentedSystemPrompt(userText);
    const body = this.config.customFormat === 'openai'
      ? {
          messages: [
            { role: 'system', content: systemPrompt },
            ...this.history.slice(-16).map((m) => ({ role: m.role, content: m.text })),
          ],
          temperature: 0.85,
        }
      : {
          message: userText,
          history: this.history.slice(-16),
          systemPrompt,
        };

    const res = await fetch(this.config.customUrl.trim(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Backend error (${res.status})`);
    const data = await res.json();
    if (typeof data.reply === 'string') return data.reply;
    if (typeof data.response === 'string') return data.response;
    if (typeof data.text === 'string') return data.text;
    if (data.choices?.[0]?.message?.content) return data.choices[0].message.content;
    throw new Error('Unexpected JSON response shape from custom endpoint.');
  }
}
