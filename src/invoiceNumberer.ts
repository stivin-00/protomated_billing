import type { Clock } from "./clock.js";

export class InvoiceNumberer {
  readonly #clock: Clock;
  readonly #lastNumberByYear = new Map<string, number>();

  constructor(clock: Clock) {
    this.#clock = clock;
  }

  next(): string {
    const year = this.#clock.today().slice(0, 4);
    const number = (this.#lastNumberByYear.get(year) ?? 0) + 1;
    this.#lastNumberByYear.set(year, number);
    return `INV-${year}-${String(number).padStart(4, "0")}`;
  }
}
