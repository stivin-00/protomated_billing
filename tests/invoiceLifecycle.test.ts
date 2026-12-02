import { describe, expect, it } from "vitest";
import { ConflictError, InvalidStateError, NotFoundError, ValidationError } from "../src/index.js";
import { expectError, ids, lineIds, newBilling, work } from "./helpers.js";

function setup() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const entry = billing.recordTime(work(matter.id));
  return { billing, matter, entry };
}

describe("Decision 7: an entry can be on only one draft or finalized invoice", () => {
  it("an entry on a draft can't go on a second draft (ConflictError)", () => {
    const { billing, matter, entry } = setup();
    billing.createDraftInvoice(matter.id, [entry.id]);

    expectError(() => billing.createDraftInvoice(matter.id, [entry.id]), ConflictError);
  });

  it("an entry on a finalized invoice can't go on a new invoice (ConflictError)", () => {
    const { billing, matter, entry } = setup();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expectError(() => billing.createDraftInvoice(matter.id, [entry.id]), ConflictError);
  });

  it("unbilledEntries leaves out entries on drafts and finalized invoices", () => {
    const { billing, matter, entry } = setup();
    const onFinalized = billing.recordTime(work(matter.id));
    const free = billing.recordTime(work(matter.id));
    billing.createDraftInvoice(matter.id, [entry.id]);
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [onFinalized.id]).id);

    expect(ids(billing.unbilledEntries(matter.id))).toEqual([free.id]);
  });

  it("discarding a draft deletes it and frees its entries", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    billing.discardDraft(draft.id);

    expectError(() => billing.getInvoice(draft.id), NotFoundError);
    expect(ids(billing.unbilledEntries(matter.id))).toEqual([entry.id]);
    expect(lineIds(billing.createDraftInvoice(matter.id, [entry.id]))).toEqual([entry.id]);
  });

  it("a finalized invoice can't be discarded (InvalidStateError) and stays finalized", () => {
    const { billing, matter, entry } = setup();
    const invoice = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expectError(() => billing.discardDraft(invoice.id), InvalidStateError);
    expect(billing.getInvoice(invoice.id).status).toBe("finalized");
  });
});

describe("Decision 8: entries on an active invoice can't be edited; unbilled ones can", () => {
  it("editing an entry on a draft throws ConflictError and changes nothing", () => {
    const { billing, matter, entry } = setup();
    billing.createDraftInvoice(matter.id, [entry.id]);

    expectError(() => billing.updateTime(entry.id, { minutes: 120 }), ConflictError);
    expect(billing.getTimeEntry(entry.id).minutes).toBe(60);
  });

  it("editing an entry on a finalized invoice throws ConflictError and changes nothing", () => {
    const { billing, matter, entry } = setup();
    billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    expectError(() => billing.updateTime(entry.id, { minutes: 120 }), ConflictError);
    expect(billing.getTimeEntry(entry.id).minutes).toBe(60);
  });

  it("an unbilled entry can be edited, and the edit is validated", () => {
    const { billing, entry } = setup();

    expect(billing.updateTime(entry.id, { minutes: 90 }).minutes).toBe(90);
    expectError(() => billing.updateTime(entry.id, { minutes: 0 }), ValidationError);
    expect(billing.getTimeEntry(entry.id).minutes).toBe(90);
  });
});

describe("Decision 9: drafts use current rates; finalized amounts never change", () => {
  it("a rate change reprices a draft but not a finalized invoice", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);
    expect(draft.subtotalCents).toBe(40000);

    matter.setRateOverride("Partner", 450);
    expect(billing.getInvoice(draft.id).subtotalCents).toBe(45000);

    billing.finalizeInvoice(draft.id);
    matter.setRateOverride("Partner", 500);

    const invoice = billing.getInvoice(draft.id);
    expect([invoice.lines.map((l) => l.rateCents), invoice.subtotalCents, invoice.totalCents]).toEqual([
      [45000],
      45000,
      45000,
    ]);
  });
});

describe("Decision 15: the caller picks the entries", () => {
  it("the invoice holds only the chosen entries", () => {
    const { billing, matter, entry } = setup();
    const chosen = billing.recordTime(work(matter.id));

    const invoice = billing.createDraftInvoice(matter.id, [chosen.id]);

    expect(lineIds(invoice)).toEqual([chosen.id]);
    expect(ids(billing.unbilledEntries(matter.id))).toEqual([entry.id]);
  });

  it("rejects an entry from another matter (ValidationError)", () => {
    const { billing, entry } = setup();
    const other = billing.addMatter({ name: "Other matter", billing: "hourly" });

    expectError(() => billing.createDraftInvoice(other.id, [entry.id]), ValidationError);
  });

  it("rejects an hourly invoice with no entries (ValidationError)", () => {
    const { billing, matter } = setup();

    expectError(() => billing.createDraftInvoice(matter.id, []), ValidationError);
  });

  it("rejects the same entry twice (ValidationError)", () => {
    const { billing, matter, entry } = setup();

    expectError(() => billing.createDraftInvoice(matter.id, [entry.id, entry.id]), ValidationError);
  });

  it("rejects an unknown entry id (NotFoundError)", () => {
    const { billing, matter } = setup();

    expectError(() => billing.createDraftInvoice(matter.id, ["no-such-entry"]), NotFoundError);
  });
});

describe("Decision 18: only finalized invoices can be voided; a void is kept and final", () => {
  it("voiding keeps the number and amounts and frees the entries", () => {
    const { billing, matter, entry } = setup();
    const finalized = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);

    const voided = billing.voidInvoice(finalized.id);

    expect([voided.status, voided.number, voided.totalCents]).toEqual(["void", finalized.number, 40000]);
    expect(ids(billing.unbilledEntries(matter.id))).toEqual([entry.id]);
  });

  it("a draft can't be voided (InvalidStateError)", () => {
    const { billing, matter, entry } = setup();
    const draft = billing.createDraftInvoice(matter.id, [entry.id]);

    expectError(() => billing.voidInvoice(draft.id), InvalidStateError);
    expect(billing.getInvoice(draft.id).status).toBe("draft");
  });

  it("a void invoice can't be voided, finalized, discounted or discarded (InvalidStateError)", () => {
    const { billing, matter, entry } = setup();
    const invoice = billing.finalizeInvoice(billing.createDraftInvoice(matter.id, [entry.id]).id);
    billing.voidInvoice(invoice.id);

    expectError(() => billing.voidInvoice(invoice.id), InvalidStateError);
    expectError(() => billing.finalizeInvoice(invoice.id), InvalidStateError);
    expectError(() => billing.setDiscount(invoice.id, 10), InvalidStateError);
    expectError(() => billing.discardDraft(invoice.id), InvalidStateError);
    expect(billing.getInvoice(invoice.id).status).toBe("void");
  });
});
