/**
 * Client-side AES-256-GCM API Key Vault Encryption Service.
 *
 * Uses native Web Crypto API:
 * - PBKDF2-SHA256 (150,000 iterations) with a per-key 128-bit random salt
 * - AES-256-GCM with a per-key 96-bit random IV
 * - Authenticated Additional Data (AAD) bound to the user's Firebase UID
 *   so ciphertext cannot be decrypted or replayed under any other account.
 */

const ENCRYPTION_VERSION = 1;
const PBKDF2_ITERATIONS = 150_000;
const CONTEXT_DOMAIN = 'prompt-master-vault-v1';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) return '••••';
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

async function deriveAesKey(userId: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(`${CONTEXT_DOMAIN}:${userId}`),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedKeyPayload {
  encryptedKey: string;
  iv: string;
  salt: string;
  keyMask: string;
  encryptionVersion: number;
}

export async function encryptApiKeyForUser(
  rawKey: string,
  userId: string
): Promise<EncryptedKeyPayload> {
  const cleanKey = rawKey.trim();
  if (!cleanKey) {
    throw new Error('Cannot encrypt an empty API key.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(userId, salt);
  const aad = textEncoder.encode(userId);

  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer as ArrayBuffer,
      additionalData: aad.buffer as ArrayBuffer,
    },
    aesKey,
    textEncoder.encode(cleanKey)
  );

  return {
    encryptedKey: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    keyMask: maskApiKey(cleanKey).slice(0, 32),
    encryptionVersion: ENCRYPTION_VERSION,
  };
}

export async function decryptApiKeyForUser(
  payload: { encryptedKey: string; iv: string; salt: string },
  userId: string
): Promise<string> {
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const cipherBytes = base64ToBytes(payload.encryptedKey);
  const aesKey = await deriveAesKey(userId, salt);
  const aad = textEncoder.encode(userId);

  const plainBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer as ArrayBuffer,
      additionalData: aad.buffer as ArrayBuffer,
    },
    aesKey,
    cipherBytes.buffer as ArrayBuffer
  );

  return textDecoder.decode(plainBuffer);
}
