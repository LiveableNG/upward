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
- [x] **2.1 Decouple Alliance Actor from `upward_pm` in Prisma**
  - Added enum `UpwardAllianceIdentitySource { UPWARD_PM, GOOD_TENANTS }` to `alliance.prisma`.
  - Updated `upward_alliance_pm_profile` with `source`, `externalPmId` (`@@unique([source, externalPmId])`), `displayName`, `email`, `phone`, `companyName`, `avatarUrl`.
  - Federated Good Tenants PMs provision a password-locked shadow identity row (`passwordHash: 'FEDERATED_GT_SSO'`, `pmType: 'ALLIANCE_FEDERATED_GT'`) so all existing Alliance FKs/use cases work with zero breaking changes. *(Run `prisma migrate dev` / `prisma db push` when applying to DB.)*
- [x] **2.2 Alliance-Scoped Auth Guard & Cookie**
  - Created `AllianceJwtAuthGuard` reading HTTP-only `alliance_access_token` (signed with `ALLIANCE_JWT_SECRET`, `aud: 'upward-alliance'`, isolated from `JwtStrategy`), with fallback to standard `JwtAuthGuard` during transition.
  - Switched all 6 `PmAlliance*Controller`s to `AllianceJwtAuthGuard` and blocked `LINKED_INVENTORY` for `GOOD_TENANTS` actors in `CreateAllianceListingUseCase`.
- [x] **2.3 Unified SSO Exchange Endpoints**
  - `POST /api/v1/pm/alliance/profile/sso-token` (guarded by `JwtAuthGuard`) for `upward-pm` handoff.
  - `POST /api/v1/alliance/auth/sso-exchange`, `GET /api/v1/alliance/auth/me`, and `POST /api/v1/alliance/auth/logout` in `AllianceAuthController`.
- [x] **2.4 Good Tenants Integration Contract (Hand-off Spec for GT Dev)**
  - Created standalone developer guide at `docs/good-tenants-alliance-sso-integration.md` with Laravel PHP signing code, JWT claims, env vars, error responses, and `curl` verification steps.

**Phase 2 Exit Criteria:** Both an Upward PM and a simulated GT JWT can exchange into an Alliance session cookie, create/publish `INDEPENDENT` listings, discover network listings, create referrals, and manage leads.

---

### Phase 3: Shared UI Package Extraction (`client/libs/`)
- [x] **3.1 Create or extend workspace UI package** (`client/libs/ui` as `@upward/ui`).
- [x] **3.2 Move shared tokens & primitives** used by both `upward-pm` and `upward-alliance`:
  - `variables.css` design tokens, `toast.css`, `core/*`, `components/*` bundled via `@upward/ui/styles/ui.css`.
  - `UpwardLogo`, `Modal`, `ConfirmationModal`, `ToastProvider`/`useToast`, `StatCard`, `StatGrid`, `ControlBar`, `SearchInput`, `FilterGroup`, `FilterDropdown`, `cn`, `generateId`.
- [x] **3.3 Configure `transpilePackages`** in `next.config.ts` for `upward-alliance` and verified `pnpm --filter @upward/ui run type-check`, `pnpm --filter upward-alliance run type-check`, and `pnpm --filter upward-alliance run build`.

---

### Phase 4: Standalone `client/apps/upward-alliance` App
- [x] **4.1 Scaffold `client/apps/upward-alliance`** (Next.js App Router 16, TanStack Query, `react-hook-form`, `zod`, `lucide-react`, Vanilla CSS + BEM, importing shared primitives from `@upward/ui`).
- [x] **4.2 Implement SSO Callback & Auth Context**
  - `/sso/callback`: calls `POST /alliance/auth/sso-exchange`, stores `returnUrl` (Upward PM or GT dashboard), redirects to `/discover` (or `?next=...`).
  - Clean neutral shell (`AllianceShell`) with **"Back to Upward PM"** / **"Back to Good Tenants"** switcher based on `identitySource`, and an unauthenticated launch screen pointing to both host dashboards.
- [x] **4.3 Migrate Alliance Feature & Fix Existing UI Gaps**
  - Migrated `src/features/alliance/*` and routes (`/discover`, `/listings`, `/referrals`, `/commissions`) into `upward-alliance`.
  - Hid `LINKED_INVENTORY` option in `ListingSourceSelector` & `listings/new/page.tsx` when `!canLinkInventory` (`GOOD_TENANTS`).
  - Fixed `visibility` toggle binding on Create & Edit pages.
  - Updated `ShareReferralModal` and `referrals/page.tsx` to use backend `referral.shareUrl` (fallback `https://upward.goodtenants.io/alliance/ref/:token`) and fixed the `copiedToken` mismatch bug.
  - Added Alliance Profile settings page (`/settings`) using `react-hook-form` + `zod` + `useUpdateAllianceProfile()`.

---

### Phase 5: Host App Cleanup & `upward-pay` Polish
- [x] **5.1 `upward-pm` Integration & Deduplication**
  - Linked `@upward/ui` into `upward-pm` (`package.json` + `transpilePackages: ['@upward/ui']` in `next.config.ts`), replaced 10 duplicated UI primitives with thin re-exports, consolidated shared CSS into `@upward/ui/styles/ui.css`, and deleted duplicated stylesheets.
  - Replaced `upward-pm`'s sidebar Alliance sub-pages with a one-click SSO launcher (`POST /pm/alliance/profile/sso-token` → `launchUrl`) and removed legacy `src/app/alliance/*`, `src/features/alliance/*`, and `src/styles/features/alliance.css`.
- [x] **5.2 `upward-pay` Polish**
  - Fixed `AllianceFilterBar.tsx` reset clearing `searchInput` and synced async initial values in `AllianceInquiryModal.tsx`.
  - Documented Monorepo Shared-Package Reuse & Incremental Deduplication rules in `.agents/rules/coding-guideline.md`.

---

## 6. Verification & QA Checklist (Foundation Phases 1–5)

1. **Upward PM E2E:** Login to `upward-pm` → click Alliance launcher → lands authenticated in `upward-alliance` → create `LINKED_INVENTORY` listing → publish → appears in `upward-pay/alliance`.
2. **Good Tenants PM E2E:** Sign test GT JWT → open `/sso/callback?provider=GOOD_TENANTS&token=...` → lands authenticated in `upward-alliance` with "Back to Good Tenants" switcher → create `INDEPENDENT` listing (no `LINKED_INVENTORY` option shown) → publish → appears in `upward-pay/alliance`.
3. **Cross-PM Referral E2E:** GT PM discovers Upward PM's listing → creates referral → client receives link to `upward-pay/alliance/ref/:token` → submits inquiry → **both** GT PM (referrer) and Upward PM (owner) receive notification and see the lead → advance stage to `VIEWING` / `CONVERTED` → tenant sees updated stepper in `upward-pay` **My Deals** and can submit rating.
4. **Isolation Check:** GT PM session cookie cannot access any `/pm/properties`, `/pm/payments`, or `/pm/tenants` endpoint (returns `401`/`403`).
5. **Monorepo Checks:** `pnpm run type-check`, `pnpm run lint`, and `pnpm run build` pass across all workspaces.

---

## 7. Full Product PRD Roadmap — Upward Letting & Brokerage (Closed Multi-Listing Marketplace)

Built directly on top of the Phase 1–5 standalone `upward-alliance` + `@upward/ui` + federated identity foundation.

### Locked Product Decisions
1. **Flexible Rent Plans — Imperial Banking (ON HOLD / Feature-Flagged OFF):** Schema and shared calculator (`@upward/client-shared`) are in place, but all UI surfaces are gated behind `NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT=true` (default `false`) while Imperial Banking loan interest rates and KYC requirements are being finalized.
2. **Sub-Agent Hierarchy Depth:** Strictly **1 level deep** (Verified Principal Agent → Sub-Agents; sub-agents cannot recruit sub-agents).
3. **Commission Split Definition:** **Per listing** (`coBrokerCommissionType`, `coBrokerCommissionRate`, `subAgentCommissionRate` configured on each listing).
4. **Shared Link Action Tracking (Industry Standard):** DocSend/Zillow-style event log tracking `LINK_OPENED`, `LISTING_VIEWED`, `SAVED`, `REFERRED`, and `INQUIRY_SUBMITTED` with actor metadata and timestamps.

### Release 1: MVP — Web Onboarding, Verification, Bulk Multi-Unit Upload, Flexible Rent & Dual Sharing
- [x] **R1.1 Prisma Schema & Shared Calculator (`server/apps/api`, `client/libs/shared`)**
  - Extend `upward_alliance_pm_profile` with `ALLIANCE_DIRECT` source, `verificationStatus` (`UNVERIFIED | PENDING_VERIFICATION | VERIFIED | REJECTED`), `verificationMethod` (`NIESV | COMPANY_DIRECTORY | PRINCIPAL_SUPERVISION | ADMIN_OVERRIDE`), `niesvNumber`, `verificationDocUrl`, `companyId`, `companyMembershipStatus`, `parentProfileId` (1-level self-relation), `subAgentStatus`, `principalSlug`, `otpCodeHash`, `otpExpiresAt`.
  - Add `upward_alliance_company` (pre-vetted company directory + user-submitted firms + company-admin approval).
  - Extend `upward_alliance_listing` with `allowFlexibleRent`, `allowedPaymentPlans` (`ANNUAL`, `BIANNUAL`, `QUARTERLY`), `coBrokerCommissionType`, `coBrokerCommissionRate`, `subAgentCommissionRate`, `shareWithParent`.
  - Add `upward_alliance_share_collection`, `upward_alliance_share_collection_item`, and `upward_alliance_share_event` for multi-property PM/Tenant sharing & activity tracking.
  - Add `calculateFlexibleRentPlans()` in `@upward/client-shared`.
- [x] **R1.2 Backend APIs (`server/apps/api`)**
  - Lightweight Web Auth: `POST /alliance/auth/request-otp`, `POST /alliance/auth/verify-otp` (minimal signup, no app download; `UNVERIFIED` can view shared links; `VERIFIED` required for publishing/co-broking).
  - Company Directory & Verification: `GET /alliance/companies`, `POST /alliance/companies`, `POST /alliance/verification/submit`, `POST /alliance/companies/:uuid/members/:profileUuid/review`.
  - Eager Pre-Listing Media Presign + Bulk Multi-Unit Upload: `POST /pm/alliance/listings/media/presign-temp` (uploads immediately on file select) + `POST /pm/alliance/listings/bulk` (1–10 units + pre-uploaded media keys in one atomic call).
  - Dual Multi-Property Share Links & Action Tracking: `POST /pm/alliance/shares`, `GET /pm/alliance/shares`, `GET /public/alliance/shares/:token`, `POST /public/alliance/shares/:token/events`.
- [x] **R1.3 Frontend UI (`client/apps/upward-alliance`, `client/apps/upward-pay`)**
  - `upward-alliance`: `/login` (email OTP web sign-in), `/verify` (NIESV upload or Company Directory selection/creation), `/listings/bulk` (split-pane 5–10 unit uploader with eager parallel image uploads + quarterly/biannual flexible rent toggle + per-listing commission split), `/shared/[token]` (PM-gated multi-property share view with automatic action logging), and `/shares` (Share Link creator & Activity feed).
  - `upward-pay`: Display Quarterly / Biannual installment breakdowns on `AllianceListingCard` & public `/alliance/shared/[token]` collection page + *"Download Upward Pay / Complete Profile for Rent Support"* CTA.

### Release 2: Sub-Agent Network (1 Level Deep) & Per-Listing Revenue Sharing
- [x] **R2.1 Principal ↔ Sub-Agent Flow:** Verified Principal invite link (`/join/[slug]`), `GET /pm/alliance/team`, `POST /pm/alliance/team/join` (enforcing 1-level depth), `PATCH /pm/alliance/team/sub-agents/:profileUuid/review` (auto-verifies sub-agent under Principal's supervision on approval), `GET /public/alliance/principals/:slug`, automatic visibility of Principal's published listings to approved sub-agents, sub-agent shared listings (`shareWithParent`), and `/team` + `/join/[slug]` UI in `upward-alliance`.
- [x] **R2.2 Multi-Tier Commission Ledger:** Updated `ConvertAllianceReferralUseCase` to apply per-listing `coBrokerCommissionType`/`coBrokerCommissionRate` and automatically record an immutable Principal supervision override commission (`subAgentCommissionRate` or 20% of sub-agent commission) when an approved sub-agent converts a referral.

### Release 3: Transaction Completion & In-App Contracts
- [ ] **R3.1 In-App Agreement Generation & Verified Closing:** Reuse Upward's existing `PmDocumentController` / digital signature vault and payment/banking-partner webhooks inside Alliance so completed transactions automatically close listings and trigger commission settlement.

---

## 8. Local Testing & E2E Verification Playbook

### 8.1 Environment Setup

**`server/apps/api/.env`:**
```env
ALLIANCE_APP_URL=http://localhost:3004
UPWARD_PAY_URL=http://localhost:3001
ALLIANCE_JWT_SECRET=dev-alliance-jwt-secret
ALLIANCE_SSO_UPWARD_SECRET=dev-upward-sso-secret
ALLIANCE_SSO_GT_SECRET=dev-gt-sso-secret
```

**`client/apps/upward-alliance/.env.local`:**
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_UPWARD_PM_URL=http://localhost:3002
NEXT_PUBLIC_GT_DASHBOARD_URL=https://dashboard.goodtenants.io
NEXT_PUBLIC_UPWARD_PAY_URL=http://localhost:3001
# Keep false while Imperial Banking Flexible Rent terms are on hold:
NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT=false
```

### 8.2 Apply Prisma Migration & Start Apps

```bash
# 1. Apply additive migration & regenerate Prisma client
cd server/apps/api
pnpm exec prisma migrate deploy --schema=./prisma/schema
pnpm exec prisma generate --schema=./prisma/schema

# 2. Start services (separate terminals from repo root)
pnpm --filter api run start:dev          # NestJS API (:4000)
pnpm --filter upward-alliance run dev    # Upward Alliance (:3004)
pnpm --filter upward-pm run dev          # Upward PM (:3002)
pnpm --filter upward-pay run dev         # Upward Pay (:3001)
```

### 8.3 Five-Flow E2E Test Checklist

- [ ] **Flow 1 — Upward PM → Alliance SSO:**
  1. Enable Alliance for your test PM in `admin-site`.
  2. Log into `http://localhost:3002` and click **Alliance** in the sidebar.
  3. Confirm redirect through `http://localhost:3004/sso/callback` → lands on `/discover` with **"Back to Upward PM"** button and `LINKED_INVENTORY` available on `/listings/new`.
  4. Revisit `http://localhost:3004/sso/callback` without query params while logged in → confirm automatic redirect to `/discover`.

- [ ] **Flow 2 — Good Tenants → Alliance SSO (Simulated):**
  1. Generate a 60s test GT JWT using `ALLIANCE_SSO_GT_SECRET`:
     ```bash
     node -e "const crypto=require('crypto'); const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'); const h=b64({alg:'HS256',typ:'JWT'}); const now=Math.floor(Date.now()/1000); const p=b64({iss:'good-tenants',aud:'upward-alliance',sub:'gt-pm-101',email:'gtpm@agency.com',name:'Tunde Adeyemi',companyName:'GT Prime Realty',iat:now,exp:now+60}); const sig=crypto.createHmac('sha256','dev-gt-sso-secret').update(h+'.'+p).digest('base64url'); console.log('http://localhost:3004/sso/callback?provider=GOOD_TENANTS&token='+h+'.'+p+'.'+sig);"
     ```
  2. Open the printed URL in an incognito window → confirm **"Good Tenants Partner"** badge, **"Back to Good Tenants"** link, and only **Independent Listing** shown on `/listings/new`.

- [ ] **Flow 3 — External Agent Web OTP + NIESV / Company Verification:**
  1. Open `http://localhost:3004/login` in incognito → enter any email + name → use the **Dev mode OTP** shown on screen to sign in.
  2. Go to `/verify` → test uploading a PDF/JPG NIESV certificate (direct S3 presigned upload) or selecting/adding a company.
  3. Confirm submission appears in `GET /api/v1/admin/alliance/verifications` and can be approved via `PATCH /api/v1/admin/alliance/verifications/:profileUuid/review`.

- [ ] **Flow 4 — Bulk Multi-Unit Upload (5–10 Units) + Dual Share Links + Action Tracking:**
  1. Go to `http://localhost:3004/listings/bulk` → fill 2–3 units on the left, select multiple images on the right (confirm immediate background S3 upload with **Ready** badges) → click **Publish All Units**.
  2. Go to `/shares` → select multiple listings → generate one **For Agents / PMs** link and one **For Tenants** link:
     - Open the **PM** link in incognito → confirm it gates behind quick OTP sign-in before showing full details; refresh `/shares` as creator to verify `LINK_OPENED`, `LISTING_VIEWED`, and `SAVED` counters + viewer log update.
     - Open the **Tenant** link (`http://localhost:3001/alliance/shared/[token]`) → confirm it loads publicly without login and links to `/alliance/[uuid]`.

- [ ] **Flow 5 — 1-Level Principal ↔ Sub-Agent Supervision & Multi-Tier Commissions:**
  1. As a Verified Principal on `http://localhost:3004/team`, copy the **Sub-Agent Invite Link** (`/join/[slug]`).
  2. Open it in incognito as the OTP agent → click **Request to Join as Sub-Agent**.
  3. Back in the Principal's `/team` page, click **Approve** → refresh the sub-agent's `/team` page and confirm they are auto-verified (`PRINCIPAL_SUPERVISION`) and immediately see all of the Principal's published listings.
  4. Convert a referral created by that sub-agent → verify both the sub-agent's commission and the Principal's supervision override commission are recorded.

---

## 9. Handoff Snapshot, Locked UX / Code Practices & Next Queue (Dec 20, 2026)

> **Branch:** `feat/multi-listing-feature` (note: recent changes below are currently uncommitted in the working tree — commit cleanly before branching or deploying).

### 9.1 Locked Product, UX & Engineering Practices (Must Follow in Future Conversations)

1. **Plain, Non-Jargon Copy & Terminology:**
   - Avoid real-estate or internal jargon (e.g., use **"Total Package"** instead of *"Client First Payment"*, **"Commission Fee"** on Discover instead of *"Co-Broker Split"* or *"One-Time Sub-Agent Fee"*).
   - Never expose fee differences to external agents — label the card fee simply as **`Commission Fee: ₦X`** (resolved per viewer role on the backend/frontend) and add a small **`Sub-Agent`** pill when a sub-agent views an agency/team listing.
   - Always adapt copy to the viewer's actual role (e.g., a sub-agent cannot have sub-agents; show *"Agency Sharing (Automatic) — Shared with [Agency Name] & team"*).

2. **One-Time Fixed Naira Commission Model (Not Recurring %):**
   - Agent commission is a **one-time fixed Naira amount** (`coBrokerCommissionType = 'FIXED'`), paid once on the client's first rent/payment — **never** a recurring annual percentage.
   - Support **`₦0`** cleanly: when fee is `0`, automatically hide the *"Add agent fee to client's total package"* toggle and omit commission badges/breakdowns on Discover and tenant pages.
   - **`includeCommissionInTotal` (`Boolean`, default `true`):**
     - **Direct browse (`upward-pay` without `?ref=`):** Always shows base rent/price (`₦500,000`).
     - **Agent-referred / shared links (`upward-pay/alliance/ref/[token]`, `/alliance/shared/[token]`):** When `fee > 0 && includeCommissionInTotal`, shows **Total Package (`₦520,000`)** with breakdown (`Annual Rent: ₦500,000` + `One-Time Agent Fee: ₦20,000`).

3. **Shared UI & Spatial Consistency (`@upward/ui`):**
   - Always reuse `@upward/ui` primitives (`FormSelect`, `DataTable`, `Modal`, `ConfirmationModal`, `SearchInput`, `FilterDropdown`) instead of native `<select>` or duplicated components.
   - Use Upward PM–style floating dark hover tooltip pills (`.alliance-shell__tooltip`, sidebar `z-index: 60`) on icon-only buttons and collapsed sidebar items — never rely on native HTML `title="..."` tooltips.
   - Keep search bars and filter dropdowns on the **same horizontal row** (do not wrap inline filters in `FilterGroup` when `width: 100%` forces a second line).
   - Make Discover cards **fully clickable** to open details while keeping layered action buttons (**Bookmark**, **Refer**, **Track**) isolated via `e.stopPropagation()`.
   - Auto-collapse the desktop sidebar when entering `/listings/new` so the composer gets full width.

4. **Role & Settlement Governance (Strict Backend Enforcement):**
   - **Upward PM (`UPWARD_PM`):** Canonical inventory-first creation. Selecting a property inherits location, property type, and settlement account / split profile (hidden via progressive disclosure). Publishing a new unit under a property atomically creates the canonical `upward_pm_unit` (`VACANT`) + linked `upward_alliance_listing` (`LINKED_INVENTORY`).
   - **Good Tenants PM (`GOOD_TENANTS`):** Treated as an **auto-verified Principal** (`verificationStatus: 'VERIFIED'`). Can publish immediately, supervise sub-agents, and configure multiple settlement accounts tagged with `origin = 'GOOD_TENANTS'` on `upward_settlement_account`. Post-conversion onboarding back to GT is intentionally deferred.
   - **Supervised Sub-Agent (Team Member Model):**
     - Publishes immediately (MVP, no approval queue) under their Principal's agency.
     - Can select their Principal's Upward PM properties, import vacant units, or quick-create properties under `principalPmId` — choosing **only** from their Principal's existing settlement accounts / split profiles (strictly validated on the backend; sub-agents can never attach their own bank account for rent).
     - All published listings by the Principal **or any approved sub-agent** in the agency are visible to all sibling sub-agents (including `PRIVATE` listings) in `/discover` and `/team`, showing the **`Sub-Agent`** pill and `subAgentCommissionRate`.
     - Principals do **not** see their own sub-agents' listings in `/discover`; they manage & moderate them (View, Edit, Upload/Delete Media, Publish, Unpublish, Archive) via the **`My Listings` | `Team Listings`** tabs on `/listings` (with `Posted by [Sub-Agent Name]` badge).
     - External PMs/agents viewing a sub-agent's listing on `/discover` see **`Agent via [Principal Agency Name]`** plus the Principal's verified qualifications (e.g. `NIESV Fellow`).
   - **Unverified Independent Agent (`ALLIANCE_DIRECT`, `UNVERIFIED` / `PENDING_VERIFICATION`):**
     - **Entire `/listings/new` composer is gated behind verification** (and enforced with `403 VERIFICATION_REQUIRED` on backend) to prevent draft confusion.
     - Can still browse `/discover`, create referral/share links, and earn commissions immediately.

5. **Infrastructure & Reliability Patterns:**
   - **Media Uploads:** Always compress client-side (`compressImageForUpload`) and upload server-side through NestJS (`POST /pm/alliance/listings/media/upload-temp` → `s3Service.uploadBuffer`) to avoid browser S3 CORS failures.
   - **Bulk Listing Queue:** Built on existing Redis/BullMQ (`QueueModule`, queue `alliance-bulk-listings`, up to **100 units/batch**) with independent per-unit processing, live progress polling (`GET /pm/alliance/listings/bulk/jobs/:jobId` scoped to `actor.ownerPmId`), and a 2-second timeout fallback to synchronous creation if Redis is offline.
   - **Optional DI in Existing Use Cases:** When adding `PrismaService` to existing Alliance use cases that have unit tests, mark it `@Optional() private readonly prisma?: PrismaService` so existing unit specs keep compiling cleanly.
   - **Cross-App Cookie Isolation (`localhost` / shared parent domain):** `AllianceJwtAuthGuard` must fall back to `JwtAuthGuard` when an expired `alliance_access_token` cookie is sent alongside a valid `pm_access_token` or `Bearer` token; `upward-pm`'s `middleware.ts` clears stale HTTP-only cookies when `?session_expired=1` is present to prevent infinite `/dashboard` redirect loops.

---

### 9.2 Completed Since Last Docs Update (Dec 18–20, 2026)

- [x] **Redis/BullMQ Bulk Multi-Unit Queue (up to 100 units):** `ALLIANCE_BULK_LISTINGS_QUEUE`, `BulkAllianceListingsProcessor`, `GetBulkAllianceListingsJobUseCase`, server-side compressed `UploadTempAllianceMediaUseCase`.
- [x] **Unified Role-Aware Composer (`/listings/new`, `/listings/bulk` redirects here):** Horizontal Unit Tab Strip, auto-collapsed sidebar, shared `@upward/ui` `FormSelect` (fixed portal `useLayoutEffect` + `preventScroll` focus jump), Quick-Create canonical Upward PM Property modal, 1-click Vacant Unit import, progressive disclosure for inherited location/payout.
- [x] **One-Time Fixed Fees & Total Package Breakdown:** End-to-end across Create/Edit, Owner Detail (`/listings/[uuid]`), Discover Cards & Detail (`/discover`, `/discover/[uuid]`), and `upward-pay` referred/shared links (`/alliance/[uuid]?ref=`, `/alliance/shared/[token]`).
- [x] **Sub-Agent Team-Member Publishing, Sibling Agency Pool & Principal Moderation:** `getAgencyTeamPmIdsForSubAgent`, `isPrincipalOfListingOwner`, Principal `My Listings | Team Listings` tabs, Principal media management permissions, Principal Discover exclusion of own sub-agents, and `Agent via [Agency]` + inherited verified credentials on Discover.
- [x] **Auth & DB Reliability Fixes:** Fixed `upward-pm` `/dashboard` infinite redirect loop + `AllianceJwtAuthGuard` PM fallback; fixed multi-unit `targetPropertyId_published_idx` partial unique index.
- [x] **New Prisma Migrations Applied (`prisma migrate deploy` + `prisma generate`):**
  1. `20261219232000_add_include_commission_in_total` — adds `includeCommissionInTotal` on `upward_alliance_listing`.
  2. `20261220001000_alliance_settlement_origin_and_listing_payouts` — adds `origin` (`UPWARD_PM | GOOD_TENANTS | ALLIANCE_DIRECT`) on `upward_settlement_account` and `settlementAccountId` / `splitProfileId` on `upward_alliance_listing`.
  3. `20261220013000_fix_alliance_property_published_unique_index` — scopes `upward_alliance_listing_targetPropertyId_published_idx` strictly to `targetType = 'PROPERTY'`.

- [x] **Shared Links & Identity Overhaul:** `Created by Me | Shared with Me` tabs with `@upward/ui` `DataTable`, searchable Published-only `+ Create Share Link` modal (audience-based visibility: `For Agents` = `ALLIANCE`-public only; `For Clients` = all published including agency pool with auto-referral attribution), signed S3 media + `DiscoveryCard` on `/shared/[token]` inside `AllianceShell`, `?shareToken=` detail & referral access, server-side 15m/5m activity cooldown + self-view exclusion, Upward PM OTP prefill/gating, and in-place GoodTenants SSO account promotion.

---

### 9.3 Next Implementation Queue (4-Phase Total Package & Closing Roadmap)

- **Locked Product Rules (Dec 20, 2026):**
  - **Pricing Transparency & Anti-Circumvention:** Upward Pay tenant Explore/Detail displays **clean Base Annual Rent** only (keeping `upward_pm_unit.rentAmount` pure for renewals). One-time agency commission + property charges (Service Charge, Caution/Security Fee, Legal Fee) are itemized inside the **Total Package** offer at the contract stage.
  - **Explore Exclusion & 30-Day Cooling Period:** Listings actively referred to a logged-in tenant are hidden from their Explore feed (shown under `My Deals → Recommended`). Clicking **Not Interested** updates the agent's `/referrals` table to `LOST` and keeps the listing hidden from direct Explore for **30 days**.
  - **Organic Sub-Agent Attribution:** Organic Explore inquiries on a sub-agent's published listing attribute directly to that sub-agent (publisher).
  - **Total Package & Contract Permissions:**
    - **External Agents** cannot draft Total Package offers or contracts. The **Principal** reviews tenant details + Upward Credibility Score (with raw email/phone masked during vetting + 30-day attribution lock against lead-stealing) and either sends the Total Package offer or rejects the lead.
    - **Supervised Sub-Agents** can draft Total Package offers & attach contracts **only for their own leads**, using **existing templates imported from their Principal** (cannot create/edit templates; settlement account & commission fee strictly locked by backend).
    - **Principals** own/create templates (auto-imported from Upward PM when present) and can finalize Total Package offers for all leads.
- **Phased Execution Status:**
  - [x] **Phase 1 — Attribution Fairness, Clean Rent & `Recommended` Tab:** Fixed `subAgentCommissionRate` on conversion, owner/Principal-only manual conversion, `PRIVATE` listing access via `?ref=`, Explore exclusion + 30-day cooling period (`GetPublicAllianceListingsUseCase`), clean Base Rent display on `upward-pay`, and `My Deals` split into **`Recommended` | `Active` | `Closed`** with `I'm Interested` (`PATCH /user/alliance/journeys/:uuid/accept`) & `Not Interested` (`PATCH /user/alliance/journeys/:uuid/withdraw`).
  - [x] **Phase 2 — Total Package Offer Builder & Tenant Vetting:** Applied migration `20261220170000_add_alliance_total_package_offers` (`upward_alliance_offer`, `upward_alliance_offer_item`), built `GetAllianceReferralVettingUseCase` (Upward Credibility Score + anti-stealing masked contacts for external agent leads), `CreateAllianceTotalPackageOfferUseCase` (Principal all leads, Sub-Agent own leads only, External Agents blocked; locked Base Rent + locked One-Time Commission), and `TotalPackageOfferModal` in `upward-alliance` `/referrals`.
  - [x] **Phase 3 — Shared Document Templates & Tenant E-Signature:** Reused `upward_pm_document_template` (auto-imported from Upward PM; Principal-only creation via `POST /pm/alliance/templates`, read-only for sub-agents), built `GetUserAllianceOfferUseCase`, `SignAllianceOfferUseCase`, `DeclineUserAllianceOfferUseCase`, and `TotalPackageReviewSheet` in `upward-pay` `My Deals`.
  - [x] **Phase 4 (`R3.1`) — Total Package Payment, Split Settlement & Auto-Onboarding:** Built `PayAllianceOfferUseCase` (`POST /user/alliance/journeys/:uuid/offer/pay`) — marks offer `PAID` & referral `CONVERTED`, creates immutable `upward_alliance_commission` (`EARNED`) strictly for `referringPmId`, auto-onboards tenant into canonical `upward_pm_unit` (`status: OCCUPIED`, pure `baseRent`) + archives signed contract into `upward_pm_sent_document` vault (or sets `handoverStatus: 'GT_PENDING'` for GoodTenants), and auto-archives the filled Alliance listing.
  - [ ] **GT / Verified Independent Multi-Settlement Account UI (`/settings`):** Wire **"Add Settlement Account"** modal to `POST /api/v1/pm/alliance/settlement-accounts`.
  - [ ] **On Hold / Deferred:** Flexible Rent (`NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT=false`, pending Imperial Banking terms) and Good Tenants post-conversion onboarding API.



