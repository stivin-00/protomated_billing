import { describe, expect, it } from "vitest";
import { billedTenths } from "../src/index.js";
import { newBilling, work } from "./helpers.js";

describe("Decision 1: each entry rounds up to the next 6 minutes on its own", () => {
  it.each([
    [1, 1],
    [6, 1],
    [7, 2],
    [12, 2],
    [13, 3],
    [60, 10],
    [61, 11],
  ])("%i min → %i tenths", (minutes, tenths) => {
    expect(billedTenths(minutes)).toBe(tenths);
  });

  it("Associate 7 min = 2 tenths = 5000 cents", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const entry = billing.recordTime(work(matter.id, { role: "Associate", minutes: 7 }));

    const invoice = billing.createDraftInvoice(matter.id, [entry.id]);

    expect(invoice.lines.map((l) => [l.billedTenths, l.rateCents, l.amountCents])).toEqual([[2, 25000, 5000]]);
    expect(invoice.subtotalCents).toBe(5000);
  });

  it("three 7-minute entries bill 6 tenths (24000 cents), not 21 minutes rounded once (16000)", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const entryIds = [1, 2, 3].map(() => billing.recordTime(work(matter.id, { minutes: 7 })).id);

    const invoice = billing.createDraftInvoice(matter.id, entryIds);

    expect(invoice.lines.map((l) => l.billedTenths)).toEqual([2, 2, 2]);
    expect(invoice.subtotalCents).toBe(24000);
  });
});
