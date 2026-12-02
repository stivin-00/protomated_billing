import { describe, expect, it } from "vitest";
import { divideRoundHalfUp } from "../src/index.js";
import { newBilling, work } from "./helpers.js";

describe("money rounding", () => {
  it.each([
    [0, 10, 0],
    [4, 10, 0],
    [5, 10, 1],
    [14, 10, 1],
    [15, 10, 2],
    [49_995, 10_000, 5],
  ])("divideRoundHalfUp(%i, %i) is %i", (numerator, denominator, expected) => {
    expect(divideRoundHalfUp(numerator, denominator)).toBe(expected);
  });

  it("rounds each line to the cent before adding them up", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    matter.setRateOverride("Partner", 333.33);
    const ids = [1, 2, 3].map(() => billing.recordTime(work(matter.id, { minutes: 6 })).id);

    const invoice = billing.createDraftInvoice(matter.id, ids);

    expect(invoice.lines.map((line) => line.amountCents)).toEqual([33_33, 33_33, 33_33]);
    expect(invoice.subtotalCents).toBe(99_99);
  });

  it("rounds half a cent on a line up", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    matter.setRateOverride("Partner", 333.35);
    const entry = billing.recordTime(work(matter.id, { minutes: 6 }));

    const invoice = billing.createDraftInvoice(matter.id, [entry.id]);

    expect(invoice.lines.map((line) => line.amountCents)).toEqual([33_34]);
  });

  it("rounds the discount half up, then subtracts it ($33.30 less 15% is $28.30)", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    matter.setRateOverride("Partner", 333);
    const entry = billing.recordTime(work(matter.id, { minutes: 6 }));

    const invoice = billing.createDraftInvoice(matter.id, [entry.id], 15);

    expect(invoice.subtotalCents).toBe(33_30);
    expect(invoice.discountCents).toBe(5_00);
    expect(invoice.totalCents).toBe(28_30);
    expect(invoice.subtotalCents - invoice.discountCents).toBe(invoice.totalCents);
  });
});
