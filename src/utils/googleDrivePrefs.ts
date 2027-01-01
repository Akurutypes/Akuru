import type { AiMemoryState } from './aiMemory';
import type { AiImagePrefs } from './aiImageClient';

export const DRIVE_PREFS_FILENAME = 'akuru-ai-preferences.json';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export interface AkuruDrivePreferences {
  version: 1;
  updatedAt: string;
  memory: AiMemoryState;
  imagePrefs: AiImagePrefs;
  speechLang: 'en-US' | 'si-LK';
}

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

async function handleDriveResponseError(res: Response, fallback: string): Promise<never> {
  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  let detail = fallback;
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (json?.error?.message) detail = json.error.message;
  } catch {
    // Keep fallback message
  }
  throw new Error(detail);
}

export async function findPreferencesFile(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(`name='${DRIVE_PREFS_FILENAME}' and trashed=false`);
  const fields = encodeURIComponent('files(id,name,modifiedTime)');
  const res = await fetch(`${DRIVE_FILES_API}?q=${q}&spaces=drive&fields=${fields}&pageSize=1`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    await handleDriveResponseError(res, 'Could not check Google Drive for saved preferences.');
  }
  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return Array.isArray(data.files) && data.files.length > 0 ? data.files[0] : null;
}

export async function loadPreferencesFromDrive(
  accessToken: string
): Promise<{ file: DriveFileMeta; prefs: AkuruDrivePreferences } | null> {
  const file = await findPreferencesFile(accessToken);
  if (!file) return null;

  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(file.id)}?alt=media`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    await handleDriveResponseError(res, 'Could not download preferences from Google Drive.');
  }
  const parsed = (await res.json()) as Partial<AkuruDrivePreferences>;
  if (!parsed || typeof parsed !== 'object' || !parsed.memory || !parsed.imagePrefs) {
    throw new Error('Saved preferences file in Google Drive is incomplete or unreadable.');
  }
  return {
    file,
    prefs: {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      memory: parsed.memory,
      imagePrefs: parsed.imagePrefs,
      speechLang: parsed.speechLang === 'si-LK' ? 'si-LK' : 'en-US',
    },
  };
}

export async function savePreferencesToDrive(
  accessToken: string,
  prefs: Omit<AkuruDrivePreferences, 'version' | 'updatedAt'>,
  existingFileId?: string | null
): Promise<DriveFileMeta> {
  const payload: AkuruDrivePreferences = {
    version: 1,
    updatedAt: new Date().toISOString(),
    ...prefs,
  };
  const metadata = existingFileId
    ? { name: DRIVE_PREFS_FILENAME, mimeType: 'application/json' }
    : { name: DRIVE_PREFS_FILENAME, mimeType: 'application/json' };

  const boundary = `akuru_drive_${Date.now().toString(36)}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(payload, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const url = existingFileId
    ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime`;

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    await handleDriveResponseError(res, 'Could not save preferences to Google Drive.');
  }

  return (await res.json()) as DriveFileMeta;
}

export async function deletePreferencesFromDrive(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 204) {
    await handleDriveResponseError(res, 'Could not delete preferences file from Google Drive.');
  }
}
