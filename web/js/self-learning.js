/**
 * SandhayaSelfLearner — Continuous 6-step self-learning engine inspired by
 * Daniel Bourke's Machine Learning Roadmap (YouTube: pHiMN_gy9mk):
 *   1. Data Collection   — captures interactions, corrections & reward signals
 *   2. Data Preparation  — distills facts/preferences & TF-IDF feature vectors
 *   3. Model Training    — updates online RL style weights (Q-learning bandit)
 *   4. Evaluation        — tracks rolling reward, retrieval hits & drift metrics
 *   5. Serving           — augments prompts & offline recall with learned memory
 *   6. Retraining        — consolidates memory, decays stale noise & rebuilds IDF
 */

const MEMORY_STORAGE_KEY = 'sandhaya_self_learning_v1';

const STOPWORDS = new Set([
  'the', 'is', 'am', 'are', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on',
  'for', 'with', 'that', 'this', 'it', 'you', 'me', 'my', 'i', 'we', 'be',
  'do', 'did', 'does', 'what', 'how', 'can', 'will', 'just', 'so', 'very',
]);

export const ML_ROADMAP_COMPASS = {
  videoUrl: 'https://www.youtube.com/watch?v=pHiMN_gy9mk',
  title: '2020 Machine Learning Roadmap (87% valid for 2024)',
  creator: 'Daniel Bourke',
  pillars: {
    problems: ['Supervised Learning (Classification & Regression)', 'Unsupervised Learning (Clustering & Dimensionality Reduction)', 'Transfer Learning', 'Reinforcement Learning (Reward & Policy)'],
    process: ['1. Data Collection', '2. Data Preparation', '3. Model Training', '4. Evaluation', '5. Serving', '6. Retraining'],
    tools: ['Python & Notebooks', 'Data Pipelines', 'Experiment Tracking', 'Pre-trained Models & Cloud Compute'],
    mathematics: ['Linear Algebra (Vectors & Matrices)', 'Calculus & Gradients', 'Probability & Statistics'],
  },
};

function tokenize(text) {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

function buildTf(tokens) {
  const tf = {};
  if (!tokens.length) return tf;
  for (const t of tokens) {
    tf[t] = (tf[t] || 0) + 1;
  }
  const len = tokens.length;
  for (const k of Object.keys(tf)) {
    tf[k] /= len;
  }
  return tf;
}

export class SandhayaSelfLearner {
  constructor(onPhaseChange = null) {
    this.onPhaseChange = onPhaseChange;
    this.state = this._load();
    this.lastServedTurnId = null;
    this.currentPhase = '5. Serving';
    this._rebuildIdf();
  }

  _defaultState() {
    return {
      version: 1,
      retrainCount: 0,
      lastRetrainedAt: null,
      totalInteractions: 0,
      retrievalHits: 0,
      facts: [],       // { id, text, category, confidence, hits, updatedAt }
      rules: [],       // { id, trigger, response, reward, updatedAt }
      episodes: [],    // { id, userText, assistantText, style, reward, tf, ts }
      stylePolicy: {
        calm:       { q: 0.64, n: 1 },
        warm:       { q: 0.60, n: 1 },
        happy:      { q: 0.58, n: 1 },
        playful:    { q: 0.54, n: 1 },
        curious:    { q: 0.62, n: 1 },
        thoughtful: { q: 0.60, n: 1 },
        focused:    { q: 0.58, n: 1 },
        empathetic: { q: 0.62, n: 1 },
        concerned:  { q: 0.52, n: 1 },
        surprised:  { q: 0.55, n: 1 },
      },
      preferences: {
        userName: null,
        concise: false,
      },
      rewardHistory: [],
    };
  }

  _load() {
    const defaults = this._defaultState();
    try {
      const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        stylePolicy: { ...defaults.stylePolicy, ...(parsed.stylePolicy || {}) },
        preferences: { ...defaults.preferences, ...(parsed.preferences || {}) },
      };
    } catch {
      return defaults;
    }
  }

  _save() {
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(this.state));
    } catch { /* ignore quota errors */ }
  }

  _setPhase(phase) {
    this.currentPhase = phase;
    this.onPhaseChange?.(phase, this.getMetrics());
  }

  /** Step 2 / 6: Compute Inverse Document Frequency weights across episodes & facts. */
  _rebuildIdf() {
    const docs = [
      ...this.state.episodes.map((e) => e.tf || buildTf(tokenize(e.userText))),
      ...this.state.facts.map((f) => buildTf(tokenize(f.text))),
    ];
    const df = {};
    for (const d of docs) {
      for (const term of Object.keys(d)) {
        df[term] = (df[term] || 0) + 1;
      }
    }
    const nDocs = Math.max(1, docs.length);
    this.idf = {};
    for (const [term, count] of Object.entries(df)) {
      this.idf[term] = Math.log((nDocs + 1) / (count + 1)) + 1;
    }
  }

  _cosineSimilarity(tfA, tfB) {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (const [k, va] of Object.entries(tfA)) {
      const w = va * (this.idf[k] || 1);
      normA += w * w;
      if (tfB[k]) {
        dot += w * (tfB[k] * (this.idf[k] || 1));
      }
    }
    for (const [k, vb] of Object.entries(tfB)) {
      const w = vb * (this.idf[k] || 1);
      normB += w * w;
    }
    if (!normA || !normB) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /** Step 1 & 2: Extract facts, preferences, and custom response rules from user input. */
  ingestUserInput(userText) {
    this._setPhase('1. Data Collection');
    const clean = (userText || '').trim();
    if (!clean) return { learnedFact: null, learnedRule: null };

    this._setPhase('2. Data Preparation');
    let learnedFact = null;
    let learnedRule = null;

    // 1) Explicit "when I say X, reply/say Y" rule teaching
    const ruleMatch = clean.match(/^(?:when i say|if i say)\s+["']?(.+?)["']?\s*(?:,|then)?\s*(?:reply|say|answer)\s+["']?(.+?)["']?$/i);
    if (ruleMatch) {
      learnedRule = this.teachRule(ruleMatch[1], ruleMatch[2]);
    }

    // 2) Explicit "remember ..." or "note that ..."
    const remMatch = clean.match(/^(?:please\s+)?(?:remember|note|keep in mind)(?:\s+that)?\s+(.+)$/i);
    if (remMatch) {
      learnedFact = this.addFact(remMatch[1], 'explicit');
    }

    // 3) Name extraction
    const nameMatch = clean.match(/\b(?:i am|i'm|my name is|call me)\s+([a-zA-Z]{2,20})\b/i);
    if (nameMatch && !/^(here|tired|happy|sad|good|fine|ready|asking)$/i.test(nameMatch[1])) {
      this.state.preferences.userName = nameMatch[1];
      learnedFact = this.addFact(`User's name is ${nameMatch[1]}`, 'identity');
    }

    // 4) Preference & interest extraction
    const prefMatch = clean.match(/\b(?:i really |i )?(like|love|enjoy|prefer|hate|dislike)\s+([^.!?]{3,70})/i);
    if (prefMatch && !ruleMatch) {
      learnedFact = this.addFact(`User ${prefMatch[1].toLowerCase()}s ${prefMatch[2].trim()}`, 'preference');
    }

    // 5) Communication length preference
    if (/\b(be brief|keep it short|shorter|concise|too long)\b/i.test(clean)) {
      this.state.preferences.concise = true;
      learnedFact = this.addFact('User prefers brief, concise spoken replies', 'style');
    } else if (/\b(explain in detail|more detail|elaborate)\b/i.test(clean)) {
      this.state.preferences.concise = false;
      learnedFact = this.addFact('User appreciates detailed explanations when asking deep questions', 'style');
    }

    // 6) Implicit negative/correction reward on previous turn
    if (/^(no|wrong|not that|stop|actually|that's wrong)/i.test(clean) && this.lastServedTurnId) {
      this.recordFeedback(this.lastServedTurnId, -0.45, 'implicit-correction');
    } else if (/^(yes|nice|love that|perfect|good|great|awesome|thanks|thank you)/i.test(clean) && this.lastServedTurnId) {
      this.recordFeedback(this.lastServedTurnId, 0.35, 'implicit-positive');
    }

    this._save();
    return { learnedFact, learnedRule };
  }

  addFact(text, category = 'memory') {
    const clean = (text || '').trim();
    if (!clean) return null;
    const existing = this.state.facts.find(
      (f) => f.text.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      existing.confidence = Math.min(1, existing.confidence + 0.12);
      existing.updatedAt = Date.now();
      this._rebuildIdf();
      this._save();
      return existing;
    }
    const fact = {
      id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      category,
      confidence: 0.85,
      hits: 0,
      updatedAt: Date.now(),
    };
    this.state.facts.unshift(fact);
    if (this.state.facts.length > 60) this.state.facts.pop();
    this._rebuildIdf();
    this._save();
    return fact;
  }

  removeFact(id) {
    this.state.facts = this.state.facts.filter((f) => f.id !== id);
    this._rebuildIdf();
    this._save();
  }

  teachRule(trigger, response) {
    const trig = (trigger || '').trim();
    const resp = (response || '').trim();
    if (!trig || !resp) return null;
    const existing = this.state.rules.find(
      (r) => r.trigger.toLowerCase() === trig.toLowerCase()
    );
    if (existing) {
      existing.response = resp;
      existing.updatedAt = Date.now();
      this._save();
      return existing;
    }
    const rule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      trigger: trig,
      response: resp,
      reward: 0.8,
      updatedAt: Date.now(),
    };
    this.state.rules.unshift(rule);
    this._save();
    return rule;
  }

  /** Step 3: Select preferred style via UCB1 / epsilon-greedy RL policy. */
  selectStylePolicy(hintMood = null) {
    if (hintMood && this.state.stylePolicy[hintMood]) {
      return hintMood;
    }
    const totalN = Object.values(this.state.stylePolicy).reduce((s, x) => s + x.n, 0);
    if (Math.random() < 0.14) {
      const keys = Object.keys(this.state.stylePolicy);
      return keys[Math.floor(Math.random() * keys.length)];
    }
    let bestStyle = 'warm';
    let bestScore = -Infinity;
    for (const [style, entry] of Object.entries(this.state.stylePolicy)) {
      const ucb = entry.q + 0.18 * Math.sqrt(Math.log(totalN + 1) / entry.n);
      if (ucb > bestScore) {
        bestScore = ucb;
        bestStyle = style;
      }
    }
    return bestStyle;
  }

  /** Step 5: Retrieve relevant learned facts, rules & high-reward episodes. */
  retrieveContext(queryText, topK = 3) {
    this._setPhase('5. Serving');
    const qTokens = tokenize(queryText);
    const qTf = buildTf(qTokens);
    const low = (queryText || '').toLowerCase();

    // Direct learned rule match
    let matchedRule = null;
    for (const r of this.state.rules) {
      if (low.includes(r.trigger.toLowerCase())) {
        matchedRule = r;
        break;
      }
    }

    // Score facts by cosine similarity + confidence
    const scoredFacts = this.state.facts
      .map((f) => {
        const sim = this._cosineSimilarity(qTf, buildTf(tokenize(f.text)));
        return { fact: f, score: sim * 0.8 + f.confidence * 0.2 };
      })
      .filter((x) => x.score > 0.16)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((x) => {
        x.fact.hits = (x.fact.hits || 0) + 1;
        return x.fact;
      });

    // Score past high-reward episodes
    const scoredEpisodes = this.state.episodes
      .filter((e) => e.reward >= 0)
      .map((e) => ({
        episode: e,
        score: this._cosineSimilarity(qTf, e.tf || buildTf(tokenize(e.userText))) + e.reward * 0.15,
      }))
      .filter((x) => x.score > 0.24)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((x) => x.episode);

    if (scoredFacts.length || scoredEpisodes.length || matchedRule) {
      this.state.retrievalHits++;
      this._save();
    }

    return {
      userName: this.state.preferences.userName,
      concise: this.state.preferences.concise,
      preferredStyle: this.selectStylePolicy(),
      matchedRule,
      facts: scoredFacts,
      episodes: scoredEpisodes,
    };
  }

  /** Build augmented system instruction block for LLM backends. */
  buildPromptAugmentation(queryText) {
    const ctx = this.retrieveContext(queryText);
    const lines = [];
    if (ctx.userName) lines.push(`- User's name: ${ctx.userName}`);
    if (ctx.concise) lines.push('- User prefers short, concise spoken answers (1-2 sentences).');
    lines.push(`- Learned preferred emotional tone: ${ctx.preferredStyle}`);
    if (ctx.facts.length) {
      lines.push('- Learned facts & preferences:');
      for (const f of ctx.facts) lines.push(`  * ${f.text}`);
    }
    if (ctx.matchedRule) {
      lines.push(`- User taught rule: when they say "${ctx.matchedRule.trigger}", respond along the lines of "${ctx.matchedRule.response}".`);
    }
    if (ctx.episodes.length) {
      lines.push('- Relevant positive past exchanges:');
      for (const ep of ctx.episodes) {
        lines.push(`  * User: "${ep.userText}" -> You: "${ep.assistantText}"`);
      }
    }
    return `\n\n[Sandhaya Self-Learning Memory]\n${lines.join('\n')}`;
  }

  /** Record a completed turn as an episode and auto-trigger periodic retraining. */
  recordTurn(userText, assistantText, style = 'warm') {
    const ep = {
      id: `ep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userText,
      assistantText,
      style: this.state.stylePolicy[style] ? style : 'warm',
      reward: 0.25, // baseline neutral-positive engagement
      tf: buildTf(tokenize(userText)),
      ts: Date.now(),
    };
    this.state.episodes.unshift(ep);
    if (this.state.episodes.length > 120) this.state.episodes.pop();
    this.state.totalInteractions++;
    this.lastServedTurnId = ep.id;
    this._rebuildIdf();

    // Auto-retrain every 6 new interactions (Step 6)
    if (this.state.totalInteractions % 6 === 0) {
      this.retrain();
    } else {
      this._save();
    }
    return ep.id;
  }

  /** Step 3 & 4: Apply explicit or implicit reward (-1..+1) to RL policy weights. */
  recordFeedback(turnId, rewardDelta, source = 'explicit') {
    this._setPhase('3. Model Training');
    const ep = this.state.episodes.find((e) => e.id === turnId) || this.state.episodes[0];
    if (!ep) return null;

    const clamped = Math.max(-1, Math.min(1, rewardDelta));
    ep.reward = Math.max(-1, Math.min(1, ep.reward + clamped));

    const entry = this.state.stylePolicy[ep.style] || this.state.stylePolicy.warm;
    const alpha = 0.28;
    const targetQ = Math.max(0, Math.min(1, 0.5 + ep.reward * 0.5));
    entry.q = Number((entry.q + alpha * (targetQ - entry.q)).toFixed(4));
    entry.n += 1;

    this.state.rewardHistory.push({ ts: Date.now(), reward: ep.reward, style: ep.style, source });
    if (this.state.rewardHistory.length > 50) this.state.rewardHistory.shift();

    this._setPhase('4. Evaluation');
    this._save();
    return { episode: ep, policy: this.state.stylePolicy };
  }

  /** Step 6: Consolidate memory, decay low-reward noise, and rebuild TF-IDF index. */
  retrain() {
    this._setPhase('6. Retraining');
    // Decay and prune consistently negatively rated episodes
    this.state.episodes = this.state.episodes.filter((ep, idx) => idx < 10 || ep.reward > -0.55);
    // Boost frequently retrieved facts, decay stale unretrieved ones
    for (const f of this.state.facts) {
      f.confidence = Math.max(0.25, Math.min(1, f.confidence * 0.98 + (f.hits > 0 ? 0.04 : 0)));
    }
    this._rebuildIdf();
    this.state.retrainCount += 1;
    this.state.lastRetrainedAt = Date.now();
    this._save();
    this._setPhase('5. Serving');
    return this.getMetrics();
  }

  resetMemory() {
    this.state = this._defaultState();
    this.lastServedTurnId = null;
    this._rebuildIdf();
    this._save();
    this._setPhase('5. Serving');
  }

  getMetrics() {
    const recent = this.state.rewardHistory.slice(-12);
    const avgReward = recent.length
      ? recent.reduce((s, x) => s + x.reward, 0) / recent.length
      : 0.5;
    const topStyle = Object.entries(this.state.stylePolicy)
      .sort((a, b) => b[1].q - a[1].q)[0]?.[0] || 'warm';

    return {
      phase: this.currentPhase,
      factsCount: this.state.facts.length,
      rulesCount: this.state.rules.length,
      episodesCount: this.state.episodes.length,
      retrainCount: this.state.retrainCount,
      retrievalHits: this.state.retrievalHits,
      avgReward: Number((0.5 + avgReward * 0.5).toFixed(2)),
      topStyle,
      stylePolicy: this.state.stylePolicy,
      facts: this.state.facts,
      rules: this.state.rules,
      userName: this.state.preferences.userName,
    };
  }
}
