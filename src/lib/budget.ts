/* Client budget for a request: what the client can pay. AssignX still sends one fixed quote.
   Inside the app every amount is integer paise. The backend's budget fields (budgetMin, budgetMax,
   budgetFixed) hold whole rupees today, so amounts are converted only here, at the API edge. */
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const formatMoney = (paise: number) => inr.format(paise / 100);

export type BudgetType = 'fixed' | 'range' | 'estimate';

export interface Budget {
  type: BudgetType;
  /** Paise. */
  minMinor?: number;
  /** Paise. */
  maxMinor?: number;
  /** Paise. */
  fixedMinor?: number;
}

export interface BudgetFields {
  budgetType: BudgetType;
  budgetMin?: number;
  budgetMax?: number;
  budgetFixed?: number;
}

/** Largest amount a client can type: ₹10 crore. */
export const MAX_BUDGET_RUPEES = 100_000_000;

export const rupeesToPaise = (rupees: number) => Math.round(rupees * 100);
export const paiseToRupees = (paise: number) => Math.round(paise / 100);

const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Request body fields for POST /work/requests, /work/requests/quick and PUT /work/drafts/:id. */
export function budgetFields(b: Budget): BudgetFields {
  if (b.type === 'fixed') {
    return { budgetType: 'fixed', ...(positive(b.fixedMinor) ? { budgetFixed: paiseToRupees(b.fixedMinor) } : {}) };
  }
  if (b.type === 'range') {
    return {
      budgetType: 'range',
      ...(positive(b.minMinor) ? { budgetMin: paiseToRupees(b.minMinor) } : {}),
      ...(positive(b.maxMinor) ? { budgetMax: paiseToRupees(b.maxMinor) } : {}),
    };
  }
  return { budgetType: 'estimate' };
}

/** Reads the budget the client gave from a project row. Returns undefined if none was given. */
export function budgetFromApi(raw: {
  budgetType?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetFixed?: number | null;
}): Budget | undefined {
  const type = String(raw.budgetType ?? '').toLowerCase();
  if (type === 'estimate') return { type: 'estimate' };
  if (type === 'fixed' && positive(raw.budgetFixed)) return { type: 'fixed', fixedMinor: rupeesToPaise(raw.budgetFixed) };
  if (type === 'range' && (positive(raw.budgetMin) || positive(raw.budgetMax))) {
    return {
      type: 'range',
      minMinor: positive(raw.budgetMin) ? rupeesToPaise(raw.budgetMin) : undefined,
      maxMinor: positive(raw.budgetMax) ? rupeesToPaise(raw.budgetMax) : undefined,
    };
  }
  return undefined;
}

/** "₹50,000 to ₹90,000", "₹75,000", "Up to ₹50,000", "₹3,00,000 or more", "AssignX will estimate". */
export function budgetText(b: Budget | undefined): string {
  if (!b) return 'Not given';
  if (b.type === 'estimate') return 'AssignX will estimate';
  if (b.type === 'fixed') return positive(b.fixedMinor) ? formatMoney(b.fixedMinor) : 'Not given';
  const { minMinor: min, maxMinor: max } = b;
  if (positive(min) && positive(max)) return `${formatMoney(min)} to ${formatMoney(max)}`;
  if (positive(max)) return `Up to ${formatMoney(max)}`;
  if (positive(min)) return `${formatMoney(min)} or more`;
  return 'Not given';
}

/** Returns an error for a budget the client is about to send, or null. */
export function budgetError(b: Budget): string | null {
  const max = rupeesToPaise(MAX_BUDGET_RUPEES);
  if (b.type === 'fixed') {
    if (!positive(b.fixedMinor)) return 'Enter an amount, or choose "I need AssignX to estimate it".';
    if (b.fixedMinor > max) return 'That amount is too large.';
  }
  if (b.type === 'range') {
    if (!positive(b.minMinor) || !positive(b.maxMinor)) return 'Enter a minimum and a maximum.';
    if (b.minMinor > b.maxMinor) return 'The minimum is higher than the maximum.';
    if (b.maxMinor > max) return 'That amount is too large.';
  }
  return null;
}

/** Ranges offered in Quick Create. Amounts in paise. */
export const QUICK_BUDGETS: { id: string; label: string; sub: string; budget: Budget }[] = [
  { id: 'under_50k', label: 'Under ₹50K', sub: 'Small task or MVP', budget: { type: 'range', maxMinor: rupeesToPaise(50_000) } },
  { id: '50k_1L', label: '₹50K to ₹1L', sub: 'Medium project', budget: { type: 'range', minMinor: rupeesToPaise(50_000), maxMinor: rupeesToPaise(100_000) } },
  { id: '1L_3L', label: '₹1L to ₹3L', sub: 'Full product build', budget: { type: 'range', minMinor: rupeesToPaise(100_000), maxMinor: rupeesToPaise(300_000) } },
  { id: '3L_plus', label: '₹3L +', sub: 'Enterprise or large scale', budget: { type: 'range', minMinor: rupeesToPaise(300_000) } },
  { id: 'estimate', label: 'Not sure yet', sub: 'AssignX will estimate it', budget: { type: 'estimate' } },
];
