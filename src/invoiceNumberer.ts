import type { Clock } from "./clock.js";
import { show, ValidationError } from "./errors.js";

export interface IssuedNumber {
  readonly number: string;
  readonly issuedOn: string;
}

export interface InvoiceNumberSource {
  next(): IssuedNumber;
}

const INVOICE_NUMBER = /^INV-(\d{4})-(\d{4,})$/;

export class InvoiceNumberer implements InvoiceNumberSource {
  readonly #clock: Clock;
  readonly #lastNumberByYear = new Map<string, number>();

  constructor(clock: Clock, alreadyIssued: Iterable<string> = []) {
    this.#clock = clock;
    for (const number of alreadyIssued) this.#remember(number);
  }

  next(): IssuedNumber {
    const issuedOn = this.#clock.today();
    const year = issuedOn.slice(0, 4);
    const sequence = (this.#lastNumberByYear.get(year) ?? 0) + 1;
    this.#lastNumberByYear.set(year, sequence);
    return { number: `INV-${year}-${String(sequence).padStart(4, "0")}`, issuedOn };
  }

  #remember(number: string): void {
    const match = INVOICE_NUMBER.exec(number);
    if (!match) throw new ValidationError(`not an invoice number: ${show(number)}`);
    const [, year = "", sequence = ""] = match;
    this.#lastNumberByYear.set(year, Math.max(this.#lastNumberByYear.get(year) ?? 0, Number(sequence)));
  }
}
