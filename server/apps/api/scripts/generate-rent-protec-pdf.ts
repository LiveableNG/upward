import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { execFileSync } from 'child_process'

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
]

function findChromeBinary(): string {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate
  }
  throw new Error('No Chromium/Chrome binary found for PDF rendering.')
}

function buildHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Upward Rent Protec — How the Model &amp; Formula Work</title>
<style>
  @page {
    size: A4;
    margin: 13mm 14mm 15mm 14mm;
    @bottom-left {
      content: "Upward by Goodtenants — Rent Protec Guide & Unit Economics";
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 8.5pt;
      color: #7A7268;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 8.5pt;
      color: #7A7268;
    }
  }

  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #211D1A;
    font-size: 9.4pt;
    line-height: 1.48;
    background: #FFFFFF;
  }

  /* Hero */
  .hero {
    background: linear-gradient(135deg, #211D1A 0%, #342C26 100%);
    color: #FFFFFF;
    border-radius: 14px;
    padding: 20px 24px;
    margin-bottom: 14px;
  }

  .hero__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .hero__brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 10.5pt;
    font-weight: 800;
    color: #FAF9F5;
  }

  .hero__dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: #C2501F;
    display: inline-block;
  }

  .hero__pill {
    font-size: 7.8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 3.5px 10px;
    border-radius: 999px;
    background: rgba(194, 80, 31, 0.24);
    color: #FDBA8C;
    border: 1px solid rgba(253, 186, 140, 0.25);
  }

  .hero h1 {
    margin: 0 0 5px;
    font-size: 19pt;
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.18;
  }

  .hero p {
    margin: 0;
    font-size: 9.5pt;
    color: rgba(250, 249, 245, 0.85);
    max-width: 92%;
  }

  /* 3 Big Takeaways */
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-bottom: 16px;
    break-inside: avoid;
  }

  .kpi {
    background: #FAF9F5;
    border: 1px solid #EAE2D7;
    border-radius: 10px;
    padding: 11px 13px;
  }

  .kpi__label {
    font-size: 7.4pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #7A7268;
    margin-bottom: 3px;
  }

  .kpi__val {
    font-size: 12.8pt;
    font-weight: 800;
    color: #211D1A;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }

  .kpi__val--clay { color: #C2501F; }
  .kpi__val--green { color: #059669; }

  .kpi__sub {
    font-size: 7.9pt;
    color: #5C544D;
    margin-top: 2px;
  }

  /* Headings */
  h2 {
    font-size: 11.5pt;
    font-weight: 800;
    color: #211D1A;
    margin: 11px 0 5px;
    padding-bottom: 3px;
    border-bottom: 1.5px solid #F0E9DF;
    letter-spacing: -0.015em;
    break-after: avoid;
  }

  h2 .num {
    color: #C2501F;
    margin-right: 4px;
  }

  p {
    margin: 0 0 6px;
    color: #3B352F;
  }

  /* 3 Steps */
  .steps {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 8px 0 14px;
    break-inside: avoid;
  }

  .step {
    background: #FAF9F5;
    border: 1px solid #EAE2D7;
    border-radius: 10px;
    padding: 11px 12px;
  }

  .step__num {
    display: inline-block;
    background: #C2501F;
    color: #FFFFFF;
    font-size: 7.8pt;
    font-weight: 800;
    padding: 1.5px 7px;
    border-radius: 999px;
    margin-bottom: 5px;
  }

  .step__title {
    font-size: 9.2pt;
    font-weight: 800;
    color: #211D1A;
    margin-bottom: 3px;
  }

  .step p {
    margin: 0;
    font-size: 8.2pt;
    line-height: 1.42;
    color: #575049;
  }

  /* Formula Boxes */
  .formula-box {
    background: #FAF9F5;
    border: 1px solid #E8DFD3;
    border-left: 4px solid #C2501F;
    border-radius: 10px;
    padding: 11px 14px;
    margin: 8px 0 12px;
    break-inside: avoid;
  }

  .formula-box__title {
    font-size: 8.2pt;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #C2501F;
    margin-bottom: 5px;
  }

  .formula-math {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: nowrap;
    font-family: "Georgia", "Times New Roman", serif;
    font-size: 10.6pt;
    color: #211D1A;
    background: #FFFFFF;
    border: 1px solid #EAE2D7;
    border-radius: 8px;
    padding: 8px 12px;
    margin: 4px 0 6px;
  }

  .frac {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    vertical-align: middle;
    margin: 0 3px;
    line-height: 1.15;
    font-size: 9.5pt;
  }

  .frac__num {
    border-bottom: 1.2px solid #211D1A;
    padding: 0 6px 2px;
  }

  .frac__den {
    padding: 2px 6px 0;
  }

  .formula-plain {
    font-size: 8.4pt;
    color: #4A433C;
    margin: 0;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 8px;
    font-size: 8.1pt;
    break-inside: avoid;
  }

  thead th {
    background: #211D1A;
    color: #FAF9F5;
    font-weight: 700;
    text-align: left;
    padding: 5.5px 7px;
    font-size: 7.2pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  thead th.r, tbody td.r {
    text-align: right;
    white-space: nowrap;
  }

  tbody td {
    padding: 4.5px 7px;
    border-bottom: 1px solid #EAE2D7;
    color: #2B2622;
    vertical-align: middle;
  }

  tbody tr:nth-child(even) {
    background: #FAF9F5;
  }

  .badge {
    display: inline-block;
    padding: 1.5px 7px;
    border-radius: 999px;
    font-size: 7.4pt;
    font-weight: 700;
    white-space: nowrap;
  }

  .badge--clay { background: #FBEDE5; color: #C2501F; }
  .badge--green { background: #ECFDF5; color: #047857; }
  .badge--amber { background: #FEF3C7; color: #B45309; }

  .pos { color: #059669; font-weight: 700; }
  .warn { color: #B45309; font-weight: 700; }
  .bold { font-weight: 700; }
  .nowrap { white-space: nowrap; }

  /* Note */
  .note {
    background: #FFF7ED;
    border: 1px solid rgba(194, 80, 31, 0.22);
    border-radius: 8px;
    padding: 8px 11px;
    margin: 6px 0 12px;
    font-size: 8.2pt;
    color: #4A3728;
    break-inside: avoid;
  }

  /* 4 Safety Rules */
  .guardrails {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 9px;
    margin-top: 7px;
    break-inside: avoid;
  }

  .guardrail {
    border: 1px solid #EAE2D7;
    border-radius: 9px;
    padding: 9px 11px;
    background: #FAF9F5;
  }

  .guardrail__head {
    font-size: 8.7pt;
    font-weight: 800;
    color: #C2501F;
    margin-bottom: 2px;
  }

  .guardrail p {
    margin: 0;
    font-size: 8.1pt;
    line-height: 1.4;
    color: #4A433C;
  }

  .page-break {
    page-break-before: always;
    break-before: page;
  }
</style>
</head>
<body>

  <!-- HERO -->
  <div class="hero">
    <div class="hero__top">
      <div class="hero__brand"><span class="hero__dot"></span> Upward Rent Savings</div>
      <div class="hero__pill">Model &amp; Formula Guide</div>
    </div>
    <h1>How Upward Rent Protec Works</h1>
    <p>
      Tenants earn 10.0% p.a. with free rent protection funded out of Upward&apos;s ARM Money Market yield spread&mdash;with ₦0 upfront insurance fees for savers and ₦0 loss risk for Upward.
    </p>
  </div>

  <!-- 3 BIG TAKEAWAYS -->
  <div class="kpi-row">
    <div class="kpi">
      <div class="kpi__label">What the Tenant Gets</div>
      <div class="kpi__val kpi__val--clay">10.0% p.a. + Cover</div>
      <div class="kpi__sub">₦0 insurance fee on-plan (Save &amp; Earn pays 12%&ndash;16%)</div>
    </div>
    <div class="kpi">
      <div class="kpi__label">How Upward Funds AXA</div>
      <div class="kpi__val">~6.55% Yield Spread</div>
      <div class="kpi__sub">16.55% ARM return &minus; 10.0% tenant return pays the 2% fee</div>
    </div>
    <div class="kpi">
      <div class="kpi__label">Minimum Start &amp; Risk</div>
      <div class="kpi__val kpi__val--green">20%&ndash;52% · ₦0 Loss</div>
      <div class="kpi__sub">7&ndash;11m eligible @ 16.55% ARM; ₦0 Upward loss</div>
    </div>
  </div>

  <!-- SECTION 1: 3 SIMPLE STEPS -->
  <h2><span class="num">1.</span> How It Works in 3 Steps</h2>
  <div class="steps">
    <div class="step">
      <div class="step__num">Step 1</div>
      <div class="step__title">Tenant Starts With 20%&ndash;52%</div>
      <p>
        Plans unlock <strong>30 days before rent is due</strong>. At 16.55% ARM, 9&ndash;11 month plans start at 20%, 8 months at 30%, and 7 months at 52% (6m is auto-blocked at 16.55% ARM).
      </p>
    </div>
    <div class="step">
      <div class="step__num">Step 2</div>
      <div class="step__title">Savings Earn in ARM</div>
      <p>
        Every naira goes into the ARM Money Market Fund (~16.55% p.a.). The tenant earns 10.0% p.a.; Upward keeps the ~6.55% spread and uses it to cover the 2.0% AXA policy cost.
      </p>
    </div>
    <div class="step">
      <div class="step__num">Step 3</div>
      <div class="step__title">Built-In ₦0 Loss Guardrail</div>
      <p>
        Insurance activates only after the minimum upfront deposit is met. If a tenant stops or withdraws early, any unpaid insurance cost is settled from accrued yield first.
      </p>
    </div>
  </div>

  <!-- SECTION 2: THE TWO CORE FORMULAS -->
  <h2><span class="num">2.</span> The Two Core Formulas</h2>

  <div class="formula-box">
    <div class="formula-box__title">Formula A &mdash; Daily Compounding Rate</div>
    <div class="formula-math">
      <span><i>r</i><sub>d</sub> = (1 + <i>r</i><sub>a</sub>)<sup>1/365</sup> &minus; 1</span>
      <span style="color:#7A7268; font-family: sans-serif; font-size: 8.6pt; margin-left: 8px;">
        (16.0% p.a. &rarr; 0.040671%/day &nbsp;|&nbsp; 10.0% p.a. &rarr; 0.026116%/day)
      </span>
    </div>
    <p class="formula-plain">
      <strong>In plain English:</strong> Converts an annual rate (<i>r</i><sub>a</sub>) into an exact daily rate (<i>r</i><sub>d</sub>) so compounding for 365 days hits the advertised annual return with zero drift.
    </p>
  </div>

  <div class="formula-box">
    <div class="formula-box__title">Formula B &mdash; Minimum Upfront Deposit % (Hardened &amp; Spread-Aware)</div>
    <div class="formula-math">
      <span><i>T</i><sub>active</sub> = max(1, <i>T</i><sub>due</sub> &minus; 30)</span>
      <span style="color:#C2501F; font-weight:700;">|</span>
      <span><i>d</i><sub>min</sub> = clamp(</span>
      <span class="frac">
        <span class="frac__num">2 &times; 2.45%</span>
        <span class="frac__den"><i>s</i> &times; (<i>T</i><sub>active</sub> / 365)</span>
      </span>
      <span>&minus; 1, 20%, 60%)</span>
    </div>
    <p class="formula-plain">
      <strong>In plain English:</strong> Uses live ARM spread (<i>s</i>) and a 2.45% target (2.0% AXA + 0.45% payday/carry buffer) over active days remaining. At <i>s</i> = 6.55%: <strong>20%</strong> (9&ndash;11m), <strong>30%</strong> (8m), <strong>52%</strong> (7m). Any plan needing &gt;60% (like 6m @ 82%) or spread &lt;2.5% is <strong>auto-blocked</strong>.
    </p>
  </div>

  <!-- SECTION 3: PRODUCT TIERS -->
  <h2><span class="num">3.</span> All Upward Rent Savings Plans</h2>
  <table>
    <thead>
      <tr>
        <th>Plan</th>
        <th>Customer Return</th>
        <th>Early Exit (Before T&minus;30)</th>
        <th>At Unlock (&le; T&minus;30)</th>
        <th>2% Insurance Cost</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold">Save &amp; Earn &mdash; Full Lock</td>
        <td class="bold">16.0% p.a.</td>
        <td>10.0% p.a. interest, ₦0 fee</td>
        <td>100% savings + 100% interest, ₦0 fee</td>
        <td>None</td>
      </tr>
      <tr>
        <td class="bold">Save &amp; Earn &mdash; Flexible</td>
        <td class="bold">12.0% p.a.</td>
        <td>Anytime exit, 100% earned interest, ₦0 fee</td>
        <td>100% savings + 100% interest, ₦0 fee</td>
        <td>None</td>
      </tr>
      <tr>
        <td class="bold">Rent Protec</td>
        <td class="bold">10.0% p.a. + Cover</td>
        <td>7.0% p.a. interest, 1.5% fee + unpaid AXA offset</td>
        <td>100% savings + 100% interest, ₦0 fee</td>
        <td><strong>2.0% paid by Upward</strong> from spread</td>
      </tr>
    </tbody>
  </table>

  <!-- PAGE 2 -->
  <div class="page-break"></div>

  <h2 style="margin-top:0;"><span class="num">4.</span> Real Numbers: 6&ndash;11 Month Breakdown (₦2,000,000 Rent)</h2>
  <p>
    At <strong>₦2,000,000 annual rent</strong>, <strong>16.55% ARM gross yield</strong>, <strong>10.0% tenant return</strong>, and a <strong>₦40,000 (2%) AXA policy cost</strong>:
  </p>
  <table>
    <thead>
      <tr>
        <th>Plan Length</th>
        <th class="r">Upfront Start</th>
        <th class="r">Monthly Deposit</th>
        <th class="r">Spread Earned</th>
        <th class="r">2% AXA Cost</th>
        <th class="r">Upward Profit</th>
        <th class="r">Loss Risk</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold nowrap">6 months (150d active)</td>
        <td class="r"><span class="badge badge--amber">Blocked (82% &gt; 60%)</span></td>
        <td class="r">&mdash;</td>
        <td class="r">₦36,339 (Save &amp; Earn)</td>
        <td class="r">₦0</td>
        <td class="r"><span style="color:#7A7268;">Auto-blocked</span></td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">7 months (180d active)</td>
        <td class="r"><span class="badge badge--clay">52%</span> &nbsp;₦1,040,000</td>
        <td class="r">₦148,704/mo</td>
        <td class="r">₦41,284</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦1,284 <span style="color:#7A7268; font-weight:400;">(Day 176)</span></td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">8 months (210d active)</td>
        <td class="r"><span class="badge badge--clay">30%</span> &nbsp;₦600,000</td>
        <td class="r">₦190,612/mo</td>
        <td class="r">₦40,106</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦106 <span style="color:#7A7268; font-weight:400;">(Day 210)</span></td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">9 months (240d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦191,414/mo</td>
        <td class="r">₦41,944</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦1,944 <span style="color:#7A7268; font-weight:400;">(Day 234)</span></td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">10 months (270d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦169,113/mo</td>
        <td class="r">₦47,587</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦7,587 <span style="color:#7A7268; font-weight:400;">(Day 244)</span></td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">11 months (300d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦151,274/mo</td>
        <td class="r">₦53,220</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦13,220 <span style="color:#7A7268; font-weight:400;">(Day 254)</span></td>
        <td class="r pos">₦0</td>
      </tr>
    </tbody>
  </table>
  <div class="note">
    <strong>Zero Deduction on All Eligible Plans (7&ndash;11m):</strong> Every eligible horizon generates &gt;₦40,000 spread before unlock (Day 176&ndash;254), so on-plan tenants never see a maturity deduction. 6m plans (&gt;60% floor needed) redirect to Save &amp; Earn 16% p.a. at 16.55% ARM (and unlock automatically if ARM yield &ge;19%).
  </div>

  <!-- SECTION 5: EARLY EXIT & INCOMPLETE SCENARIOS -->
  <h2><span class="num">5.</span> What If a Tenant Exits or Stops Saving Early?</h2>
  <table>
    <thead>
      <tr>
        <th>Customer Scenario (₦2,000,000 Rent)</th>
        <th class="r">Spread Earned</th>
        <th class="r">AXA Cost</th>
        <th class="r">Exit / Unlock Offset</th>
        <th class="r">Upward Net</th>
        <th class="r">Loss Risk</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold nowrap">Completes 10-month plan on schedule</td>
        <td class="r">₦47,587</td>
        <td class="r">₦40,000</td>
        <td class="r">₦0</td>
        <td class="r pos">+₦7,587</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">Early exit @ Day 90 (7% yield + 1.5% fee)</td>
        <td class="r">₦8,283</td>
        <td class="r">₦40,000</td>
        <td class="r">₦31,717</td>
        <td class="r pos">+₦17,768</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">Early exit @ Day 180 (7% yield + 1.5% fee)</td>
        <td class="r">₦24,085</td>
        <td class="r">₦40,000</td>
        <td class="r">₦15,915</td>
        <td class="r pos">+₦33,154</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">Pays 20% upfront, stops monthly deposits</td>
        <td class="r">₦17,736</td>
        <td class="r">₦40,000</td>
        <td class="r">₦22,264</td>
        <td class="r">₦0</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">Under 20% upfront (cover stays inactive)</td>
        <td class="r">₦4,434</td>
        <td class="r">₦0</td>
        <td class="r">₦0</td>
        <td class="r pos">+₦4,434</td>
        <td class="r pos">₦0</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 6: AXA TIMING -->
  <h2><span class="num">6.</span> When to Pay AXA: Day 1 vs. 6 Months Before Rent Due</h2>
  <p>
    Paying AXA&apos;s ₦40,000 premium upfront on Day 1 ties up cash that could otherwise earn 16.55% in ARM. Negotiating payment <strong>6 months before rent expiry (T&minus;6m)</strong> cuts carry cost by up to <strong>51%</strong>:
  </p>
  <table>
    <thead>
      <tr>
        <th>Plan Length</th>
        <th class="r">Pay on Day 1 (Carry Cost)</th>
        <th class="r">Pay at T&minus;6m (Carry Cost)</th>
        <th class="r">Working Capital Saved</th>
        <th class="r">Net Profit After Carry (T&minus;6m)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold nowrap">6 months</td>
        <td class="r">&mdash;</td>
        <td class="r">&mdash;</td>
        <td class="r">&mdash;</td>
        <td class="r"><span style="color:#7A7268;">Auto-blocked (&gt;60%)</span></td>
      </tr>
      <tr>
        <td class="bold nowrap">7 months</td>
        <td class="r">₦3,120</td>
        <td class="r">₦2,598</td>
        <td class="r pos">+₦522</td>
        <td class="r warn">&minus;₦1,315</td>
      </tr>
      <tr>
        <td class="bold nowrap">8 months</td>
        <td class="r">₦3,666</td>
        <td class="r">₦2,598</td>
        <td class="r pos">+₦1,068</td>
        <td class="r warn">&minus;₦2,493</td>
      </tr>
      <tr>
        <td class="bold nowrap">9 months</td>
        <td class="r">₦4,219</td>
        <td class="r">₦2,598</td>
        <td class="r pos">+₦1,621</td>
        <td class="r warn">&minus;₦655</td>
      </tr>
      <tr>
        <td class="bold nowrap">10 months</td>
        <td class="r">₦4,779</td>
        <td class="r">₦2,598</td>
        <td class="r pos">+₦2,181</td>
        <td class="r pos">+₦4,988</td>
      </tr>
      <tr>
        <td class="bold nowrap">11 months</td>
        <td class="r">₦5,347</td>
        <td class="r">₦2,598</td>
        <td class="r pos">+₦2,748</td>
        <td class="r pos">+₦10,621</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 7: 4 SAFETY RULES -->
  <h2><span class="num">7.</span> Four Built-In Financial Safety Rules</h2>
  <div class="guardrails">
    <div class="guardrail">
      <div class="guardrail__head">1. Spread &amp; Horizon Gate</div>
      <p>Rent Protec auto-blocks timelines requiring &gt;60% upfront or whenever ARM yield spread falls below 2.5%.</p>
    </div>
    <div class="guardrail">
      <div class="guardrail__head">2. No Late-Funding Exploits</div>
      <p>Eligibility &amp; floors are checked against remaining active days on the day funds arrive&mdash;never stale start dates.</p>
    </div>
    <div class="guardrail">
      <div class="guardrail__head">3. Settled Funds Only</div>
      <p>Daily interest and withdrawals strictly run on verified funds settled inside ARM Money Market.</p>
    </div>
    <div class="guardrail">
      <div class="guardrail__head">4. Protected Early &amp; Stopped Exits</div>
      <p>Unpaid insurance costs on early or under-funded exits are covered from accrued interest and exit fees first.</p>
    </div>
  </div>

</body>
</html>`
}

async function main() {
  const chromePath = findChromeBinary()
  const docsDir = path.resolve(__dirname, '../../../../docs')
  fs.mkdirSync(docsDir, { recursive: true })
  const outPdfPath = path.join(docsDir, 'rent_protec_economics.pdf')

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-protec-pdf-'))
  const htmlPath = path.join(tmpDir, 'rent_protec_economics.html')
  fs.writeFileSync(htmlPath, buildHtml(), 'utf-8')

  try {
    execFileSync(
      chromePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-pdf-header-footer',
        `--print-to-pdf=${outPdfPath}`,
        `file://${htmlPath}`,
      ],
      { stdio: 'pipe' },
    )
    const sizeKb = Math.round(fs.statSync(outPdfPath).size / 1024)
    console.log(`Generated Rent Protec Economics PDF at: ${outPdfPath} (${sizeKb} KB)`)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error('Failed to generate Rent Protec PDF:', err)
  process.exit(1)
})
