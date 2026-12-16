# Good Tenants → Upward Alliance SSO Integration Guide

> **Audience:** Good Tenants (`liveable-landlord-api` / `good-tenant-core-dashboard`) backend & frontend developers.
> **Goal:** Allow authenticated Good Tenants Property Managers to launch **Upward Alliance** with one click — no second account, no password, and no listing database duplication.

---

## 1. How the Flow Works

```
Good Tenants Dashboard          Good Tenants Laravel API         Upward Alliance UI            Upward NestJS API
──────────────────────          ────────────────────────         ──────────────────            ─────────────────
1. PM clicks "Alliance" ──────► 2. Sign 60s HS256 JWT
                                   with ALLIANCE_SSO_GT_SECRET
                        ◄────── 3. Return redirect URL
4. Redirect browser to:
   {ALLIANCE_URL}/sso/callback?provider=GOOD_TENANTS&token={jwt}&returnUrl={gt_dashboard_url}
                                                                 5. POST /api/v1/alliance/auth/sso-exchange ──►
                                                                                               6. Verify JWT, upsert
                                                                                                  federated profile,
                                                                                                  set HTTP-only cookie
                                                                 ◄──────────────────────────── 7. Session ready
                                                                 8. Land on /discover
```

You only need to implement **one authenticated backend endpoint** on `liveable-landlord-api` and **one button** on `good-tenant-core-dashboard`.

---

## 2. Environment Variables (Shared Between Both Teams)

| Variable | Where | Description |
|---|---|---|
| `ALLIANCE_SSO_GT_SECRET` | Both GT Laravel `.env` and Upward API `.env` | Strong 64-byte random hex secret (`openssl rand -hex 64`) shared securely between teams. **Use separate secrets for staging and production.** |
| `UPWARD_ALLIANCE_URL` | GT Laravel `.env` | Base URL of the standalone Upward Alliance app (e.g., `https://alliance.goodtenants.io` in prod, `http://localhost:3004` locally). |

---

## 3. JWT Specification (Signed by Good Tenants)

- **Algorithm:** `HS256`
- **Secret:** `ALLIANCE_SSO_GT_SECRET`
- **Lifetime:** **60 seconds** (`exp = iat + 60`)

### Required & Optional Claims

| Claim | Type | Required | Value / Description |
|---|---|---|---|
| `iss` | `string` | **Yes** | Must be `"good-tenants"` |
| `aud` | `string` | **Yes** | Must be `"upward-alliance"` |
| `sub` | `string` | **Yes** | Stable Good Tenants Property Manager / Company ID (e.g. `"42"` or UUID). Used as the unique federated key. |
| `email` | `string` | **Yes** | PM's email address (used for inquiry notifications and profile display). |
| `name` | `string` | **Yes** | PM's full display name (e.g. `"Jane Doe"`). |
| `companyName` | `string` | Optional | PM's agency/company name (e.g. `"Prime Homes Ltd"`). |
| `phone` | `string` | Optional | PM's phone number. |
| `avatarUrl` | `string` | Optional | Public URL to PM's profile photo or company logo. |
| `iat` | `number` | **Yes** | Issued-at Unix timestamp (seconds). |
| `exp` | `number` | **Yes** | Expiration Unix timestamp (`iat + 60`). |

---

## 4. Reference Laravel Implementation (`liveable-landlord-api`)

Using `firebase/php-jwt` (install via `composer require firebase/php-jwt` if not already present):

```php
<?php

namespace App\Http\Controllers;

use Firebase\JWT\JWT;
use Illuminate\Http\Request;

class AllianceSsoController extends Controller
{
    public function launch(Request $request)
    {
        $user = $request->user(); // Authenticated GT Property Manager

        $now = time();
        $payload = [
            'iss'         => 'good-tenants',
            'aud'         => 'upward-alliance',
            'sub'         => (string) $user->id,
            'email'       => $user->email,
            'name'        => trim(($user->first_name ?? '') . ' ' . ($user->last_name ?? '')) ?: $user->name,
            'companyName' => $user->company?->name ?? null,
            'phone'       => $user->phone ?? null,
            'avatarUrl'   => $user->avatar_url ?? null,
            'iat'         => $now,
            'exp'         => $now + 60,
        ];

        $token = JWT::encode($payload, config('services.upward_alliance.sso_secret'), 'HS256');

        $allianceBaseUrl = rtrim(config('services.upward_alliance.url'), '/');
        $returnUrl = urlencode(config('app.dashboard_url', 'https://dashboard.goodtenants.io'));

        $launchUrl = "{$allianceBaseUrl}/sso/callback?provider=GOOD_TENANTS&token={$token}&returnUrl={$returnUrl}";

        return response()->json([
            'launchUrl' => $launchUrl,
            'expiresIn' => 60,
        ]);
    }
}
```

### Frontend Button (`good-tenant-core-dashboard`)

```ts
async function handleOpenAlliance() {
  const res = await api.post('/alliance/sso-launch');
  window.location.href = res.data.launchUrl;
}
```

---

## 5. Upward API Exchange Contract (Handled Automatically by Alliance UI)

When the browser lands on `/sso/callback`, the Upward Alliance frontend calls:

```http
POST /api/v1/alliance/auth/sso-exchange
Content-Type: application/json

{
  "provider": "GOOD_TENANTS",
  "token": "<signed-jwt>",
  "returnUrl": "https://dashboard.goodtenants.io"
}
```

- **Success (`200 OK`):** Sets an HTTP-only `alliance_access_token` cookie (12h lifetime) and returns:
  ```json
  {
    "data": {
      "profile": {
        "uuid": "...",
        "source": "GOOD_TENANTS",
        "externalPmId": "42",
        "displayName": "Jane Doe",
        "email": "pm@agency.com",
        "companyName": "Prime Homes Ltd",
        "isEnabled": true
      },
      "identitySource": "GOOD_TENANTS",
      "canLinkInventory": false,
      "returnUrl": "https://dashboard.goodtenants.io"
    }
  }
  ```
- **Error Responses:**
  - `401 Unauthorized` — Invalid signature, wrong `iss`/`aud`, expired token, or `ALLIANCE_SSO_GT_SECRET` not set.
  - `400 Bad Request` — Missing `sub`, `email`, or `name` claims.
  - `403 Forbidden` — Account's Alliance access was manually disabled by an admin.

---

## 6. Quick Local Verification (`curl`)

Once both `.env` files share `ALLIANCE_SSO_GT_SECRET`, you can verify end-to-end without the UI:

```bash
curl -i -X POST http://localhost:3001/api/v1/alliance/auth/sso-exchange \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "GOOD_TENANTS",
    "token": "<YOUR_SIGNED_JWT>",
    "returnUrl": "https://dashboard.goodtenants.io"
  }'
```

Confirm the response returns `200 OK` and a `Set-Cookie: alliance_access_token=...; HttpOnly` header.
