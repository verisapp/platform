// Encrypts owners' trade files before they reach the database (AES-256-GCM), on top of Supabase's
// own disk encryption. The key is a Worker secret (UPLOAD_KEY); the database only ever sees
// ciphertext, a random 12-byte IV, the file's SHA-256 and its size.
//
// The test id is bound in as additional data, so a stored file can't be swapped onto another test.
// key_version lets a future key rotation decrypt old files with the old key.

import 'server-only';

export const UPLOAD_KEY_VERSION = 1;

let key: Promise<CryptoKey> | undefined;

function uploadKey(): Promise<CryptoKey> {
  if (key) return key;
  const encoded = process.env.UPLOAD_KEY;
  if (!encoded) throw new Error('UPLOAD_KEY is not set');
  const raw = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  if (raw.length !== 32) throw new Error('UPLOAD_KEY must be 32 bytes (base64)');
  key = crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return key;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type EncryptedFile = { ciphertext: string; iv: string; keyVersion: number };

/** Encrypts a file for one test. Returns base64 strings, ready for the save_test_run function. */
export async function encryptUpload(testId: string, bytes: Uint8Array<ArrayBuffer>): Promise<EncryptedFile> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(`veris-upload:${testId}`);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, await uploadKey(), bytes);
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv), keyVersion: UPLOAD_KEY_VERSION };
}

/** Reverses encryptUpload. Throws if the file, IV or test id don't match. */
export async function decryptUpload(testId: string, ciphertext: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const additionalData = new TextEncoder().encode(`veris-upload:${testId}`);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, await uploadKey(), ciphertext);
  return new Uint8Array(plain);
}
