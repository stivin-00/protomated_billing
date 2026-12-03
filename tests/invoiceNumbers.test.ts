import { describe, expect, it } from "vitest";
import { Billing, InvalidStateError, InvoiceNumberer, systemClock, ValidationError } from "../src/index.js";
import { expectError, newBilling, TestClock, work } from "./helpers.js";

function setup(today = "2026-06-15") {
  const { billing, clock } = newBilling(today);
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const draft = () => billing.createDraftInvoice(matter.id, [billing.recordTime(work(matter.id)).id]);
  const finalizeNew = () => billing.finalizeInvoice(draft().id).number;
  return { billing, clock, draft, finalizeNew };
}

describe("Decision 16: numbers are given at finalization, kept when voided, never reused, no gaps", () => {
  it("a draft has no number", () => {
    const { draft } = setup();

    expect(draft().number).toBeNull();
  });

  it("numbers follow finalization order, not draft order", () => {
    const { billing, draft } = setup();
    const first = draft();
    const second = draft();

    expect(billing.finalizeInvoice(second.id).number).toBe("INV-2026-0001");
    expect(billing.finalizeInvoice(first.id).number).toBe("INV-2026-0002");
  });

  it("a discarded draft uses no number", () => {
    const { billing, draft, finalizeNew } = setup();
    billing.discardDraft(draft().id);

    expect(finalizeNew()).toBe("INV-2026-0001");
  });

  it("a failed finalization uses no number", () => {
    const { billing, finalizeNew, draft } = setup();
    const invoice = billing.finalizeInvoice(draft().id);

    expectError(() => billing.finalizeInvoice(invoice.id), InvalidStateError);
    expect(finalizeNew()).toBe("INV-2026-0002");
  });

  it("a voided invoice keeps its number and the next invoice gets a new one", () => {
    const { billing, draft, finalizeNew } = setup();
    const invoice = billing.finalizeInvoice(draft().id);

    expect(billing.voidInvoice(invoice.id).number).toBe("INV-2026-0001");
    expect(finalizeNew()).toBe("INV-2026-0002");
  });
});

describe("Decision 17: year of finalization in the firm's time zone; one firm-wide count per year", () => {
  it("Dec 31 gives INV-2026-0001, Jan 1 gives INV-2027-0001", () => {
    const { clock, finalizeNew } = setup("2026-12-31");
    expect(finalizeNew()).toBe("INV-2026-0001");

    clock.date = "2027-01-01";

    expect(finalizeNew()).toBe("INV-2027-0001");
  });

  it("restarts at 0001 each year", () => {
    const { clock, finalizeNew } = setup("2026-12-31");
    expect([finalizeNew(), finalizeNew()]).toEqual(["INV-2026-0001", "INV-2026-0002"]);

    clock.date = "2027-01-01";

    expect([finalizeNew(), finalizeNew()]).toEqual(["INV-2027-0001", "INV-2027-0002"]);
  });

  it("uses the finalization date, not the draft date", () => {
    const { billing, clock, draft } = setup("2026-12-31");
    const created = draft();

    clock.date = "2027-01-01";

    expect(billing.finalizeInvoice(created.id).number).toBe("INV-2027-0001");
  });

  it("one count for the whole firm, across matters", () => {
    const { billing } = newBilling();
    const numbers = ["Lease review", "Company formation"].map((name) => {
      const matter = billing.addMatter({ name, billing: "hourly" });
      const entry = billing.recordTime(work(matter.id));
      return billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id).number;
    });

    expect(numbers).toEqual(["INV-2026-0001", "INV-2026-0002"]);
  });

  it("decides the date in the firm's time zone, not UTC", () => {
    const newYorkAt = (instant: string) => systemClock("America/New_York", () => new Date(instant));
    expect(newYorkAt("2027-01-01T04:59:00Z").today()).toBe("2026-12-31");
    expect(newYorkAt("2027-01-01T05:00:00Z").today()).toBe("2027-01-01");

    const billing = new Billing(newYorkAt("2027-01-01T00:30:00Z"));
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const entry = billing.recordTime(work(matter.id, { date: "2026-12-31" }));

    expect(billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id).number).toBe("INV-2026-0001");
  });
});

describe("Decision 16: numbering can continue from numbers already issued", () => {
  it("continues after the highest number already issued in the current year", () => {
    const clock = new TestClock("2026-06-15");
    const numberer = new InvoiceNumberer(clock, ["INV-2025-0310", "INV-2026-0041", "INV-2026-0007"]);

    expect(numberer.next().number).toBe("INV-2026-0042");
    clock.date = "2027-01-01";
    expect(numberer.next().number).toBe("INV-2027-0001");
  });

  it("rejects something that is not an invoice number (ValidationError)", () => {
    expectError(() => new InvoiceNumberer(new TestClock("2026-06-15"), ["2026-0041"]), ValidationError);
  });

  it("two Billing objects sharing one numberer never issue the same number", () => {
    const clock = new TestClock("2026-06-15");
    const numberer = new InvoiceNumberer(clock);
    const issue = () => {
      const billing = new Billing(clock, numberer);
      const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
      const entry = billing.recordTime(work(matter.id));
      return billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id).number;
    };

    expect([issue(), issue()]).toEqual(["INV-2026-0001", "INV-2026-0002"]);
  });
});

describe("Decision 17: the invoice stores the date its number was issued", () => {
  it("issuedOn is null on a draft and the finalization date afterwards, matching the number's year", () => {
    const { billing, clock, draft } = setup("2026-12-31");
    const created = draft();
    expect(created.issuedOn).toBeNull();

    clock.date = "2027-01-01";
    const invoice = billing.finalizeInvoice(created.id);

    expect([invoice.number, invoice.issuedOn]).toEqual(["INV-2027-0001", "2027-01-01"]);
  });
});
