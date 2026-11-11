/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Client-Side Google Drive Sync Manager
 * Completely user-owned: Users provide their own Google Client ID.
 * No central developer storage, no shared developer tokens.
 */

import { AppState } from '../types';

const DRIVE_FILE_NAME = 'pensiv_backup.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

let tokenClientInstance: any = null;
let currentAccessToken: string | null = null;

// Dynamically load Google Identity Services SDK script
export function loadGsiScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).google?.accounts?.oauth2) {
      resolve(true);
      return;
    }
    const existingScript = document.getElementById('gsi-client-script');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true));
      existingScript.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.id = 'gsi-client-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

// Request Access Token using user's Client ID
export async function requestDriveAccessToken(clientId: string): Promise<string> {
  const loaded = await loadGsiScript();
  if (!loaded) {
    throw new Error('امکان بارگذاری سرویس گوگل وجود ندارد. اتصال اینترنت خود را بررسی کنید.');
  }

  return new Promise((resolve, reject) => {
    try {
      tokenClientInstance = (window as any).google.accounts.oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: DRIVE_SCOPE,
        callback: (response: any) => {
          if (response.error) {
            reject(new Error(`خطای احراز هویت: ${response.error}`));
            return;
          }
          if (response.access_token) {
            currentAccessToken = response.access_token;
            resolve(response.access_token);
          } else {
            reject(new Error('توکن دسترسی دریافت نشد.'));
          }
        },
      });

      tokenClientInstance.requestAccessToken({ prompt: 'consent' });
    } catch (err: any) {
      reject(new Error(`پیکربندی Client ID نامعتبر است: ${err.message}`));
    }
  });
}

// Get file ID if `pensiv_backup.json` exists in user's Drive
async function findBackupFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name = '${DRIVE_FILE_NAME}' and trashed = false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`خطا در جستجوی درایو: ${res.statusText}`);
  }

  const data = await res.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }
  return null;
}

// Save state to user's Google Drive
export async function uploadStateToGoogleDrive(accessToken: string, state: AppState): Promise<{ fileId: string; syncTime: string }> {
  const fileId = await findBackupFileId(accessToken);
  const jsonContent = JSON.stringify(state, null, 2);
  const syncTime = new Date().toISOString();

  if (fileId) {
    // Update existing file
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: jsonContent,
    });

    if (!res.ok) {
      throw new Error(`خطا در بروزرسانی فایل در درایو: ${res.statusText}`);
    }

    return { fileId, syncTime };
  } else {
    // Create new file via multipart upload
    const metadata = {
      name: DRIVE_FILE_NAME,
      mimeType: 'application/json',
      description: 'Pensiv App Backup File',
    };

    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      jsonContent +
      closeDelimiter;

    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    });

    if (!res.ok) {
      throw new Error(`خطا در ایجاد فایل در درایو: ${res.statusText}`);
    }

    const data = await res.json();
    return { fileId: data.id, syncTime };
  }
}

// Download state from user's Google Drive
export async function downloadStateFromGoogleDrive(accessToken: string): Promise<{ state: AppState; syncTime: string } | null> {
  const fileId = await findBackupFileId(accessToken);
  if (!fileId) return null;

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`خطا در دریافت فایل از درایو: ${res.statusText}`);
  }

  const parsed = await res.json();
  const syncTime = new Date().toISOString();
  return { state: parsed as AppState, syncTime };
}
