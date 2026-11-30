# Security Specification — Prompt Master Cloud Persistence & Encrypted API Vault

## 1. Data Invariants

1. **Ownership & PII Isolation (`/users/{userId}`)**:
   - A user profile contains PII (`email`, `displayName`, `photoURL`) and can ONLY be read (`get`), created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId` and `data.email == request.auth.token.email`.
   - `list` and `delete` on `/users` are strictly denied.

2. **Master Gate & Prompt Integrity (`/users/{userId}/prompts/{promptId}`)**:
   - Requires parent `/users/{userId}` document (`exists(...)`), `isVerifiedUser()`, `isOwner(userId)`, valid IDs, strict schema keys (`hasAll` + `hasOnly`), server timestamps (`request.time`), and `allow list` verifying `resource.data.ownerId == request.auth.uid` without `get()`/`exists()`.

3. **Zero-Plaintext Encrypted API Vault (`/users/{userId}/apiKeys/{keyId}`)**:
   - Plaintext API keys are NEVER written to Firestore or left in `localStorage` when signed in.
   - Each key is encrypted client-side using Web Crypto `PBKDF2-SHA256` (150,000 iterations) + `AES-256-GCM` with a random 128-bit salt, random 96-bit IV, and `userId` bound as Additional Authenticated Data (`AAD`).
   - Only the verified owner (`isVerifiedUser() && isOwner(userId)`) can `get`, `list`, `create`, `update`, or `delete` their keys.
   - `allow update` ONLY permits `UpdateKeyStatus` (`affectedKeys().hasOnly(['status', 'updatedAt'])`), making `encryptedKey`, `iv`, `salt`, `provider`, `keyMask`, `encryptionVersion`, `id`, `ownerId`, `addedAt`, and `createdAt` immutable.

4. **Strict Native-Map Workspace Settings (`/users/{userId}/settings/{settingId}`)**:
   - Only the fixed document ID `settingId == 'workspace'` is permitted (`allow list: if false`, `allow delete: if false`).
   - Stored as native Firestore maps (`options`, `activeFields`, `lockedFields`) with strict map key counts (`.size() <= 40`) and strict enum/type bounds — no `JSON.stringify` blobs.
   - Requires `isVerifiedUser()`, `isOwner(userId)`, Master Gate `exists(...)`, immutable `ownerId`/`createdAt`, and `updatedAt == request.time`.

## 2. The "Dirty Dozen+" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Profile Create**: User `alice` creates `/users/bob`.
2. **Shadow Field Injection on Profile Create**: User `alice` adds `isAdmin: true` to `/users/alice`.
3. **Unverified Email Spoof**: User `alice` with `email_verified: false` accesses `/users/alice/apiKeys/k1` or writes `/users/alice/prompts/p1`.
4. **Cross-User Encrypted API Key Read**: User `bob` attempts `get` or `list` on `/users/alice/apiKeys`.
5. **Plaintext / Shadow Field Injection on API Key Create**: User `alice` writes `rawKey: "AIza..."` into `/users/alice/apiKeys/k1`.
6. **Ciphertext Tampering on API Key Update**: User `alice` attempts to modify `encryptedKey` or `provider` during update.
7. **Orphaned Key / Settings Write (Master Gate Bypass)**: User `alice` writes `/users/alice/apiKeys/k1` or `/users/alice/settings/workspace` before `/users/alice` exists.
8. **Arbitrary Settings Doc Poisoning**: User `alice` creates `/users/alice/settings/injected-doc` (not `'workspace'`).
9. **Oversized Settings Map DoS**: User `alice` writes an `options` map with 50 keys (> 40 limit) or invalid `viewScale: "giant"`.
10. **Client Timestamp Forgery**: User `alice` supplies backdated `createdAt` or `updatedAt != request.time` on prompts, keys, or settings.
11. **Value Poisoning on Allowed Prompt Update Key**: User `alice` sets `copied: "yes"` instead of boolean.
12. **Cross-User Settings Read / List Scraping**: User `bob` attempts `get` on `/users/alice/settings/workspace` or `list` on `/users/alice/settings`.
