export interface AiStarterPrompt {
  label: string;
  prompt: string;
}

/**
 * Public URL of your deployed Cloudflare Worker (from /cloudflare/worker.js).
 * Never put API keys or secrets in frontend code.
 */
export const AI_WORKER_URL = 'https://yachakaya.lonexzmadhuka.workers.dev';

export const AI_CHATS_STORAGE_KEY = 'akuru_ai_chats_v1';
export const AI_MAX_STORED_CHATS = 40;
export const AI_MAX_MESSAGE_CHARS = 4000;
export const AI_MAX_ATTACHMENTS = 3;
export const AI_MAX_TEXT_FILE_BYTES = 24_000;
export const AI_MAX_AUDIO_BYTES = 4_000_000; // ~4 MB keeps JSON payload fast on Workers
export const AI_MAX_IMAGE_BYTES = 1_200_000; // after client-side JPEG resize

export const AI_IMAGE_DAILY_LIMIT = 5;
export const AI_IMAGE_QUOTA_KEY = 'akuru_ai_image_quota_v1';
export const AI_CLIENT_ID_KEY = 'akuru_ai_client_id_v1';
export const AI_IMAGE_PREFS_KEY = 'akuru_ai_image_prefs_v1';

export type AiImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type AiImageQuality = 'standard' | 'high';

export const AI_IMAGE_SIZES: { value: AiImageAspectRatio; label: string; hint: string }[] = [
  { value: '1:1', label: '1:1', hint: 'Square' },
  { value: '16:9', label: '16:9', hint: 'Landscape' },
  { value: '9:16', label: '9:16', hint: 'Portrait' },
  { value: '4:3', label: '4:3', hint: 'Classic' },
  { value: '3:4', label: '3:4', hint: 'Poster' },
];

export const AI_IMAGE_QUALITIES: { value: AiImageQuality; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'high', label: 'High' },
];

export const TEXT_FILE_EXT_RE =
  /\.(txt|md|markdown|csv|tsv|json|js|mjs|cjs|ts|tsx|jsx|py|java|c|cpp|h|cs|go|rs|php|rb|html|htm|css|scss|xml|yaml|yml|toml|ini|sql|sh|bat|log)$/i;

export const AI_STARTER_PROMPTS: AiStarterPrompt[] = [
  {
    label: 'Live world info',
    prompt: 'Give me today’s top global headlines and key highlights in a clean summary.',
  },
  {
    label: 'Write & polish',
    prompt: 'Help me write a clear, polite email requesting a project deadline extension.',
  },
  {
    label: 'Code helper',
    prompt: 'Write a clean JavaScript function to debounce a search input and explain how it works.',
  },
  {
    label: 'Culture & language',
    prompt: 'Explain everyday greeting etiquette and casual phrases in Japan vs. France.',
  },
];
