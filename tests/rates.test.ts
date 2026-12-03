import { describe, expect, it } from "vitest";
import { ValidationError } from "../src/index.js";
import { expectError, newBilling, work } from "./helpers.js";

function hourlyMatter() {
  const { billing } = newBilling();
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  return { billing, matter };
}

describe("standard rates", () => {
  it("an hour bills Partner 40000, Associate 25000, Paralegal 12000 cents", () => {
    const { billing, matter } = hourlyMatter();
    const entryIds = (["Partner", "Associate", "Paralegal"] as const).map(
      (role) => billing.recordTime(work(matter.id, { role })).id,
    );

    const invoice = billing.createDraftInvoice(matter.id, entryIds);

    expect(invoice.lines.map((l) => l.amountCents)).toEqual([40000, 25000, 12000]);
  });
});

describe("Decision 10: overrides are more than $0, at most 2 decimals, only for the three roles", () => {
  it("an override changes that role on that matter only", () => {
    const { billing, matter } = hourlyMatter();
    const other = billing.addMatter({ name: "Other matter", billing: "hourly" });

    matter.setRateOverride("Associate", 300);

    expect([matter.rateCentsFor("Associate"), matter.rateCentsFor("Partner"), other.rateCentsFor("Associate")]).toEqual(
      [30000, 40000, 25000],
    );
  });

  it("clearing an override brings back the standard rate", () => {
    const { matter } = hourlyMatter();
    matter.setRateOverride("Associate", 300);

    matter.clearRateOverride("Associate");

    expect(matter.rateCentsFor("Associate")).toBe(25000);
  });

  it("$187.50 is stored as 18750 cents and bills 18750 for an hour", () => {
    const { billing, matter } = hourlyMatter();
    matter.setRateOverride("Paralegal", 187.5);
    const entry = billing.recordTime(work(matter.id, { role: "Paralegal" }));

    const invoice = billing.createDraftInvoice(matter.id, [entry.id]);

    expect(matter.rateCentsFor("Paralegal")).toBe(18750);
    expect(invoice.lines.map((l) => l.amountCents)).toEqual([18750]);
  });

  it.each([
    ["0", 0],
    ["negative", -50],
    ["with 3 decimals", 133.335],
    ["NaN", Number.NaN],
  ])("rejects an override that is %s with ValidationError and keeps the old rate", (_label, bad) => {
    const { matter } = hourlyMatter();
    matter.setRateOverride("Partner", 450);

    expectError(() => matter.setRateOverride("Partner", bad), ValidationError);
    expect(matter.rateCentsFor("Partner")).toBe(45000);
  });

  it.each(["Of Counsel", "partner", "ASSOCIATE"])("rejects an override for role %j with ValidationError", (role) => {
    const { matter } = hourlyMatter();

    expectError(() => matter.setRateOverride(role, 500), ValidationError);
  });
});

describe("Decision 10: an override is at most 10× the role's standard rate", () => {
  it("accepts 10× (Partner $4,000) and rejects $4,000.01", () => {
    const { matter } = hourlyMatter();

    matter.setRateOverride("Partner", 4000);
    expect(matter.rateCentsFor("Partner")).toBe(400000);
    expectError(() => matter.setRateOverride("Partner", 4000.01), ValidationError);
    expect(matter.rateCentsFor("Partner")).toBe(400000);
  });

  it("rejects a rate passed in cents, such as rateCentsFor() fed back in", () => {
    const { matter } = hourlyMatter();

    expectError(() => matter.setRateOverride("Partner", matter.rateCentsFor("Partner")), ValidationError);
    expect(matter.rateCentsFor("Partner")).toBe(40000);
  });
});
