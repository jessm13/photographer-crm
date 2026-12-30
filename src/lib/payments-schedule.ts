import type { PackageAutomations, PaymentSchedule } from "../db/schema";

export type PlannedPayment = {
  kind: "booking" | "retainer" | "final";
  amountCents: number;
  /** null = due immediately at booking / on contract */
  dueAt: Date | null;
};

/** Resolve retainer + final (or pay-in-full) amounts from a package total. */
export function planPayments(
  totalCents: number,
  schedule: PaymentSchedule,
  eventDate: Date,
): PlannedPayment[] {
  if (schedule.mode === "pay_in_full") {
    return [{ kind: "booking", amountCents: totalCents, dueAt: null }];
  }

  const retainerCents =
    schedule.retainerType === "fixed"
      ? Math.min(schedule.retainerValue, totalCents)
      : Math.round((totalCents * schedule.retainerValue) / 100);

  const finalCents = Math.max(totalCents - retainerCents, 0);
  if (finalCents === 0) {
    return [{ kind: "retainer", amountCents: retainerCents, dueAt: null }];
  }
  const dueAt = addDays(eventDate, -schedule.finalDueDaysBefore);

  return [
    { kind: "retainer", amountCents: retainerCents, dueAt: null },
    { kind: "final", amountCents: finalCents, dueAt },
  ];
}

/** Sales tax on a subtotal, rounded to the cent. basisPoints: 825 = 8.25%. */
export function salesTaxCents(subtotalCents: number, basisPoints: number): number {
  if (!basisPoints || basisPoints <= 0) return 0;
  return Math.round((subtotalCents * basisPoints) / 10_000);
}

/**
 * Plan payments with sales tax added to each one, the way Sprout invoices do:
 * a $250 retainer at 8.25% is charged as $270.63, and the final payment covers the rest
 * of the taxed total so the payments always add up exactly.
 */
export function planPaymentsWithTax(
  subtotalCents: number,
  taxBasisPoints: number,
  schedule: PaymentSchedule,
  eventDate: Date,
): { totalCents: number; taxCents: number; payments: PlannedPayment[] } {
  const taxCents = salesTaxCents(subtotalCents, taxBasisPoints);
  const totalCents = subtotalCents + taxCents;
  const planned = planPayments(subtotalCents, schedule, eventDate);
  if (taxCents === 0 || planned.length === 0) {
    return { totalCents, taxCents, payments: planned };
  }
  let allocated = 0;
  const payments = planned.map((p, i) => {
    const amountCents =
      i === planned.length - 1
        ? totalCents - allocated
        : p.amountCents + salesTaxCents(p.amountCents, taxBasisPoints);
    allocated += amountCents;
    return { ...p, amountCents };
  });
  return { totalCents, taxCents, payments };
}

/** Parse a percent like "8.25" into basis points (825). Returns null if invalid. */
export function parseTaxPercent(raw: string): number | null {
  const trimmed = raw.trim().replace(/%$/, "");
  if (!trimmed) return 0;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 25) return null;
  return Math.round(n * 100);
}

export function formatTaxPercent(basisPoints: number): string {
  return (basisPoints / 100).toFixed(3).replace(/\.?0+$/, "");
}

export function amountPaid(payments: { status: string; amountCents: number }[]): number {
  return payments
    .filter((p) => p.status === "completed")
    .reduce((sum, p) => sum + p.amountCents, 0);
}

export function balanceDueCents(
  totalCents: number,
  payments: { status: string; amountCents: number }[],
): number {
  return Math.max(totalCents - amountPaid(payments), 0);
}

export function nextOpenPayment<T extends { status: string; kind: string }>(
  payments: T[],
): T | undefined {
  const order = ["booking", "retainer", "final"] as const;
  return order
    .map((kind) =>
      payments.find(
        (p) =>
          p.kind === kind &&
          p.status !== "completed" &&
          p.status !== "refunded",
      ),
    )
    .find(Boolean);
}

export function describeSchedule(schedule: PaymentSchedule): string {
  if (schedule.mode === "pay_in_full") {
    return "Payment in full on booking";
  }
  const retainer =
    schedule.retainerType === "fixed"
      ? `$${(schedule.retainerValue / 100).toFixed(0)} retainer`
      : `${schedule.retainerValue}% retainer`;
  if (schedule.finalDueDaysBefore === 0) {
    return `${retainer}, balance due by the session date (can be paid early)`;
  }
  return `${retainer}, balance due ${schedule.finalDueDaysBefore} days before`;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export const DEFAULT_WEDDING_SCHEDULE: PaymentSchedule = {
  mode: "retainer_then_final",
  retainerType: "fixed",
  retainerValue: 150_000, // $1,500
  finalDueDaysBefore: 30,
};

export const DEFAULT_WEDDING_AUTOMATIONS: PackageAutomations = {
  questionnaireDaysBefore: 60,
  finalReminderDaysBeforeDue: 7,
};

export const DEFAULT_PORTRAIT_BASIC_SCHEDULE: PaymentSchedule = {
  mode: "pay_in_full",
};

export const DEFAULT_PORTRAIT_BASIC_AUTOMATIONS: PackageAutomations = {
  questionnaireDaysBefore: 14,
  finalReminderDaysBeforeDue: 7,
};

export const DEFAULT_EXTENDED_FAMILY_SCHEDULE: PaymentSchedule = {
  mode: "retainer_then_final",
  retainerType: "percent",
  retainerValue: 50,
  finalDueDaysBefore: 7,
};

export const DEFAULT_EXTENDED_FAMILY_AUTOMATIONS: PackageAutomations = {
  questionnaireDaysBefore: 14,
  finalReminderDaysBeforeDue: 7,
};

/** The Jessica Martin: $250 retainer to book, balance due by the session date. */
export const STUDIO_SESSION_SCHEDULE: PaymentSchedule = {
  mode: "retainer_then_final",
  retainerType: "fixed",
  retainerValue: 25_000,
  finalDueDaysBefore: 0,
};

/** Texas sales tax as charged on Sprout invoices (8.25%). */
export const STUDIO_SALES_TAX_BASIS_POINTS = 825;

export const DEFAULT_CONTRACT = `Photography Agreement

This agreement is between {{legalName}} ("Photographer") and {{clientName}} ("Client") for photography services on {{eventDate}}.

Package: {{packageName}}
Total: {{packageTotal}}

Payment terms: {{paymentTerms}}

The Client agrees to the package and payment schedule above. A signed contract and required booking payment reserve the date.

{{legalName}}
{{photographerName}}
{{clientName}}
`;

export const DEFAULT_QUESTIONNAIRE = [
  { id: "arrival", label: "Preferred arrival / start time", type: "text" as const },
  { id: "location", label: "Primary location / address", type: "textarea" as const },
  { id: "must_have", label: "Must-have shots or moments", type: "textarea" as const },
  { id: "avoid", label: "Anything to avoid?", type: "textarea" as const },
  { id: "contacts", label: "Day-of contact name and phone", type: "text" as const },
];
