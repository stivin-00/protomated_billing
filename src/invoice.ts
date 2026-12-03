import { ConflictError, InvalidStateError, ValidationError } from "./errors.js";
import type { IssuedNumber } from "./invoiceNumberer.js";
import type { Matter } from "./matter.js";
import { divideRoundHalfUp, toHundredths } from "./money.js";
import type { Role } from "./rates.js";
import type { TimeEntry } from "./timeEntry.js";

export type InvoiceStatus = "draft" | "finalized" | "void";

export interface InvoiceLine {
  readonly entryId: string;
  readonly date: string;
  readonly workerName: string;
  readonly role: Role;
  readonly description: string;
  readonly minutes: number;
  readonly billedTenths: number;
  readonly rateCents: number | null;
  readonly amountCents: number | null;
}

export interface InvoiceView {
  readonly id: string;
  readonly matterId: string;
  readonly status: InvoiceStatus;
  readonly number: string | null;
  readonly issuedOn: string | null;
  readonly lines: readonly InvoiceLine[];
  readonly flatFeeCents: number | null;
  readonly subtotalCents: number;
  readonly discountBasisPoints: number;
  readonly discountCents: number;
  readonly totalCents: number;
}

type InvoiceAmounts = Omit<InvoiceView, "id" | "matterId" | "status" | "number" | "issuedOn">;

const TENTHS_PER_HOUR = 10;
const FULL_DISCOUNT_BASIS_POINTS = 10_000;

export class Invoice {
  readonly id: string;
  readonly #matter: Matter;
  readonly #entries: readonly TimeEntry[];
  #status: InvoiceStatus = "draft";
  #issued: IssuedNumber | null = null;
  #discountBasisPoints: number;
  #finalAmounts: InvoiceAmounts | null = null;

  constructor(id: string, matter: Matter, entries: readonly TimeEntry[], discountPercent: number) {
    this.id = id;
    this.#matter = matter;
    this.#entries = Object.freeze([...entries]);
    this.#discountBasisPoints = parseDiscount(discountPercent);
  }

  get matterId(): string { return this.#matter.id; }
  get status(): InvoiceStatus { return this.#status; }
  get label(): string { return this.#issued?.number ?? this.id; }
  get isActive(): boolean { return this.#status !== "void"; }
  includes(entryId: string): boolean { return this.#entries.some((entry) => entry.id === entryId); }

  setDiscount(percent: number): void {
    this.requireStatus("draft", "change the discount on");
    this.#discountBasisPoints = parseDiscount(percent);
  }

  finalize(takeNumber: () => IssuedNumber, expectedTotalCents?: number): void {
    this.requireStatus("draft", "finalize");
    const amounts = this.#calculate();
    if (expectedTotalCents !== undefined && expectedTotalCents !== amounts.totalCents) {
      throw new ConflictError(
        `invoice ${this.label} now totals ${amounts.totalCents} cents, not the ${expectedTotalCents} that was reviewed`,
      );
    }
    this.#issued = takeNumber();
    this.#finalAmounts = amounts;
    this.#status = "finalized";
  }

  markVoid(): void {
    this.requireStatus("finalized", "void");
    this.#status = "void";
  }

  requireStatus(expected: InvoiceStatus, action: string): void {
    if (this.#status === expected) return;
    throw new InvalidStateError(`cannot ${action} invoice ${this.label} because it is ${this.#status}`);
  }

  view(): InvoiceView {
    const issued = { number: this.#issued?.number ?? null, issuedOn: this.#issued?.issuedOn ?? null };
    const header = { id: this.id, matterId: this.matterId, status: this.#status, ...issued };
    return Object.freeze({ ...header, ...(this.#finalAmounts ?? this.#calculate()) });
  }

  #calculate(): InvoiceAmounts {
    const flatFeeCents = this.#matter.flatFeeCents;
    const lines = Object.freeze(this.#entries.map((entry) => this.#lineFor(entry, flatFeeCents === null)));
    const subtotalCents = flatFeeCents ?? lines.reduce((sum, line) => sum + (line.amountCents ?? 0), 0);
    const discountBasisPoints = this.#discountBasisPoints;
    const discountCents = divideRoundHalfUp(subtotalCents * discountBasisPoints, FULL_DISCOUNT_BASIS_POINTS);
    const totalCents = subtotalCents - discountCents;
    return Object.freeze({ lines, flatFeeCents, subtotalCents, discountBasisPoints, discountCents, totalCents });
  }

  #lineFor(entry: TimeEntry, billsHours: boolean): InvoiceLine {
    const rateCents = billsHours ? this.#matter.rateCentsFor(entry.role) : null;
    const amountCents = rateCents === null ? null : divideRoundHalfUp(rateCents * entry.tenths, TENTHS_PER_HOUR);
    const { id: entryId, date, workerName, role, description, minutes, tenths: billedTenths } = entry;
    return Object.freeze({
      entryId, date, workerName, role, description, minutes, billedTenths, rateCents, amountCents,
    });
  }
}

function parseDiscount(percent: number): number {
  const basisPoints = toHundredths(percent, "discount");
  if (basisPoints >= 0 && basisPoints <= FULL_DISCOUNT_BASIS_POINTS) return basisPoints;
  throw new ValidationError(`discount must be between 0 and 100 percent, got ${percent}`);
}
