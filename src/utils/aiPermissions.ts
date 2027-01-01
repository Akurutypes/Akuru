export type BrowserPermissionStatus = 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface AkuruPermissionSnapshot {
  microphone: BrowserPermissionStatus;
  location: BrowserPermissionStatus;
  storagePersisted: boolean;
  storageUsageMb: number | null;
}

async function queryPermissionState(name: string): Promise<BrowserPermissionStatus> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unsupported';
  }
  try {
    const result = await navigator.permissions.query({ name: name as PermissionName });
    if (result.state === 'granted' || result.state === 'prompt' || result.state === 'denied') {
      return result.state;
    }
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function readPermissionSnapshot(): Promise<AkuruPermissionSnapshot> {
  const [microphone, location] = await Promise.all([
    queryPermissionState('microphone'),
    queryPermissionState('geolocation'),
  ]);

  let storagePersisted = false;
  let storageUsageMb: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.persisted === 'function') {
        storagePersisted = await navigator.storage.persisted();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number') {
          storageUsageMb = Math.round((est.usage / (1024 * 1024)) * 10) / 10;
        }
      }
    } catch {
      // Ignore unsupported storage estimate API
    }
  }

  return { microphone, location, storagePersisted, storageUsageMb };
}

export async function requestMicrophonePermission(): Promise<BrowserPermissionStatus> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'denied';
    }
    return 'prompt';
  }
}

export async function requestPersistentBrowserStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
