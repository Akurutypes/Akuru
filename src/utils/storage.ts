import type { Conversation, EmojiGroupMap, Theme } from '../types';

export const CONVS_KEY = 'akuru_conversations_v1';
export const THEME_KEY = 'akuru_theme_v2';
export const SIDEBAR_KEY = 'akuru_sidebar_collapsed';
export const SKIN_TONE_KEY = 'akuru_skin_tone';
export const RECENT_EMOJIS_KEY = 'akuru_recent_emojis';
export const FONT_SIZE_KEY = 'akuru_font_size';
export const EMOJI_CACHE_KEY = 'akuru_emoji_cache_v2';
export const LEGAL_CONSENT_KEY = 'akuru_legal_consent_v1';

export type LegalConsentValue = 'all' | 'essential' | null;

export function loadStoredTheme(): Theme {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function loadLegalConsent(): LegalConsentValue {
  try {
    const val = localStorage.getItem(LEGAL_CONSENT_KEY);
    if (val === 'all' || val === 'essential') return val;
  } catch {
    // Ignore storage error
  }
  return null;
}

export function saveLegalConsent(value: 'all' | 'essential'): void {
  try {
    localStorage.setItem(LEGAL_CONSENT_KEY, value);
  } catch {
    // Ignore storage error
  }
}

export function loadStoredSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export function loadStoredSkinTone(): string {
  try {
    return localStorage.getItem(SKIN_TONE_KEY) || '';
  } catch {
    return '';
  }
}

export function loadStoredRecentEmojis(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_EMOJIS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function loadStoredConversations(): Conversation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CONVS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(CONVS_KEY, JSON.stringify(conversations));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function deriveTitle(input: string, output: string): string {
  const src = (input || output || '').trim().replace(/\s+/g, ' ');
  if (!src) return 'New conversation';
  return src.length > 30 ? src.slice(0, 30) + '…' : src;
}

export function createEmptyConversation(mode: 'singlish' | 'english'): Conversation {
  return {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New conversation',
    customTitle: false,
    mode,
    input: '',
    output: '',
    updatedAt: Date.now(),
  };
}

export const DATE_BUCKETS = ['Today', 'Yesterday', 'Previous 7 Days', 'Older'] as const;

export function bucketLabel(ts: number): (typeof DATE_BUCKETS)[number] {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86400000;
  if (ts >= startToday) return 'Today';
  if (ts >= startToday - dayMs) return 'Yesterday';
  if (ts >= startToday - dayMs * 7) return 'Previous 7 Days';
  return 'Older';
}

export function buildExportText(conversations: Conversation[]): string {
  const now = new Date();
  const lines = [
    'AKURU — Saved Conversations',
    `Exported: ${now.toLocaleString()}`,
    `Total conversations: ${conversations.length}`,
    '',
  ];
  conversations.forEach((c, idx) => {
    const dt = new Date(c.updatedAt || Date.now()).toLocaleString();
    const modeLabel = c.mode === 'english' ? 'English → Sinhala' : 'Singlish → Sinhala';
    lines.push('========================================');
    lines.push(`[${idx + 1}] ${c.title}`);
    lines.push(`Mode: ${modeLabel} | Updated: ${dt}`);
    lines.push('----------------------------------------');
    lines.push('Input:');
    lines.push(c.input || '(empty)');
    lines.push('');
    lines.push('Sinhala Unicode:');
    lines.push(c.output || '(empty)');
    lines.push('');
  });
  return lines.join('\n');
}

export async function copyToClipboard(str: string): Promise<boolean> {
  if (!str) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(str);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

const isTouchOrMobile = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(max-width: 767px)').matches ||
    window.matchMedia('(pointer: coarse)').matches);

export function spawnRipple(e: React.PointerEvent<HTMLElement>): void {
  if (isTouchOrMobile()) return;
  const target = e.currentTarget;
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const wave = document.createElement('span');
  wave.className = 'akuru-ripple-wave';
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${e.clientX - rect.left - size / 2}px`;
  wave.style.top = `${e.clientY - rect.top - size / 2}px`;
  target.appendChild(wave);
  wave.addEventListener('animationend', () => wave.remove(), { once: true });
  setTimeout(() => wave.remove(), 600);
}

export function loadStoredFontSize(): number {
  try {
    const num = Number(localStorage.getItem(FONT_SIZE_KEY));
    if (Number.isFinite(num) && num >= 16 && num <= 34) return Math.round(num);
  } catch {
    // Ignore storage error
  }
  return 21;
}

export function persistFontSize(size: number): void {
  try {
    localStorage.setItem(FONT_SIZE_KEY, String(Math.round(Math.min(34, Math.max(16, size)))));
  } catch {
    // Ignore storage error
  }
}

export function loadCachedEmojiGroups(): { grouped: EmojiGroupMap; hiddenCount: number } | null {
  try {
    const raw = localStorage.getItem(EMOJI_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      v?: number;
      grouped?: EmojiGroupMap;
      hiddenCount?: number;
    };
    if (parsed && parsed.v === 1 && parsed.grouped && typeof parsed.grouped === 'object') {
      const groupKeys = Object.keys(parsed.grouped);
      if (groupKeys.length > 0) {
        return {
          grouped: parsed.grouped,
          hiddenCount: typeof parsed.hiddenCount === 'number' ? parsed.hiddenCount : 0,
        };
      }
    }
  } catch {
    // Ignore corrupt cache
  }
  return null;
}

export function saveCachedEmojiGroups(grouped: EmojiGroupMap, hiddenCount: number): void {
  try {
    localStorage.setItem(
      EMOJI_CACHE_KEY,
      JSON.stringify({ v: 1, savedAt: Date.now(), grouped, hiddenCount })
    );
  } catch {
    // Ignore storage quota errors (Workbox cache will still serve offline)
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const bom = mimeType.startsWith('text/plain') ? '\uFEFF' : '';
  const blob = new Blob([bom + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function buildSingleDraftTxt(conv: Conversation): string {
  const dt = new Date(conv.updatedAt || Date.now()).toLocaleString();
  const modeLabel = conv.mode === 'english' ? 'English → Sinhala' : 'Singlish → Sinhala';
  return [
    `AKURU — ${conv.title}`,
    `Mode: ${modeLabel} | Updated: ${dt}`,
    '----------------------------------------',
    'Input:',
    conv.input || '(empty)',
    '',
    'Sinhala Unicode:',
    conv.output || '(empty)',
    '',
  ].join('\n');
}

export interface AkuruBackupPayload {
  app: 'akuru';
  version: 1;
  exportedAt: string;
  conversations: Conversation[];
  preferences?: {
    theme?: Theme;
    fontSize?: number;
    skinTone?: string;
    recentEmojis?: string[];
  };
}

export function buildBackupJson(
  conversations: Conversation[],
  preferences: { theme: Theme; fontSize: number; skinTone: string; recentEmojis: string[] }
): string {
  const payload: AkuruBackupPayload = {
    app: 'akuru',
    version: 1,
    exportedAt: new Date().toISOString(),
    conversations,
    preferences,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParseBackupResult {
  ok: boolean;
  conversations: Conversation[];
  fontSize?: number;
  theme?: Theme;
  error?: string;
}

export function parseBackupJson(rawText: string): ParseBackupResult {
  try {
    const parsed = JSON.parse(rawText) as Partial<AkuruBackupPayload> | Conversation[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.conversations)
        ? parsed.conversations
        : null;

    if (!list) {
      return { ok: false, conversations: [], error: 'No conversations found in this JSON file.' };
    }

    const sanitized: Conversation[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const input = typeof item.input === 'string' ? item.input : '';
      const output = typeof item.output === 'string' ? item.output : '';
      const mode = item.mode === 'english' ? 'english' : 'singlish';
      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim().slice(0, 48)
          : deriveTitle(input, output);
      sanitized.push({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id
            : `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        customTitle: Boolean(item.customTitle),
        mode,
        input,
        output,
        updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
      });
    }

    if (sanitized.length === 0) {
      return { ok: false, conversations: [], error: 'This backup file contains no valid drafts.' };
    }

    const prefs = !Array.isArray(parsed) ? parsed.preferences : undefined;
    return {
      ok: true,
      conversations: sanitized,
      fontSize:
        typeof prefs?.fontSize === 'number' && prefs.fontSize >= 16 && prefs.fontSize <= 34
          ? Math.round(prefs.fontSize)
          : undefined,
      theme: prefs?.theme === 'dark' || prefs?.theme === 'light' ? prefs.theme : undefined,
    };
  } catch {
    return { ok: false, conversations: [], error: 'Could not read file. Choose a valid Akuru .json backup.' };
  }
}
