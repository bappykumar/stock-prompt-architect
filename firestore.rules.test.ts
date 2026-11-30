/**
 * Phase 0 Security Test Specification for Prompt Master Firestore Rules.
 * Covers UserProfile, SavedPrompt, EncryptedApiKey, and WorkspaceSettings.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  actor: { uid: string; email: string; email_verified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  requiresParentProfile?: boolean;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Profile Create',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/bob',
    payload: { uid: 'bob', displayName: 'Bob', email: 'bob@example.com', photoURL: '', createdAt: 'SERVER_TIMESTAMP', updatedAt: 'SERVER_TIMESTAMP' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) && data.uid == request.auth.uid',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Profile Create',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/alice',
    payload: { uid: 'alice', displayName: 'Alice', email: 'alice@example.com', photoURL: '', createdAt: 'SERVER_TIMESTAMP', updatedAt: 'SERVER_TIMESTAMP', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "data.keys().hasOnly(['uid', 'displayName', 'email', 'photoURL', 'createdAt', 'updatedAt'])",
  },
  {
    id: 3,
    name: 'Unverified Email Access to Encrypted API Keys',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: false },
    operation: 'list',
    path: '/users/alice/apiKeys',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Cross-User Encrypted API Key Read',
    actor: { uid: 'bob', email: 'bob@example.com', email_verified: true },
    operation: 'get',
    path: '/users/alice/apiKeys/key-1',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) && resource.data.ownerId == request.auth.uid',
  },
  {
    id: 5,
    name: 'Shadow Field (Plaintext Key) Injection on EncryptedApiKey Create',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/alice/apiKeys/key-1',
    requiresParentProfile: true,
    payload: {
      id: 'key-1',
      ownerId: 'alice',
      provider: 'gemini',
      encryptedKey: 'YWJjZGVmZ2hpamtsbW5vcHFyc3R1dnd4eXo=',
      iv: 'MTIzNDU2Nzg5MDEy',
      salt: 'MTIzNDU2Nzg5MDEyMzQ1Ng==',
      keyMask: 'AIza••••1234',
      encryptionVersion: 1,
      status: 'untested',
      addedAt: 1733000000000,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
      rawKey: 'plaintext-secret',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidEncryptedApiKey enforces strict hasOnly key allowlist',
  },
  {
    id: 6,
    name: 'Ciphertext Tampering on EncryptedApiKey Update',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/alice/apiKeys/key-1',
    requiresParentProfile: true,
    payload: {
      encryptedKey: 'dGFtcGVyZWRjaXBoZXJ0ZXh0MTIzNDU2Nzg=',
      status: 'valid',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "affectedKeys().hasOnly(['status', 'updatedAt']) && incoming().encryptedKey == existing().encryptedKey",
  },
  {
    id: 7,
    name: 'Orphaned API Key Write (Master Gate Bypass)',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/alice/apiKeys/key-1',
    requiresParentProfile: false,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'exists(/databases/$(database)/documents/users/$(userId))',
  },
  {
    id: 8,
    name: 'Arbitrary Settings Document ID Injection',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/alice/settings/injected-doc',
    requiresParentProfile: true,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "settingId == 'workspace'",
  },
  {
    id: 9,
    name: 'Invalid Enum Value on WorkspaceSettings',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/alice/settings/workspace',
    requiresParentProfile: true,
    payload: { viewScale: 'giant', updatedAt: 'SERVER_TIMESTAMP' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "data.viewScale in ['compact', 'normal', 'large']",
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery on Prompt Create',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/alice/prompts/prompt-1',
    requiresParentProfile: true,
    payload: { createdAt: '2020-01-01T00:00:00.000Z', updatedAt: 'SERVER_TIMESTAMP' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 11,
    name: 'Value Poisoning on Allowed Prompt Update Key',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/alice/prompts/prompt-1',
    requiresParentProfile: true,
    payload: { copied: 'yes', updatedAt: 'SERVER_TIMESTAMP' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidSavedPrompt enforces data.copied is bool',
  },
  {
    id: 12,
    name: 'Cross-User Settings Read & Collection List',
    actor: { uid: 'bob', email: 'bob@example.com', email_verified: true },
    operation: 'list',
    path: '/users/alice/settings',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list: if false on /users/{userId}/settings',
  },
];
