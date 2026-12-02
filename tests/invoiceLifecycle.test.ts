import { describe, expect, it } from "vitest";
import { errorCode, newBilling, work } from "./helpers.js";

function setup() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const entry = billing.recordTime(work(matter.id));
  return { billing, matter, entry };
}

describe("which invoice an entry can be on", () => {
  it("refuses to put an entry on a second draft", () => {
    const { billing, matter, entry } = setup();
    billing.createDraftInvoice(matter.id, [entry.id]);

    expect(errorCode(() => billing.createDraftInvoice(matter.id, [entry.id]))).toBe("ENTRY_ON_ACTIVE_INVOICE");
  });

  it("refuses to put an entry from a finalized invoice on a new invoice", () => {
    const { billing, matter, entry } = setup();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expect(errorCode(() => billing.createDraftInvoice(matter.id, [entry.id]))).toBe("ENTRY_ON_ACTIVE_INVOICE");
  });

  it("discarding a draft frees its entries", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    billing.discardDraft(draft.id);

    expect(errorCode(() => billing.getInvoice(draft.id))).toBe("NOT_FOUND");
    expect(billing.unbilledEntries(matter.id).map((e) => e.id)).toEqual([entry.id]);
    expect(billing.createDraftInvoice(matter.id, [entry.id]).status).toBe("draft");
  });

  it("only drafts can be discarded", () => {
    const { billing, matter, entry } = setup();
    const invoice = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expect(errorCode(() => billing.discardDraft(invoice.id))).toBe("INVALID_STATE");
  });

  it("lists unbilled entries: those not on a draft or finalized invoice", () => {
    const { billing, matter, entry } = setup();
    const second = billing.recordTime(work(matter.id));
    const third = billing.recordTime(work(matter.id));
    billing.createDraftInvoice(matter.id, [entry.id]);
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [second.id]).id);

    expect(billing.unbilledEntries(matter.id).map((e) => e.id)).toEqual([third.id]);
  });
});

describe("what can go on an invoice", () => {
  it("rejects an entry from another matter", () => {
    const { billing, entry } = setup();
    const other = billing.addMatter({ name: "Other matter", billing: "hourly" });

    expect(errorCode(() => billing.createDraftInvoice(other.id, [entry.id]))).toBe("INVALID_INPUT");
  });

  it("rejects an hourly invoice with no entries", () => {
    const { billing, matter } = setup();

    expect(errorCode(() => billing.createDraftInvoice(matter.id, []))).toBe("INVALID_INPUT");
  });

  it("rejects the same entry listed twice", () => {
    const { billing, matter, entry } = setup();

    expect(errorCode(() => billing.createDraftInvoice(matter.id, [entry.id, entry.id]))).toBe("INVALID_INPUT");
  });

  it("rejects an entry that does not exist", () => {
    const { billing, matter } = setup();

    expect(errorCode(() => billing.createDraftInvoice(matter.id, ["E999"]))).toBe("NOT_FOUND");
  });
});

describe("changing time entries", () => {
  it("refuses to edit an entry on a finalized invoice", () => {
    const { billing, matter, entry } = setup();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expect(errorCode(() => billing.updateTime(entry.id, { minutes: 120 }))).toBe("ENTRY_ON_ACTIVE_INVOICE");
    expect(billing.getTimeEntry(entry.id).minutes).toBe(60);
  });

  it("refuses to edit an entry on a draft invoice", () => {
    const { billing, matter, entry } = setup();
    billing.createDraftInvoice(matter.id, [entry.id]);

    expect(errorCode(() => billing.updateTime(entry.id, { minutes: 120 }))).toBe("ENTRY_ON_ACTIVE_INVOICE");
  });

  it("allows editing an entry that is not on an invoice, with the same validation", () => {
    const { billing, entry } = setup();

    expect(billing.updateTime(entry.id, { minutes: 90, description: " Revised " }).minutes).toBe(90);
    expect(billing.getTimeEntry(entry.id).description).toBe("Revised");
    expect(errorCode(() => billing.updateTime(entry.id, { minutes: 0 }))).toBe("INVALID_INPUT");
  });
});

describe("rates on invoices", () => {
  it("drafts use the current rates, but finalized amounts never change", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);
    expect(draft.subtotalCents).toBe(400_00);

    matter.setRateOverride("Partner", 450);
    expect(billing.getInvoice(draft.id).subtotalCents).toBe(450_00);

    billing.finalizeInvoice(draft.id);
    matter.setRateOverride("Partner", 500);

    const finalized = billing.getInvoice(draft.id);
    expect(finalized.subtotalCents).toBe(450_00);
    expect(finalized.lines.map((line) => line.rateCents)).toEqual([450_00]);
  });
});

describe("voiding", () => {
  it("voiding keeps the invoice, its number and its amounts, and frees its entries", () => {
    const { billing, matter, entry } = setup();
    const finalized = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    const voided = billing.voidInvoice(finalized.id);

    expect(voided.status).toBe("void");
    expect(voided.number).toBe(finalized.number);
    expect(voided.totalCents).toBe(finalized.totalCents);
    expect(billing.unbilledEntries(matter.id).map((e) => e.id)).toEqual([entry.id]);
    const rebilled = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);
    expect(rebilled.number).not.toBe(finalized.number);
  });

  it("only finalized invoices can be voided, and a void cannot be undone", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);
    expect(errorCode(() => billing.voidInvoice(draft.id))).toBe("INVALID_STATE");

    billing.finalizeInvoice(draft.id);
    billing.voidInvoice(draft.id);

    expect(errorCode(() => billing.voidInvoice(draft.id))).toBe("INVALID_STATE");
    expect(errorCode(() => billing.finalizeInvoice(draft.id))).toBe("INVALID_STATE");
    expect(errorCode(() => billing.setDiscount(draft.id, 10))).toBe("INVALID_STATE");
    expect(errorCode(() => billing.discardDraft(draft.id))).toBe("INVALID_STATE");
  });
});
