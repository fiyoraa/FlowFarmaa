# ADR 0003: JWT Access Token & Refresh Token Rotation Strategy

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

FlowFarmaa serves four distinct roles (`PATIENT`, `DOCTOR`, `PHARMACIST`, `PHARMACY_ADMIN`) with facility scoping for pharmacy staff and strict patient data isolation. We need authentication that supports short-lived stateless API calls, immediate session revocation on logout or compromise, and compatibility with modern Node.js runtimes (Node 20–26).

## Decisions

1. **Short-Lived Stateless Access Tokens (15 minutes, HS256 via `node:crypto`):**
   - `JwtTokenService` signs and verifies RFC 7519 HS256 JWTs using Node's native `createHmac('sha256', secret)` and `timingSafeEqual`.
   - Using `node:crypto` avoids legacy `jsonwebtoken` transitive dependencies (`buffer-equal-constant-time`) that rely on removed `SlowBuffer` prototypes in Node 25+.
   - Access tokens carry minimal authorization claims (`sub`, `email`, `role`, `pharmacyId`, `patientId`) and expire after `JWT_ACCESS_TTL_SECONDS` (default `900` seconds).

2. **Stateful Opaque Refresh Tokens with Rotation & Reuse Detection (7 days):**
   - Refresh tokens are 48-byte CSPRNG opaque strings (`randomBytes(48).toString('base64url')`), hashed with SHA-256 before storage in PostgreSQL `refresh_tokens.token_hash`.
   - Every `POST /auth/refresh` atomically revokes the presented token (`revoked_at`, `replaced_by_token_hash`) and issues a fresh pair inside `prisma.$transaction`.
   - **Reuse Detection:** If an already-rotated token (`revoked_at IS NOT NULL AND replaced_by_token_hash IS NOT NULL`) is replayed, FlowFarmaa revokes all active refresh tokens for that user and writes `AUTH_REFRESH_TOKEN_REUSE_DETECTED` to MongoDB `audit_logs`.

3. **Secure-by-Default Global Guards + Service-Layer Facility Scoping:**
   - `ThrottlerGuard`, `JwtAuthGuard`, and `RolesGuard` run globally (`APP_GUARD`); public endpoints (`/health`, `/auth/register`, `/auth/login`, `/auth/refresh`) opt out explicitly with `@Public()`.
   - Role checks (`@Roles(...)`) protect routes at the boundary, while `AccessPolicyService` enforces pharmacy depot scoping and patient/doctor ownership inside the service layer.

## Consequences

- Compromised refresh tokens are detected on replay and immediately invalidate the user's active sessions.
- No password hashes (`passwordHash`) or token hashes (`tokenHash`) are ever returned in API responses or written to audit logs.
- Every phase 3–5 domain service can reuse `AccessPolicyService` so facility scoping cannot drift across modules.
