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
<title>Upward Rent Savings — Product &amp; Formula Guide</title>
<style>
  @page {
    size: A4;
    margin: 13mm 14mm 15mm 14mm;
    @bottom-left {
      content: "Upward by Goodtenants — Rent Savings Guide";
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 8.4pt;
      color: #7A7268;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 8.4pt;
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
    font-size: 9.2pt;
    line-height: 1.46;
    background: #FFFFFF;
  }

  .hero {
    background: linear-gradient(135deg, #211D1A 0%, #342C26 100%);
    color: #FFFFFF;
    border-radius: 14px;
    padding: 18px 22px;
    margin-bottom: 13px;
  }

  .hero__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 7px;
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
    font-size: 7.6pt;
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
    font-size: 18pt;
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.18;
  }

  .hero p {
    margin: 0;
    font-size: 9.2pt;
    color: rgba(250, 249, 245, 0.85);
    max-width: 94%;
  }

  .kpi-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-bottom: 14px;
    break-inside: avoid;
  }

  .kpi {
    background: #FAF9F5;
    border: 1px solid #EAE2D7;
    border-radius: 10px;
    padding: 10px 12px;
  }

  .kpi__label {
    font-size: 7.2pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #7A7268;
    margin-bottom: 2px;
  }

  .kpi__val {
    font-size: 12.2pt;
    font-weight: 800;
    color: #211D1A;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }

  .kpi__val--clay { color: #C2501F; }
  .kpi__val--green { color: #059669; }

  .kpi__sub {
    font-size: 7.7pt;
    color: #5C544D;
    margin-top: 2px;
  }

  h2 {
    font-size: 11.4pt;
    font-weight: 800;
    color: #211D1A;
    margin: 12px 0 6px;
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

  .steps-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin: 6px 0 10px;
    break-inside: avoid;
  }

  .step {
    background: #FAF9F5;
    border: 1px solid #EAE2D7;
    border-radius: 9px;
    padding: 9px 10px;
  }

  .step__num {
    display: inline-block;
    background: #C2501F;
    color: #FFFFFF;
    font-size: 7.2pt;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: 999px;
    margin-bottom: 4px;
  }

  .step__title {
    font-size: 8.6pt;
    font-weight: 800;
    color: #211D1A;
    margin-bottom: 2px;
  }

  .step p {
    margin: 0;
    font-size: 7.8pt;
    line-height: 1.38;
    color: #575049;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 10px;
    font-size: 8pt;
    break-inside: avoid;
  }

  thead th {
    background: #211D1A;
    color: #FAF9F5;
    font-weight: 700;
    text-align: left;
    padding: 5.5px 7px;
    font-size: 7.1pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  thead th.r, tbody td.r {
    text-align: right;
    white-space: nowrap;
  }

  tbody td {
    padding: 5px 7px;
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
    font-size: 7.3pt;
    font-weight: 700;
    white-space: nowrap;
  }

  .badge--clay { background: #FBEDE5; color: #C2501F; }
  .badge--green { background: #ECFDF5; color: #047857; }
  .badge--amber { background: #FEF3C7; color: #B45309; }

  .pos { color: #059669; font-weight: 700; }
  .bold { font-weight: 700; }
  .nowrap { white-space: nowrap; }

  .formula-box {
    background: #FAF9F5;
    border: 1px solid #E8DFD3;
    border-left: 4px solid #C2501F;
    border-radius: 10px;
    padding: 10px 13px;
    margin: 7px 0 10px;
    break-inside: avoid;
  }

  .formula-box__title {
    font-size: 8pt;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #C2501F;
    margin-bottom: 4px;
  }

  .formula-math {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    font-family: "Georgia", "Times New Roman", serif;
    font-size: 10.2pt;
    color: #211D1A;
    background: #FFFFFF;
    border: 1px solid #EAE2D7;
    border-radius: 8px;
    padding: 7px 11px;
    margin: 4px 0 5px;
  }

  .frac {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    vertical-align: middle;
    margin: 0 3px;
    line-height: 1.15;
    font-size: 9.2pt;
  }

  .frac__num {
    border-bottom: 1.2px solid #211D1A;
    padding: 0 6px 2px;
  }

  .frac__den {
    padding: 2px 6px 0;
  }

  .formula-plain {
    font-size: 8.1pt;
    color: #4A433C;
    margin: 0;
  }

  .two-col {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin: 6px 0 10px;
    break-inside: avoid;
  }

  .card {
    background: #FAF9F5;
    border: 1px solid #EAE2D7;
    border-radius: 9px;
    padding: 10px 12px;
  }

  .card__title {
    font-size: 8.8pt;
    font-weight: 800;
    color: #C2501F;
    margin-bottom: 4px;
  }

  .card ul {
    margin: 0;
    padding-left: 15px;
    font-size: 8pt;
    color: #4A433C;
  }

  .card li {
    margin-bottom: 3px;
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
      <div class="hero__pill">Complete Product Guide</div>
    </div>
    <h1>How Upward Rent Savings Works</h1>
    <p>
      Tenants save toward their next rent with ARM Money Market (SEC-regulated), earn daily compound interest that reduces how much rent they pay out of pocket, and unlock funds 30 days early.
    </p>
  </div>

  <!-- 3 BIG TAKEAWAYS -->
  <div class="kpi-row">
    <div class="kpi">
      <div class="kpi__label">Three Savings Tiers</div>
      <div class="kpi__val kpi__val--clay">12% · 16% · 10% + Cover</div>
      <div class="kpi__sub">Flexible, Full Lock, and Rent Protec (indicative ARM p.a.)</div>
    </div>
    <div class="kpi">
      <div class="kpi__label">Unlock &amp; Max Duration</div>
      <div class="kpi__val">T&minus;30 · Up to 11m</div>
      <div class="kpi__sub">Unlocks 30 days before rent day to pay landlords early</div>
    </div>
    <div class="kpi">
      <div class="kpi__label">Settlement Options</div>
      <div class="kpi__val kpi__val--green">Landlord or Bank (₦0 Fee)</div>
      <div class="kpi__sub">0.30%&ndash;0.78% landlord cashback or KYC bank + 1yr rollover</div>
    </div>
  </div>

  <!-- SECTION 1: CUSTOMER JOURNEY -->
  <h2><span class="num">1.</span> How Savings Works From Start to Rent Day</h2>
  <div class="steps-grid">
    <div class="step">
      <div class="step__num">Step 1</div>
      <div class="step__title">Pick Goal &amp; Tier</div>
      <p>Enter target rent, due date, preferred payday (1st&ndash;28th), and choose Flexible, Full Lock, or Rent Protec.</p>
    </div>
    <div class="step">
      <div class="step__num">Step 2</div>
      <div class="step__title">Verify KYC Once</div>
      <p>Complete BVN/investor KYC to register with ARM Money Market and open a dedicated DVA transfer account.</p>
    </div>
    <div class="step">
      <div class="step__num">Step 3</div>
      <div class="step__title">Earn Daily Interest</div>
      <p>Settled ARM deposits earn daily compound yield; ₦3,000 reserved launch cashback auto-credits on first plan.</p>
    </div>
    <div class="step">
      <div class="step__num">Step 4</div>
      <div class="step__title">Unlock at T&minus;30</div>
      <p>Pay landlord directly (with 0.30%&ndash;0.78% rent cashback on full target) or self-withdraw at ₦0 fee to your verified bank.</p>
    </div>
  </div>

  <!-- SECTION 2: THE 3 PRODUCT TIERS -->
  <h2><span class="num">2.</span> All Three Rent Savings Plans</h2>
  <table>
    <thead>
      <tr>
        <th>Plan Tier</th>
        <th>Return (ARM MMF)</th>
        <th>Early Exit (Before T&minus;30)</th>
        <th>Matured Payout (&le; T&minus;30)</th>
        <th>Rent Protection Cover</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold nowrap">Save &amp; Earn &mdash; Full Lock</td>
        <td class="bold nowrap">16.0% p.a.</td>
        <td>10.0% p.a. per-deposit replay, <strong>₦0 fee</strong>, &minus;30 score</td>
        <td>100% savings + 100% yield, <strong>₦0 fee</strong></td>
        <td>None</td>
      </tr>
      <tr>
        <td class="bold nowrap">Save &amp; Earn &mdash; Flexible</td>
        <td class="bold nowrap">12.0% p.a.</td>
        <td>Anytime exit, 100% earned yield, <strong>₦0 fee</strong>, 0 score impact</td>
        <td>100% savings + 100% yield, <strong>₦0 fee</strong></td>
        <td>None</td>
      </tr>
      <tr>
        <td class="bold nowrap">Rent Protec</td>
        <td class="bold nowrap">10.0% p.a. + Cover</td>
        <td>7.0% p.a. per-deposit replay, 1.5% fee + unpaid AXA offset, &minus;30 score</td>
        <td>100% savings + 100% yield, <strong>₦0 fee</strong> <em>(offset only if under-funded)</em></td>
        <td><strong>Up to 100% rent cover</strong> (2.0% paid by Upward)</td>
      </tr>
    </tbody>
  </table>

  <!-- SECTION 3: CORE CALCULATION & WORKED EXAMPLE -->
  <h2><span class="num">3.</span> How Monthly Deposits &amp; Daily Interest Are Calculated</h2>
  <div class="formula-box">
    <div class="formula-box__title">Canonical Daily Rate &amp; Back-Solved Monthly Schedule</div>
    <div class="formula-math">
      <span><i>r</i><sub>d</sub> = (1 + <i>r</i><sub>a</sub>)<sup>1/365</sup> &minus; 1</span>
      <span style="color:#C2501F; font-weight:700;">|</span>
      <span>Monthly Base <i>P</i> = &lceil;</span>
      <span class="frac">
        <span class="frac__num">Rent &minus; <i>D</i> &times; (1 + <i>r</i><sub>d</sub>)<sup><i>T</i><sub>active</sub></sup></span>
        <span class="frac__den">&Sigma; <i>w</i><sub>k</sub> &times; (1 + <i>r</i><sub>d</sub>)<sup><i>d</i><sub>k</sub></sup></span>
      </span>
      <span>&rceil;</span>
    </div>
    <p class="formula-plain">
      <strong>Exact compounding:</strong> 365 days at <i>r</i><sub>d</sub> equals <i>r</i><sub>a</sub> exactly (16% = 0.040671%/day; 10% = 0.026116%/day). Save &amp; Earn supports Equal, Initial Deposit, Step-Up, and Accelerated shapes; extra top-ups only ever reduce future payments.
    </p>
  </div>

  <p><strong>Worked Example &mdash; ₦4,000,000 Rent · Full Lock (16% p.a.) · Start Jan 17, Rent Due Dec 17:</strong></p>
  <table>
    <thead>
      <tr>
        <th>Step (304 Active Compounding Days · 10 Paydays on 28th)</th>
        <th class="r">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Upfront deposit (₦1,200,000) compounded over 304 days to Nov 17 unlock</td>
        <td class="r bold">₦1,357,897</td>
      </tr>
      <tr>
        <td>Remaining target for the 10 monthly deposits to cover</td>
        <td class="r">₦2,642,103</td>
      </tr>
      <tr>
        <td>Monthly deposit required on each payday (28th)</td>
        <td class="r bold">₦247,714/mo</td>
      </tr>
      <tr>
        <td>Total customer cash contributed (₦1,200,000 + 10 &times; ₦247,714)</td>
        <td class="r">₦3,677,142</td>
      </tr>
      <tr>
        <td><strong>Expected interest covering rent (~8.1% discount off ₦4M rent)</strong></td>
        <td class="r pos">+₦322,858</td>
      </tr>
    </tbody>
  </table>

  <!-- PAGE 2 -->
  <div class="page-break"></div>

  <h2 style="margin-top:0;"><span class="num">4.</span> Rent Protec Hardened Minimum Upfront &amp; ₦0 Loss Rules</h2>
  <p>
    Rent Protec covers AXA&apos;s 2.0% insurance policy internally out of Upward&apos;s ARM yield spread (<i>s</i> = <i>r</i><sub>ARM</sub> &minus; <i>r</i><sub>cust</sub>). The minimum upfront deposit is solved dynamically over <strong>remaining active days on deposit date</strong> with a 0.45% payday/carry safety buffer:
  </p>

  <div class="formula-box">
    <div class="formula-box__title">Spread-Aware Minimum Upfront Deposit Floor (d_min)</div>
    <div class="formula-math">
      <span><i>T</i><sub>active</sub> = max(1, <i>T</i><sub>due</sub> &minus; 30)</span>
      <span style="color:#C2501F; font-weight:700;">|</span>
      <span><i>d</i><sub>min</sub> = clamp(</span>
      <span class="frac">
        <span class="frac__num">2 &times; (<i>c</i><sub>prem</sub> + 0.45%)</span>
        <span class="frac__den"><i>s</i> &times; (<i>T</i><sub>active</sub> / 365)</span>
      </span>
      <span>&minus; 1, 20%, 60%)</span>
    </div>
    <p class="formula-plain">
      <strong>Auto-block guard:</strong> Plans needing &gt;60% upfront or where live ARM spread drops below 2.5% auto-redirect to Save &amp; Earn.
    </p>
  </div>

  <table>
    <thead>
      <tr>
        <th>Horizon @ ₦2M Rent (16.55% ARM)</th>
        <th class="r">Min Upfront</th>
        <th class="r">Monthly Deposit</th>
        <th class="r">Spread Earned</th>
        <th class="r">2% AXA</th>
        <th class="r">Upward Margin</th>
        <th class="r">Loss Risk</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold nowrap">6 months (150d active)</td>
        <td class="r"><span class="badge badge--amber">Blocked (82% &gt; 60%)</span></td>
        <td class="r">&mdash;</td>
        <td class="r">₦36,339 <em>(Save &amp; Earn)</em></td>
        <td class="r">₦0</td>
        <td class="r">Redirected</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">7 months (180d active)</td>
        <td class="r"><span class="badge badge--clay">52%</span> &nbsp;₦1,040,000</td>
        <td class="r">₦148,704/mo</td>
        <td class="r">₦41,284</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦1,284 (Day 176)</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">8 months (210d active)</td>
        <td class="r"><span class="badge badge--clay">30%</span> &nbsp;₦600,000</td>
        <td class="r">₦190,612/mo</td>
        <td class="r">₦40,106</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦106 (Day 210)</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">9 months (240d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦191,414/mo</td>
        <td class="r">₦41,944</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦1,944 (Day 234)</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">10 months (270d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦169,113/mo</td>
        <td class="r">₦47,587</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦7,587 (Day 244)</td>
        <td class="r pos">₦0</td>
      </tr>
      <tr>
        <td class="bold nowrap">11 months (300d active)</td>
        <td class="r"><span class="badge badge--clay">20%</span> &nbsp;₦400,000</td>
        <td class="r">₦151,274/mo</td>
        <td class="r">₦53,220</td>
        <td class="r">₦40,000</td>
        <td class="r pos">+₦13,220 (Day 254)</td>
        <td class="r pos">₦0</td>
      </tr>
    </tbody>
  </table>

  <h2><span class="num">5.</span> Deposits, Alerts &amp; Settlement Mechanics</h2>
  <div class="two-col">
    <div class="card">
      <div class="card__title">Smart Payment Classification &amp; Alerts</div>
      <ul>
        <li><strong>Payday Grace Window:</strong> Monthly cycles anchor to your chosen payday with a 5-day early-pay window so early payments count cleanly.</li>
        <li><strong>Partial vs Extra Top-Up:</strong> Transfers below the cycle target finish the current month without raising future targets; extra transfers lower future monthly amounts.</li>
        <li><strong>Early Goal Celebration:</strong> In-app + push notification fires once when principal + yield crosses 100% of rent before unlock.</li>
        <li><strong>Opt-In Reminders:</strong> Push permission prompts appear gently after signup and when setting a monthly payday reminder.</li>
      </ul>
    </div>
    <div class="card">
      <div class="card__title">Withdrawals, Settlement &amp; Custody Guardrails</div>
      <ul>
        <li><strong>ARM-Backed Principal Guard:</strong> Daily accrual &amp; ARM redemptions exclude unsettled transfers still pending subscription.</li>
        <li><strong>Per-Deposit Early Exit Replay:</strong> Early breakouts replay every deposit from its exact UTC calendar deposit date, capped at actual accrued yield.</li>
        <li><strong>Matured Self-Withdrawal:</strong> At &le;T&minus;30, users withdraw 100% savings + interest at ₦0 fee to their KYC bank, rolling tenancy +1 year automatically.</li>
        <li><strong>Live ARM Portfolio Sync &amp; Rate Cap:</strong> Daily credits use settled ARM portfolio deltas (prorated on omnibus pools) and cap rates at <code>min(tier, live ARM)</code> so zero imaginary yield is ever credited.</li>
      </ul>
    </div>
  </div>

  <h2><span class="num">6.</span> Upward Companion Resources</h2>
  <div class="two-col" style="margin-bottom:0;">
    <div class="card">
      <div class="card__title">Live Calculators</div>
      <ul>
        <li><strong>Monthly Simulator:</strong> /savings-engine</li>
        <li><strong>Daily Compounding Simulator:</strong> /savings-engine/daily</li>
        <li><strong>Rent Protec Unit Economics:</strong> /savings-engine/rent-protec</li>
      </ul>
    </div>
    <div class="card">
      <div class="card__title">Specification &amp; Validation</div>
      <ul>
        <li><strong>Product Guide (MD):</strong> docs/savings-feature-guide.md</li>
        <li><strong>Rent Protec Spec:</strong> docs/rent_protec_economics.md</li>
        <li><strong>12-Sheet Excel Audit:</strong> docs/rent_protec_scenarios.xlsx</li>
      </ul>
    </div>
  </div>

</body>
</html>`
}

async function main() {
  const chromePath = findChromeBinary()
  const docsDir = path.resolve(__dirname, '../../../../docs')
  fs.mkdirSync(docsDir, { recursive: true })
  const outPdfPath = path.join(docsDir, 'savings-feature-guide.pdf')

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'savings-guide-pdf-'))
  const htmlPath = path.join(tmpDir, 'savings-feature-guide.html')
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
    console.log(`Generated Upward Savings Guide PDF at: ${outPdfPath} (${sizeKb} KB)`)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error('Failed to generate Savings Guide PDF:', err)
  process.exit(1)
})
