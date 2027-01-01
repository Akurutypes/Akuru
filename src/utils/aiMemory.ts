export type AiPreferredLanguage = 'auto' | 'english' | 'sinhala' | 'singlish';
export type AiAnswerStyle = 'balanced' | 'concise' | 'detailed';

export interface AiMemoryNote {
  id: string;
  text: string;
  createdAt: number;
}

export interface AiMemoryState {
  enabled: boolean;
  preferredLanguage: AiPreferredLanguage;
  answerStyle: AiAnswerStyle;
  notes: AiMemoryNote[];
}

export interface AiMemoryPayload {
  preferredLanguage: AiPreferredLanguage;
  answerStyle: AiAnswerStyle;
  notes: string[];
}

export const AI_MEMORY_STORAGE_KEY = 'akuru_ai_memory_v1';
const MAX_NOTES = 18;
const MAX_NOTE_CHARS = 160;

const SENSITIVE_MEMORY_RE =
  /(api[_\s-]?key|password|passcode|secret|token|credit\s*card|cvv|pin\b|otp\b|sk-[a-z0-9]|gsk_[a-z0-9]|nvapi-|aiza[a-z0-9])/i;

export const DEFAULT_AI_MEMORY: AiMemoryState = {
  enabled: true,
  preferredLanguage: 'auto',
  answerStyle: 'balanced',
  notes: [],
};

export function loadAiMemory(): AiMemoryState {
  try {
    const raw = localStorage.getItem(AI_MEMORY_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_MEMORY;
    const parsed = JSON.parse(raw) as Partial<AiMemoryState>;
    const preferredLanguage: AiPreferredLanguage =
      parsed.preferredLanguage === 'english' ||
      parsed.preferredLanguage === 'sinhala' ||
      parsed.preferredLanguage === 'singlish'
        ? parsed.preferredLanguage
        : 'auto';
    const answerStyle: AiAnswerStyle =
      parsed.answerStyle === 'concise' || parsed.answerStyle === 'detailed'
        ? parsed.answerStyle
        : 'balanced';
    const notes: AiMemoryNote[] = Array.isArray(parsed.notes)
      ? parsed.notes
          .filter(
            (n): n is AiMemoryNote =>
              Boolean(n) &&
              typeof n.id === 'string' &&
              typeof n.text === 'string' &&
              n.text.trim().length > 0
          )
          .slice(0, MAX_NOTES)
          .map((n) => ({
            id: n.id,
            text: n.text.trim().slice(0, MAX_NOTE_CHARS),
            createdAt: typeof n.createdAt === 'number' ? n.createdAt : Date.now(),
          }))
      : [];
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      preferredLanguage,
      answerStyle,
      notes,
    };
  } catch {
    return DEFAULT_AI_MEMORY;
  }
}

export function saveAiMemory(memory: AiMemoryState): void {
  try {
    localStorage.setItem(AI_MEMORY_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Ignore storage quota issues
  }
}

function sanitizeMemoryText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_CHARS);
}

function addMemoryNote(state: AiMemoryState, rawText: string): AiMemoryState {
  const clean = sanitizeMemoryText(rawText);
  if (!clean || SENSITIVE_MEMORY_RE.test(clean)) return state;
  const lower = clean.toLowerCase();
  if (state.notes.some((n) => n.text.toLowerCase() === lower)) return state;
  const nextNote: AiMemoryNote = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: clean,
    createdAt: Date.now(),
  };
  return {
    ...state,
    notes: [nextNote, ...state.notes].slice(0, MAX_NOTES),
  };
}

export function buildMemoryPayload(state: AiMemoryState): AiMemoryPayload | undefined {
  if (!state.enabled) return undefined;
  const hasPrefs =
    state.preferredLanguage !== 'auto' ||
    state.answerStyle !== 'balanced' ||
    state.notes.length > 0;
  if (!hasPrefs) return undefined;
  return {
    preferredLanguage: state.preferredLanguage,
    answerStyle: state.answerStyle,
    notes: state.notes.slice(0, MAX_NOTES).map((n) => n.text),
  };
}

export interface AutoMemoryDetection {
  nextState: AiMemoryState;
  savedLabel?: string;
}

/**
 * Automatically learns, updates, or forgets user preferences purely through chat
 * (no separate Memory buttons needed). Never stores passwords, keys, or secrets.
 */
export function detectExplicitMemory(
  state: AiMemoryState,
  rawPrompt: string
): AutoMemoryDetection {
  if (!state.enabled) return { nextState: state };
  const text = rawPrompt.trim();
  if (text.length < 5 || text.length > 280 || SENSITIVE_MEMORY_RE.test(text)) {
    return { nextState: state };
  }

  // Clear all memory cue
  if (
    /\b(?:forget everything|clear (?:my )?memory|delete (?:all )?(?:my )?memor(?:y|ies)|reset (?:my )?preferences)\b/i.test(
      text
    )
  ) {
    return {
      nextState: { ...DEFAULT_AI_MEMORY, enabled: true },
      savedLabel: 'Cleared saved memory',
    };
  }

  // Forget specific topic cue
  const forgetMatch = /\bforget (?:about|that)?\s+([a-z0-9\u0D80-\u0DFF\s'-]{3,40})[.!?]*$/i.exec(
    text
  );
  if (forgetMatch && forgetMatch[1]) {
    const needle = forgetMatch[1].trim().toLowerCase();
    const filtered = state.notes.filter((n) => !n.text.toLowerCase().includes(needle));
    if (filtered.length !== state.notes.length) {
      return {
        nextState: { ...state, notes: filtered },
        savedLabel: 'Updated memory',
      };
    }
  }

  let next = state;
  let savedLabel: string | undefined;

  // Explicit remember cues ("remember that ...", "don't forget ...", "keep in mind ...")
  const remMatch =
    /^(?:please\s+)?(?:remember|don't forget|dont forget|keep in mind)(?:\s+that)?\s+(.+?)[.!]*$/i.exec(
      text
    );
  if (remMatch && remMatch[1]) {
    const updated = addMemoryNote(next, remMatch[1]);
    if (updated !== next) {
      next = updated;
      savedLabel = 'Remembered';
    }
  }

  // Name cue
  const nameMatch =
    /\b(?:call me|my name is)\s+([A-Za-z\u0D80-\u0DFF][A-Za-z\u0D80-\u0DFF\s'-]{1,28}?)(?:[.!,]|$)/i.exec(
      text
    );
  if (nameMatch && nameMatch[1]) {
    const note = `User's name is ${nameMatch[1].trim()}`;
    const updated = addMemoryNote(next, note);
    if (updated !== next) {
      next = updated;
      savedLabel = `Remembered your name`;
    }
  }

  // Natural profile/context cues ("i live in ...", "i'm from ...", "i am learning ...", "i work as ...")
  const profileMatch =
    /\b(i live in|i'?m from|i am from|i'?m learning|i am learning|i work as|i study)\s+([A-Za-z0-9\u0D80-\u0DFF\s'-]{2,45}?)(?:[.!,]|$)/i.exec(
      text
    );
  if (profileMatch && profileMatch[1] && profileMatch[2]) {
    const fact = `User said: ${profileMatch[1].trim()} ${profileMatch[2].trim()}`;
    const updated = addMemoryNote(next, fact);
    if (updated !== next) {
      next = updated;
      savedLabel = 'Saved preference';
    }
  }

  // Language preference cues
  if (/\b(?:always|please|only|prefer)\s+(?:reply|respond|answer|talk|chat)?\s*(?:in\s+)?sinhala\b/i.test(text)) {
    if (next.preferredLanguage !== 'sinhala') {
      next = { ...next, preferredLanguage: 'sinhala' };
      savedLabel = 'Will reply in Sinhala';
    }
  } else if (
    /\b(?:always|please|only|prefer)\s+(?:reply|respond|answer|talk|chat)?\s*(?:in\s+)?singlish\b/i.test(
      text
    )
  ) {
    if (next.preferredLanguage !== 'singlish') {
      next = { ...next, preferredLanguage: 'singlish' };
      savedLabel = 'Will reply in Singlish';
    }
  } else if (
    /\b(?:always|please|only|prefer)\s+(?:reply|respond|answer|talk|chat)?\s*(?:in\s+)?english\b/i.test(
      text
    )
  ) {
    if (next.preferredLanguage !== 'english') {
      next = { ...next, preferredLanguage: 'english' };
      savedLabel = 'Will reply in English';
    }
  }

  // Style preference cues
  if (
    /\b(?:always|prefer|keep|give)\s+(?:me\s+)?(?:answers?|replies|responses?)?\s*(?:short|brief|concise)\b/i.test(
      text
    )
  ) {
    if (next.answerStyle !== 'concise') {
      next = { ...next, answerStyle: 'concise' };
      savedLabel = 'Will keep answers concise';
    }
  } else if (
    /\b(?:always|prefer|give)\s+(?:me\s+)?(?:detailed|step[- ]by[- ]step|in[- ]depth)\s+(?:answers?|replies|responses?|explanations?)\b/i.test(
      text
    )
  ) {
    if (next.answerStyle !== 'detailed') {
      next = { ...next, answerStyle: 'detailed' };
      savedLabel = 'Will give detailed answers';
    }
  }

  return { nextState: next, savedLabel };
}
