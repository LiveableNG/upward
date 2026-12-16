export type AllianceRentPlanFrequency = 'ANNUAL' | 'BIANNUAL' | 'QUARTERLY';

export interface FlexibleRentPlanOption {
  plan: AllianceRentPlanFrequency;
  label: string;
  installmentsPerYear: number;
  amountPerInstallment: number;
  annualEquivalent: number;
  formattedInstallment: string;
  periodSuffix: string;
}

export interface FlexibleRentBreakdown {
  allowFlexibleRent: boolean;
  currency: string;
  annualPrice: number;
  options: FlexibleRentPlanOption[];
  pmUpfrontNotice: string;
  tenantDisclosure: string;
}

export function formatAllianceCurrency(amount: number, currency: string = 'NGN'): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency || 'NGN',
      maximumFractionDigits: 0,
    }).format(safeAmount);
  } catch {
    return `${currency || 'NGN'} ${safeAmount.toLocaleString()}`;
  }
}

/**
 * Computes industry-standard flexible rent installment estimates (Quarterly / Biannual)
 * from an annual rent price.
 *
 * - Default markupRate = 0 (clean base installment estimate; final financing terms
 *   confirmed by Upward's banking partner when the tenant applies in Upward Pay).
 * - Property Managers still receive 100% of the annual rent upfront.
 */
export function calculateFlexibleRentPlans(
  annualPrice: number,
  currency: string = 'NGN',
  allowedPlans: string[] = ['ANNUAL'],
  allowFlexibleRent: boolean = false,
  markupRate: number = 0,
): FlexibleRentBreakdown {
  const normalizedPlans = new Set<AllianceRentPlanFrequency>(['ANNUAL']);
  if (allowFlexibleRent && Array.isArray(allowedPlans)) {
    for (const plan of allowedPlans) {
      if (plan === 'BIANNUAL' || plan === 'QUARTERLY' || plan === 'ANNUAL') {
        normalizedPlans.add(plan);
      }
    }
  }

  const order: AllianceRentPlanFrequency[] = ['ANNUAL', 'BIANNUAL', 'QUARTERLY'];
  const options: FlexibleRentPlanOption[] = [];

  for (const plan of order) {
    if (!normalizedPlans.has(plan)) continue;

    if (plan === 'ANNUAL') {
      options.push({
        plan: 'ANNUAL',
        label: 'Annual (Standard)',
        installmentsPerYear: 1,
        amountPerInstallment: annualPrice,
        annualEquivalent: annualPrice,
        formattedInstallment: formatAllianceCurrency(annualPrice, currency),
        periodSuffix: '/yr',
      });
    } else if (plan === 'BIANNUAL') {
      const total = annualPrice * (1 + markupRate);
      const installment = Math.round(total / 2);
      options.push({
        plan: 'BIANNUAL',
        label: 'Biannual (Every 6 Months)',
        installmentsPerYear: 2,
        amountPerInstallment: installment,
        annualEquivalent: installment * 2,
        formattedInstallment: formatAllianceCurrency(installment, currency),
        periodSuffix: '/6 mos',
      });
    } else if (plan === 'QUARTERLY') {
      const total = annualPrice * (1 + markupRate);
      const installment = Math.round(total / 4);
      options.push({
        plan: 'QUARTERLY',
        label: 'Quarterly (Every 3 Months)',
        installmentsPerYear: 4,
        amountPerInstallment: installment,
        annualEquivalent: installment * 4,
        formattedInstallment: formatAllianceCurrency(installment, currency),
        periodSuffix: '/quarter',
      });
    }
  }

  return {
    allowFlexibleRent: allowFlexibleRent && options.length > 1,
    currency,
    annualPrice,
    options,
    pmUpfrontNotice:
      'You still receive 100% of the annual rent upfront — Upward’s banking partner handles flexible tenant repayments.',
    tenantDisclosure:
      'Estimated installment — download Upward Pay and complete your profile to apply for Rent Support.',
  };
}
