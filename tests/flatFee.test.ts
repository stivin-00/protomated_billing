import { describe, expect, it } from "vitest";
import { ConflictError, ValidationError, type MatterInput } from "../src/index.js";
import { expectError, newBilling, work } from "./helpers.js";

function flatFeeMatter() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Company formation", billing: "flatFee", flatFeeDollars: 5000 });
  return { billing, matter };
}

describe("Decision 5: the fee is set on the matter (more than $0) and billed once", () => {
  it("stores the fee in cents", () => {
    const { billing, matter } = flatFeeMatter();
    const withCents = billing.addMatter({ name: "Trademark filing", billing: "flatFee", flatFeeDollars: 1499.99 });

    expect([matter.flatFeeCents, withCents.flatFeeCents]).toEqual([500000, 149999]);
  });

  it.each([
    ["0", 0],
    ["negative", -100],
    ["with 3 decimals", 1000.005],
  ])("rejects a fee that is %s with ValidationError", (_label, flatFeeDollars) => {
    const { billing } = newBilling();

    expectError(
      () => billing.addMatter({ name: "Company formation", billing: "flatFee", flatFeeDollars }),
      ValidationError,
    );
  });

  it("a second invoice while a draft holds the fee throws ConflictError", () => {
    const { billing, matter } = flatFeeMatter();
    billing.createDraftInvoice(matter.id, []);

    expectError(() => billing.createDraftInvoice(matter.id, []), ConflictError);
  });

  it("a second invoice while a finalized invoice holds the fee throws ConflictError", () => {
    const { billing, matter } = flatFeeMatter();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, []).id);

    expectError(() => billing.createDraftInvoice(matter.id, []), ConflictError);
  });

  it("the fee can be billed again after its invoice is voided", () => {
    const { billing, matter } = flatFeeMatter();
    const first = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, []).id);
    billing.voidInvoice(first.id);

    expect(billing.createDraftInvoice(matter.id, []).totalCents).toBe(500000);
  });

  it("the fee can be billed again after its draft is discarded", () => {
    const { billing, matter } = flatFeeMatter();
    billing.discardDraft(billing.createDraftInvoice(matter.id, []).id);

    expect(billing.createDraftInvoice(matter.id, []).totalCents).toBe(500000);
  });
});

describe("Decision 6: subtotal is the fee, the discount applies to it, entries show hours only", () => {
  function withTwoEntries() {
    const { billing, matter } = flatFeeMatter();
    const partner = billing.recordTime(work(matter.id, { minutes: 90 }));
    const paralegal = billing.recordTime(work(matter.id, { role: "Paralegal", minutes: 30 }));
    return { billing, matter, entryIds: [partner.id, paralegal.id] };
  }

  it("subtotal and total are the fee (500000), not the hours (66000)", () => {
    const { billing, matter, entryIds } = withTwoEntries();

    const invoice = billing.createDraftInvoice(matter.id, entryIds);

    expect([invoice.flatFeeCents, invoice.subtotalCents, invoice.totalCents]).toEqual([500000, 500000, 500000]);
  });

  it("entries show billed tenths but no rate or amount", () => {
    const { billing, matter, entryIds } = withTwoEntries();

    const invoice = billing.createDraftInvoice(matter.id, entryIds);

    expect(invoice.lines.map((l) => [l.billedTenths, l.rateCents, l.amountCents])).toEqual([
      [15, null, null],
      [5, null, null],
    ]);
  });

  it("a 10% discount takes 50000 off the fee", () => {
    const { billing, matter, entryIds } = withTwoEntries();

    const invoice = billing.createDraftInvoice(matter.id, entryIds, 10);

    expect([invoice.discountCents, invoice.totalCents]).toEqual([50000, 450000]);
  });

  it("an invoice with no entries still bills the fee", () => {
    const { billing, matter } = flatFeeMatter();

    const invoice = billing.createDraftInvoice(matter.id, []);

    expect(invoice.lines).toEqual([]);
    expect(invoice.totalCents).toBe(500000);
  });
});

describe("Decision 5: the billing type is checked and a matter can't change after creation", () => {
  it.each([
    ["a misspelled billing type", { name: "Formation", billing: "flat-fee", flatFeeDollars: 5000 }],
    ["an hourly matter with a fee", { name: "Formation", billing: "hourly", flatFeeDollars: 5000 }],
  ])("rejects %s with ValidationError", (_label, input) => {
    const { billing } = newBilling();

    expectError(() => billing.addMatter(input as unknown as MatterInput), ValidationError);
  });

  it("the billing type and fee can't be overwritten, so the fee can't be billed twice", () => {
    const { billing, matter } = flatFeeMatter();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, []).id);

    expect(() => Object.assign(matter, { billing: "hourly" })).toThrow(TypeError);
    expect(() => Object.assign(matter, { flatFeeCents: 1 })).toThrow(TypeError);
    expect([matter.billing, matter.flatFeeCents]).toEqual(["flatFee", 500000]);
    expectError(() => billing.createDraftInvoice(matter.id, []), ConflictError);
  });
});
