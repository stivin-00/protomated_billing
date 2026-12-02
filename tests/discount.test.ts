import { describe, expect, it } from "vitest";
import { InvalidStateError, ValidationError } from "../src/index.js";
import { expectError, ids, newBilling, work } from "./helpers.js";

function oneHourPartner() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const entry = billing.recordTime(work(matter.id));
  return { billing, matter, entry };
}

describe("Decision 4: discount is 0–100 with up to 2 decimals, rejected not clamped, draft only", () => {
  it("12.5% is 1250 basis points: 5000 cents off 40000", () => {
    const { billing, matter, entry } = oneHourPartner();

    const invoice = billing.createDraftInvoice(matter.id, [entry.id], 12.5);

    expect([invoice.discountBasisPoints, invoice.discountCents, invoice.totalCents]).toEqual([1250, 5000, 35000]);
  });

  it("no discount is 0 basis points and total = subtotal", () => {
    const { billing, matter, entry } = oneHourPartner();

    const invoice = billing.createDraftInvoice(matter.id, [entry.id]);

    expect([invoice.discountBasisPoints, invoice.discountCents, invoice.totalCents]).toEqual([0, 0, 40000]);
  });

  it("100% is allowed and makes the total 0", () => {
    const { billing, matter, entry } = oneHourPartner();

    const invoice = billing.createDraftInvoice(matter.id, [entry.id], 100);

    expect([invoice.discountCents, invoice.totalCents]).toEqual([40000, 0]);
  });

  it.each([
    ["below 0", -1],
    ["above 100", 100.01],
    ["3 decimals", 12.345],
    ["NaN", Number.NaN],
  ])("rejects a discount %s with ValidationError and keeps the old one", (_label, bad) => {
    const { billing, matter, entry } = oneHourPartner();
    const draft = billing.createDraftInvoice(matter.id, [entry.id], 10);

    expectError(() => billing.setDiscount(draft.id, bad), ValidationError);
    expect(billing.getInvoice(draft.id).discountBasisPoints).toBe(1000);
  });

  it("rejects 150% when creating a draft, and creates no draft", () => {
    const { billing, matter, entry } = oneHourPartner();

    expectError(() => billing.createDraftInvoice(matter.id, [entry.id], 150), ValidationError);
    expect(ids(billing.unbilledEntries(matter.id))).toEqual([entry.id]);
  });

  it("can be changed on a draft", () => {
    const { billing, matter, entry } = oneHourPartner();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    const updated = billing.setDiscount(draft.id, 10);

    expect([updated.discountBasisPoints, updated.discountCents, updated.totalCents]).toEqual([1000, 4000, 36000]);
  });

  it("can't be changed after finalization (InvalidStateError), and the amounts stay", () => {
    const { billing, matter, entry } = oneHourPartner();
    const draft = billing.createDraftInvoice(matter.id, [entry.id], 10);
    billing.finalizeInvoice(draft.id);

    expectError(() => billing.setDiscount(draft.id, 20), InvalidStateError);
    const invoice = billing.getInvoice(draft.id);
    expect([invoice.discountBasisPoints, invoice.discountCents, invoice.totalCents]).toEqual([1000, 4000, 36000]);
  });
});
