import { describe, expect, it } from "vitest";
import { errorCode, newBilling, work } from "./helpers.js";

describe("hourly rates", () => {
  it("uses the standard rate for each role", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
    const ids = (["Partner", "Associate", "Paralegal"] as const).map(
      (role) => billing.recordTime(work(matter.id, { role })).id,
    );

    const invoice = billing.createDraftInvoice(matter.id, ids);

    expect(invoice.lines.map((line) => line.amountCents)).toEqual([400_00, 250_00, 120_00]);
  });

  it("a matter override replaces the rate for that role only", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });

    matter.setRateOverride("Associate", 300);

    expect(matter.rateCentsFor("Associate")).toBe(300_00);
    expect(matter.rateCentsFor("Partner")).toBe(400_00);
    expect(matter.rateCentsFor("Paralegal")).toBe(120_00);

    matter.clearRateOverride("Associate");
    expect(matter.rateCentsFor("Associate")).toBe(250_00);
  });

  it("accepts an override in dollars and cents, such as $187.50", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });

    matter.setRateOverride("Paralegal", 187.5);

    expect(matter.rateCentsFor("Paralegal")).toBe(187_50);
  });

  it("rejects overrides that are zero, negative or finer than a cent", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });

    for (const bad of [0, -50, 133.335, Number.NaN]) {
      expect(errorCode(() => matter.setRateOverride("Partner", bad))).toBe("INVALID_INPUT");
    }
    expect(matter.rateCentsFor("Partner")).toBe(400_00);
  });

  it("rejects an override for a role that is not Partner, Associate or Paralegal", () => {
    const { billing } = newBilling();
    const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });

    expect(errorCode(() => matter.setRateOverride("Of Counsel", 500))).toBe("INVALID_INPUT");
    expect(errorCode(() => matter.setRateOverride("partner", 500))).toBe("INVALID_INPUT");
  });
});
