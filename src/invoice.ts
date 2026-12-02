import { BillingError, invalidInput } from "./errors.js";
import type { Matter, Role } from "./matter.js";
import { divideRoundHalfUp, toHundredths } from "./money.js";
import { billedTenths, type TimeEntry } from "./timeEntry.js";

export type InvoiceStatus = "draft" | "finalized" | "void";

export interface InvoiceLine {
  readonly entryId: string;
  readonly date: string;
  readonly workerName: string;
  readonly role: Role;
  readonly description: string;
  readonly minutes: number;
  readonly billedTenths: number;
  readonly rateCents: number | null; // null on flat-fee matters
  readonly amountCents: number | null; // null on flat-fee matters
}

export interface InvoiceAmounts {
  readonly lines: readonly InvoiceLine[];
  readonly flatFeeCents: number | null;
  readonly subtotalCents: number;
  readonly discountPercent: number;
  readonly discountCents: number;
  readonly totalCents: number;
}

const TENTHS_PER_HOUR = 10;
const BASIS_POINTS_PER_WHOLE = 10_000;

export function parseDiscountPercent(percent: number): number {
  const basisPoints = toHundredths(percent, "discount");
  if (basisPoints < 0 || basisPoints > BASIS_POINTS_PER_WHOLE) {
    throw invalidInput("discount must be between 0 and 100 percent");
  }
  return basisPoints;
}

export function calculateInvoice(
  matter: Matter,
  entries: readonly TimeEntry[],
  discountBasisPoints: number,
): InvoiceAmounts {
  const flatFeeCents = matter.flatFeeCents;
  const lines: InvoiceLine[] = entries.map((entry) => {
    const tenths = billedTenths(entry.minutes);
    const rateCents = flatFeeCents === null ? matter.rateCentsFor(entry.role) : null;
    return Object.freeze({
      entryId: entry.id,
      date: entry.date,
      workerName: entry.workerName,
      role: entry.role,
      description: entry.description,
      minutes: entry.minutes,
      billedTenths: tenths,
      rateCents,
      amountCents: rateCents === null ? null : divideRoundHalfUp(rateCents * tenths, TENTHS_PER_HOUR),
    });
  });

  const subtotalCents = flatFeeCents ?? lines.reduce((sum, line) => sum + (line.amountCents ?? 0), 0);
  const discountCents = divideRoundHalfUp(subtotalCents * discountBasisPoints, BASIS_POINTS_PER_WHOLE);

  return Object.freeze({
    lines: Object.freeze(lines),
    flatFeeCents,
    subtotalCents,
    discountPercent: discountBasisPoints / 100,
    discountCents,
    totalCents: subtotalCents - discountCents,
  });
}

export class Invoice {
  readonly id: string;
  readonly matterId: string;
  readonly entryIds: readonly string[];
  #status: InvoiceStatus = "draft";
  #number: string | null = null;
  #discountBasisPoints: number;
  #finalAmounts: InvoiceAmounts | null = null;

  constructor(id: string, matterId: string, entryIds: readonly string[], discountBasisPoints: number) {
    this.id = id;
    this.matterId = matterId;
    this.entryIds = Object.freeze([...entryIds]);
    this.#discountBasisPoints = discountBasisPoints;
  }

  get status(): InvoiceStatus {
    return this.#status;
  }

  get number(): string | null {
    return this.#number;
  }

  get discountBasisPoints(): number {
    return this.#discountBasisPoints;
  }

  get finalAmounts(): InvoiceAmounts | null {
    return this.#finalAmounts;
  }

  get isActive(): boolean {
    return this.#status !== "void";
  }

  setDiscount(basisPoints: number): void {
    this.requireStatus("draft", "change the discount on");
    this.#discountBasisPoints = basisPoints;
  }

  finalize(number: string, amounts: InvoiceAmounts): void {
    this.requireStatus("draft", "finalize");
    this.#number = number;
    this.#finalAmounts = amounts;
    this.#status = "finalized";
  }

  markVoid(): void {
    this.requireStatus("finalized", "void");
    this.#status = "void";
  }

  requireStatus(expected: InvoiceStatus, action: string): void {
    if (this.#status !== expected) {
      throw new BillingError("INVALID_STATE", `cannot ${action} a ${this.#status} invoice`);
    }
  }
}
