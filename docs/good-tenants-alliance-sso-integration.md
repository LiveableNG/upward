# Upward Alliance SSO Integration Guide

This guide explains how to integrate Single Sign-On (SSO) from the Good Tenants dashboard into **Upward Alliance** so authenticated Property Managers can launch Alliance with a single click—without creating a separate account, managing another password, or duplicating property data.

---

## 1. Environments & Base URLs

| Environment | Upward Alliance App URL | Upward API Base URL |
|---|---|---|
| **Development / Staging** | `https://upward-alliance-dev-ophm25xona-ew.a.run.app` | `https://upward-api-dev-ophm25xona-ew.a.run.app/api/v1` |
| **Production** | *Provided prior to launch* | *Provided prior to launch* |

> **Shared Secret:** Each environment uses its own dedicated HS256 signing secret (`ALLIANCE_SSO_GT_SECRET`), exchanged securely out-of-band. Never reuse staging secrets in production, and never expose the secret in frontend code.

---

## 2. End-to-End Authentication Flow

```
Your Dashboard (Browser)         Your Backend API                Upward Alliance App              Upward API
────────────────────────         ────────────────                ───────────────────              ──────────
1. User clicks "Upward Alliance"
   ────────────────────────────► 2. Authenticate session
                                    Sign short-lived HS256 JWT
                                    (60s TTL) with shared secret
                                    Build SSO launch URL
   ◄──────────────────────────── 3. Return { launchUrl }

4. Navigate browser to launchUrl:
   {ALLIANCE_URL}/sso/callback?provider=GOOD_TENANTS&token={jwt}&returnUrl={dashboardUrl}
   ────────────────────────────────────────────────────────────► 5. POST /api/v1/alliance/auth/sso-exchange
                                                                    ─────────────────────────────►
                                                                                                  6. Verify JWT signature,
                                                                                                     iss, aud, and exp.
                                                                                                     Upsert federated PM
                                                                                                     profile & set HttpOnly
                                                                                                     session cookie (12h).
                                                                    ◄─────────────────────────────
                                                                 7. Redirect to /discover (or `next`)
```

### What You Need to Build

1. **Backend:** One authenticated endpoint that verifies the logged-in Property Manager, signs a 60-second HS256 JWT with their identity claims, and returns the redirect URL.
2. **Frontend:** One navigation item or button (for example, **Upward Alliance** in your sidebar or header) that calls your backend endpoint and redirects the user's browser to the returned `launchUrl`.

Everything from `/sso/callback` onward—token verification, account provisioning, profile syncing, session cookies, and landing on `/discover`—is handled automatically by Upward Alliance.

---

## 3. JWT Specification

Sign the token on your backend using **HMAC-SHA256 (`HS256`)** with the shared `ALLIANCE_SSO_GT_SECRET`.

### Header

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

### Payload Claims

| Claim | Type | Required | Description |
|---|---|---|---|
| `iss` | `string` | **Yes** | Must be exactly `"good-tenants"`. |
| `aud` | `string` | **Yes** | Must be exactly `"upward-alliance"`. |
| `sub` | `string` | **Yes** | Stable, unique identifier for the Property Manager / company in your system (e.g., `"42"` or a UUID). Used as the immutable federated identity key. |
| `email` | `string` | **Yes** | Property Manager's email address. Used for profile display and lead/inquiry notifications. |
| `name` | `string` | **Yes** | Property Manager's full display name (e.g., `"Jane Doe"`). |
| `companyName` | `string` | Optional | Agency or company name (e.g., `"Prime Homes Ltd"`). Displayed on listings and co-broker cards. |
| `phone` | `string` | Optional | Contact phone number. |
| `avatarUrl` | `string` | Optional | Public HTTPS URL to the PM's profile photo or company logo. |
| `iat` | `number` | **Yes** | Issued-at Unix timestamp (seconds). |
| `exp` | `number` | **Yes** | Expiration Unix timestamp (seconds). Recommended: **`iat + 60`** (60 seconds). |

### Example Decoded Payload

```json
{
  "iss": "good-tenants",
  "aud": "upward-alliance",
  "sub": "pm_42",
  "email": "jane@primehomes.ng",
  "name": "Jane Doe",
  "companyName": "Prime Homes Ltd",
  "phone": "+2348012345678",
  "avatarUrl": "https://cdn.example.com/avatars/prime-homes.png",
  "iat": 1766740000,
  "exp": 1766740060
}
```

---

## 4. Launch URL Format

Redirect the user's browser to:

```text
{ALLIANCE_BASE_URL}/sso/callback?provider=GOOD_TENANTS&token={SIGNED_JWT}&returnUrl={ENCODED_RETURN_URL}
```

### Query Parameters

| Parameter | Required | Description |
|---|---|---|
| `provider` | **Yes** | Must be `GOOD_TENANTS`. |
| `token` | **Yes** | The HS256 JWT signed by your backend. |
| `returnUrl` | Optional | URL-encoded URL to your dashboard (e.g., `https%3A%2F%2Fdashboard.goodtenants.io`). Used by the **"Return to Good Tenants"** button in the Alliance header and error fallback screens. |
| `next` | Optional | Relative Alliance path to land on after sign-in (must start with `/`, e.g., `/listings/new` or `/referrals`). Defaults to `/discover`. |

### Example Launch URL (Development)

```text
https://upward-alliance-dev-ophm25xona-ew.a.run.app/sso/callback?provider=GOOD_TENANTS&token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...&returnUrl=https%3A%2F%2Fdashboard.goodtenants.io
```

---

## 5. Implementing the UI Entry Point

Add a navigation link or button in your dashboard (e.g., **Upward Alliance** in the main sidebar).

1. On click, show a brief loading state on the button and call your backend SSO launch endpoint (e.g., `POST /api/alliance/sso-launch`).
2. Do **not** pre-generate or cache the token on page load—generate it on demand when the user clicks, so the 60-second TTL is always fresh.
3. Navigate to the returned `launchUrl` (`window.location.href = launchUrl` or open in a new tab with `window.open(launchUrl, '_blank', 'noopener')`).

### Example Frontend Handler

```ts
async function openUpwardAlliance(nextPath?: string) {
  const response = await fetch('/api/alliance/sso-launch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ next: nextPath }),
  });

  if (!response.ok) {
    throw new Error('Unable to launch Upward Alliance');
  }

  const { launchUrl } = await response.json();
  window.location.href = launchUrl;
}
```

---

## 6. Account Provisioning & Behavior Inside Alliance

When Upward Alliance receives a valid `GOOD_TENANTS` SSO token:

- **First-Time Sign-In (Automatic Provisioning):** A federated Alliance profile is created automatically using `(provider = "GOOD_TENANTS", externalPmId = sub)`. No onboarding form or manual registration is required.
- **Verified Principal Status:** Good Tenants Property Managers are automatically marked `VERIFIED` and `isEnabled: true`, giving immediate access to **Discover**, **Publishing Listings**, **Referrals & Leads**, **Commissions**, and **Team & Sub-Agents**.
- **Profile Synchronization:** On every subsequent SSO launch, `name`, `email`, `companyName`, `phone`, and `avatarUrl` are refreshed from the latest JWT claims (optional fields keep their existing value if omitted).
- **Existing Web-OTP Accounts:** If a Good Tenants PM previously accessed Alliance via email OTP (for example, from a shared link), their account is upgraded in place using their email address so existing referrals, tracked listings, and shares are preserved without duplicates.
- **Payout / Settlement Accounts:** Bank account details are not passed in the SSO token. Property Managers configure their settlement bank account directly inside **Alliance → Profile / Settings** to receive commission and rent payouts.
- **Session Lifetime:** Upward Alliance issues a 12-hour `HttpOnly` session cookie (`alliance_access_token`). Clicking **Sign Out** clears the Alliance session without signing the user out of Good Tenants.

---

## 7. Token Exchange Contract & Error Reference

For debugging or automated verification, the Alliance frontend exchanges the token with:

```http
POST https://upward-api-dev-ophm25xona-ew.a.run.app/api/v1/alliance/auth/sso-exchange
Content-Type: application/json

{
  "provider": "GOOD_TENANTS",
  "token": "<SIGNED_HS256_JWT>",
  "returnUrl": "https://dashboard.goodtenants.io"
}
```

### Response Codes

| Status | Meaning | Typical Cause |
|---|---|---|
| `200 OK` | Session established | Sets `Set-Cookie: alliance_access_token=...; HttpOnly` and returns `{ data: { profile, returnUrl } }`. |
| `400 Bad Request` | Invalid payload | Missing `sub`, `email`, or `name` in the JWT claims, or unsupported `provider`. |
| `401 Unauthorized` | Token rejected | Signature mismatch, expired token (`exp` passed), wrong `iss`/`aud`, or `ALLIANCE_SSO_GT_SECRET` not configured on Upward API. |
| `403 Forbidden` | Access disabled | The PM's Alliance access was manually disabled by an Upward administrator. |

---

## 8. Testing Your Integration

### Step 1: Verify Token Exchange via `curl`

Generate a fresh 60-second JWT using your staging `ALLIANCE_SSO_GT_SECRET`, then test directly against the dev API:

```bash
curl -i -X POST https://upward-api-dev-ophm25xona-ew.a.run.app/api/v1/alliance/auth/sso-exchange \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "GOOD_TENANTS",
    "token": "<YOUR_SIGNED_JWT>",
    "returnUrl": "https://dashboard.goodtenants.io"
  }'
```

Expected result: `HTTP/2 200`, a `Set-Cookie: alliance_access_token=...; HttpOnly` header, and a JSON body containing the provisioned `profile` with `"source": "GOOD_TENANTS"`.

### Step 2: Test the Browser Flow

Open the full launch URL in your browser:

```text
https://upward-alliance-dev-ophm25xona-ew.a.run.app/sso/callback?provider=GOOD_TENANTS&token=<YOUR_SIGNED_JWT>&returnUrl=https%3A%2F%2Fdashboard.goodtenants.io
```

Expected result:
1. Brief **"Signing you into Upward Alliance..."** transition screen.
2. Automatic redirect to `/discover` with the PM's name, company, and avatar populated in the top-right profile menu.
3. Clicking **Return to Good Tenants** navigates back to your `returnUrl`.

---

## 9. Security Checklist

- Sign SSO JWTs **only on the backend**; never expose `ALLIANCE_SSO_GT_SECRET` to browsers or mobile clients.
- Keep token TTL short (**60 seconds**).
- Always generate a fresh token per click—never embed an SSO token in static HTML or cache it across sessions.
- Ensure `sub` is a stable, immutable ID (never use a mutable email address as `sub`).
- Use separate secrets for development/staging and production.
