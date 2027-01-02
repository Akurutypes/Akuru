import {
  AI_CLIENT_ID_KEY,
  AI_IMAGE_DAILY_LIMIT,
  AI_IMAGE_PREFS_KEY,
  AI_IMAGE_QUOTA_KEY,
  AI_WORKER_URL,
  type AiImageAspectRatio,
  type AiImageQuality,
} from '../config/aiConfig';

export interface AiImageQuota {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
  day: string;
}

export interface AiImagePrefs {
  aspectRatio: AiImageAspectRatio;
  quality: AiImageQuality;
  minimized: boolean;
}

export interface AiGeneratedImageResult {
  imageDataUrl: string;
  mimeType: string;
  prompt: string;
  aspectRatio: AiImageAspectRatio;
  quality: AiImageQuality;
  quota: AiImageQuota;
}

export class AiImageLimitError extends Error {
  quota: AiImageQuota;
  limitReached: boolean;

  constructor(message: string, quota: AiImageQuota) {
    super(message);
    this.name = 'AiImageLimitError';
    this.quota = quota;
    this.limitReached = true;
  }
}

export function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getNextUtcResetIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  ).toISOString();
}

export function createDefaultImageQuota(limit = AI_IMAGE_DAILY_LIMIT): AiImageQuota {
  return {
    used: 0,
    limit,
    remaining: limit,
    resetsAt: getNextUtcResetIso(),
    day: getUtcDayKey(),
  };
}

export function formatResetCountdown(isoString: string): string {
  const target = new Date(isoString).getTime();
  if (!Number.isFinite(target)) return 'tomorrow';
  const diffMs = Math.max(0, target - Date.now());
  const totalMins = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0) return `${mins}m`;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function getOrCreateAiClientId(): string {
  try {
    const existing = localStorage.getItem(AI_CLIENT_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(AI_CLIENT_ID_KEY, created);
    return created;
  } catch {
    return 'browser-local';
  }
}

export function loadLocalImageQuota(): AiImageQuota {
  const today = getUtcDayKey();
  try {
    const raw = localStorage.getItem(AI_IMAGE_QUOTA_KEY);
    if (!raw) return createDefaultImageQuota();
    const parsed = JSON.parse(raw) as Partial<AiImageQuota>;
    if (parsed.day !== today) {
      const fresh = createDefaultImageQuota(
        typeof parsed.limit === 'number' && parsed.limit >= 1 ? parsed.limit : AI_IMAGE_DAILY_LIMIT
      );
      saveLocalImageQuota(fresh);
      return fresh;
    }
    const limit =
      typeof parsed.limit === 'number' && parsed.limit >= 1 ? parsed.limit : AI_IMAGE_DAILY_LIMIT;
    const used = typeof parsed.used === 'number' && parsed.used >= 0 ? Math.floor(parsed.used) : 0;
    return {
      used,
      limit,
      remaining: Math.max(0, limit - used),
      resetsAt: typeof parsed.resetsAt === 'string' ? parsed.resetsAt : getNextUtcResetIso(),
      day: today,
    };
  } catch {
    return createDefaultImageQuota();
  }
}

export function saveLocalImageQuota(quota: AiImageQuota): void {
  try {
    localStorage.setItem(
      AI_IMAGE_QUOTA_KEY,
      JSON.stringify({
        ...quota,
        day: getUtcDayKey(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

const VALID_RATIOS = new Set<AiImageAspectRatio>(['1:1', '16:9', '9:16', '4:3', '3:4']);

export function loadImagePrefs(): AiImagePrefs {
  try {
    const raw = localStorage.getItem(AI_IMAGE_PREFS_KEY);
    if (!raw) {
      return { aspectRatio: '1:1', quality: 'standard', minimized: false };
    }
    const parsed = JSON.parse(raw) as Partial<AiImagePrefs>;
    const aspectRatio =
      parsed.aspectRatio && VALID_RATIOS.has(parsed.aspectRatio) ? parsed.aspectRatio : '1:1';
    const quality: AiImageQuality = parsed.quality === 'high' ? 'high' : 'standard';
    return {
      aspectRatio,
      quality,
      minimized: Boolean(parsed.minimized),
    };
  } catch {
    return { aspectRatio: '1:1', quality: 'standard', minimized: false };
  }
}

export function saveImagePrefs(prefs: AiImagePrefs): void {
  try {
    localStorage.setItem(AI_IMAGE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchServerImageQuota(userId?: string): Promise<AiImageQuota> {
  const local = loadLocalImageQuota();
  const endpoint = AI_WORKER_URL.trim().replace(/\/+$/, '');
  if (!endpoint) return local;

  const clientId = getOrCreateAiClientId();
  const params = new URLSearchParams({ clientId });
  if (userId) params.set('userId', userId);

  try {
    const res = await fetch(`${endpoint}/image-quota?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return local;
    const data = (await res.json()) as {
      limit?: number;
      used?: number;
      remaining?: number;
      resetsAt?: string;
    };
    if (typeof data.limit !== 'number' || typeof data.used !== 'number') return local;
    const serverQuota: AiImageQuota = {
      used: Math.max(data.used, local.day === getUtcDayKey() ? local.used : 0),
      limit: data.limit,
      remaining: Math.max(
        0,
        data.limit - Math.max(data.used, local.day === getUtcDayKey() ? local.used : 0)
      ),
      resetsAt: typeof data.resetsAt === 'string' ? data.resetsAt : getNextUtcResetIso(),
      day: getUtcDayKey(),
    };
    saveLocalImageQuota(serverQuota);
    return serverQuota;
  } catch {
    return local;
  }
}

export type AiImageRequestMode = 'generate' | 'edit' | 'resize' | 'reimagine';

export async function generateAiImage(options: {
  prompt: string;
  aspectRatio: AiImageAspectRatio;
  quality: AiImageQuality;
  sourceImageDataUrl?: string;
  outpaintCanvasDataUrl?: string;
  maskDataUrl?: string;
  mode?: AiImageRequestMode;
  userId?: string;
  signal: AbortSignal;
}): Promise<AiGeneratedImageResult> {
  const endpoint = AI_WORKER_URL.trim().replace(/\/+$/, '');
  if (!endpoint) {
    throw new Error('Akuru AI isn’t connected to the server yet.');
  }

  const localQuota = loadLocalImageQuota();
  if (localQuota.remaining <= 0) {
    throw new AiImageLimitError(
      `You’ve reached your daily limit of ${localQuota.limit} images. Resets in ${formatResetCountdown(localQuota.resetsAt)}.`,
      localQuota
    );
  }

  const clientId = getOrCreateAiClientId();
  const res = await fetch(`${endpoint}/generate-image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    body: JSON.stringify({
      prompt: options.prompt.trim().slice(0, 1000),
      aspectRatio: options.aspectRatio,
      quality: options.quality,
      clientId,
      ...(options.mode ? { mode: options.mode } : {}),
      ...(options.sourceImageDataUrl ? { sourceImageDataUrl: options.sourceImageDataUrl } : {}),
      ...(options.outpaintCanvasDataUrl ? { outpaintCanvasDataUrl: options.outpaintCanvasDataUrl } : {}),
      ...(options.maskDataUrl ? { maskDataUrl: options.maskDataUrl } : {}),
      ...(options.userId ? { userId: options.userId } : {}),
    }),
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (res.status === 429 && data.limitReached) {
    const limit = typeof data.limit === 'number' ? data.limit : localQuota.limit;
    const used = typeof data.used === 'number' ? data.used : limit;
    const resetsAt = typeof data.resetsAt === 'string' ? data.resetsAt : getNextUtcResetIso();
    const hitQuota: AiImageQuota = {
      used,
      limit,
      remaining: 0,
      resetsAt,
      day: getUtcDayKey(),
    };
    saveLocalImageQuota(hitQuota);
    throw new AiImageLimitError(
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `You’ve reached your daily limit of ${limit} images. Resets in ${formatResetCountdown(resetsAt)}.`,
      hitQuota
    );
  }

  if (!res.ok) {
    const rawErr = typeof data.error === 'string' ? data.error.trim() : '';
    if (/non-empty user message/i.test(rawErr)) {
      throw new Error(
        'Image generation needs the updated cloudflare/worker.js deployed to Cloudflare Workers first.'
      );
    }
    throw new Error(
      rawErr || 'Could not generate that image right now. Please try again.'
    );
  }

  if (typeof data.imageDataUrl !== 'string' || !data.imageDataUrl.startsWith('data:image/')) {
    throw new Error('No image was returned. Please try again.');
  }

  const serverQuotaObj = (data.quota || {}) as Record<string, unknown>;
  const limit = typeof serverQuotaObj.limit === 'number' ? serverQuotaObj.limit : localQuota.limit;
  const used =
    typeof serverQuotaObj.used === 'number' ? serverQuotaObj.used : localQuota.used + 1;
  const resetsAt =
    typeof serverQuotaObj.resetsAt === 'string' ? serverQuotaObj.resetsAt : getNextUtcResetIso();
  const nextQuota: AiImageQuota = {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetsAt,
    day: getUtcDayKey(),
  };
  saveLocalImageQuota(nextQuota);

  const normalizedDataUrl = await enforceAspectRatio(data.imageDataUrl, options.aspectRatio);

  return {
    imageDataUrl: normalizedDataUrl,
    mimeType:
      normalizedDataUrl === data.imageDataUrl && typeof data.mimeType === 'string'
        ? data.mimeType
        : 'image/png',
    prompt: typeof data.prompt === 'string' ? data.prompt : options.prompt,
    aspectRatio: options.aspectRatio,
    quality: options.quality,
    quota: nextQuota,
  };
}

const TARGET_RATIO_VALUE: Record<AiImageAspectRatio, number> = {
  '1:1': 1,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
};

/**
 * Ensures the returned image matches the selected aspect ratio even when an
 * upstream fallback model (such as square-only FLUX.1 Schnell) ignores width/height.
 */
async function enforceAspectRatio(
  dataUrl: string,
  aspectRatio: AiImageAspectRatio
): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return dataUrl;
  const targetRatio = TARGET_RATIO_VALUE[aspectRatio] ?? 1;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = dataUrl;
    });

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (!srcW || !srcH) return dataUrl;

    const actualRatio = srcW / srcH;
    // Already matches within 3% tolerance — return untouched
    if (Math.abs(actualRatio - targetRatio) / targetRatio < 0.03) {
      return dataUrl;
    }

    let cropW = srcW;
    let cropH = srcH;
    if (actualRatio > targetRatio) {
      cropW = Math.round(srcH * targetRatio);
    } else {
      cropH = Math.round(srcW / targetRatio);
    }
    const sx = Math.round((srcW - cropW) / 2);
    const sy = Math.round((srcH - cropH) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
    return canvas.toDataURL('image/png');
  } catch {
    return dataUrl;
  }
}
