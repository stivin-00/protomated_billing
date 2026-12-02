export class InvoiceNumberSequence {
  readonly #lastNumberByYear = new Map<number, number>();

  next(year: number): string {
    if (!Number.isInteger(year) || year < 1000 || year > 9999) {
      throw new RangeError(`invalid invoice year: ${year}`);
    }
    const next = (this.#lastNumberByYear.get(year) ?? 0) + 1;
    this.#lastNumberByYear.set(year, next);
    return `INV-${year}-${String(next).padStart(4, "0")}`;
  }
}
