import { describe, expect, it } from "vitest";
import type { Billing, MatterInput } from "../src/index.js";
import { errorCode, newBilling, work } from "./helpers.js";

function addFlatFeeMatter(billing: Billing) {
  return billing.addMatter({ name: "Company formation", billing: "flatFee", flatFeeDollars: 5000 });
}

describe("flat-fee matters", () => {
  it("bills the flat fee as the subtotal and lists entries with hours but no amount", () => {
    const { billing } = newBilling();
    const matter = addFlatFeeMatter(billing);
    const partner = billing.recordTime(work(matter.id, { minutes: 90 }));
    const paralegal = billing.recordTime(work(matter.id, { role: "Paralegal", minutes: 30 }));

    const invoice = billing.createDraftInvoice(matter.id, [partner.id, paralegal.id]);

    expect(invoice.flatFeeCents).toBe(5000_00);
    expect(invoice.subtotalCents).toBe(5000_00);
    expect(invoice.totalCents).toBe(5000_00);
    expect(invoice.lines.map((line) => line.billedTenths)).toEqual([15, 5]);
    expect(invoice.lines.map((line) => line.rateCents)).toEqual([null, null]);
    expect(invoice.lines.map((line) => line.amountCents)).toEqual([null, null]);
  });

  it("applies the discount to the flat fee", () => {
    const { billing } = newBilling();
    const matter = addFlatFeeMatter(billing);

    const invoice = billing.createDraftInvoice(matter.id, [], 10);

    expect(invoice.discountCents).toBe(500_00);
    expect(invoice.totalCents).toBe(4500_00);
  });

  it("allows a flat-fee invoice with no time entries", () => {
    const { billing } = newBilling();
    const matter = addFlatFeeMatter(billing);

    const invoice = billing.createDraftInvoice(matter.id, []);

    expect(invoice.lines).toEqual([]);
    expect(invoice.totalCents).toBe(5000_00);
  });

  it("refuses a second invoice while the fee is on a draft or finalized invoice", () => {
    const { billing } = newBilling();
    const matter = addFlatFeeMatter(billing);
    const first = billing.createDraftInvoice(matter.id, []);

    expect(errorCode(() => billing.createDraftInvoice(matter.id, []))).toBe("FLAT_FEE_ALREADY_INVOICED");

    billing.finalizeInvoice(first.id);
    expect(errorCode(() => billing.createDraftInvoice(matter.id, []))).toBe("FLAT_FEE_ALREADY_INVOICED");
  });

  it("allows the fee to be billed again after the invoice is voided", () => {
    const { billing } = newBilling();
    const matter = addFlatFeeMatter(billing);
    const discarded = billing.createDraftInvoice(matter.id, []);
    billing.discardDraft(discarded.id);
    const first = billing.createDraftInvoice(matter.id, []);
    billing.finalizeInvoice(first.id);

    billing.voidInvoice(first.id);
    const second = billing.createDraftInvoice(matter.id, []);

    expect(second.totalCents).toBe(5000_00);
  });

  it("requires a flat fee greater than 0 with at most two decimal places", () => {
    const { billing } = newBilling();
    const withFee = (flatFeeDollars: number) => () =>
      billing.addMatter({ name: "Company formation", billing: "flatFee", flatFeeDollars });

    expect(errorCode(withFee(0))).toBe("INVALID_INPUT");
    expect(errorCode(withFee(-100))).toBe("INVALID_INPUT");
    expect(errorCode(withFee(1000.005))).toBe("INVALID_INPUT");
    expect(withFee(1499.99)().flatFeeCents).toBe(1499_99);
  });

  it("rejects a flat fee on an hourly matter", () => {
    const { billing } = newBilling();
    const input = { name: "Lease review", billing: "hourly", flatFeeDollars: 100 } as unknown as MatterInput;

    expect(errorCode(() => billing.addMatter(input))).toBe("INVALID_INPUT");
  });
});
