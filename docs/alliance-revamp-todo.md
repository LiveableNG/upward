# Upward Alliance & Tenant Flow Revamp — Master To-Do & Product Plan

> **Purpose:** Actionable engineering roadmap, UX friction audit, and Monday product alignment checklist to simplify Upward Alliance for non-technical Property Managers/Agents and make the tenant journey faster, public-first, and realistic for both online and offline deal closes.

---

## 1. Revamp To-Do Checklist

### A. Tenant Experience (Public-First & Zero-Surprise Pricing)

- [x] **Make the Tenant Journey Public-First (No Mandatory Sign-In Wall)**
  - **Current friction:** Visiting `/alliance/[uuid]` or `/alliance/ref/[token]` shows a read-only preview and forces `/signup` or `/login` before the tenant can see the full breakdown, inspect the contract, or take action. Cold WhatsApp prospects drop off immediately.
  - **Target flow:**
    1. Prospect opens a listing link (direct or via an agent's referral link) and immediately sees **photos, full Total Package breakdown, and contract preview** without logging in.
    2. Prospect can click **"I'm Interested" / "Proceed to Rent"** with just Name + Phone/Email (lightweight lead capture or quick OTP verification only at the moment of signing/payment).
    3. Account creation into Upward Pay happens seamlessly **in the background or post-action** (e.g., auto-provisioned on payment/signature via email/phone OTP) so the user never hits a hard registration wall upfront.

- [x] **Move Total Package & Contract Upfront to Stage 1 (Listing View)**
  - **Current friction:** Total Package fees (`Service Charge`, `Caution`, `Legal`, `Other`) and the tenancy agreement are only drafted *later* inside `TotalPackageOfferModal` after a lead moves through `NEW → INTERESTED → APPLICATION`.
  - **Target flow:**
    1. The PM defines the **complete Total Package** (Rent + Service Charge + Caution + Legal + Other) and attaches their **Contract Template** directly when creating/editing the listing.
    2. The tenant sees the exact, transparent Total Package immediately on the listing page (Stage 1).
    3. When the tenant clicks **Proceed / Reserve**, the contract is generated immediately from Stage 1 using the listing's Total Package + the tenant's details—eliminating the separate "Draft Offer" step for standard deals (PM can still optionally tweak custom terms if needed).

- [x] **Embed Co-Broker / Sub-Agent Commission Inside Rent (Never a Separate Tenant Line Item)**
  - **Current friction:** `TotalPackageOfferModal` and `pay-alliance-offer.use-case.ts` expose `COMMISSION` as a separate line item (`includeCommissionInTotal`) on top of rent, which inflates the tenant's visible total and causes pushback during review.
  - **Target flow:**
    1. Tenants **never** see an "External Agent Fee" or "Sub-Agent Fee" line item.
    2. Co-broker / sub-agent commission is configured privately by the listing owner as a share carved **out of the Rent (or Agency) portion** during split-settlement (`upward_transaction_settlement_split`).
    3. Remove `includeCommissionInTotal` toggle from listing creation and offer breakdown; update `alliance-settlement-splits.util.ts` so `landlordOrOwnerShare = rentAmount - commissionAmount` (or deducted from the designated agency split) while total tenant payment remains strictly `Rent + standard property fees`.

---

### B. Property Manager & Agent Experience (Simpler, Modular, Built for Low-Tech Users)

- [x] **Split PM/Agent Experience into Two Packages with Clean Upgrade Path**
  - **Current friction:** Every PM/agent lands in the same heavy workspace (`My Listings`, `Create Listings`, `Team & Sub-Agents`, `Settlement Splits`, `Verification Gates`), overwhelming agents who only want to refer clients and earn.
  - **Target packages:**
    1. **Lite Package (Refer & Earn / Agent Mode):**
       - Navigation limited to: **Discover**, **My Referrals / Leads**, **Commissions**, and **Profile / Payout Bank**.
       - Zero listing creation clutter, zero split-profile setup, zero verification gate blocking entry.
       - Prominent, non-intrusive **"Upgrade to Publish Listings"** CTA in the sidebar/banner when they want to list their own inventory.
    2. **Full Package (Principal / Multi-Listing Mode):**
       - Unlocks **My Listings**, **Bulk / 2-Column Listing Composer**, **Contract Templates**, **Team & Sub-Agents**, and **Multi-Account Settlement Splits**.
       - Seamless 1-click upgrade flow (verification + plan tier if applicable) with zero data loss.

- [x] **Simplify the Refer Flow to 1-Click Link Copy (Zero Pre-Capture Form)**
  - **Current friction:** Clicking **Refer** opens `ShareReferralModal` (534 lines) requiring the agent to manually type the prospect's Name, Email, and Phone before generating a shareable link. Agents on WhatsApp hate filling forms before knowing if a client even likes the apartment.
  - **Target flow:**
    1. Clicking **Refer** on any Discover listing **instantly copies** a personal referral URL for that agent + listing (e.g. `/alliance/[uuid]?ref=[agentCode]` or `/r/[shortCode]`) with a quick toast (`"Referral link copied — share on WhatsApp"`), plus an optional 1-tap **"Share on WhatsApp"** button.
    2. No prospect details are required upfront.
    3. When any prospect opens that link and clicks **"I'm Interested"** (or submits their phone/email / starts the contract), the lead is **automatically created and attributed** to that referring agent, and both the referring agent and listing owner are notified.
    4. Keep optional "Manually log a client" as a secondary link for agents who *want* to pre-register a lead for exclusivity.

- [x] **Redesign Create Listing into a 2-Column Flow with Shared / Reusable Unit Media**
  - **Current friction:** `UnifiedListingComposer.tsx` (2,329 lines) is a long single-column scroll where photos uploaded for Unit 1 cannot be reused for Unit 2, 3, etc. PMs with 10 similar flats in one building end up re-uploading the same exterior, compound, living room, and kitchen photos repeatedly.
  - **Target flow (2-Column Layout):**
    - **Left Column — Property & Shared Media Library:**
      - Select/create property, set shared address/building details, default **Total Package fees**, and default **Contract Template**.
      - **Shared Photo Tray:** Upload building exterior, compound, living room, kitchen, and bathroom photos once into a reusable library.
    - **Right Column — Units Builder:**
      - Add 1 or multiple units cleanly (cards/rows: Unit Name, Bedrooms/Baths, Rent, optional fee overrides).
      - **1-Click Image Reuse:** Each unit lets the PM tick/select photos directly from the Left Column's Shared Photo Tray (or "Apply to all units") plus optionally add unit-specific photos.
      - Save as Draft or Publish immediately with sensible defaults (no mandatory advanced commission/split screens blocking publish).

- [x] **Redesign Document & Contract Management (Dynamic Placeholder Templates)**
  - **Current friction:** Templates are static documents attached to an offer; PMs still manually edit Word/PDF files outside the app to plug in tenant names, dates, and rent figures.
  - **Target flow:**
    1. **Template Authoring / Upload:** PM creates or uploads a tenancy agreement template containing standard placeholders (e.g., `{{tenant_name}}`, `{{tenant_email}}`, `{{tenant_phone}}`, `{{property_address}}`, `{{unit_name}}`, `{{rent_amount}}`, `{{service_charge}}`, `{{caution_fee}}`, `{{total_package}}`, `{{lease_start_date}}`, `{{lease_end_date}}`, `{{landlord_name}}`, `{{pm_company_name}}`).
    2. **Guided Placeholder Inserter:** Rich-text editor (or DOCX/template parser) with clickable placeholder chips so non-technical PMs never have to memorize syntax.
    3. **Auto-Fill at Contract Generation:** The moment a tenant proceeds (or PM clicks "Generate Contract"), the system automatically populates every known field from the listing, PM profile, and tenant info, highlights only missing blanks (like Move-In Date), renders a clean preview + downloadable PDF, and supports e-signature.
    4. **Ready-to-Use Upward Default Template:** Provide a pre-built Nigerian Residential Tenancy Agreement template out of the box so PMs don't have to write one from scratch.

- [x] **Verified Sub-Agents Can Publish as Their Own Entity (While Preserving Team Member Roles)**
  - **Current friction:** `resolveAlliancePublishPolicy` currently forces sub-agents to operate strictly under their Principal's entity (`isSupervisedSubAgent`, Principal-owned inventory/payouts).
  - **Target flow:**
    1. **Verified Sub-Agent (`verificationStatus === 'VERIFIED'`):** Can publish independent listings **under their own brand/entity** (not forced under their Principal's name or payout lock), while optionally still choosing to co-list/share with their Principal if desired.
    2. **Upward PM Team Members (`upward_pm_employee`):** Behavior stays **unchanged** — `ALL` (Admin) and `CUSTOM` (Assigned Properties) staff continue acting on behalf of their employer company (`ownerPmId`), with full superadmin audit logs (`employeeId`) and `"Created by"` / `"Referred by"` attribution.

---

## 2. Full System Friction Audit (What Currently Slows Down PMs & Tenants)

An audit of the current Alliance + Upward Pay codebase surfaced **7 major friction points** that hurt adoption among busy, non-technical Nigerian PMs and cold prospects:

| # | Area | Current Friction Found in Codebase | Recommended Fix |
|---|---|---|---|
| **1** | **Offline Deal Closing** | Most Nigerian PMs close via WhatsApp + bank transfer. Today, closing an offline deal requires: creating a referral → advancing stage → opening `ConvertReferralModal` → filling source amount/ref → separately handling contract & tenant onboarding. | Add a **1-Screen "Quick Close / Mark as Rented"** action directly on any listing or lead: pick/enter Tenant Name + Phone/Email + Amount Paid + Move-in Date (optional proof upload) → **1 click** auto-generates receipt, archives listing, credits any referring agent, and onboards tenant to Upward PM. |
| **2** | **7-Stage Lead Pipeline** | `referrals/page.tsx` forces 7 stages (`NEW`, `CONTACTED`, `INTERESTED`, `VIEWING`, `APPLICATION`, `CONVERTED`, `LOST`) plus manual "Potential" dropdowns (`HIGH/MEDIUM/LOW`). Non-tech PMs ignore CRM stages and just want to know who is interested and close the deal. | Simplify visible stages to **4 clear states**: `New Lead` → `Viewing / Talking` → `Contract & Payment` → `Closed` (plus `Archived/Lost`). Remove manual Potential tagging or make it automatic based on activity. |
| **3** | **Listing Creation Length** | `UnifiedListingComposer.tsx` (2,329 lines) mixes canonical inventory sync, settlement accounts, split profiles, flexible rent toggles, co-broker commissions, sub-agent commissions, and per-unit media on one screen. | Move to the **2-Column Composer** with **progressive disclosure**: only Title, Location, Price + Total Package Fees, Photos, and 1-click Publish are visible upfront; hide Payout Splits, Private Visibility, and Custom Commission overrides behind an optional `"Advanced settings"` accordion (defaulting to the PM's primary settlement account). |
| **4** | **Mandatory Sign-In for Prospects** | Public `/alliance/[uuid]` routes redirect prospects to `/signup` before taking action. Cold leads from Instagram/WhatsApp bounce. | Make browsing, Total Package viewing, expressing interest, and contract preview **100% public**; use a 2-field quick capture (Name + WhatsApp/Email) and lightweight OTP only for signing/payment. |
| **5** | **Referral Link Friction** | `ShareReferralModal.tsx` blocks link generation until agent enters client email/phone. | Replace with **1-Click Copy Personal Link** + **Share to WhatsApp** button directly on every Discover card and detail page. |
| **6** | **Separate Offer Drafting Step** | PMs have to list a property *first*, then rebuild the Total Package and attach a contract *later* inside `TotalPackageOfferModal` for every single interested tenant. | Attach **Total Package fees + Contract Template** once at the listing level; reuse automatically for every prospect on that listing. |
| **7** | **Heavy Sidebar for Casual Agents** | Agents who only want to refer & earn see `My Listings`, `Create Listings`, `Team & Sub-Agents`, and `Verification Gate` warnings. | Introduce **Lite (Agent)** vs **Full (Principal)** workspace modes so Lite users only see Discover, Leads, Commissions, and Payout Settings. |

---

## 3. Suggested Implementation Phases

### Phase 1 — Quick Wins & Immediate Friction Removal (High Impact, Low Risk) — Completed
1. [x] **1-Click Refer Link Copy** (no client form upfront; capture lead when prospect opens link & clicks "I'm Interested").
2. [x] **Commission Embedded in Rent** (remove `COMMISSION` as a separate tenant-facing line item; deduct internally from Rent/Agency split).
3. [x] **Public-First Tenant Listing View** (show full Total Package upfront; allow guest "I'm Interested" without forcing login).
4. [x] **Quick Offline Close Flow** (1-screen "Mark as Rented / Log Offline Deal" from listing or lead).

### Phase 2 — Core Structural Revamp — Completed
5. [x] **Lite vs. Full PM/Agent Packages** (role/tier-driven workspace navigation + clean in-app upgrade flow).
6. [x] **Upfront Total Package & Stage-1 Contract** (move fee breakdown + default template onto `upward_alliance_listing`; auto-generate contract when tenant proceeds) + simplified 4-stage lead pipeline.
7. [x] **Verified Sub-Agent Independent Publishing** (update `resolveAlliancePublishPolicy` so verified sub-agents publish as their own entity while keeping `upward_pm_employee` team rules intact).

### Phase 3 — Power UX Redesigns — Completed
8. [x] **2-Column Listing Composer with Shared Photo Library** (upload once on left, reuse across multiple units on right, collapse advanced settings).
9. [x] **Dynamic Placeholder Contract Studio** (default Nigerian tenancy template + placeholder chips + automatic data merge at signing time).

---

## 4. Questions & Decisions for Monday's Team Meeting

Bring these to the team on Monday so product, business, and engineering align before we start coding:

### Business & Pricing Model
1. **Lite vs. Full Package Pricing:** Is the **Lite (Refer & Earn)** package completely **Free**, and is **Full (Multi-Listing & Portfolio)** gated by **Verification only**, or also by a **Paid Subscription Tier**?
2. **Commission Embedded in Rent — Who Absorbs It?** When a co-broker/sub-agent closes a deal and commission is no longer a separate tenant fee, is the commission always deducted from the **Landlord's Rent** (e.g., 5% of rent) or from the **Listing PM's Agency/Management Fee**? Does the Listing PM choose the percentage/fixed amount per listing?
3. **Offline Deal Attribution & Commission Payouts:** If a PM closes a deal offline (bank transfer outside Upward) on a lead brought by an external co-broker, how do we enforce or track that the co-broker gets paid? (e.g., Honor-system ledger + PM wallet/invoice, or only guaranteed payout for in-app payments?)
4. **Verified Sub-Agent Independence:** When a verified sub-agent publishes their own listing independently, do they configure their **own bank settlement account** and keep 100% of their listing's agency fee, or does their former Principal still receive any override/visibility?

### Tenant Flow & Legal / Compliance
5. **Guest Signing & Payment Threshold:** For the public-first tenant flow, is **Phone/Email OTP verification** legally sufficient to e-sign the tenancy contract and pay without creating a password, or do we need BVN/KYC before contract execution / payment?
6. **Upfront Total Package Flexibility:** Since Total Package will be visible at Stage 1 on the listing, can a PM still negotiate a **custom discounted rent/package** for a specific tenant (e.g., ₦1.4M instead of ₦1.5M) before generating the final contract?
7. **Default Tenancy Agreement Template:** Do we have an **Upward-approved standard Nigerian residential tenancy agreement** (vetted by legal) that we can ship as the default placeholder template for PMs who don't have their own?

### Referral Exclusivity & Attribution
8. **Open Referral Links & Attribution Rules:** With 1-click referral links (no pre-registered client email/phone), what happens if **two different agents** send the same prospect a link to the same apartment? Should attribution follow **First-Click** (first agent who introduced the prospect wins) or **Last-Click** (the link the prospect actually submits interest/pays through wins), and how long should the attribution cookie/window last (e.g., 7, 14, or 30 days)?
9. **Anti-Circumvention on Public Flow:** Previously, we hid the prospect's phone/email from the Listing Owner until an offer was sent to protect external co-brokers. In the simpler, faster flow (where many deals close via WhatsApp), do we still mask external co-broker client contacts until Stage 1 contract/interest, or do we relax masking and rely on transparent attribution + ratings?
