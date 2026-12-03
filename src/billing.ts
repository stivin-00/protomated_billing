import type { Clock } from "./clock.js";
import { ConflictError, NotFoundError, ValidationError } from "./errors.js";
import { Invoice, type InvoiceView } from "./invoice.js";
import { InvoiceNumberer, type InvoiceNumberSource } from "./invoiceNumberer.js";
import { Matter, type MatterInput } from "./matter.js";
import { TimeEntry, type TimeEntryChanges, type TimeEntryInput } from "./timeEntry.js";

export class Billing {
  readonly #clock: Clock;
  readonly #numberer: InvoiceNumberSource;
  readonly #matters = new Map<string, Matter>();
  readonly #entries = new Map<string, TimeEntry>();
  readonly #invoices = new Map<string, Invoice>();
  #lastId = 0;

  constructor(clock: Clock, numberer: InvoiceNumberSource = new InvoiceNumberer(clock)) {
    this.#clock = clock;
    this.#numberer = numberer;
  }

  addMatter(input: MatterInput): Matter { return store(this.#matters, new Matter(this.#newId("M"), input)); }
  getMatter(matterId: string): Matter { return find(this.#matters, matterId, "matter"); }
  getTimeEntry(entryId: string): TimeEntry { return find(this.#entries, entryId, "time entry"); }
  getInvoice(invoiceId: string): InvoiceView { return this.#invoice(invoiceId).view(); }

  recordTime(input: TimeEntryInput): TimeEntry {
    this.getMatter(input.matterId);
    return store(this.#entries, new TimeEntry(this.#newId("E"), input, this.#clock.today()));
  }

  updateTime(entryId: string, changes: TimeEntryChanges): TimeEntry {
    const entry = this.getTimeEntry(entryId);
    this.#requireNotInvoiced(entry);
    return store(this.#entries, entry.withChanges(changes, this.#clock.today()));
  }

  unbilledEntries(matterId: string): TimeEntry[] {
    this.getMatter(matterId);
    const entries = [...this.#entries.values()];
    return entries.filter((entry) => entry.matterId === matterId && !this.#activeInvoiceWith(entry.id));
  }

  createDraftInvoice(matterId: string, entryIds: readonly string[], discountPercent = 0): InvoiceView {
    const matter = this.getMatter(matterId);
    if (matter.billing === "flatFee") this.#requireFeeNotInvoiced(matter);
    else if (entryIds.length === 0) throw new ValidationError("an hourly invoice needs at least one time entry");
    const entries = this.#entriesForInvoice(matter, entryIds);
    return store(this.#invoices, new Invoice(this.#newId("I"), matter, entries, discountPercent)).view();
  }

  setDiscount(invoiceId: string, discountPercent: number): InvoiceView {
    const invoice = this.#invoice(invoiceId);
    invoice.setDiscount(discountPercent);
    return invoice.view();
  }

  discardDraft(invoiceId: string): void {
    this.#invoice(invoiceId).requireStatus("draft", "discard");
    this.#invoices.delete(invoiceId);
  }

  finalizeInvoice(invoiceId: string, expectedTotalCents?: number): InvoiceView {
    const invoice = this.#invoice(invoiceId);
    invoice.finalize(() => this.#numberer.next(), expectedTotalCents);
    return invoice.view();
  }

  voidInvoice(invoiceId: string): InvoiceView {
    const invoice = this.#invoice(invoiceId);
    invoice.markVoid();
    return invoice.view();
  }

  #invoice(invoiceId: string): Invoice { return find(this.#invoices, invoiceId, "invoice"); }

  #entriesForInvoice(matter: Matter, entryIds: readonly string[]): TimeEntry[] {
    if (new Set(entryIds).size !== entryIds.length) throw new ValidationError("an entry is listed more than once");
    return entryIds.map((entryId) => {
      const entry = this.getTimeEntry(entryId);
      if (entry.matterId !== matter.id) {
        throw new ValidationError(`time entry ${entryId} belongs to matter ${entry.matterId}, not ${matter.id}`);
      }
      this.#requireNotInvoiced(entry);
      return entry;
    });
  }

  #requireFeeNotInvoiced(matter: Matter): void {
    const invoice = [...this.#invoices.values()].find((i) => i.matterId === matter.id && i.isActive);
    if (invoice) throw new ConflictError(`the flat fee for matter ${matter.id} is already on invoice ${invoice.label}`);
  }

  #requireNotInvoiced(entry: TimeEntry): void {
    const invoice = this.#activeInvoiceWith(entry.id);
    if (invoice) throw new ConflictError(`time entry ${entry.id} is already on invoice ${invoice.label}`);
  }

  #activeInvoiceWith(entryId: string): Invoice | undefined {
    return [...this.#invoices.values()].find((invoice) => invoice.isActive && invoice.includes(entryId));
  }

  #newId(prefix: string): string { return `${prefix}${++this.#lastId}`; }
}

function store<T extends { id: string }>(map: Map<string, T>, item: T): T {
  map.set(item.id, item);
  return item;
}

function find<T>(map: Map<string, T>, id: string, kind: string): T {
  const item = map.get(id);
  if (!item) throw new NotFoundError(`${kind} ${id} not found`);
  return item;
}
