import { describe, expect, it } from "vitest";
import { newBilling, work } from "./helpers.js";

function partnerMatterAt(dollarsPerHour: number) {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  matter.setRateOverride("Partner", dollarsPerHour);
  const tenthOfAnHour = () => billing.recordTime(work(matter.id, { minutes: 6 })).id;
  return { billing, matter, tenthOfAnHour };
}

describe("Decision 2: money is integer cents; each line rounds half-up to the cent", () => {
  it("a $333.33 override for 0.1 h = 3333 cents", () => {
    const { billing, matter, tenthOfAnHour } = partnerMatterAt(333.33);

    const invoice = billing.createDraftInvoice(matter.id, [tenthOfAnHour()]);

    expect(invoice.lines.map((l) => l.amountCents)).toEqual([3333]);
  });

  it("a $333.45 override for 0.1 h = 3335 cents (3334.5 rounds up, not to even or down)", () => {
    const { billing, matter, tenthOfAnHour } = partnerMatterAt(333.45);

    const invoice = billing.createDraftInvoice(matter.id, [tenthOfAnHour()]);

    expect(invoice.lines.map((l) => l.amountCents)).toEqual([3335]);
  });

  it("subtotal is the sum of rounded lines: 3 × 3333 = 9999, not 10000", () => {
    const { billing, matter, tenthOfAnHour } = partnerMatterAt(333.33);

    const invoice = billing.createDraftInvoice(matter.id, [tenthOfAnHour(), tenthOfAnHour(), tenthOfAnHour()]);

    expect(invoice.lines.map((l) => l.amountCents)).toEqual([3333, 3333, 3333]);
    expect(invoice.subtotalCents).toBe(9999);
  });
});

describe("Decision 3: discount rounds half-up; total = subtotal − discount", () => {
  it("15% of 3330 cents = 500 (499.5 rounded up) → total 2830", () => {
    const { billing, matter, tenthOfAnHour } = partnerMatterAt(333);

    const invoice = billing.createDraftInvoice(matter.id, [tenthOfAnHour()], 15);

    expect([invoice.subtotalCents, invoice.discountCents, invoice.totalCents]).toEqual([3330, 500, 2830]);
  });
});
