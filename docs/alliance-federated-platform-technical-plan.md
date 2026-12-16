# Upward Alliance — Federated Multi-Listing Platform Technical Plan

> **Audience:** Engineers and AI agents working on this branch.
> **Purpose:** Single source of truth for architecture, scope boundaries, current baseline, known gaps, and step-by-step execution phases so any agent or developer can pick up work seamlessly without losing context.

---

## 1. Executive Summary & Architectural Decision

We are building **Upward Alliance** as a **shared multi-listing, discovery, and referral platform** accessible to both:
- **Upward PM** property managers (`client/apps/upward-pm`)
- **Good Tenants (GT)** property managers (`good-tenant-core-dashboard` / `liveable-landlord-api`, Laravel stack maintained by a separate developer)

While prospective tenants and house hunters browse, inquire, and track deals on **Upward Pay** (`client/apps/upward-pay`).

### Core Architectural Pattern: Single System of Record + Federated SSO + Standalone App
Instead of duplicating listing tables and UIs across Good Tenants (Laravel) and Upward (NestJS) and maintaining fragile two-way syncs:
1. **Single Backend & Database:** `server/apps/api` (`upward_alliance_*` Prisma tables) is the sole system of record for listings, discovery, referrals, inquiries, lead pipeline stages, ratings, and commissions.
2. **Standalone Frontend App:** Extract Alliance out of `client/apps/upward-pm` into its own Next.js app at `client/apps/upward-alliance` (e.g., `alliance.upward.ng` / `alliance.goodtenants.io`) with isolated auth, middleware, cookies, and neutral branding.
3. **Shared UI via Existing Monorepo Workspaces:** Reuse UI components and design tokens via our existing **pnpm workspaces + Turborepo** setup (`pnpm-workspace.yaml` already includes `client/apps/*` and `client/libs/*`) — no Module Federation or micro-frontend frameworks.
4. **Unified SSO Handoff:** Both `upward-pm` and `good-tenant-core-dashboard` launch `upward-alliance` using the **same** short-lived signed SSO token exchange flow. The GT developer only implements **one** SSO token-signing endpoint/button on their side.

---

## 2. Scope Boundaries

### In Scope (Owned by Upward Alliance)
- Listing creation, editing, media management, publishing, unpublishing, and archiving (`LINKED_INVENTORY` for Upward PMs; `INDEPENDENT` for both Upward PMs and GT PMs).
- PM-to-PM network discovery and listing tracking.
- Client referral link generation, public referral resolution, and marketplace browsing/filtering on `upward-pay`.
- Direct & referred prospect inquiries, PM notifications, and lead pipeline stage tracking (`NEW -> CONTACTED -> INTERESTED -> VIEWING -> APPLICATION -> CONVERTED | LOST`).
- Tenant-facing deal progress tracker (`My Deals` in `upward-pay`), ratings, and commission tracking.
- Federated SSO login for both Upward PM and Good Tenants PMs.

### Explicitly Out of Scope (Deferred)
- **Tenant onboarding, lease signing, KYC verification, and rent payment handover:** Once a lead reaches `CONVERTED`, the PM completes onboarding on their own host platform (Upward PM or Good Tenants).
- **Two-way property/unit database sync with Good Tenants:** GT PMs create `INDEPENDENT` listings in V1. *(Optional V2: a single read-only "Import from GT" picker endpoint.)*
- **Wiring `upward-pay`'s `exclusive-homes` mock prototype:** Remains hidden/separate until the post-conversion viewing/KYC phase is scoped.

---

## 3. Current Baseline (What Already Exists)

### Backend (`server/apps/api`)
- **Schema:** `server/apps/api/prisma/schema/alliance.prisma` — defines `upward_alliance_pm_profile`, `upward_alliance_qualification`, `upward_alliance_pm_qualification`, `upward_alliance_listing`, `upward_alliance_listing_media`, `upward_alliance_listing_tracker`, `upward_alliance_referral`, `upward_alliance_commission`, `upward_alliance_rating`.
- **Domains:** `server/apps/api/src/domains/alliance/alliance.entity.ts` & `alliance.repository.interface.ts` (9 Symbol tokens).
- **Infrastructure:** 9 Prisma repositories in `server/apps/api/src/shared/infrastructure/prisma/repositories/prisma-alliance-*.repository.ts`.
- **Application:** 39 use cases in `server/apps/api/src/application/alliance/use-cases/` and DTOs in `src/application/alliance/dtos/`.
- **Controllers:**
  - PM: `pm-alliance-listing.controller.ts`, `pm-alliance-discover.controller.ts`, `pm-alliance-referral.controller.ts`, `pm-alliance-commission.controller.ts`, `pm-alliance-profile.controller.ts`, `pm-alliance-rating.controller.ts`.
  - Public: `public-alliance.controller.ts` (`/public/alliance/listings`, `/public/alliance/referrals/:shareToken`, `/public/alliance/listings/:uuid/inquiries`).
  - User (`upward-pay`): `user-alliance.controller.ts` (`/user/alliance/journeys`, `/user/alliance/ratings`).
  - Admin: `admin-alliance.controller.ts`.

### `upward-pm` (`client/apps/upward-pm`)
- Existing Alliance pages: `src/app/alliance/*` (`discover`, `listings`, `listings/new`, `listings/[uuid]`, `listings/[uuid]/edit`, `referrals`, `commissions`, `referral/[token]`).
- Existing feature module: `src/features/alliance/*` (`services/allianceService.ts`, `hooks/useAlliance.ts`, `types/alliance.types.ts`, `components/*`, `utils/*`).

### `upward-pay` (`client/apps/upward-pay`)
- Live Alliance Marketplace: `src/app/alliance/*` (public browse, detail, `/alliance/ref/[token]`) and `src/app/dashboard/alliance/*` (authenticated Explore + My Deals).
- Feature module: `src/features/alliance/*`.

### Known Bugs & Gaps Identified in Current Baseline
1. **Broken referral/notification URLs:** Backend (`create-alliance-referral.use-case.ts`, `update-alliance-lead-stage.use-case.ts`) hardcodes `https://app.upward.ng/shared/listings/${shareToken}`, while `upward-pay`'s actual route is `/alliance/ref/[token]`.
2. **Broken `upward-pm` fallback share link:** `ShareReferralModal.tsx` falls back to `${window.location.origin}/alliance/referral/${token}`, which is blocked by `upward-pm` auth middleware and `useAllianceProfile()` layout gate.
3. **PM inquiry notifications are stubbed:** `submit-alliance-inquiry.use-case.ts` injects `NotificationService` but only calls `this.logger.log(...)`.
4. **Listing owner PM cannot see partner-referred leads:** `PrismaAllianceReferralRepository.findPmReferrals`, `GetAllianceReferralDetailUseCase`, and `UpdateAllianceLeadStageUseCase` strictly filter by `referringPmId === pmId`, hiding leads referred by partner PMs from the listing owner.
5. **`visibility` (`ALLIANCE` vs `PRIVATE`) is dropped:** Rendered in `ListingBasicsForm.tsx`, but omitted from frontend payloads and backend `create`/`update` use cases.
6. **`isSourceDeleted` is never set:** Checked across queries, but deleting an `upward_pm_property`/`upward_pm_unit` only nulls the FK without flagging `isSourceDeleted = true`.
7. **Coupled PM identity:** `upward_alliance_pm_profile.pmId` assumes an `upward_pm` record exists, blocking federated GT PMs.

---

## 4. Target System Architecture

```mermaid
flowchart LR
    UPM["upward-pm (Host App)"] -- "1. Signed SSO Token" --> ALLIANCE["client/apps/upward-alliance (Standalone Next.js)"]
    GT["good-tenant-core-dashboard (GT Host App)"] -- "1. Signed SSO Token" --> ALLIANCE
    SHARED["client/libs/ui + @upward/client-shared"] -. "Workspace imports" .-> UPM
    SHARED -. "Workspace imports" .-> ALLIANCE

    ALLIANCE -- "2. SSO Exchange + Alliance APIs (HTTP-only cookie)" --> API["server/apps/api (NestJS + Prisma)"]
    UPAY["client/apps/upward-pay (Tenants)"] -- "Public Listings, Inquiries, My Deals, Ratings" --> API
    API -- "Email / In-App Links (UPWARD_PAY_URL/alliance/ref/:token)" --> UPAY
    API -- "Inquiry & Stage Notifications (Email + In-App)" --> ALLIANCE
```

---

## 5. Phased Implementation Plan

> **Coding Standards Reminder (from `.agents/rules/coding-guideline.md`):**
> - Backend: Strict Clean Architecture / DDD (zero cross-layer imports in `src/domains`, Symbol repo tokens, single-class `execute()` use cases registered in `ApplicationModule`, `class-validator` DTOs with `!`, thin controllers, HTTP-only cookie JWT guards).
> - Frontend: Next.js App Router (15+), TanStack Query (`useMutation` + `useQueryClient`), `react-hook-form` + `zod`, Vanilla CSS + BEM + `variables.css` tokens, `lucide-react` icons only (no emojis), `await searchParams` / `await cookies()`.

### Phase 1: Fix Broken Cross-App Communication & Data Integrity (`server/apps/api`)
- [x] **1.1 Env-driven tenant referral URLs**
  - Add `UPWARD_PAY_URL` env config (fallback `https://upward.goodtenants.io`).
  - Update `create-alliance-referral.use-case.ts` and `update-alliance-lead-stage.use-case.ts` to build `${UPWARD_PAY_URL}/alliance/ref/${shareToken}` (and return `shareUrl` in referral API responses so frontends never guess URLs).
- [x] **1.2 Real PM Inquiry Notifications**
  - Update `submit-alliance-inquiry.use-case.ts` to send both an email (via `EmailService`) and an in-app notification to the listing owner PM and (if different) the referring PM whenever an inquiry is submitted.
- [x] **1.3 Listing Owner Visibility into Partner-Referred Leads**
  - Update `IAllianceReferralRepository.findPmReferrals` and `PrismaAllianceReferralRepository` to support filtering by `role: 'ALL' | 'REFERRING' | 'LISTING_OWNER'` (default `ALL`: `referringPmId === actorId OR listing.pmId === actorId`).
  - Update `GetAllianceReferralDetailUseCase` and `UpdateAllianceLeadStageUseCase` authorization checks to permit both the referring PM and the listing owner PM.
- [x] **1.4 Fix `visibility` persistence**
  - Add optional `visibility` (`ALLIANCE | PRIVATE`) to `CreateAllianceListingDto`, `CreateAllianceListingUseCase`, and `UpdateAllianceListingUseCase`.
- [x] **1.5 Fix `isSourceDeleted` lifecycle**
  - In property/unit deletion repositories (`PrismaPmPropertyRepository.delete` & `PrismaPmUnitRepository.delete`), atomically mark any linked `upward_alliance_listing` records with `isSourceDeleted: true`, `sourceDeletedAt: new Date()`, and `status: 'UNPUBLISHED'`.

**Phase 1 Exit Criteria:** Inquiries notify the right PM(s); referral links open directly on `upward-pay/alliance/ref/[token]`; listing owners can view & advance partner-referred leads; `visibility` saves and updates properly.

---

### Phase 2: Backend Federated Identity & Unified SSO (`server/apps/api`)
- [ ] **2.1 Decouple Alliance Actor from `upward_pm` in Prisma**
  - Add enum `UpwardAllianceIdentitySource { UPWARD_PM, GOOD_TENANTS }` to `alliance.prisma`.
  - Update `upward_alliance_pm_profile`:
    - Add `source UpwardAllianceIdentitySource @default(UPWARD_PM)`
    - Add `externalPmId String?` (unique per `source`: `@@unique([source, externalPmId])`)
    - Add display fields for federated PMs (`displayName`, `email`, `phone`, `companyName`, `avatarUrl`) so listings/referrals don't require joining `upward_pm` tables.
    - Make `pmId` nullable (`Int?`) for GT PMs, or introduce `allianceProfileId` as the canonical owner/referring foreign key across `upward_alliance_listing`, `upward_alliance_referral`, `upward_alliance_listing_tracker`, `upward_alliance_commission`, `upward_alliance_rating` (with a clean backfill migration for existing rows).
  - Run Prisma migration and verify backward compatibility for existing Upward PM data.
- [ ] **2.2 Alliance-Scoped Auth Guard & Cookie**
  - Create `AllianceJwtAuthGuard` reading an HTTP-only `alliance_access_token` cookie (with fallback to Upward PM `access_token` only if desired during transition).
  - Payload contains `{ allianceProfileId, source, pmId?, externalPmId?, email, name }`.
  - Attach `AllianceJwtAuthGuard` to all `/pm/alliance/*` (or `/alliance/*`) endpoints; gate `LINKED_INVENTORY` creation/listing queries to `source === 'UPWARD_PM' && pmId != null`.
- [ ] **2.3 Unified SSO Exchange Endpoints**
  - `POST /api/v1/pm/alliance/sso-token` (guarded by `JwtAuthGuard` for `upward-pm`): signs a 60-second single-use/short-lived JWT (`aud: 'upward-alliance'`, `iss: 'upward-pm'`).
  - `POST /api/v1/alliance/auth/sso-exchange` (public):
    - Accepts `{ token, provider: 'UPWARD_PM' | 'GOOD_TENANTS' }`.
    - Verifies JWT signature (`ALLIANCE_SSO_UPWARD_SECRET` or `ALLIANCE_SSO_GT_SECRET` / JWKS), `exp` (<= 120s), and `aud`.
    - Upserts `upward_alliance_pm_profile` (auto-enabling or respecting admin enablement policy).
    - Sets HTTP-only `alliance_access_token` cookie and returns `{ profile, returnUrl }`.
  - `POST /api/v1/alliance/auth/logout`: clears `alliance_access_token`.
- [ ] **2.4 Good Tenants Integration Contract (Hand-off Spec for GT Dev)**
  - Document the exact JWT claims GT's Laravel backend must sign:
    ```json
    {
      "iss": "good-tenants",
      "aud": "upward-alliance",
      "sub": "<gt_pm_id>",
      "email": "pm@agency.com",
      "name": "Jane Doe",
      "companyName": "Prime Homes Ltd",
      "phone": "+2348012345678",
      "iat": 1734290000,
      "exp": 1734290060
    }
    ```
  - GT redirects browser to `${ALLIANCE_APP_URL}/sso/callback?provider=GOOD_TENANTS&token=<jwt>&returnUrl=<gt_dashboard_url>`.

**Phase 2 Exit Criteria:** Both an Upward PM and a simulated GT JWT can exchange into an Alliance session cookie, create/publish `INDEPENDENT` listings, discover network listings, create referrals, and manage leads.

---

### Phase 3: Shared UI Package Extraction (`client/libs/`)
- [ ] **3.1 Create or extend workspace UI package** (`client/libs/ui` as `@upward/ui`, or extend `@upward/client-shared` in `client/libs/shared`).
- [ ] **3.2 Move shared tokens & primitives** used by both `upward-pm` and `upward-alliance`:
  - `variables.css` design tokens (`--clay`, `--dark`, `--bg`, `--text-muted`, etc.)
  - `UpwardLogo`, `Button`, `Modal`, `ConfirmationModal`, `FormSelect`, skeleton loaders.
- [ ] **3.3 Configure `transpilePackages`** in `next.config.*` for both `upward-pm` and `upward-alliance`, and verify `pnpm run type-check` and `pnpm run build` via Turborepo.

---

### Phase 4: Standalone `client/apps/upward-alliance` App
- [ ] **4.1 Scaffold `client/apps/upward-alliance`** (Next.js App Router 15+, TanStack Query, `react-hook-form`, `zod`, `lucide-react`, Vanilla CSS + BEM, importing shared primitives from `@upward/ui` / `@upward/client-shared`).
- [ ] **4.2 Implement SSO Callback & Auth Context**
  - `/sso/callback`: calls `POST /alliance/auth/sso-exchange`, stores `returnUrl` (e.g., Upward PM or GT dashboard), redirects to `/discover`.
  - Clean `middleware.ts`: only protects Alliance routes; unauthenticated users see a clear "Launch from Upward PM or Good Tenants" landing screen (no PM-only redirects).
  - Neutral shell header/sidebar with **"Back to Upward PM"** / **"Back to Good Tenants"** switcher based on `profile.source`.
- [ ] **4.3 Migrate Alliance Feature & Fix Existing UI Gaps**
  - Move `src/features/alliance/*` and `src/app/alliance/*` from `upward-pm` into `upward-alliance`.
  - Hide `LINKED_INVENTORY` option in the listing wizard when `profile.source === 'GOOD_TENANTS'`.
  - Fix `visibility` toggle binding on Create & Edit pages.
  - Use backend-returned `referral.shareUrl` directly in `ShareReferralModal` and `referrals/page.tsx` (fix the `copiedToken` mismatch bug too).
  - Add "Owner Leads" vs "My Referrals" filter tabs in `referrals/page.tsx`.
  - Add Alliance Profile settings page (`PATCH /pm/alliance/profile` for `pmTitle`, `bio`).

---

### Phase 5: Host App Cleanup & `upward-pay` Polish
- [ ] **5.1 `upward-pm` Integration**
  - Replace the sidebar Alliance sub-pages with a single **"Alliance Marketplace"** launcher that calls `POST /pm/alliance/sso-token` and opens/redirects to `${NEXT_PUBLIC_ALLIANCE_URL}/sso/callback?provider=UPWARD_PM&token=...`.
  - *(Optional)* Add a "List on Alliance" shortcut on Property/Unit detail views that deep-links to `${NEXT_PUBLIC_ALLIANCE_URL}/listings/new?propertyId=...` via SSO.
  - Remove legacy `src/app/alliance/*` and `src/features/alliance/*` from `upward-pm` once verified.
- [ ] **5.2 `upward-pay` Polish**
  - Wire missing filters (`city`, `state`, `minPrice`, `maxPrice`, `bathrooms`) in `AllianceFilterBar.tsx` and fix `onReset` clearing `searchInput`.
  - Fix `AllianceInquiryModal.tsx` async initial state sync (`useEffect` when `user`/`referralContext` loads).
  - Remove dead/untriggered `AllianceRatingModal` state on detail pages (or wire it cleanly).
  - Add a mobile navigation entry point for `/dashboard/alliance`.

---

## 6. Verification & QA Checklist (Before Merging)

1. **Upward PM E2E:** Login to `upward-pm` → click Alliance launcher → lands authenticated in `upward-alliance` → create `LINKED_INVENTORY` listing → publish → appears in `upward-pay/alliance`.
2. **Good Tenants PM E2E:** Sign test GT JWT → open `/sso/callback?provider=GOOD_TENANTS&token=...` → lands authenticated in `upward-alliance` with "Back to Good Tenants" switcher → create `INDEPENDENT` listing (no `LINKED_INVENTORY` option shown) → publish → appears in `upward-pay/alliance`.
3. **Cross-PM Referral E2E:** GT PM discovers Upward PM's listing → creates referral → client receives link to `upward-pay/alliance/ref/:token` → submits inquiry → **both** GT PM (referrer) and Upward PM (owner) receive notification and see the lead → advance stage to `VIEWING` / `CONVERTED` → tenant sees updated stepper in `upward-pay` **My Deals** and can submit rating.
4. **Isolation Check:** GT PM session cookie cannot access any `/pm/properties`, `/pm/payments`, or `/pm/tenants` endpoint (returns `401`/`403`).
5. **Monorepo Checks:** `pnpm run type-check`, `pnpm run lint`, and `pnpm run build` pass across all workspaces.
