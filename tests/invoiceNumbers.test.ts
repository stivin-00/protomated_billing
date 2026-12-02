import { describe, expect, it } from "vitest";
import { Billing, InvoiceNumberSequence, systemClock } from "../src/index.js";
import { newBilling, work } from "./helpers.js";

function setup(today = "2026-06-15") {
  const { billing, clock } = newBilling(today);
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const draftFor = () => billing.createDraftInvoice(matter.id, [billing.recordTime(work(matter.id)).id]);
  return { billing, clock, draftFor };
}

describe("invoice numbers", () => {
  it("drafts have no number, and numbers are given in the order invoices are finalized", () => {
    const { billing, draftFor } = setup();
    const a = draftFor();
    const b = draftFor();
    expect(a.number).toBeNull();

    expect(billing.finalizeInvoice(b.id).number).toBe("INV-2026-0001");
    expect(billing.finalizeInvoice(a.id).number).toBe("INV-2026-0002");
  });

  it("discarded drafts do not use up a number", () => {
    const { billing, draftFor } = setup();
    billing.discardDraft(draftFor().id);

    expect(billing.finalizeInvoice(draftFor().id).number).toBe("INV-2026-0001");
  });

  it("a failed finalization does not use up a number", () => {
    const { billing, draftFor } = setup();
    const first = billing.finalizeInvoice(draftFor().id);
    expect(() => billing.finalizeInvoice(first.id)).toThrow();

    expect(billing.finalizeInvoice(draftFor().id).number).toBe("INV-2026-0002");
  });

  it("a voided invoice keeps its number and the next invoice gets a new one", () => {
    const { billing, draftFor } = setup();
    const first = billing.finalizeInvoice(draftFor().id);

    expect(billing.voidInvoice(first.id).number).toBe("INV-2026-0001");
    expect(billing.finalizeInvoice(draftFor().id).number).toBe("INV-2026-0002");
  });

  it("uses the year of finalization, not of draft creation", () => {
    const { billing, clock, draftFor } = setup("2026-12-30");
    const draft = draftFor();

    clock.date = "2027-01-02";

    expect(billing.finalizeInvoice(draft.id).number).toBe("INV-2027-0001");
  });

  it("restarts at 0001 each year", () => {
    const { billing, clock, draftFor } = setup("2026-12-31");
    billing.finalizeInvoice(draftFor().id);
    expect(billing.finalizeInvoice(draftFor().id).number).toBe("INV-2026-0002");

    clock.date = "2027-01-01";

    expect(billing.finalizeInvoice(draftFor().id).number).toBe("INV-2027-0001");
  });

  it("decides the year in the firm's time zone, not UTC", () => {
    // 00:30 UTC on 1 Jan 2027 is still 7:30 pm on 31 Dec 2026 in New York.
    const clock = systemClock("America/New_York", () => new Date("2027-01-01T00:30:00Z"));
    expect(clock.today()).toBe("2026-12-31");

    const billing = new Billing(clock);
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const entry = billing.recordTime(work(matter.id, { date: "2026-12-31" }));
    const invoice = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expect(invoice.number).toBe("INV-2026-0001");
  });

  it("keeps counting past 9999 with more digits", () => {
    const sequence = new InvoiceNumberSequence();
    expect(sequence.next(2026)).toBe("INV-2026-0001");
    for (let i = 2; i <= 9999; i += 1) {
      sequence.next(2026);
    }

    expect(sequence.next(2026)).toBe("INV-2026-10000");
  });
});
