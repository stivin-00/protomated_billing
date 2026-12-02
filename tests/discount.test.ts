import { describe, expect, it } from "vitest";
import { errorCode, newBilling, work } from "./helpers.js";

function oneHourPartnerDraft() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const entry = billing.recordTime(work(matter.id));
  return { billing, matter, entry };
}

describe("discount", () => {
  it("accepts 0, 12.5 and 100 percent", () => {
    const { billing, matter, entry } = oneHourPartnerDraft();
    const draft = billing.createDraftInvoice(matter.id, [entry.id], 0);
    expect(draft.discountCents).toBe(0);

    const twelveAndAHalf = billing.setDiscount(draft.id, 12.5);
    expect(twelveAndAHalf.discountPercent).toBe(12.5);
    expect(twelveAndAHalf.discountCents).toBe(50_00);
    expect(twelveAndAHalf.totalCents).toBe(350_00);

    const full = billing.setDiscount(draft.id, 100);
    expect(full.discountCents).toBe(400_00);
    expect(full.totalCents).toBe(0);
  });

  it("treats no discount as 0%", () => {
    const { billing, matter, entry } = oneHourPartnerDraft();

    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    expect(draft.discountPercent).toBe(0);
    expect(draft.discountCents).toBe(0);
    expect(draft.totalCents).toBe(draft.subtotalCents);
  });

  it("rejects discounts below 0, above 100, or with more than two decimal places", () => {
    const { billing, matter, entry } = oneHourPartnerDraft();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    for (const bad of [-1, 100.01, 12.345, Number.NaN]) {
      expect(errorCode(() => billing.setDiscount(draft.id, bad))).toBe("INVALID_INPUT");
    }
    billing.discardDraft(draft.id);
    expect(errorCode(() => billing.createDraftInvoice(matter.id, [entry.id], 150))).toBe("INVALID_INPUT");
  });

  it("can change the discount on a draft but not after finalization", () => {
    const { billing, matter, entry } = oneHourPartnerDraft();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    expect(billing.setDiscount(draft.id, 10).discountCents).toBe(40_00);
    billing.finalizeInvoice(draft.id);

    expect(errorCode(() => billing.setDiscount(draft.id, 20))).toBe("INVALID_STATE");
    expect(billing.getInvoice(draft.id).discountCents).toBe(40_00);
  });
});
