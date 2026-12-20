# Security Specification — weRev / OurVoice

## 1. Data Invariants
1. Zero PII is stored in `submissions`, `pulses`, or `exit_surveys`. Reporters are identified publicly only by a truncated SHA-256 `citizenTag` (e.g. `Citizen #a1b2c3`).
2. Public reads (`get`, `list`) are allowed strictly for documents where `resource.data.publicVisibility == true`.
3. Creating any submission, pulse signal, or exit survey requires a verified signed-in Google account (`request.auth != null && request.auth.token.email_verified == true`) where `authorUid == request.auth.uid`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with max length `128`.
5. `createdAt` MUST equal `request.time` (server timestamp). Client clocks cannot forge record ordering.
6. Submissions and pulse events are immutable (`update`/`delete` denied except verified admin override).
7. Every string field is bounded with `.size()` and every array (`ocrMismatches`, `issues`) is strictly bounded.
8. Vote arithmetic (`valid + rejected <= accredited`) and evidence weight bounds (`0 <= weight <= 100`) are enforced in `firestore.rules`.

## 2. Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated `create` to `/submissions/sub_evil1` (fails auth check).
2. Unverified email token creating `/submissions/sub_evil2` (`email_verified: false`).
3. Identity spoofing: `authorUid: "someone-else"` != `request.auth.uid`.
4. Shadow field injection: adding `isVerified: true` or `role: "admin"` (`hasOnly` rejects).
5. Forged timestamp: `createdAt` set to past/future client timestamp (`!= request.time`).
6. Invalid PU delimitation code: `puCode: "99/invalid"`.
7. Negative votes or over-voting: `valid + rejected > accredited` or `weight: 999`.
8. Oversized string poisoning: `puName` > 200 chars or `note` > 280 chars.
9. Oversized thumbnail/data blob: `photoThumb` > 150,000 chars.
10. Unbounded array injection: `issues` with 100 elements (`> 8`) or `ocrMismatches` with 50 elements (`> 25`).
11. Poisoned document ID: `/submissions/../../../etc/passwd` or 500-char ID (`isValidId` rejects).
12. Tampering with existing submission: `update` or `delete` on `/submissions/{id}` by a non-admin user.
