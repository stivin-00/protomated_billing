import type { Clock } from "./clock.js";
import { BillingError, invalidInput } from "./errors.js";
import {
  calculateInvoice,
  Invoice,
  parseDiscountPercent,
  type InvoiceAmounts,
  type InvoiceStatus,
} from "./invoice.js";
import { InvoiceNumberSequence } from "./invoiceNumbers.js";
import { Matter, type MatterInput } from "./matter.js";
import { validateTimeEntry, type TimeEntry, type TimeEntryInput } from "./timeEntry.js";

export interface InvoiceView extends InvoiceAmounts {
  readonly id: string;
  readonly matterId: string;
  readonly status: InvoiceStatus;
  readonly number: string | null;
}

export type TimeEntryChanges = Partial<Omit<TimeEntryInput, "matterId">>;

export class Billing {
  readonly #clock: Clock;
  readonly #matters = new Map<string, Matter>();
  readonly #entries = new Map<string, TimeEntry>();
  readonly #invoices = new Map<string, Invoice>();
  readonly #invoiceNumbers = new InvoiceNumberSequence();
  #lastId = 0;

  constructor(clock: Clock) {
    this.#clock = clock;
  }

  addMatter(input: MatterInput): Matter {
    const matter = new Matter(this.#newId("M"), input);
    this.#matters.set(matter.id, matter);
    return matter;
  }

  getMatter(matterId: string): Matter {
    const matter = this.#matters.get(matterId);
    if (!matter) {
      throw new BillingError("NOT_FOUND", `matter ${matterId} not found`);
    }
    return matter;
  }

  recordTime(input: TimeEntryInput): TimeEntry {
    const matter = this.getMatter(input.matterId);
    const fields = validateTimeEntry(input, this.#clock.today());
    const entry: TimeEntry = Object.freeze({ id: this.#newId("E"), matterId: matter.id, ...fields });
    this.#entries.set(entry.id, entry);
    return entry;
  }

  getTimeEntry(entryId: string): TimeEntry {
    const entry = this.#entries.get(entryId);
    if (!entry) {
      throw new BillingError("NOT_FOUND", `time entry ${entryId} not found`);
    }
    return entry;
  }

  updateTime(entryId: string, changes: TimeEntryChanges): TimeEntry {
    const current = this.getTimeEntry(entryId);
    this.#requireNotOnActiveInvoice(current);
    const fields = validateTimeEntry({ ...current, ...changes }, this.#clock.today());
    const updated: TimeEntry = Object.freeze({ id: current.id, matterId: current.matterId, ...fields });
    this.#entries.set(updated.id, updated);
    return updated;
  }

  unbilledEntries(matterId: string): TimeEntry[] {
    this.getMatter(matterId);
    return [...this.#entries.values()].filter(
      (entry) => entry.matterId === matterId && this.#activeInvoiceFor(entry.id) === undefined,
    );
  }

  createDraftInvoice(matterId: string, entryIds: readonly string[], discountPercent = 0): InvoiceView {
    const matter = this.getMatter(matterId);
    const discountBasisPoints = parseDiscountPercent(discountPercent);

    if (matter.billing === "flatFee") {
      const existing = [...this.#invoices.values()].find((i) => i.matterId === matter.id && i.isActive);
      if (existing) {
        throw new BillingError(
          "FLAT_FEE_ALREADY_INVOICED",
          `the flat fee for matter ${matter.id} is already on ${existing.status} invoice ${existing.number ?? existing.id}`,
        );
      }
    } else if (entryIds.length === 0) {
      throw invalidInput("an hourly invoice needs at least one time entry");
    }

    if (new Set(entryIds).size !== entryIds.length) {
      throw invalidInput("the same time entry is listed more than once");
    }
    for (const entryId of entryIds) {
      const entry = this.getTimeEntry(entryId);
      if (entry.matterId !== matter.id) {
        throw invalidInput(`time entry ${entryId} belongs to another matter`);
      }
      this.#requireNotOnActiveInvoice(entry);
    }

    const invoice = new Invoice(this.#newId("I"), matter.id, entryIds, discountBasisPoints);
    this.#invoices.set(invoice.id, invoice);
    return this.getInvoice(invoice.id);
  }

  setDiscount(invoiceId: string, discountPercent: number): InvoiceView {
    const invoice = this.#findInvoice(invoiceId);
    invoice.setDiscount(parseDiscountPercent(discountPercent));
    return this.getInvoice(invoiceId);
  }

  discardDraft(invoiceId: string): void {
    const invoice = this.#findInvoice(invoiceId);
    invoice.requireStatus("draft", "discard");
    this.#invoices.delete(invoiceId);
  }

  finalizeInvoice(invoiceId: string): InvoiceView {
    const invoice = this.#findInvoice(invoiceId);
    invoice.requireStatus("draft", "finalize"); // before taking a number, so a failure leaves no gap
    const amounts = this.#calculate(invoice);
    const year = Number(this.#clock.today().slice(0, 4));
    invoice.finalize(this.#invoiceNumbers.next(year), amounts);
    return this.getInvoice(invoiceId);
  }

  voidInvoice(invoiceId: string): InvoiceView {
    this.#findInvoice(invoiceId).markVoid();
    return this.getInvoice(invoiceId);
  }

  getInvoice(invoiceId: string): InvoiceView {
    const invoice = this.#findInvoice(invoiceId);
    return Object.freeze({
      id: invoice.id,
      matterId: invoice.matterId,
      status: invoice.status,
      number: invoice.number,
      ...(invoice.finalAmounts ?? this.#calculate(invoice)),
    });
  }

  #findInvoice(invoiceId: string): Invoice {
    const invoice = this.#invoices.get(invoiceId);
    if (!invoice) {
      throw new BillingError("NOT_FOUND", `invoice ${invoiceId} not found`);
    }
    return invoice;
  }

  #calculate(invoice: Invoice): InvoiceAmounts {
    const entries = invoice.entryIds.map((id) => this.getTimeEntry(id));
    return calculateInvoice(this.getMatter(invoice.matterId), entries, invoice.discountBasisPoints);
  }

  #activeInvoiceFor(entryId: string): Invoice | undefined {
    return [...this.#invoices.values()].find((invoice) => invoice.isActive && invoice.entryIds.includes(entryId));
  }

  #requireNotOnActiveInvoice(entry: TimeEntry): void {
    const invoice = this.#activeInvoiceFor(entry.id);
    if (invoice) {
      throw new BillingError(
        "ENTRY_ON_ACTIVE_INVOICE",
        `time entry ${entry.id} is on ${invoice.status} invoice ${invoice.number ?? invoice.id}`,
      );
    }
  }

  #newId(prefix: string): string {
    this.#lastId += 1;
    return `${prefix}${this.#lastId}`;
  }
}
