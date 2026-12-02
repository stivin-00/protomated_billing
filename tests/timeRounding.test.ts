import { describe, expect, it } from "vitest";
import { billedTenths } from "../src/index.js";
import { newBilling, work } from "./helpers.js";

describe("time rounding", () => {
  it.each([
    [1, 1],
    [5, 1],
    [6, 1],
    [7, 2],
    [12, 2],
    [13, 3],
    [60, 10],
    [61, 11],
  ])("bills %i minutes as %i tenths of an hour", (minutes, tenths) => {
    expect(billedTenths(minutes)).toBe(tenths);
  });

  it("rounds each entry up separately, so three 7-minute entries bill 0.6 hours", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const ids = [1, 2, 3].map(() => billing.recordTime(work(matter.id, { minutes: 7 })).id);

    const invoice = billing.createDraftInvoice(matter.id, ids);

    expect(invoice.lines.map((line) => line.billedTenths)).toEqual([2, 2, 2]);
    expect(invoice.subtotalCents).toBe(240_00);
  });
});
