import {
  AI_CHATS_STORAGE_KEY,
  AI_MAX_AUDIO_BYTES,
  AI_MAX_STORED_CHATS,
  AI_MAX_TEXT_FILE_BYTES,
  AI_WORKER_URL,
  TEXT_FILE_EXT_RE,
} from '../config/aiConfig';
import type { AiMemoryPayload } from './aiMemory';
import type { AiLocationPayload } from './aiLocation';

export type AttachmentKind = 'image' | 'audio' | 'file';

export interface AiAttachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  audioBase64?: string;
  textContent?: string;
}

export interface AiSource {
  title: string;
  url: string;
}

export interface AiSuggestion {
  label: string;
  prompt: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  error?: boolean;
  sources?: AiSource[];
  suggestions?: (AiSuggestion | string)[];
  feedback?: 'up' | 'down';
  generatedImage?: {
    dataUrl: string;
    prompt: string;
    aspectRatio: string;
    quality: 'standard' | 'high';
  };
  limitReached?: boolean;
  attachments?: {
    id: string;
    kind: AttachmentKind;
    name: string;
    previewUrl?: string;
    size: number;
  }[];
}

export interface AiChatThread {
  id: string;
  title: string;
  messages: AiMessage[];
  updatedAt: number;
}

export function createAiThread(): AiChatThread {
  return {
    id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New chat',
    messages: [],
    updatedAt: Date.now(),
  };
}

export function deriveAiTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}

export function loadAiThreads(): AiChatThread[] {
  try {
    const raw = localStorage.getItem(AI_CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is AiChatThread =>
          Boolean(t) &&
          typeof t.id === 'string' &&
          typeof t.title === 'string' &&
          Array.isArray(t.messages)
      )
      .slice(0, AI_MAX_STORED_CHATS);
  } catch {
    return [];
  }
}

let transcribeEndpointMissing = false;
let ttsEndpointMissing = false;

export async function transcribeAudioClip(
  audioBase64: string,
  audioMimeType: string,
  language?: string
): Promise<{ text: string; unavailable?: boolean }> {
  const baseUrl = AI_WORKER_URL.replace(/\/+$/, '');
  const cleanMime = (audioMimeType.split(';')[0] || 'audio/webm').trim();
  const endpoint = `${baseUrl}/transcribe`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 11000);

  try {
    if (!transcribeEndpointMissing) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          audioMimeType: cleanMime,
          ...(language ? { language } : {}),
        }),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = (await res.json()) as { text?: string };
        const txt = typeof data?.text === 'string' ? data.text.trim() : '';
        return { text: txt };
      }

      if (res.status === 413 || res.status === 502) {
        return { text: '' };
      }

      if (res.status === 404 || res.status === 405) {
        transcribeEndpointMissing = true;
      } else {
        return { text: '', unavailable: true };
      }
    }

    // Fallback for older Worker deployments where /transcribe isn't deployed yet
    const fallbackRes = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'groq',
        stream: false,
        webSearch: false,
        audioBase64,
        audioMimeType: cleanMime,
        messages: [
          {
            role: 'user',
            content:
              'Transcribe the exact spoken words in this audio clip verbatim. Reply ONLY with the exact spoken words, nothing else.',
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!fallbackRes.ok) {
      return { text: '', unavailable: true };
    }

    const data = (await fallbackRes.json()) as { response?: string };
    const raw = typeof data?.response === 'string' ? data.response : '';
    if (!raw.trim() || /couldn[’']?t detect clear speech/i.test(raw)) {
      return { text: '' };
    }

    const headerMatch = raw.match(/\*\*Transcript:\*\*\s*\n((?:\s*>[^\n]*\n?)+)/i);
    const extracted = headerMatch
      ? headerMatch[1]
          .split('\n')
          .map((line) => line.replace(/^\s*>\s?/, ''))
          .join(' ')
      : raw;

    const cleaned = extracted.replace(/^["'`]+|["'`]+$/g, '').trim();
    return { text: cleaned };
  } catch {
    return { text: '', unavailable: true };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function requestNeuralTts(opts: {
  text: string;
  lang: 'en-US' | 'si-LK';
  voice: 'female' | 'male' | 'warm' | 'clear';
  signal?: AbortSignal;
}): Promise<{ buffer: ArrayBuffer; engine: string } | null> {
  if (ttsEndpointMissing) return null;
  const baseUrl = AI_WORKER_URL.replace(/\/+$/, '');
  if (!baseUrl) return null;
  const text = opts.text.trim().slice(0, 850);
  if (!text) return null;

  try {
    const res = await fetch(`${baseUrl}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        lang: opts.lang,
        voice: opts.voice,
      }),
      signal: opts.signal,
    });

    if (!res.ok) {
      if (res.status === 404 || res.status === 405) {
        ttsEndpointMissing = true;
      }
      return null;
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('audio/') && !ct.includes('octet-stream')) {
      ttsEndpointMissing = true;
      return null;
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength < 256) return null;
    const engine = res.headers.get('X-Akuru-Tts') || 'hd';
    return { buffer, engine };
  } catch {
    return null;
  }
}

export function saveAiThreads(threads: AiChatThread[]): void {
  try {
    localStorage.setItem(
      AI_CHATS_STORAGE_KEY,
      JSON.stringify(threads.slice(0, AI_MAX_STORED_CHATS))
    );
  } catch {
    try {
      const compact = threads.slice(0, AI_MAX_STORED_CHATS).map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          ...m,
          generatedImage: undefined,
          attachments: m.attachments?.map(({ previewUrl: _drop, ...rest }) => rest),
        })),
      }));
      localStorage.setItem(AI_CHATS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota failure gracefully
    }
  }
}

export function isAiWorkerConfigured(): boolean {
  return AI_WORKER_URL.trim().length > 0;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file: File, maxDim = 1024, quality = 0.82): Promise<string> {
  const originalUrl = await readAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(originalUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(originalUrl);
    img.src = originalUrl;
  });
}

export async function processSelectedFile(file: File): Promise<AiAttachment> {
  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (file.type.startsWith('image/')) {
    const dataUrl = await compressImageToDataUrl(file, 1024, 0.82);
    return {
      id,
      kind: 'image',
      name: file.name || 'image.jpg',
      mimeType: 'image/jpeg',
      size: file.size,
      dataUrl,
    };
  }

  if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|webm|flac|aac)$/i.test(file.name)) {
    if (file.size > AI_MAX_AUDIO_BYTES) {
      throw new Error(`Audio file "${file.name}" is larger than 4 MB. Please use a shorter clip.`);
    }
    const dataUrl = await readAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    const audioBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
    return {
      id,
      kind: 'audio',
      name: file.name || 'audio.mp3',
      mimeType: file.type || 'audio/mpeg',
      size: file.size,
      audioBase64,
    };
  }

  if (
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    file.type === 'application/xml' ||
    TEXT_FILE_EXT_RE.test(file.name)
  ) {
    const text = await file.text();
    const sliced =
      text.length > AI_MAX_TEXT_FILE_BYTES
        ? `${text.slice(0, AI_MAX_TEXT_FILE_BYTES)}\n\n[...file truncated at 24 KB...]`
        : text;
    return {
      id,
      kind: 'file',
      name: file.name || 'note.txt',
      mimeType: file.type || 'text/plain',
      size: file.size,
      textContent: sliced,
    };
  }

  throw new Error(
    `"${file.name}" isn’t supported yet. Please attach an image, audio clip (≤ 4 MB), or text/code file.`
  );
}

interface StreamChatOptions {
  messages: { role: 'user' | 'assistant'; content: string }[];
  imageBase64?: string;
  audioBase64?: string;
  audioMimeType?: string;
  memory?: AiMemoryPayload;
  location?: AiLocationPayload;
  signal: AbortSignal;
  onToken: (fullText: string) => void;
  onSources?: (sources: AiSource[]) => void;
  onSuggestions?: (suggestions: AiSuggestion[]) => void;
}

const CODE_HINT_RE =
  /(```|function\s+|const\s+|let\s+|var\s+|import\s+|class\s+|def\s+|SELECT\s+|<\w+>|debug|bug|error|stack trace|compile|typescript|javascript|python|react|node\.?js|html|css|sql|java\b|c\+\+|php|regex|api\b|code\b|script\b|algorithm)/i;
const SINHALA_UNICODE_RE = /[\u0D80-\u0DFF]/;

function pickSmartCandidates(
  latestPrompt: string,
  hasImage: boolean,
  hasAudio: boolean
): string[] {
  if (hasImage) {
    return ['openrouter', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'gemini'];
  }
  if (hasAudio) {
    return ['groq', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'gemini'];
  }
  if (CODE_HINT_RE.test(latestPrompt)) {
    return ['groq', 'nvidia', 'openrouter', '@cf/qwen/qwen2.5-coder-32b-instruct'];
  }
  if (SINHALA_UNICODE_RE.test(latestPrompt)) {
    return ['groq', 'nvidia', '@cf/google/gemma-4-26b-a4b-it', 'openrouter'];
  }
  return ['groq', 'nvidia', 'openrouter', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
}

function extractChunkText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const obj = payload as Record<string, unknown>;
  if (typeof obj.response === 'string') return obj.response;
  if (typeof obj.description === 'string') return obj.description;
  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const first = obj.choices[0] as Record<string, unknown>;
    if (first?.delta && typeof (first.delta as Record<string, unknown>).content === 'string') {
      return (first.delta as Record<string, unknown>).content as string;
    }
    if (first?.message && typeof (first.message as Record<string, unknown>).content === 'string') {
      return (first.message as Record<string, unknown>).content as string;
    }
  }
  if (typeof obj.reply === 'string') return obj.reply;
  return '';
}

function sanitizeSources(raw: unknown): AiSource[] {
  if (!Array.isArray(raw)) return [];
  const out: AiSource[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.url !== 'string' || typeof obj.title !== 'string') continue;
    try {
      const parsed = new URL(obj.url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const title = obj.title.trim().slice(0, 120);
      if (!title) continue;
      out.push({ title, url: parsed.toString() });
    } catch {
      // skip invalid url
    }
  }
  return out.slice(0, 5);
}

const SUGGESTIONS_BLOCK_RE = /<!--\s*SUGGESTIONS\s*:\s*(\[[\s\S]*?\])\s*-->/i;
const PARTIAL_SUGGESTION_TAIL_RE = /<!--(?:\s*S(?:U(?:G(?:G(?:E(?:S(?:T(?:I(?:O(?:N(?:S[\s\S]*)?)?)?)?)?)?)?)?)?)?)?$/i;

function convertLegacyQuestionToStatement(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  const stripped = clean
    .replace(/^(want to|would you like to|do you want to|should we)\s+/i, '')
    .replace(/\?+$/, '')
    .trim();
  if (stripped && stripped !== clean.replace(/\?+$/, '').trim()) {
    return `I want to ${stripped}.`;
  }
  return clean;
}

function splitSuggestionsFromReply(raw: string): {
  cleanText: string;
  suggestions: AiSuggestion[];
} {
  let suggestions: AiSuggestion[] = [];
  let cleanText = raw;

  const fullMatch = SUGGESTIONS_BLOCK_RE.exec(cleanText);
  if (fullMatch) {
    try {
      const parsed = JSON.parse(fullMatch[1]);
      if (Array.isArray(parsed)) {
        const normalized: AiSuggestion[] = [];
        for (const item of parsed) {
          if (normalized.length >= 2) break;
          if (typeof item === 'string') {
            const label = item.replace(/\s+/g, ' ').trim().slice(0, 72);
            if (label.length >= 4) {
              normalized.push({
                label,
                prompt: convertLegacyQuestionToStatement(label).slice(0, 100),
              });
            }
          } else if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            const label =
              typeof obj.label === 'string' ? obj.label.replace(/\s+/g, ' ').trim().slice(0, 72) : '';
            const prompt =
              typeof obj.prompt === 'string' ? obj.prompt.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
            if (label.length >= 4 && prompt.length >= 4) {
              normalized.push({ label, prompt });
            }
          }
        }
        suggestions = normalized;
      }
    } catch {
      // Ignore malformed suggestion JSON gracefully
    }
    cleanText = cleanText.replace(SUGGESTIONS_BLOCK_RE, '');
  }

  // Hide any partial trailing "<!--SUG..." comment while streaming
  cleanText = cleanText.replace(PARTIAL_SUGGESTION_TAIL_RE, '').trimEnd();

  return { cleanText, suggestions };
}

async function fetchOneAttempt(
  endpoint: string,
  payload: Record<string, unknown>,
  outerSignal: AbortSignal,
  onToken: (fullText: string) => void,
  onSources: ((sources: AiSource[]) => void) | undefined,
  onSuggestions: ((suggestions: AiSuggestion[]) => void) | undefined,
  timeoutMs: number
): Promise<string> {
  const attemptController = new AbortController();
  let timedOut = false;
  const onOuterAbort = () => attemptController.abort();
  outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    attemptController.abort();
  }, timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: attemptController.signal,
    });

    if (!res.ok) {
      let msg = `Server returned status ${res.status}.`;
      try {
        const errData = (await res.json()) as { error?: string };
        if (typeof errData?.error === 'string' && errData.error.trim()) {
          msg = errData.error.trim();
        }
      } catch {
        // Keep status message
      }
      throw new Error(msg);
    }

    const contentType = res.headers.get('content-type') || '';

    if (contentType.includes('text/event-stream') && res.body) {
      window.clearTimeout(timer); // Connected & streaming; let the reply finish cleanly
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr) as Record<string, unknown>;
            if (parsed.sources && onSources) {
              const cleaned = sanitizeSources(parsed.sources);
              if (cleaned.length > 0) onSources(cleaned);
            }
            const delta = extractChunkText(parsed);
            if (delta) {
              accumulated += delta;
              const { cleanText, suggestions } = splitSuggestionsFromReply(accumulated);
              onToken(cleanText);
              if (suggestions.length > 0 && onSuggestions) {
                onSuggestions(suggestions);
              }
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }

      const finalSplit = splitSuggestionsFromReply(accumulated);
      if (finalSplit.suggestions.length > 0 && onSuggestions) {
        onSuggestions(finalSplit.suggestions);
      }
      if (!finalSplit.cleanText.trim()) {
        throw new Error('Empty response received.');
      }
      onToken(finalSplit.cleanText);
      return finalSplit.cleanText;
    }

    const data = (await res.json()) as Record<string, unknown>;
    if (data?.sources && onSources) {
      const cleaned = sanitizeSources(data.sources);
      if (cleaned.length > 0) onSources(cleaned);
    }
    const rawText = extractChunkText(data);
    const { cleanText, suggestions } = splitSuggestionsFromReply(rawText);
    const serverSuggestions: AiSuggestion[] = Array.isArray(data?.suggestions)
      ? (data.suggestions as unknown[])
          .reduce<AiSuggestion[]>((acc, item) => {
            if (acc.length >= 2) return acc;
            if (typeof item === 'string') {
              const label = item.replace(/\s+/g, ' ').trim().slice(0, 72);
              if (label.length >= 4) {
                acc.push({
                  label,
                  prompt: convertLegacyQuestionToStatement(label).slice(0, 100),
                });
              }
            } else if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const label =
                typeof obj.label === 'string'
                  ? obj.label.replace(/\s+/g, ' ').trim().slice(0, 72)
                  : '';
              const prompt =
                typeof obj.prompt === 'string'
                  ? obj.prompt.replace(/\s+/g, ' ').trim().slice(0, 100)
                  : '';
              if (label.length >= 4 && prompt.length >= 4) {
                acc.push({ label, prompt });
              }
            }
            return acc;
          }, [])
      : [];
    const finalSuggestions = suggestions.length > 0 ? suggestions : serverSuggestions;
    if (finalSuggestions.length > 0 && onSuggestions) {
      onSuggestions(finalSuggestions);
    }
    if (!cleanText.trim()) {
      throw new Error('Empty response received.');
    }
    onToken(cleanText);
    return cleanText;
  } catch (err) {
    if (outerSignal.aborted) throw err;
    if (timedOut) {
      throw new Error('Slow response.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    outerSignal.removeEventListener('abort', onOuterAbort);
  }
}

export async function streamAiReply({
  messages,
  imageBase64,
  audioBase64,
  audioMimeType,
  memory,
  location,
  signal,
  onToken,
  onSources,
  onSuggestions,
}: StreamChatOptions): Promise<string> {
  const endpoint = AI_WORKER_URL.trim();
  if (!endpoint) {
    throw new Error('AI_NOT_CONFIGURED');
  }

  const hasImage = Boolean(imageBase64);
  const hasAudio = Boolean(audioBase64);
  const hasMedia = hasImage || hasAudio;
  const latestPrompt = messages[messages.length - 1]?.content || '';
  const candidates = pickSmartCandidates(latestPrompt, hasImage, hasAudio);

  for (let i = 0; i < candidates.length; i++) {
    const targetModel = candidates[i];
    const isLast = i === candidates.length - 1;
    const timeoutMs = hasMedia ? (isLast ? 20000 : 12000) : isLast ? 15000 : 9500;

    try {
      return await fetchOneAttempt(
        endpoint,
        {
          model: targetModel,
          messages: messages.slice(-16),
          stream: !hasMedia,
          ...(memory ? { memory } : {}),
          ...(location ? { location } : {}),
          ...(imageBase64 ? { imageBase64 } : {}),
          ...(audioBase64 ? { audioBase64, audioMimeType } : {}),
        },
        signal,
        onToken,
        onSources,
        onSuggestions,
        timeoutMs
      );
    } catch (err) {
      if (signal.aborted) throw err;
      // Seamlessly try the next fastest provider in the chain
    }
  }

  throw new Error('Akuru AI is temporarily busy right now. Please try again in a moment.');
}

export async function requestVoiceChatReply(opts: {
  messages: { role: 'user' | 'assistant'; content: string }[];
  speechLang: 'en-US' | 'si-LK';
  memory?: AiMemoryPayload;
  location?: AiLocationPayload;
  signal: AbortSignal;
}): Promise<string> {
  const endpoint = AI_WORKER_URL.trim();
  if (!endpoint) {
    throw new Error('AI_NOT_CONFIGURED');
  }

  const trimmedHistory = opts.messages.slice(-10).map((m, idx, arr) => {
    if (idx === arr.length - 1 && m.role === 'user') {
      const langNote =
        opts.speechLang === 'si-LK'
          ? 'Reply naturally in concise conversational Sinhala (or match the user’s language) in 1 to 3 short spoken sentences.'
          : 'Reply naturally in 1 to 3 short conversational sentences.';
      return {
        role: 'user' as const,
        content: `[Voice-to-voice live call — ${langNote} Do not use markdown, bullet lists, code blocks, or URLs.]\n${m.content}`,
      };
    }
    return m;
  });

  const candidates = ['auto', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
  for (let i = 0; i < candidates.length; i++) {
    try {
      return await fetchOneAttempt(
        endpoint,
        {
          model: candidates[i],
          messages: trimmedHistory,
          stream: false,
          voiceMode: true,
          ...(opts.memory ? { memory: opts.memory } : {}),
          ...(opts.location ? { location: opts.location } : {}),
        },
        opts.signal,
        () => {},
        undefined,
        undefined,
        12000
      );
    } catch (err) {
      if (opts.signal.aborted) throw err;
    }
  }

  throw new Error('Could not reach Akuru AI voice mode right now.');
}

export async function sendAiFeedback(topic: string, rating: 1 | -1): Promise<void> {
  const endpoint = AI_WORKER_URL.trim().replace(/\/+$/, '');
  const cleanTopic = topic.trim().slice(0, 120);
  if (!endpoint || cleanTopic.length < 3) return;
  try {
    await fetch(`${endpoint}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: cleanTopic, rating }),
    });
  } catch {
    // Non-blocking feedback
  }
}
