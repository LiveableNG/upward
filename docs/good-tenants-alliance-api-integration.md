# Good Tenants ↔ Upward Alliance API Integration Specification

This document specifies the **server-to-server API endpoints** to add to Good Tenants (`liveable-landlord-api`, inside the existing `Modules/Upward` module) to complete the **Good Tenants ↔ Upward Alliance** integration.

> **Prerequisite:** Single Sign-On (SSO) from the Good Tenants dashboard into Upward Alliance is already specified in [`docs/good-tenants-alliance-sso-integration.md`](./good-tenants-alliance-sso-integration.md). This spec covers the next two core capabilities:
> 1. **Fetching a company's properties & vacant units** so GT Property Managers can list inventory on Upward Alliance without re-entering data.
> 2. **Onboarding a tenant back into Good Tenants** automatically once they complete rent payment & contract signing through Upward Pay / Alliance.

---

## 1. Architecture & Reuse of Existing `Modules/Upward` Infrastructure

No new authentication scheme, service, or webhook infrastructure is needed. Both endpoints plug directly into what already exists on `origin/develop` in `liveable-landlord-api`:

- **Base Prefix:** `/api-upward/v1/integration/alliance` (registered inside `Modules/Upward/Routes/api.php` under the existing `AuthenticateUpwardApiToken` middleware group).
- **Authentication:** `Authorization: Bearer {UPWARD_API_TOKEN}` (validated by `Modules\Upward\Http\Middleware\AuthenticateUpwardApiToken`, matching Upward's `GOODTENANT_API_TOKEN`).
- **ID Format:** All IDs accepted and returned by these server-to-server endpoints MUST be **raw numeric IDs** (integers or numeric strings matching `gt_companies.id`, `gt_properties.id`, `gt_v2_units.id`, `gt_users.id`) — **not** `encodeId()` hashes. This matches `UpwardController@inviteUser` and `UpwardTenantAppController` (`externalUnitId → gt_v2_units.id`).
- **Automatic Post-Move-In Bonus:** When Endpoint #2 creates the `upward_users` and `upward_property_units` records linking `unit_id` ↔ `upward_property_id`, the newly onboarded tenant in Upward Pay **automatically gains access** to Good Tenants' existing `/api-upward/v1/integration/tenant-app/*` features (Complaints, Visitor Access Codes, Transactions, Proof of Payment, and Documents) with zero additional code.

### Important SSO Alignment Note (`companyId`)

In [`docs/good-tenants-alliance-sso-integration.md`](./good-tenants-alliance-sso-integration.md), the SSO JWT passes `sub` as the federated identity key. Please ensure either:
- `sub` is the GT company's numeric `gt_companies.id` (e.g. `"42"`), **or**
- You include an explicit `companyId` claim (e.g. `"companyId": "42"`) in the SSO JWT payload so Upward knows the exact `company_id` to pass to the endpoints below.

---

## 2. Endpoint 1 (Must-Have): List Company Properties & Vacant Units

Allows Upward Alliance to fetch a Good Tenants company's active properties (and optionally its vacant units and verified payout bank accounts) so GT users can select a property/unit to prefill an Alliance listing.

### Request

```http
GET /api-upward/v1/integration/alliance/companies/{company_id}/properties
Authorization: Bearer {UPWARD_API_TOKEN}
Accept: application/json
```

#### Path & Query Parameters

| Parameter | Location | Type | Required | Description |
|---|---|---|---|---|
| `company_id` | path | integer | **Yes** | Raw `gt_companies.id`. |
| `include` | query | string | No | Comma-separated extras: `vacant_units`, `bank_accounts`. Example: `?include=vacant_units,bank_accounts`. |
| `search` | query | string | No | Optional case-insensitive filter on property `label` or `address`. |
| `page` | query | integer | No | Page number (default: `1`). |
| `per_page` | query | integer | No | Items per page (default: `50`, max: `100`). |

### Response (`200 OK`)

```json
{
  "success": true,
  "message": "Company properties retrieved successfully",
  "data": {
    "company": {
      "id": 42,
      "name": "Prime Homes Ltd",
      "email": "ops@primehomes.ng",
      "phone": "+2348012345678",
      "logo_url": "https://cdn.goodtenants.io/logos/prime-homes.png"
    },
    "properties": [
      {
        "id": 108,
        "label": "Azure Crest Apartments",
        "address": "14 Admiralty Way, Lekki Phase 1, Lagos",
        "purpose": "residential",
        "serviced": true,
        "location": {
          "country": "Nigeria",
          "state": "Lagos",
          "area": "Lekki Phase 1",
          "sub_area": "Admiralty Way"
        },
        "total_units": 12,
        "vacant_units_count": 2,
        "vacant_units": [
          {
            "id": 512,
            "name": "Flat 3B",
            "label": "3 Bedroom Executive Flat",
            "rent_amount": 3500000,
            "rent_currency": "NGN",
            "rent_type": "yearly",
            "lease_duration": 1,
            "bedrooms": 3,
            "bathrooms": 3,
            "description": "Newly renovated 3-bedroom apartment with 24/7 power.",
            "images": [
              "https://good-tenant.s3.eu-west-1.amazonaws.com/units/512/living.jpg"
            ],
            "manager": {
              "id": 19,
              "first_name": "Jane",
              "last_name": "Doe",
              "email": "jane@primehomes.ng",
              "phone": "+2348012345678"
            }
          }
        ]
      }
    ],
    "bank_accounts": [
      {
        "id": 7,
        "bank_name": "Guaranty Trust Bank",
        "bank_code": "058",
        "account_name": "Prime Homes Ltd",
        "account_number": "0123456789",
        "is_default": true
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 50,
      "total": 14,
      "last_page": 1
    }
  }
}
```

### GT Implementation Notes

- Query `Modules\GoodTenantManagement\Entities\Property` (`gt_properties`) scoped strictly by `company_id = $company_id` (excluding soft-deleted rows) with `location.country`, `location.state`, `location.area`.
- When `include` contains `vacant_units`: eager-load `gt_v2_units` belonging to each property where `tenant_id IS NULL` (or `occupancy_status = 'vacant'`, matching `PropertyService::vacantUnit()`). Any optional fields not present on a unit (e.g. `bedrooms`, `bathrooms`, `description`, `images`) may be `null` or `[]`.
- When `include` contains `bank_accounts`: return active `gt_company_bank_accounts` for `$company_id` so Upward Alliance can offer 1-click payout account selection without manual re-entry.
- Return `404` if `company_id` does not exist.

---

## 3. Endpoint 2 (Must-Have): Onboard Tenant After Rent Completion

Called by Upward's durable outbox (`GtWebhookQueueService` / `GtOutboundProcessorService`) immediately after a tenant signs the tenancy agreement and completes rent payment for a **Good Tenants** listing on Upward Pay / Alliance.

Upward marks the deal `handoverStatus = 'GT_PENDING'` on payment, invokes this endpoint with retries and an `Idempotency-Key`, and transitions the deal to `GT_SYNCED` once GT responds `200`/`201`.

### Request

```http
POST /api-upward/v1/integration/alliance/onboard-tenant
Authorization: Bearer {UPWARD_API_TOKEN}
Idempotency-Key: alliance-onboard:{alliance_deal_uuid}
Content-Type: application/json
Accept: application/json
```

#### Request Body

```json
{
  "company_id": 42,
  "property_id": 108,
  "unit_id": 512,
  "unit_name": "Flat 3B",
  "alliance_deal_uuid": "46a92032-5205-4f06-8ac0-5ae7cb29fcaf",
  "upward_user_id": "9f1c2d4e-7b2a-4c3e-8d1a-1234567890ab",
  "upward_property_uuid": "65881462-8343-4b4b-8c83-545a43e09ccd",
  "tenant": {
    "first_name": "Chukwuma",
    "last_name": "Obi",
    "email": "chukwuma@example.com",
    "phone": "+2348123484459",
    "is_corporate": false,
    "corporate_name": null
  },
  "tenancy": {
    "rent_amount": 3500000,
    "rent_currency": "NGN",
    "rent_type": "yearly",
    "lease_duration": 1,
    "rent_start_date": "2027-01-15",
    "rent_end_date": "2028-01-14"
  },
  "payment": {
    "amount_paid": 4150000,
    "rent_component_paid": 3500000,
    "payment_date": "2027-01-15",
    "payment_reference": "UPW_ALLIANCE_PAY_9a8b7c6d",
    "provider": "paystack",
    "breakdown": [
      { "label": "Annual Rent", "amount": 3500000 },
      { "label": "Service Charge", "amount": 400000 },
      { "label": "Caution Deposit", "amount": 250000 }
    ]
  },
  "contract": {
    "document_title": "Standard Nigerian Residential Tenancy Agreement",
    "signed_pdf_url": "https://storage.googleapis.com/.../signed-agreement.pdf",
    "signed_at": "2027-01-15T10:22:00Z"
  }
}
```

#### Field Rules

| Field | Type | Required | Notes |
|---|---|---|---|
| `company_id` | integer | **Yes** | Raw `gt_companies.id`. Must own `property_id` (and `unit_id` if provided). |
| `property_id` | integer | **Yes** | Raw `gt_properties.id`. |
| `unit_id` | integer \| null | No | Raw `gt_v2_units.id` if the Alliance listing was linked to a specific vacant GT unit. If `null`, GT creates a new unit under `property_id` named `unit_name`. |
| `unit_name` | string | Conditional | Required when `unit_id` is `null` (e.g. `"Flat 3B"`). |
| `alliance_deal_uuid` | string (UUID) | **Yes** | Unique Upward Alliance deal ID. **Primary idempotency key.** |
| `upward_user_id` | string (UUID) | **Yes** | Tenant's `upward_user.uuid` on Upward. Stored on `upward_users.upward_user_id`. |
| `upward_property_uuid` | string (UUID) | **Yes** | Tenant's `upward_user_property.uuid` on Upward. Stored on `upward_property_units.upward_property_id`. |
| `tenant.*` | object | **Yes** | `first_name`, `last_name`, `email`, `phone` (optional `is_corporate`, `corporate_name`). |
| `tenancy.*` | object | **Yes** | `rent_amount`, `rent_currency` (`"NGN"`), `rent_type` (`"yearly" \| "monthly" \| "lease"`), `rent_start_date`, `rent_end_date` (`YYYY-MM-DD`). |
| `payment.*` | object | **Yes** | `amount_paid`, `rent_component_paid`, `payment_date` (`YYYY-MM-DD`), `payment_reference`, `provider`, `breakdown[]`. |
| `contract` | object \| null | No | Signed agreement metadata & PDF URL (if signed on Upward). |

### Required Backend Behavior (Inside `DB::transaction()`)

1. **Idempotency Check (First Step):**
   - Check if `upward_property_units` already has a row for `upward_property_id = $data['upward_property_uuid']` (or store `alliance_deal_uuid` on a unique column / lookup).
   - If already onboarded, do **not** duplicate the tenant, unit, or rent history — immediately return `200 OK` with `already_onboarded: true` and the existing IDs.
2. **Validate Ownership & Vacancy:**
   - Verify `Property` belongs to `company_id` (`404` if not).
   - If `unit_id` is provided: verify `Unit` belongs to `property_id` & `company_id`. If `unit.tenant_id` is already occupied by a **different** tenant, return `409 Conflict` (`UNIT_ALREADY_OCCUPIED`).
   - If `unit_id` is `null`: create a new `Unit` (`gt_v2_units`) under `property_id` & `company_id` with `name = unit_name`.
3. **Find or Create Tenant (`gt_users`):**
   - Look up existing tenant in `gt_users` by normalized `email` (scoped to `company_id` per GT's tenant uniqueness rules, reusing `CreateTenantFromUnit` conventions) or create a new tenant user with `first_name`, `last_name`, `email`, `phone`, `company_id`.
4. **Assign Tenant to Unit & Record Rent Payment:**
   - Mirrors `TenantController@addToUnit()`:
     - Set `unit.tenant_id = $tenant->id`, `rent_type`, `rent_currency`, `lease_duration`, `rent_amount`, `rent_start_at`, `rent_end_at`, `occupancy_status = 'occupied'` (or `true` per column type).
     - Ensure unit `Wallet` exists via `WalletService::createWallet()`.
     - Create `RentPaymentHistory` for `rent_component_paid` (or `amount_paid`) with `payment_date` and reference `payment_reference`. Note: because Upward already verified the Paystack payment, **do not require manual PM approval** to mark the unit occupied (or auto-approve the rent history entry).
5. **Attach Signed Contract (If Provided):**
   - Store/link `contract.signed_pdf_url` (and `document_title`) as a tenant/unit document record so it shows up under the unit's Documents tab in GT and in `tenant-app/documents`.
6. **Create Upward Bridge Links (Critical for Seamless Tenant App):**
   - `UpwardUser::updateOrCreate(['goodtenant_user_id' => $tenant->id], ['uuid' => Str::uuid(), 'upward_user_id' => $data['upward_user_id'], 'accepted_at' => now()])`
   - `UpwardPropertyUnit::updateOrCreate(['unit_id' => $unit->id, 'upward_property_id' => $data['upward_property_uuid']], ['upward_user_id' => $data['upward_user_id']])`

### Response (`201 Created`, or `200 OK` on Idempotent Replay)

```json
{
  "success": true,
  "message": "Tenant onboarded to Good Tenants successfully",
  "data": {
    "already_onboarded": false,
    "company_id": 42,
    "property_id": 108,
    "unit_id": 512,
    "tenant_id": 8901,
    "upward_property_unit_id": 344,
    "tenant_app_ready": true
  }
}
```

### Error Responses

| HTTP Status | Error Code | When to Return | Upward Retry Behavior |
|---|---|---|---|
| `401` | `UNAUTHORIZED` | Missing/invalid `Bearer UPWARD_API_TOKEN` | Stops (permanent 4xx → dead-letter + alert) |
| `404` | `COMPANY_OR_PROPERTY_NOT_FOUND` | `company_id`, `property_id`, or `unit_id` not found / mismatched ownership | Stops (permanent 4xx → dead-letter + alert) |
| `409` | `UNIT_ALREADY_OCCUPIED` | Supplied `unit_id` already has a different active tenant | Stops (surfaces conflict to ops/PM) |
| `422` | `VALIDATION_ERROR` | Invalid dates, missing required fields | Stops (permanent 4xx) |
| `429` / `5xx` | — | Rate limit or transient DB/server error | Automatic exponential backoff retry via Upward's `GtWebhookQueueService` |

---

## 4. Suggested Route Registration (`Modules/Upward/Routes/api.php`)

Inside the existing `Route::middleware([AuthenticateUpwardApiToken::class])->prefix('integration')->group(...)` block:

```php
Route::prefix('alliance')->group(function () {
    Route::get('companies/{company_id}/properties', 'UpwardAllianceController@listCompanyProperties');
    Route::post('onboard-tenant', 'UpwardAllianceController@onboardTenant');
});
```

---

## 5. Phase 2 Optional Endpoints (Not Required for v1)

For v1, GT teams can copy contract templates into Alliance's Contract Studio and invite staff as Alliance sub-agents. When we are ready to eliminate those manual steps, we can add two read-only endpoints under the exact same `/api-upward/v1/integration/alliance` prefix and token:

| Endpoint | Purpose | Existing GT Table/Model |
|---|---|---|
| `GET /companies/{company_id}/document-templates` | Import active GT tenancy/offer templates directly into Alliance Contract Studio. | `gt_document_templates` (`is_active = true`) |
| `GET /companies/{company_id}/employees` | Allow GT staff members to SSO in with scoped team permissions automatically. | `gt_users` (company employees & roles) |

---

## 6. Verification Checklist for GT Developer

Before handoff to Upward staging, please verify:

1. **Auth Guard:** Calling either endpoint without `Authorization: Bearer $UPWARD_API_TOKEN` returns `401`.
2. **Properties + Vacant Units:**
   ```bash
   curl -s "$GT_API_URL/api-upward/v1/integration/alliance/companies/42/properties?include=vacant_units,bank_accounts" \
     -H "Authorization: Bearer $UPWARD_API_TOKEN" \
     -H "Accept: application/json"
   ```
   Returns raw numeric IDs (`id`, `vacant_units[].id`) and excludes occupied units from `vacant_units`.
3. **Tenant Onboarding (First Call + Replay):**
   - First `POST /api-upward/v1/integration/alliance/onboard-tenant` returns `201`, creates/assigns the tenant to the unit, sets `occupancy_status = occupied`, records `RentPaymentHistory`, and inserts `upward_users` + `upward_property_units`.
   - Re-sending the exact same payload returns `200` with `already_onboarded: true` and does **not** create duplicate rows.
   - Sending `unit_id: null` with `unit_name: "Flat 9A"` creates `"Flat 9A"` under `property_id` and assigns the tenant.
   - Sending an already-occupied `unit_id` (different tenant) returns `409`.
4. **Tenant App Continuity:** After onboarding, calling `GET /api-upward/v1/integration/tenant-app/documents?externalUnitId={unit_id}` with the returned `unit_id` succeeds immediately.
