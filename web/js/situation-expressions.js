/**
 * 100 Situational Facial & LED Expressions for Sandhaya
 * Maps real user questions, emotional tones, and conversational contexts
 * to nuanced facial geometry + RGB LED light responses.
 */

const CATEGORY_DEFAULTS = {
  warmth: {
    baseMood: 'warm',
    smile: 0.30, browRaise: 0.14, browAsym: 0.04, browFurrow: 0.0,
    eyeOpen: 0.06, cheekLift: 0.30, tilt: 0.016, yaw: 0.0, pitch: 0.0,
    lipPurse: 0.0, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: 0.0,
    ledColor: [1.00, 0.76, 0.42], ledMix: 0.48, ledSpeed: 1.0, ledPattern: 0,
  },
  joy: {
    baseMood: 'happy',
    smile: 0.78, browRaise: 0.30, browAsym: 0.06, browFurrow: 0.0,
    eyeOpen: -0.16, cheekLift: 0.85, tilt: 0.024, yaw: 0.04, pitch: -0.02,
    lipPurse: 0.0, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: 0.12,
    ledColor: [1.00, 0.64, 0.44], ledMix: 0.64, ledSpeed: 1.35, ledPattern: 1,
  },
  playful: {
    baseMood: 'playful',
    smile: 0.58, browRaise: 0.24, browAsym: 0.58, browFurrow: 0.0,
    eyeOpen: 0.10, cheekLift: 0.60, tilt: 0.038, yaw: 0.10, pitch: -0.02,
    lipPurse: 0.08, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: 0.06,
    ledColor: [1.00, 0.40, 0.78], ledMix: 0.66, ledSpeed: 1.45, ledPattern: 1,
  },
  curious: {
    baseMood: 'curious',
    smile: -0.08, browRaise: 0.50, browAsym: 0.68, browFurrow: 0.0,
    eyeOpen: 0.42, cheekLift: 0.05, tilt: 0.040, yaw: 0.12, pitch: -0.04,
    lipPurse: 0.06, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: -0.06,
    ledColor: [0.18, 0.96, 1.00], ledMix: 0.66, ledSpeed: 1.25, ledPattern: 2,
  },
  focus: {
    baseMood: 'focused',
    smile: -0.40, browRaise: -0.20, browAsym: 0.0, browFurrow: 0.64,
    eyeOpen: 0.16, cheekLift: 0.0, tilt: -0.014, yaw: 0.0, pitch: 0.03,
    lipPurse: 0.14, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: -0.08,
    ledColor: [0.24, 0.66, 1.00], ledMix: 0.60, ledSpeed: 0.95, ledPattern: 0,
  },
  thoughtful: {
    baseMood: 'thoughtful',
    smile: -0.34, browRaise: -0.14, browAsym: -0.24, browFurrow: 0.48,
    eyeOpen: -0.12, cheekLift: 0.0, tilt: -0.028, yaw: 0.22, pitch: -0.10,
    lipPurse: 0.18, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: -0.10,
    ledColor: [0.54, 0.46, 1.00], ledMix: 0.62, ledSpeed: 0.80, ledPattern: 0,
  },
  empathy: {
    baseMood: 'empathetic',
    smile: -0.18, browRaise: 0.24, browAsym: 0.12, browFurrow: 0.48,
    eyeOpen: 0.04, cheekLift: 0.10, tilt: 0.030, yaw: -0.06, pitch: 0.04,
    lipPurse: 0.08, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: -0.05,
    ledColor: [0.86, 0.52, 1.00], ledMix: 0.62, ledSpeed: 0.78, ledPattern: 0,
  },
  concern: {
    baseMood: 'concerned',
    smile: -0.58, browRaise: 0.10, browAsym: -0.16, browFurrow: 0.76,
    eyeOpen: 0.20, cheekLift: 0.0, tilt: -0.022, yaw: -0.04, pitch: 0.04,
    lipPurse: 0.22, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: -0.12,
    ledColor: [1.00, 0.44, 0.34], ledMix: 0.66, ledSpeed: 1.30, ledPattern: 2,
  },
  surprise: {
    baseMood: 'surprised',
    smile: -0.10, browRaise: 0.86, browAsym: 0.10, browFurrow: 0.0,
    eyeOpen: 0.84, cheekLift: 0.10, tilt: -0.015, yaw: 0.0, pitch: -0.06,
    lipPurse: 0.34, wink: 0.0, mouthOpenRest: 0.14, mouthWideRest: -0.36,
    ledColor: [0.56, 0.98, 1.00], ledMix: 0.76, ledSpeed: 1.65, ledPattern: 2,
  },
  calm: {
    baseMood: 'calm',
    smile: -0.24, browRaise: -0.04, browAsym: 0.0, browFurrow: 0.06,
    eyeOpen: -0.06, cheekLift: 0.0, tilt: 0.0, yaw: 0.0, pitch: 0.0,
    lipPurse: 0.0, wink: 0.0, mouthOpenRest: 0.0, mouthWideRest: 0.0,
    ledColor: [0.42, 0.80, 1.00], ledMix: 0.34, ledSpeed: 0.75, ledPattern: 0,
  },
};

function def(id, category, label, pattern, overrides = {}) {
  const base = CATEGORY_DEFAULTS[category] || CATEGORY_DEFAULTS.calm;
  return {
    id,
    category,
    label,
    pattern,
    ...base,
    ...overrides,
  };
}

/**
 * 100 distinct situational expressions (10 categories x 10 situations).
 */
export const SITUATION_EXPRESSIONS = [
  // 1. Warmth, Greetings & Connection (1-10)
  def('greeting_morning', 'warmth', 'Morning Sunlight', /\b(good morning|morning|sunrise|woke up|breakfast|chai|coffee)\b/i, {
    smile: 0.42, browRaise: 0.18, eyeOpen: 0.12, ledColor: [1.00, 0.82, 0.44], ledMix: 0.44,
  }),
  def('greeting_evening', 'warmth', 'Evening Glow', /\b(good evening|evening|sunset|tonight|after work)\b/i, {
    smile: 0.22, browRaise: 0.06, eyeOpen: -0.04, tilt: 0.018, ledColor: [0.98, 0.62, 0.46], ledMix: 0.42,
  }),
  def('warm_welcome', 'warmth', 'Warm Welcome', /\b(hello|hi|hey|namaste|nice to meet|howdy)\b/i, {
    smile: 0.48, browRaise: 0.22, cheekLift: 0.42, ledColor: [1.00, 0.78, 0.48], ledMix: 0.46,
  }),
  def('fond_nostalgia', 'warmth', 'Fond Nostalgia', /\b(childhood|nostalgia|old days|back then|remember when|memories)\b/i, {
    smile: 0.16, browRaise: 0.04, browAsym: -0.14, eyeOpen: -0.14, yaw: 0.16, pitch: -0.08, ledColor: [0.98, 0.70, 0.52], ledMix: 0.46,
  }),
  def('grateful_thanks', 'warmth', 'Grateful Smile', /\b(thank|thanks|grateful|appreciate|helped me|kind of you)\b/i, {
    smile: 0.54, browRaise: 0.14, eyeOpen: -0.08, cheekLift: 0.52, tilt: 0.025, ledColor: [1.00, 0.80, 0.52], ledMix: 0.48,
  }),
  def('affectionate_care', 'warmth', 'Affectionate Care', /\b(love you|miss you|care about|sweet|dear|heart)\b/i, {
    smile: 0.40, browRaise: 0.12, eyeOpen: -0.12, cheekLift: 0.48, tilt: 0.030, ledColor: [1.00, 0.58, 0.68], ledMix: 0.52,
  }),
  def('gentle_comfort', 'warmth', 'Gentle Comfort', /\b(comfort|hug|reassure|safe|everything okay|with me)\b/i, {
    smile: 0.12, browRaise: 0.16, browFurrow: 0.18, tilt: 0.024, ledColor: [0.96, 0.72, 0.82], ledMix: 0.44,
  }),
  def('welcoming_back', 'warmth', 'Glad You Returned', /\b(i am back|im back|missed me|long time|returned)\b/i, {
    smile: 0.58, browRaise: 0.28, eyeOpen: 0.14, cheekLift: 0.55, ledColor: [1.00, 0.76, 0.46], ledMix: 0.50,
  }),
  def('proud_of_you', 'warmth', 'Quiet Pride', /\b(i did it|finished|completed|learned|improved|my progress)\b/i, {
    smile: 0.52, browRaise: 0.16, cheekLift: 0.46, tilt: 0.020, ledColor: [1.00, 0.82, 0.40], ledMix: 0.50,
  }),
  def('peaceful_goodbye', 'warmth', 'Soft Farewell', /\b(bye|goodbye|see you|take care|ttyl|signing off)\b/i, {
    smile: 0.18, browRaise: 0.05, eyeOpen: -0.10, tilt: 0.016, ledColor: [0.76, 0.74, 1.00], ledMix: 0.38,
  }),

  // 2. Joy, Celebration & Success (11-20)
  def('celebrating_win', 'joy', 'Victory Cheer', /\b(won|victory|celebrate|champ|champion|trophy|gold medal)\b/i, {
    smile: 0.86, browRaise: 0.42, eyeOpen: -0.16, cheekLift: 0.90, mouthOpenRest: 0.06, ledColor: [1.00, 0.78, 0.32], ledMix: 0.66,
  }),
  def('proud_achievement', 'joy', 'Proud Achievement', /\b(promoted|graduated|accepted|award|hired|passed exam)\b/i, {
    smile: 0.78, browRaise: 0.30, cheekLift: 0.82, tilt: 0.020, ledColor: [1.00, 0.68, 0.44], ledMix: 0.60,
  }),
  def('excited_news', 'joy', 'Excited Spark', /\b(good news|guess what|excited|cant wait|thrilled|hyped)\b/i, {
    smile: 0.76, browRaise: 0.46, eyeOpen: 0.24, cheekLift: 0.72, ledColor: [1.00, 0.56, 0.48], ledMix: 0.64,
  }),
  def('delighted_gift', 'joy', 'Warm Delight', /\b(gift|birthday|anniversary|festival|diwali|party)\b/i, {
    smile: 0.80, browRaise: 0.34, eyeOpen: 0.08, cheekLift: 0.84, ledColor: [1.00, 0.64, 0.62], ledMix: 0.62,
  }),
  def('laughing_joy', 'joy', 'Radiant Laugh', /\b(hilarious|cracking up|so funny|made my day|laughing)\b/i, {
    smile: 0.90, browRaise: 0.32, eyeOpen: -0.26, cheekLift: 0.95, mouthOpenRest: 0.10, mouthWideRest: 0.18, ledColor: [1.00, 0.66, 0.46], ledMix: 0.66,
  }),
  def('relieved_success', 'joy', 'Relieved Exhale', /\b(phew|finally worked|fixed it|relief|survived|thank god)\b/i, {
    smile: 0.46, browRaise: 0.14, eyeOpen: -0.18, tilt: -0.014, ledColor: [0.62, 0.96, 0.76], ledMix: 0.50,
  }),
  def('inspired_breakthrough', 'joy', 'Inspired Breakthrough', /\b(breakthrough|eureka|dream big|vision|future looks bright)\b/i, {
    smile: 0.62, browRaise: 0.40, eyeOpen: 0.26, pitch: -0.06, ledColor: [1.00, 0.84, 0.44], ledMix: 0.62,
  }),
  def('hopeful_future', 'joy', 'Hopeful Horizon', /\b(hope|optimistic|new chapter|fresh start|tomorrow)\b/i, {
    smile: 0.44, browRaise: 0.20, eyeOpen: 0.10, pitch: -0.05, ledColor: [0.58, 0.92, 0.96], ledMix: 0.48,
  }),
  def('radiant_admiration', 'joy', 'Pure Admiration', /\b(masterpiece|gorgeous|brilliant|genius|admire|incredible work)\b/i, {
    smile: 0.58, browRaise: 0.28, eyeOpen: 0.12, tilt: 0.028, ledColor: [1.00, 0.74, 0.56], ledMix: 0.56,
  }),
  def('sports_victory', 'joy', 'Match Winner', /\b(goal|sixer|wicket|touchdown|home run|ipl|world cup|match won)\b/i, {
    smile: 0.84, browRaise: 0.44, eyeOpen: 0.18, cheekLift: 0.86, ledColor: [0.44, 1.00, 0.64], ledMix: 0.64,
  }),

  // 3. Playfulness, Humor & Wit (21-30)
  def('playful_tease', 'playful', 'Playful Tease', /\b(tease|kidding|bet you|roast me|dare you)\b/i, {
    smile: 0.54, browAsym: 0.68, tilt: 0.040, ledColor: [1.00, 0.44, 0.78], ledMix: 0.60,
  }),
  def('witty_banter', 'playful', 'Witty Banter', /\b(clever|pun|wordplay|sarcasm|banter|comeback)\b/i, {
    smile: 0.42, browAsym: 0.58, lipPurse: 0.12, yaw: 0.12, ledColor: [1.00, 0.52, 0.82], ledMix: 0.54,
  }),
  def('cheeky_wink', 'playful', 'Cheeky Spark', /\b(keep a secret|wink|dont tell|sneaky|guilty pleasure)\b/i, {
    smile: 0.62, browAsym: 0.74, eyeOpen: -0.10, wink: 0.92, tilt: 0.044, ledColor: [1.00, 0.46, 0.72], ledMix: 0.64,
  }),
  def('mischievous_grin', 'playful', 'Mischievous Idea', /\b(prank|plot|chaos|crazy idea|trouble)\b/i, {
    smile: 0.66, browRaise: 0.18, browAsym: 0.52, pitch: 0.04, ledColor: [0.98, 0.42, 0.88], ledMix: 0.58,
  }),
  def('amused_chuckle', 'playful', 'Amused Chuckle', /\b(haha|hehe|lol|lmao|meme|funny story)\b/i, {
    smile: 0.68, browRaise: 0.20, eyeOpen: -0.16, cheekLift: 0.68, ledColor: [1.00, 0.58, 0.68], ledMix: 0.56,
  }),
  def('sarcastic_smirk', 'playful', 'Dry Smirk', /\b(yeah right|sure thing|obviously|as if|uh huh)\b/i, {
    smile: 0.18, browAsym: 0.78, eyeOpen: -0.12, wink: 0.22, lipPurse: 0.22, tilt: 0.032, ledColor: [0.88, 0.48, 0.96], ledMix: 0.56,
  }),
  def('lighthearted_joke', 'playful', 'Joke Teller', /\b(tell me a joke|make me laugh|riddle|comedy)\b/i, {
    smile: 0.58, browRaise: 0.28, browAsym: 0.42, ledColor: [1.00, 0.54, 0.72], ledMix: 0.56,
  }),
  def('flirtatious_spark', 'playful', 'Charming Gaze', /\b(pretty|beautiful|handsome|date|charming|compliment)\b/i, {
    smile: 0.48, browRaise: 0.14, browAsym: 0.26, eyeOpen: -0.10, tilt: 0.038, yaw: -0.08, ledColor: [1.00, 0.44, 0.66], ledMix: 0.58,
  }),
  def('game_competitive', 'playful', 'Game Mode', /\b(chess|game|trivia|quiz|beat me|score|level up)\b/i, {
    smile: 0.30, browRaise: 0.16, browAsym: 0.46, browFurrow: 0.18, ledColor: [0.36, 0.96, 0.88], ledMix: 0.58,
  }),
  def('music_groove', 'playful', 'Rhythm Groove', /\b(music|song|sing|dance|playlist|melody|concert)\b/i, {
    smile: 0.50, browRaise: 0.18, eyeOpen: -0.06, tilt: 0.034, ledColor: [0.96, 0.48, 0.92], ledMix: 0.58,
  }),

  // 4. Curiosity, Discovery & Wonder (31-40)
  def('curious_science', 'curious', 'Science Inquiry', /\b(physics|quantum|biology|chemistry|atom|dna|experiment)\b/i, {
    smile: -0.04, browRaise: 0.50, browAsym: 0.58, eyeOpen: 0.40, ledColor: [0.22, 0.96, 1.00], ledMix: 0.60,
  }),
  def('intrigued_mystery', 'curious', 'Intrigued Mystery', /\b(mystery|unexplained|clue|hidden|conspiracy|ufo)\b/i, {
    smile: -0.14, browRaise: 0.36, browAsym: 0.72, eyeOpen: 0.28, lipPurse: 0.16, yaw: 0.14, ledColor: [0.32, 0.84, 1.00], ledMix: 0.62,
  }),
  def('raised_brow_question', 'curious', 'Open Question', /\b(why|how come|what if|curious|explain|tell me about)\b/i, {
    smile: -0.06, browRaise: 0.46, browAsym: 0.64, eyeOpen: 0.34, tilt: 0.038, ledColor: [0.26, 0.94, 1.00], ledMix: 0.56,
  }),
  def('awe_cosmos', 'curious', 'Cosmic Awe', /\b(space|universe|galaxy|black hole|stars|planet|nebula)\b/i, {
    smile: 0.08, browRaise: 0.58, browAsym: 0.10, eyeOpen: 0.56, pitch: -0.12, ledColor: [0.46, 0.82, 1.00], ledMix: 0.66,
  }),
  def('travel_wonder', 'curious', 'Travel Wonder', /\b(travel|mountain|ocean|country|flight|adventure|explore)\b/i, {
    smile: 0.30, browRaise: 0.38, eyeOpen: 0.32, yaw: 0.14, ledColor: [0.28, 0.96, 0.86], ledMix: 0.54,
  }),
  def('creative_spark', 'curious', 'Creative Spark', /\b(brainstorm|invent|design|story|novel|imagine|creative)\b/i, {
    smile: 0.18, browRaise: 0.42, browAsym: 0.44, pitch: -0.08, ledColor: [0.96, 0.62, 1.00], ledMix: 0.58,
  }),
  def('aha_realization', 'curious', 'Aha Moment', /\b(makes sense|oh i see|connected|figured out|realize)\b/i, {
    smile: 0.34, browRaise: 0.56, eyeOpen: 0.42, mouthOpenRest: 0.04, ledColor: [0.42, 1.00, 0.92], ledMix: 0.62,
  }),
  def('exploring_history', 'curious', 'Historical Gaze', /\b(history|ancient|empire|civilization|century|wikipedia|who invented)\b/i, {
    smile: -0.12, browRaise: 0.28, browAsym: 0.36, yaw: 0.18, ledColor: [0.88, 0.78, 0.48], ledMix: 0.50,
  }),
  def('eager_followup', 'curious', 'Eager Listener', /\b(and then|tell me more|next|what happened|go on)\b/i, {
    smile: 0.12, browRaise: 0.44, eyeOpen: 0.38, tilt: 0.032, ledColor: [0.24, 0.96, 0.98], ledMix: 0.56,
  }),
  def('fascinated_nature', 'curious', 'Nature Fascination', /\b(forest|wildlife|animal|butterfly|botany|waterfall|aurora)\b/i, {
    smile: 0.24, browRaise: 0.36, eyeOpen: 0.34, ledColor: [0.34, 0.98, 0.72], ledMix: 0.54,
  }),

  // 5. Focus, Coding, Math & Logic (41-50)
  def('coding_debug', 'focus', 'Debug Focus', /\b(debug|stack trace|exception|syntax|compile|refactor|function|code)\b/i, {
    smile: -0.42, browRaise: -0.22, browFurrow: 0.68, eyeOpen: 0.18, ledColor: [0.28, 0.74, 1.00], ledMix: 0.54,
  }),
  def('system_architecture', 'focus', 'System Architect', /\b(architecture|database|api|server|microservice|schema|scale)\b/i, {
    smile: -0.34, browRaise: -0.14, browFurrow: 0.54, yaw: 0.10, ledColor: [0.32, 0.66, 1.00], ledMix: 0.52,
  }),
  def('math_calculation', 'focus', 'Math Precision', /\b(calculate|equation|integral|matrix|probability|algebra|math|\d+\s*[+\-*/]\s*\d+)\b/i, {
    smile: -0.40, browRaise: -0.16, browFurrow: 0.64, lipPurse: 0.18, pitch: -0.04, ledColor: [0.38, 0.78, 1.00], ledMix: 0.52,
  }),
  def('deep_concentration', 'focus', 'Deep Focus', /\b(focus|concentrate|complex|hard problem|solve|step by step)\b/i, {
    smile: -0.44, browRaise: -0.24, browFurrow: 0.72, eyeOpen: 0.12, ledColor: [0.26, 0.60, 1.00], ledMix: 0.54,
  }),
  def('analytical_comparison', 'focus', 'Analytical Compare', /\b(compare|versus|vs|difference between|pros and cons|benchmark)\b/i, {
    smile: -0.26, browRaise: -0.08, browAsym: 0.32, browFurrow: 0.42, tilt: 0.022, ledColor: [0.34, 0.82, 1.00], ledMix: 0.50,
  }),
  def('strategic_planning', 'focus', 'Strategic Plan', /\b(strategy|roadmap|plan|timeline|schedule|organize|workflow)\b/i, {
    smile: -0.24, browRaise: -0.10, browFurrow: 0.48, ledColor: [0.36, 0.72, 0.98], ledMix: 0.48,
  }),
  def('exam_prep', 'focus', 'Study Mode', /\b(study|exam|test prep|homework|assignment|syllabus|flashcard)\b/i, {
    smile: -0.20, browRaise: -0.06, browFurrow: 0.44, eyeOpen: 0.14, ledColor: [0.42, 0.78, 1.00], ledMix: 0.48,
  }),
  def('data_inspection', 'focus', 'Data Inspection', /\b(data|metrics|analytics|chart|table|csv|statistics|trend)\b/i, {
    smile: -0.32, browRaise: -0.14, browFurrow: 0.56, eyeOpen: 0.22, ledColor: [0.26, 0.86, 0.96], ledMix: 0.52,
  }),
  def('precision_engineering', 'focus', 'Engineering Lock', /\b(hardware|circuit|robotics|cad|physics engine|shader|webgl)\b/i, {
    smile: -0.36, browRaise: -0.16, browFurrow: 0.62, ledColor: [0.30, 0.76, 1.00], ledMix: 0.54,
  }),
  def('silent_observation', 'focus', 'Observant Gaze', /\b(watch|observe|check this|look closely|inspect)\b/i, {
    smile: -0.28, browRaise: 0.04, browFurrow: 0.36, eyeOpen: 0.28, ledColor: [0.38, 0.84, 1.00], ledMix: 0.48,
  }),

  // 6. Thoughtfulness & Philosophy (51-60)
  def('deep_philosophy', 'thoughtful', 'Philosophic Pondering', /\b(meaning of life|philosophy|consciousness|existence|soul|truth)\b/i, {
    smile: -0.36, browRaise: -0.12, browAsym: -0.24, browFurrow: 0.46, yaw: 0.26, pitch: -0.12, ledColor: [0.54, 0.46, 1.00], ledMix: 0.58,
  }),
  def('reflective_memory', 'thoughtful', 'Quiet Reflection', /\b(reflect|looking back|regret|lesson learned|years ago)\b/i, {
    smile: -0.28, browRaise: -0.06, eyeOpen: -0.16, yaw: -0.18, pitch: 0.06, ledColor: [0.60, 0.54, 0.98], ledMix: 0.52,
  }),
  def('poetic_mood', 'thoughtful', 'Poetic Drift', /\b(poem|poetry|verse|moonlight|raindrops|metaphor|lyric)\b/i, {
    smile: -0.08, browRaise: 0.08, eyeOpen: -0.18, tilt: 0.028, yaw: 0.16, ledColor: [0.76, 0.54, 1.00], ledMix: 0.54,
  }),
  def('ethical_dilemma', 'thoughtful', 'Moral Weighing', /\b(ethical|moral|right or wrong|dilemma|fair|justice)\b/i, {
    smile: -0.44, browRaise: -0.10, browFurrow: 0.60, lipPurse: 0.20, ledColor: [0.50, 0.56, 0.98], ledMix: 0.54,
  }),
  def('weighing_options', 'thoughtful', 'Weighing Choices', /\b(should i|decide|choice|option|torn between|dilemma)\b/i, {
    smile: -0.26, browAsym: -0.34, browFurrow: 0.42, lipPurse: 0.22, tilt: -0.030, ledColor: [0.48, 0.62, 1.00], ledMix: 0.50,
  }),
  def('spiritual_calm', 'thoughtful', 'Serene Stillness', /\b(meditate|meditation|spiritual|peace|mindfulness|karma|dharma)\b/i, {
    smile: -0.12, browRaise: -0.04, eyeOpen: -0.24, browFurrow: 0.08, ledColor: [0.64, 0.72, 1.00], ledMix: 0.46,
  }),
  def('melancholic_rain', 'thoughtful', 'Soft Melancholy', /\b(melancholy|bittersweet|rainy|lonely night|nostalgic sigh)\b/i, {
    smile: -0.46, browRaise: 0.08, browFurrow: 0.34, eyeOpen: -0.16, pitch: 0.08, ledColor: [0.44, 0.58, 0.92], ledMix: 0.54,
  }),
  def('uncertain_pondering', 'thoughtful', 'Uncertain Pause', /\b(maybe|not sure|uncertain|perhaps|hmm|hard to say)\b/i, {
    smile: -0.24, browAsym: 0.34, browFurrow: 0.32, lipPurse: 0.26, yaw: 0.16, ledColor: [0.56, 0.64, 0.98], ledMix: 0.48,
  }),
  def('artistic_appreciation', 'thoughtful', 'Artistic Gaze', /\b(painting|sculpture|cinema|film|aesthetic|museum|art)\b/i, {
    smile: 0.04, browRaise: 0.16, eyeOpen: 0.04, tilt: 0.030, yaw: 0.12, ledColor: [0.84, 0.58, 0.96], ledMix: 0.50,
  }),
  def('zen_stillness', 'thoughtful', 'Contemplative Zen', /\b(silence|stillness|breathe|slow down|zen)\b/i, {
    smile: -0.16, browRaise: -0.06, eyeOpen: -0.20, browFurrow: 0.04, ledColor: [0.46, 0.82, 0.96], ledMix: 0.40,
  }),

  // 7. Empathy, Support & Sadness (61-70)
  def('grief_empathy', 'empathy', 'Deep Compassion', /\b(died|passed away|funeral|grief|mourning|lost someone)\b/i, {
    smile: -0.48, browRaise: 0.28, browFurrow: 0.68, eyeOpen: -0.08, tilt: 0.032, pitch: 0.06, ledColor: [0.76, 0.56, 0.98], ledMix: 0.56,
  }),
  def('heartbreak_comfort', 'empathy', 'Tender Solace', /\b(heartbroken|breakup|cheated|dumped|crying|tears)\b/i, {
    smile: -0.36, browRaise: 0.26, browFurrow: 0.58, tilt: 0.034, ledColor: [0.92, 0.54, 0.86], ledMix: 0.54,
  }),
  def('burnout_care', 'empathy', 'Gentle Rest', /\b(exhausted|burnout|tired|no sleep|overwhelmed|drained)\b/i, {
    smile: -0.20, browRaise: 0.14, browFurrow: 0.36, eyeOpen: -0.18, tilt: 0.024, ledColor: [0.72, 0.64, 1.00], ledMix: 0.48,
  }),
  def('lonely_company', 'empathy', 'Warm Presence', /\b(lonely|alone|nobody cares|isolated|no friends)\b/i, {
    smile: -0.06, browRaise: 0.20, browFurrow: 0.38, tilt: 0.030, ledColor: [0.94, 0.62, 0.84], ledMix: 0.52,
  }),
  def('anxious_soothing', 'empathy', 'Calming Anchor', /\b(anxious|panic|nervous|scared|afraid|overthinking|worried|worry)\b/i, {
    smile: -0.14, browRaise: 0.18, browFurrow: 0.30, eyeOpen: -0.04, ledColor: [0.54, 0.82, 0.98], ledMix: 0.50,
  }),
  def('apology_sincere', 'empathy', 'Sincere Apology', /\b(my fault|apologize|sorry|forgive me|did wrong)\b/i, {
    smile: -0.32, browRaise: 0.16, browFurrow: 0.48, pitch: 0.07, tilt: 0.024, ledColor: [0.80, 0.64, 0.96], ledMix: 0.48,
  }),
  def('disappointed_sigh', 'empathy', 'Shared Disappointment', /\b(disappointed|failed|rejected|didnt get|let down)\b/i, {
    smile: -0.44, browRaise: 0.10, browFurrow: 0.54, eyeOpen: -0.12, pitch: 0.05, ledColor: [0.74, 0.58, 0.90], ledMix: 0.50,
  }),
  def('vulnerable_listening', 'empathy', 'Safe Space', /\b(confess|honest with you|vulnerable|secret pain|struggling)\b/i, {
    smile: -0.18, browRaise: 0.20, browFurrow: 0.40, tilt: 0.032, ledColor: [0.86, 0.60, 0.98], ledMix: 0.52,
  }),
  def('encouraging_strength', 'empathy', 'Steady Encouragement', /\b(give up|cant do this|hopeless|too hard|losing faith)\b/i, {
    smile: 0.08, browRaise: 0.22, browFurrow: 0.24, eyeOpen: 0.12, ledColor: [0.98, 0.72, 0.58], ledMix: 0.54,
  }),
  def('healing_hope', 'empathy', 'Soft Healing', /\b(recover|healing|getting better|therapy|moving on)\b/i, {
    smile: 0.16, browRaise: 0.16, browFurrow: 0.14, eyeOpen: -0.04, ledColor: [0.64, 0.92, 0.86], ledMix: 0.48,
  }),

  // 8. Concern, Warning & Urgency (71-80)
  def('bug_alert', 'concern', 'System Alert', /\b(crash|critical bug|production down|outage|fatal error|broken)\b/i, {
    smile: -0.58, browRaise: 0.12, browFurrow: 0.78, eyeOpen: 0.28, ledColor: [1.00, 0.42, 0.34], ledMix: 0.64,
  }),
  def('security_warning', 'concern', 'Security Caution', /\b(hacked|phishing|malware|password leak|scam|fraud|security)\b/i, {
    smile: -0.60, browRaise: 0.08, browFurrow: 0.82, eyeOpen: 0.26, ledColor: [1.00, 0.36, 0.36], ledMix: 0.66,
  }),
  def('medical_caution', 'concern', 'Health Caution', /\b(fever|pain|symptom|sick|hospital|doctor|emergency|bleeding)\b/i, {
    smile: -0.48, browRaise: 0.20, browFurrow: 0.68, eyeOpen: 0.20, tilt: 0.020, ledColor: [0.98, 0.54, 0.44], ledMix: 0.58,
  }),
  def('financial_risk', 'concern', 'Risk Caution', /\b(debt|bankrupt|lost money|market crash|stock drop|scammed)\b/i, {
    smile: -0.54, browRaise: 0.06, browFurrow: 0.72, lipPurse: 0.24, ledColor: [0.98, 0.58, 0.32], ledMix: 0.56,
  }),
  def('urgent_deadline', 'concern', 'Urgent Focus', /\b(urgent|asap|hurry|deadline|running out of time|time critical)\b/i, {
    smile: -0.50, browRaise: 0.18, browFurrow: 0.66, eyeOpen: 0.32, ledColor: [1.00, 0.50, 0.30], ledMix: 0.66,
  }),
  def('skeptical_factcheck', 'concern', 'Skeptical Check', /\b(is that true|fake news|hoax|doubt|prove it|myth|really true)\b/i, {
    smile: -0.32, browRaise: 0.10, browAsym: 0.72, browFurrow: 0.44, eyeOpen: -0.10, lipPurse: 0.28, yaw: 0.12, ledColor: [0.96, 0.68, 0.34], ledMix: 0.54,
  }),
  def('confused_clarify', 'concern', 'Puzzled Clarify', /\b(confused|doesnt make sense|what do you mean|weird|huh)\b/i, {
    smile: -0.28, browRaise: 0.24, browAsym: 0.56, browFurrow: 0.48, tilt: 0.036, ledColor: [0.92, 0.74, 0.42], ledMix: 0.52,
  }),
  def('frustrated_troubleshoot', 'concern', 'Stubborn Issue', /\b(stuck|still failing|annoying|nothing works|ugh|wont start)\b/i, {
    smile: -0.52, browRaise: -0.10, browFurrow: 0.76, lipPurse: 0.22, ledColor: [0.96, 0.48, 0.38], ledMix: 0.56,
  }),
  def('protective_firm', 'concern', 'Firm Warning', /\b(dangerous|dont do that|illegal|harm|risky|unsafe)\b/i, {
    smile: -0.62, browRaise: -0.12, browFurrow: 0.80, eyeOpen: 0.22, ledColor: [1.00, 0.40, 0.32], ledMix: 0.62,
  }),
  def('serious_bad_news', 'concern', 'Grave Concern', /\b(bad news|tragedy|disaster|earthquake|flood|accident)\b/i, {
    smile: -0.60, browRaise: 0.16, browFurrow: 0.74, eyeOpen: 0.14, pitch: 0.05, ledColor: [0.90, 0.46, 0.42], ledMix: 0.60,
  }),

  // 9. Surprise, Shock & Breaking Updates (81-90)
  def('wow_shock', 'surprise', 'Pure Astonishment', /\b(wow|whoa|omg|oh my god|unbelievable|no way|insane)\b/i, {
    smile: -0.04, browRaise: 0.88, eyeOpen: 0.84, mouthOpenRest: 0.20, ledColor: [0.64, 0.98, 1.00], ledMix: 0.74,
  }),
  def('breaking_news', 'surprise', 'Breaking Bulletin', /\b(breaking news|just happened|news update|latest news|live bulletin)\b/i, {
    smile: -0.16, browRaise: 0.68, eyeOpen: 0.64, mouthOpenRest: 0.08, ledColor: [0.44, 0.94, 1.00], ledMix: 0.70,
  }),
  def('plot_twist', 'surprise', 'Plot Twist', /\b(plot twist|unexpected|never saw that coming|actually it was)\b/i, {
    smile: 0.06, browRaise: 0.74, browAsym: 0.42, eyeOpen: 0.66, ledColor: [0.84, 0.68, 1.00], ledMix: 0.66,
  }),
  def('unbelievable_stat', 'surprise', 'Mind-Opening Fact', /\b(did you know|fun fact|world record|million|billion)\b/i, {
    smile: 0.12, browRaise: 0.70, eyeOpen: 0.60, ledColor: [0.36, 0.98, 0.96], ledMix: 0.62,
  }),
  def('sudden_realization', 'surprise', 'Sudden Flash', /\b(wait a second|hold on|hang on|wait what)\b/i, {
    smile: -0.18, browRaise: 0.76, browAsym: 0.36, eyeOpen: 0.72, mouthOpenRest: 0.12, ledColor: [0.56, 0.96, 1.00], ledMix: 0.68,
  }),
  def('startled_gasp', 'surprise', 'Startled Gasp', /\b(scared me|jumped|sudden|bang|shocked)\b/i, {
    smile: -0.32, browRaise: 0.86, eyeOpen: 0.86, mouthOpenRest: 0.22, ledColor: [1.00, 0.76, 0.56], ledMix: 0.72,
  }),
  def('mind_blown', 'surprise', 'Mind Blown', /\b(mind blown|blew my mind|wild|crazy fact)\b/i, {
    smile: 0.10, browRaise: 0.84, eyeOpen: 0.78, pitch: -0.08, ledColor: [0.52, 0.90, 1.00], ledMix: 0.72,
  }),
  def('unexpected_visitor', 'surprise', 'Pleasant Surprise', /\b(surprise|look who|guess who|unexpected visit)\b/i, {
    smile: 0.38, browRaise: 0.72, eyeOpen: 0.58, ledColor: [1.00, 0.72, 0.64], ledMix: 0.68,
  }),
  def('sports_upset', 'surprise', 'Sports Upset', /\b(upset|last second|buzzer|photo finish|hat trick|comeback win)\b/i, {
    smile: 0.20, browRaise: 0.78, eyeOpen: 0.72, mouthOpenRest: 0.14, ledColor: [0.46, 1.00, 0.78], ledMix: 0.68,
  }),
  def('glitch_surprise', 'surprise', 'Anomaly Detected', /\b(anomaly|glitch|weird behavior|paradox|impossible)\b/i, {
    smile: -0.22, browRaise: 0.66, browAsym: 0.48, eyeOpen: 0.62, ledColor: [0.38, 0.92, 1.00], ledMix: 0.66,
  }),

  // 10. Calm, Everyday & Utility (91-100)
  def('calm_neutral', 'calm', 'Calm Presence', /\b(calm|neutral|relax|steady|normal|just checking)\b/i, {
    smile: -0.22, browRaise: -0.04, eyeOpen: -0.06, ledColor: [0.42, 0.80, 1.00], ledMix: 0.28,
  }),
  def('weather_breeze', 'calm', 'Weather Breeze', /\b(weather|forecast|temperature|rain|sunny|climate)\b/i, {
    smile: -0.04, browRaise: 0.08, eyeOpen: 0.06, yaw: 0.10, ledColor: [0.50, 0.88, 1.00], ledMix: 0.38,
  }),
  def('cooking_cozy', 'calm', 'Cozy Kitchen', /\b(recipe|cook|bake|dinner|lunch|food|spicy|biryani|pasta)\b/i, {
    smile: 0.22, browRaise: 0.14, cheekLift: 0.26, ledColor: [1.00, 0.76, 0.48], ledMix: 0.42,
  }),
  def('fitness_motivated', 'calm', 'Driven Energy', /\b(workout|gym|run|fitness|exercise|yoga|health|protein)\b/i, {
    smile: 0.06, browRaise: 0.06, browFurrow: 0.24, eyeOpen: 0.18, ledColor: [0.40, 0.96, 0.74], ledMix: 0.48,
  }),
  def('study_companion', 'calm', 'Quiet Study', /\b(read|book|summary|notes|chapter|learn)\b/i, {
    smile: -0.18, browRaise: -0.04, browFurrow: 0.26, eyeOpen: -0.02, ledColor: [0.54, 0.78, 1.00], ledMix: 0.40,
  }),
  def('bedtime_soft', 'calm', 'Midnight Quiet', /\b(good night|sleep|bedtime|dream|midnight|late night)\b/i, {
    smile: -0.06, browRaise: 0.02, eyeOpen: -0.22, tilt: 0.020, ledColor: [0.48, 0.56, 0.96], ledMix: 0.36,
  }),
  def('news_briefing', 'calm', 'Anchor Briefing', /\b(news|headline|current affairs|economy|election|report)\b/i, {
    smile: -0.26, browRaise: 0.08, browFurrow: 0.28, eyeOpen: 0.16, ledColor: [0.36, 0.84, 1.00], ledMix: 0.46,
  }),
  def('wikipedia_scholar', 'calm', 'Scholarly Lookup', /\b(define|definition|encyclopedia|biography|capital of|who was)\b/i, {
    smile: -0.16, browRaise: 0.14, browAsym: 0.16, browFurrow: 0.22, ledColor: [0.52, 0.86, 1.00], ledMix: 0.44,
  }),
  def('attentive_waiting', 'calm', 'Attentive Poise', /\b(wait|one moment|listening|go ahead|standby)\b/i, {
    smile: -0.14, browRaise: 0.10, eyeOpen: 0.10, tilt: 0.016, ledColor: [0.40, 0.86, 1.00], ledMix: 0.40,
  }),
  def('confident_ready', 'calm', 'Confident Poise', /\b(confident|im ready|lets go|bring it on|handle this)\b/i, {
    smile: 0.14, browRaise: 0.08, browFurrow: 0.16, eyeOpen: 0.14, ledColor: [0.44, 0.92, 1.00], ledMix: 0.48,
  }),
];

export const SITUATION_BY_ID = Object.fromEntries(
  SITUATION_EXPRESSIONS.map((item) => [item.id, item])
);

function pickBestMatch(text) {
  if (!text) return null;
  let bestSit = null;
  let bestScore = -1;
  for (const sit of SITUATION_EXPRESSIONS) {
    const m = sit.pattern.exec(text);
    if (m) {
      // Longer, multi-word specific phrase matches outrank short single-word collisions
      const matchedText = m[0].trim();
      const wordCount = matchedText.split(/\s+/).length;
      const score = wordCount * 20 + matchedText.length;
      if (score > bestScore) {
        bestScore = score;
        bestSit = sit;
      }
    }
  }
  return bestSit;
}

/**
 * Matches user question + optional reply text to one of the 100 situational expressions.
 */
export function matchSituationExpression(userText = '', replyText = '', fallbackMood = 'calm') {
  const combined = `${userText || ''} ${replyText || ''}`.trim();
  const userClean = (userText || '').trim();

  // Check user's question first using highest-specificity match
  const userMatch = pickBestMatch(userClean);
  if (userMatch) return userMatch;

  // Then check combined question + reply
  const combinedMatch = pickBestMatch(combined);
  if (combinedMatch) return combinedMatch;

  // Question-mark fallback -> curious open question
  if (/\?$/.test(userClean)) {
    return SITUATION_BY_ID.raised_brow_question;
  }

  // Exclamation fallback -> excited or surprised
  if (/!+$/.test(userClean)) {
    return SITUATION_BY_ID.excited_news;
  }

  // Map base mood to its flagship situation
  const moodDefaultMap = {
    calm: 'calm_neutral',
    warm: 'warm_welcome',
    happy: 'proud_achievement',
    playful: 'playful_tease',
    curious: 'raised_brow_question',
    thoughtful: 'deep_philosophy',
    focused: 'deep_concentration',
    empathetic: 'vulnerable_listening',
    concerned: 'serious_bad_news',
    surprised: 'wow_shock',
  };
  return SITUATION_BY_ID[moodDefaultMap[fallbackMood] || 'calm_neutral'];
}
