import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { ApiKeyRecord, GeneratedPrompt, PromptBatch, PromptOptions } from '../types';
import { decryptApiKeyForUser, encryptApiKeyForUser } from './keyCryptoService';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const MAX_ID_LENGTH = 128;
const MAX_DISPLAY_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHOTO_URL_LENGTH = 500;
const MAX_PROMPT_TEXT_LENGTH = 5000;
const MAX_ORDER_INDEX = 5000;
const MAX_BATCH_OPS = 400;
const ALLOWED_PROVIDERS = new Set(['gemini', 'groq', 'mistral', 'openrouter']);
const ALLOWED_VIEW_SCALES = new Set(['compact', 'normal', 'large']);
const ALLOWED_LAYOUTS = new Set(['auto', 'single', 'grid']);
const ALLOWED_BACKGROUNDS = new Set(['none', 'dots', 'grid']);

const ALLOWED_OPTION_SCALAR_KEYS: Array<keyof PromptOptions> = [
  'subject',
  'characterBackground',
  'useCase',
  'visualType',
  'format',
  'environment',
  'lighting',
  'framing',
  'cameraAngle',
  'subjectPosition',
  'shadowStyle',
  'mockup',
  'visual3DStyle',
  'materialStyle',
  'qualityCamera',
  'quantity',
  'smartRefinementText',
  'isFromImageReference',
  'extraContext',
  'useCalendar',
  'calendarMonth',
  'calendarEvent',
  'conceptFocus',
  'authenticity',
  'interaction',
  'targetMarket',
  'imageMedium',
  'ageRange',
  'colorMood',
  'model',
  'productPreservation',
  'preservationType',
];

export interface CloudWorkspaceSettings {
  options: Partial<PromptOptions>;
  activeFields: Record<string, boolean>;
  lockedFields: Record<string, boolean>;
  autoRunMode: boolean;
  isAdvanced: boolean;
  activeKeyId: string;
  isDarkMode: boolean;
  viewScale: 'compact' | 'normal' | 'large';
  promptLayout: 'auto' | 'single' | 'grid';
  isCompactMode: boolean;
  canvasBackground: 'none' | 'dots' | 'grid';
}

export function sanitizeFirestoreId(rawId?: string): string {
  const candidate = typeof rawId === 'string' ? rawId.trim() : '';
  if (candidate.length >= 1 && candidate.length <= MAX_ID_LENGTH && ID_REGEX.test(candidate)) {
    return candidate;
  }
  return crypto.randomUUID();
}

export function sanitizePromptText(rawText: string): string {
  return rawText.trim().slice(0, MAX_PROMPT_TEXT_LENGTH);
}

/**
 * Ensures the signed-in user's /users/{userId} Master Gate profile document exists
 * and has up-to-date metadata.
 */
export async function ensureUserProfile(user: User): Promise<void> {
  const userId = sanitizeFirestoreId(user.uid);
  const path = `users/${userId}`;
  const userRef = doc(db, 'users', userId);

  const displayName = (user.displayName || '').trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  const email = (user.email || '').trim().slice(0, MAX_EMAIL_LENGTH);
  const photoURL = (user.photoURL || '').trim().slice(0, MAX_PHOTO_URL_LENGTH);

  if (email.length < 3) {
    throw new Error('Google account email is required to enable cloud prompt sync.');
  }

  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!exists) {
    try {
      await setDoc(userRef, {
        uid: userId,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

interface StoredPromptDoc {
  id: string;
  batchId: string;
  ownerId: string;
  text: string;
  copied: boolean;
  isMasterClone: boolean;
  batchTimestamp: number;
  orderIndex: number;
}

/**
 * Subscribes to real-time updates of all saved prompts for the signed-in user,
 * reconstructed into newest-first PromptBatch[].
 */
export function subscribeUserPrompts(
  userId: string,
  onUpdate: (batches: PromptBatch[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/prompts`;
  const q = query(collection(db, 'users', safeUserId, 'prompts'), where('ownerId', '==', safeUserId));

  return onSnapshot(
    q,
    (snapshot) => {
      const grouped = new Map<
        string,
        { timestamp: number; items: Array<{ orderIndex: number; prompt: GeneratedPrompt }> }
      >();

      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<StoredPromptDoc>;
        if (!data || typeof data.text !== 'string' || data.text.trim().length === 0) {
          return;
        }
        const promptId = typeof data.id === 'string' && data.id ? data.id : docSnap.id;
        const batchId = typeof data.batchId === 'string' && data.batchId ? data.batchId : docSnap.id;
        const batchTimestamp =
          typeof data.batchTimestamp === 'number' && Number.isFinite(data.batchTimestamp)
            ? data.batchTimestamp
            : 0;
        const orderIndex =
          typeof data.orderIndex === 'number' && Number.isFinite(data.orderIndex)
            ? data.orderIndex
            : 0;

        const existingGroup = grouped.get(batchId) || { timestamp: batchTimestamp, items: [] };
        if (batchTimestamp > existingGroup.timestamp) {
          existingGroup.timestamp = batchTimestamp;
        }
        existingGroup.items.push({
          orderIndex,
          prompt: {
            id: promptId,
            text: data.text,
            copied: Boolean(data.copied),
            isMasterClone: Boolean(data.isMasterClone),
          },
        });
        grouped.set(batchId, existingGroup);
      });

      const reconstructedBatches: PromptBatch[] = Array.from(grouped.entries())
        .map(([batchId, group]) => ({
          id: batchId,
          timestamp: group.timestamp,
          prompts: group.items
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .map((entry) => entry.prompt),
        }))
        .filter((b) => b.prompts.length > 0)
        .sort((a, b) => b.timestamp - a.timestamp);

      onUpdate(reconstructedBatches);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrappedError) {
        if (onError) {
          onError(wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)));
        }
      }
    }
  );
}

/**
 * Saves one or more PromptBatches to /users/{userId}/prompts/{promptId} using chunked writeBatches.
 */
export async function savePromptBatchesToCloud(
  userId: string,
  batches: PromptBatch[]
): Promise<PromptBatch[]> {
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/prompts`;

  const sanitizedBatches: PromptBatch[] = [];
  const flatDocs: Array<{
    promptId: string;
    payload: {
      id: string;
      batchId: string;
      ownerId: string;
      text: string;
      copied: boolean;
      isMasterClone: boolean;
      batchTimestamp: number;
      orderIndex: number;
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    };
  }> = [];

  for (const batch of batches) {
    const safeBatchId = sanitizeFirestoreId(batch.id);
    const safeTimestamp =
      typeof batch.timestamp === 'number' && Number.isFinite(batch.timestamp) && batch.timestamp >= 0
        ? Math.floor(batch.timestamp)
        : Date.now();

    const sanitizedPrompts: GeneratedPrompt[] = [];
    batch.prompts.forEach((p, idx) => {
      const cleanText = sanitizePromptText(p.text || '');
      if (!cleanText) return;
      const safePromptId = sanitizeFirestoreId(p.id);
      const safeOrder = Math.min(MAX_ORDER_INDEX, Math.max(0, idx));

      sanitizedPrompts.push({
        id: safePromptId,
        text: cleanText,
        copied: Boolean(p.copied),
        isMasterClone: Boolean(p.isMasterClone),
      });

      flatDocs.push({
        promptId: safePromptId,
        payload: {
          id: safePromptId,
          batchId: safeBatchId,
          ownerId: safeUserId,
          text: cleanText,
          copied: Boolean(p.copied),
          isMasterClone: Boolean(p.isMasterClone),
          batchTimestamp: safeTimestamp,
          orderIndex: safeOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    });

    if (sanitizedPrompts.length > 0) {
      sanitizedBatches.push({
        id: safeBatchId,
        timestamp: safeTimestamp,
        prompts: sanitizedPrompts,
      });
    }
  }

  for (let i = 0; i < flatDocs.length; i += MAX_BATCH_OPS) {
    const chunk = flatDocs.slice(i, i + MAX_BATCH_OPS);
    const wb = writeBatch(db);
    for (const item of chunk) {
      const docRef = doc(db, 'users', safeUserId, 'prompts', item.promptId);
      wb.set(docRef, item.payload);
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, collectionPath);
    }
  }

  return sanitizedBatches;
}

export async function markPromptCopiedInCloud(userId: string, promptId: string): Promise<void> {
  const safeUserId = sanitizeFirestoreId(userId);
  const safePromptId = sanitizeFirestoreId(promptId);
  const path = `users/${safeUserId}/prompts/${safePromptId}`;
  try {
    await updateDoc(doc(db, 'users', safeUserId, 'prompts', safePromptId), {
      copied: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllPromptsCopiedInCloud(
  userId: string,
  promptIds: string[]
): Promise<void> {
  if (promptIds.length === 0) return;
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/prompts`;

  for (let i = 0; i < promptIds.length; i += MAX_BATCH_OPS) {
    const chunk = promptIds.slice(i, i + MAX_BATCH_OPS);
    const wb = writeBatch(db);
    for (const pid of chunk) {
      const safePromptId = sanitizeFirestoreId(pid);
      wb.update(doc(db, 'users', safeUserId, 'prompts', safePromptId), {
        copied: true,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, collectionPath);
    }
  }
}

export async function deletePromptsFromCloud(
  userId: string,
  promptIds: string[]
): Promise<void> {
  if (promptIds.length === 0) return;
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/prompts`;

  for (let i = 0; i < promptIds.length; i += MAX_BATCH_OPS) {
    const chunk = promptIds.slice(i, i + MAX_BATCH_OPS);
    const wb = writeBatch(db);
    for (const pid of chunk) {
      const safePromptId = sanitizeFirestoreId(pid);
      wb.delete(doc(db, 'users', safeUserId, 'prompts', safePromptId));
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, collectionPath);
    }
  }
}

// ============================================================================
// Encrypted Cloud API Keys (/users/{userId}/apiKeys/{keyId})
// ============================================================================

interface StoredEncryptedKeyDoc {
  id: string;
  ownerId: string;
  provider: 'gemini' | 'groq' | 'mistral' | 'openrouter';
  encryptedKey: string;
  iv: string;
  salt: string;
  keyMask: string;
  encryptionVersion: number;
  status: 'untested' | 'valid' | 'invalid';
  addedAt: number;
}

export function subscribeUserApiKeys(
  userId: string,
  onUpdate: (keys: ApiKeyRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/apiKeys`;
  const q = query(collection(db, 'users', safeUserId, 'apiKeys'), where('ownerId', '==', safeUserId));

  let latestSnapshotToken = 0;

  return onSnapshot(
    q,
    (snapshot) => {
      const token = ++latestSnapshotToken;
      const docs = snapshot.docs.map((d) => ({ id: d.id, data: d.data() as Partial<StoredEncryptedKeyDoc> }));

      (async () => {
        const decrypted: ApiKeyRecord[] = [];
        for (const item of docs) {
          const data = item.data;
          if (!data || !data.encryptedKey || !data.iv || !data.salt) continue;
          const provider = ALLOWED_PROVIDERS.has(String(data.provider))
            ? (data.provider as ApiKeyRecord['provider'])
            : 'gemini';
          const status =
            data.status === 'valid' || data.status === 'invalid' || data.status === 'untested'
              ? data.status
              : 'untested';
          try {
            const plainKey = await decryptApiKeyForUser(
              { encryptedKey: data.encryptedKey, iv: data.iv, salt: data.salt },
              safeUserId
            );
            if (!plainKey.trim()) continue;
            decrypted.push({
              id: typeof data.id === 'string' && data.id ? data.id : item.id,
              provider,
              key: plainKey,
              status,
              addedAt: typeof data.addedAt === 'number' && Number.isFinite(data.addedAt) ? data.addedAt : 0,
            });
          } catch {
            // Skip any corrupted or mismatched ciphertext cleanly without crashing
          }
        }
        if (token !== latestSnapshotToken) return;
        decrypted.sort((a, b) => a.addedAt - b.addedAt);
        onUpdate(decrypted);
      })();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrappedError) {
        if (onError) {
          onError(wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)));
        }
      }
    }
  );
}

export async function saveApiKeysToCloud(
  userId: string,
  records: ApiKeyRecord[]
): Promise<void> {
  if (records.length === 0) return;
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/apiKeys`;

  const encryptedDocs: Array<{
    keyId: string;
    payload: {
      id: string;
      ownerId: string;
      provider: 'gemini' | 'groq' | 'mistral' | 'openrouter';
      encryptedKey: string;
      iv: string;
      salt: string;
      keyMask: string;
      encryptionVersion: number;
      status: 'untested' | 'valid' | 'invalid';
      addedAt: number;
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    };
  }> = [];

  for (const rec of records) {
    const cleanKey = (rec.key || '').trim();
    if (!cleanKey) continue;
    const safeKeyId = sanitizeFirestoreId(rec.id);
    const provider: ApiKeyRecord['provider'] = ALLOWED_PROVIDERS.has(rec.provider)
      ? rec.provider
      : 'gemini';
    const status: 'untested' | 'valid' | 'invalid' =
      rec.status === 'valid' || rec.status === 'invalid' ? rec.status : 'untested';
    const addedAt =
      typeof rec.addedAt === 'number' && Number.isFinite(rec.addedAt) && rec.addedAt >= 0
        ? Math.floor(rec.addedAt)
        : Date.now();

    const encrypted = await encryptApiKeyForUser(cleanKey, safeUserId);
    encryptedDocs.push({
      keyId: safeKeyId,
      payload: {
        id: safeKeyId,
        ownerId: safeUserId,
        provider,
        encryptedKey: encrypted.encryptedKey,
        iv: encrypted.iv,
        salt: encrypted.salt,
        keyMask: encrypted.keyMask,
        encryptionVersion: encrypted.encryptionVersion,
        status,
        addedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (let i = 0; i < encryptedDocs.length; i += MAX_BATCH_OPS) {
    const chunk = encryptedDocs.slice(i, i + MAX_BATCH_OPS);
    const wb = writeBatch(db);
    for (const item of chunk) {
      wb.set(doc(db, 'users', safeUserId, 'apiKeys', item.keyId), item.payload);
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, collectionPath);
    }
  }
}

export async function updateApiKeyStatusInCloud(
  userId: string,
  keyId: string,
  status: 'untested' | 'valid' | 'invalid'
): Promise<void> {
  const safeUserId = sanitizeFirestoreId(userId);
  const safeKeyId = sanitizeFirestoreId(keyId);
  const path = `users/${safeUserId}/apiKeys/${safeKeyId}`;
  try {
    await updateDoc(doc(db, 'users', safeUserId, 'apiKeys', safeKeyId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Ignore not-found race if key was deleted while a test was in flight
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('No document to update') || msg.includes('not-found')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApiKeysFromCloud(
  userId: string,
  keyIds: string[]
): Promise<void> {
  if (keyIds.length === 0) return;
  const safeUserId = sanitizeFirestoreId(userId);
  const collectionPath = `users/${safeUserId}/apiKeys`;

  for (let i = 0; i < keyIds.length; i += MAX_BATCH_OPS) {
    const chunk = keyIds.slice(i, i + MAX_BATCH_OPS);
    const wb = writeBatch(db);
    for (const kid of chunk) {
      const safeKeyId = sanitizeFirestoreId(kid);
      wb.delete(doc(db, 'users', safeUserId, 'apiKeys', safeKeyId));
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, collectionPath);
    }
  }
}

// ============================================================================
// Synced Workspace & Prompt Settings (/users/{userId}/settings/workspace)
// ============================================================================

function sanitizeBoolMap(input: Record<string, boolean> | undefined): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!input || typeof input !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(input)) {
    if (count >= 40) break;
    if (typeof k === 'string' && k.length > 0 && k.length <= 64) {
      out[k] = Boolean(v);
      count += 1;
    }
  }
  return out;
}

function sanitizeOptionScalars(options: Partial<PromptOptions>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const key of ALLOWED_OPTION_SCALAR_KEYS) {
    const val = options[key];
    if (typeof val === 'string') {
      out[key] = val.slice(0, key === 'smartRefinementText' || key === 'extraContext' ? 2000 : 250);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val;
    } else if (typeof val === 'boolean') {
      out[key] = val;
    }
  }
  return out;
}

export function subscribeWorkspaceSettings(
  userId: string,
  onUpdate: (settings: CloudWorkspaceSettings | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const safeUserId = sanitizeFirestoreId(userId);
  const docPath = `users/${safeUserId}/settings/workspace`;
  const settingsRef = doc(db, 'users', safeUserId, 'settings', 'workspace');

  return onSnapshot(
    settingsRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as Record<string, any>;
      const viewScale = ALLOWED_VIEW_SCALES.has(data.viewScale) ? data.viewScale : 'normal';
      const promptLayout = ALLOWED_LAYOUTS.has(data.promptLayout) ? data.promptLayout : 'auto';
      const canvasBackground = ALLOWED_BACKGROUNDS.has(data.canvasBackground)
        ? data.canvasBackground
        : 'dots';

      onUpdate({
        options: (data.options && typeof data.options === 'object' ? data.options : {}) as Partial<PromptOptions>,
        activeFields: sanitizeBoolMap(data.activeFields),
        lockedFields: sanitizeBoolMap(data.lockedFields),
        autoRunMode: Boolean(data.autoRunMode),
        isAdvanced: Boolean(data.isAdvanced),
        activeKeyId: typeof data.activeKeyId === 'string' ? data.activeKeyId.slice(0, MAX_ID_LENGTH) : '',
        isDarkMode: typeof data.isDarkMode === 'boolean' ? data.isDarkMode : true,
        viewScale,
        promptLayout,
        isCompactMode: typeof data.isCompactMode === 'boolean' ? data.isCompactMode : true,
        canvasBackground,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (wrappedError) {
        if (onError) {
          onError(wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)));
        }
      }
    }
  );
}

export async function saveWorkspaceSettingsToCloud(
  userId: string,
  settings: CloudWorkspaceSettings
): Promise<void> {
  const safeUserId = sanitizeFirestoreId(userId);
  const docPath = `users/${safeUserId}/settings/workspace`;
  const settingsRef = doc(db, 'users', safeUserId, 'settings', 'workspace');

  const safePayload = {
    options: sanitizeOptionScalars(settings.options),
    activeFields: sanitizeBoolMap(settings.activeFields),
    lockedFields: sanitizeBoolMap(settings.lockedFields),
    autoRunMode: Boolean(settings.autoRunMode),
    isAdvanced: Boolean(settings.isAdvanced),
    activeKeyId: (settings.activeKeyId || '').trim().slice(0, MAX_ID_LENGTH),
    isDarkMode: Boolean(settings.isDarkMode),
    viewScale: ALLOWED_VIEW_SCALES.has(settings.viewScale) ? settings.viewScale : 'normal',
    promptLayout: ALLOWED_LAYOUTS.has(settings.promptLayout) ? settings.promptLayout : 'auto',
    isCompactMode: Boolean(settings.isCompactMode),
    canvasBackground: ALLOWED_BACKGROUNDS.has(settings.canvasBackground)
      ? settings.canvasBackground
      : 'dots',
    updatedAt: serverTimestamp(),
  };

  let exists = false;
  try {
    const snap = await getDoc(settingsRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!exists) {
    try {
      await setDoc(settingsRef, {
        ownerId: safeUserId,
        ...safePayload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  } else {
    try {
      await updateDoc(settingsRef, safePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }
}
