export interface AiSavedLocation {
  lat: number;
  lon: number;
  accuracy?: number;
  timezone: string;
  updatedAt: number;
}

export interface AiLocationPayload {
  lat?: number;
  lon?: number;
  timezone: string;
  localTime: string;
}

export const AI_LOCATION_STORAGE_KEY = 'akuru_ai_location_v1';
const LOCATION_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

const LOCAL_CONTEXT_HINT_RE =
  /\b(weather|wether|wheather|forecast|forcast|temperature|temp|rain|storm|cyclone|flood|lightning|thunder|wind|warning|warnings|alert|alerts|advisory|sos|emergency|disaster|ambulance|police|fire service|hospital near|time now|what time|current time|local time|here|near me|nearby|my area|my location|outside)\b|(කාලගුණ|කාලගුණය|වැස්ස|කුණාටු|ගංවතුර|අනතුරු|හදිසි|ආපදා|සුළං|වෙලාව|වේලාව|මෙහෙ|ළඟ|අසල)/i;

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatLocalTimeIso(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZoneName: 'short',
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

export function loadSavedLocation(): AiSavedLocation | null {
  try {
    const raw = localStorage.getItem(AI_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AiSavedLocation>;
    if (
      typeof parsed.lat !== 'number' ||
      typeof parsed.lon !== 'number' ||
      !Number.isFinite(parsed.lat) ||
      !Number.isFinite(parsed.lon) ||
      parsed.lat < -90 ||
      parsed.lat > 90 ||
      parsed.lon < -180 ||
      parsed.lon > 180
    ) {
      return null;
    }
    if (typeof parsed.updatedAt !== 'number' || Date.now() - parsed.updatedAt > LOCATION_MAX_AGE_MS) {
      return null;
    }
    return {
      lat: parsed.lat,
      lon: parsed.lon,
      accuracy: typeof parsed.accuracy === 'number' ? Math.round(parsed.accuracy) : undefined,
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim()
          ? parsed.timezone.trim()
          : getBrowserTimezone(),
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveLocation(loc: AiSavedLocation): void {
  try {
    localStorage.setItem(AI_LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSavedLocation(): void {
  try {
    localStorage.removeItem(AI_LOCATION_STORAGE_KEY);
  } catch {
    // Ignore storage quota issues
  }
}

export function isGeolocationSupported(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

export function requestBrowserLocation(): Promise<AiSavedLocation> {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error('Location isn’t supported in this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc: AiSavedLocation = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          accuracy: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : undefined,
          timezone: getBrowserTimezone(),
          updatedAt: Date.now(),
        };
        saveLocation(loc);
        resolve(loc);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission was denied. You can allow it in your browser settings.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Location lookup timed out. Please try again.'));
        } else {
          reject(new Error('Could not determine your location right now.'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 10 * 60 * 1000,
      }
    );
  });
}

export function buildLocationPayload(saved: AiSavedLocation | null): AiLocationPayload {
  const timezone = saved?.timezone || getBrowserTimezone();
  return {
    ...(saved ? { lat: saved.lat, lon: saved.lon } : {}),
    timezone,
    localTime: formatLocalTimeIso(timezone),
  };
}

export function promptBenefitsFromLocation(text: string): boolean {
  return LOCAL_CONTEXT_HINT_RE.test(text);
}
