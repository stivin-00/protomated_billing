import { describe, expect, it } from "vitest";
import { errorCode, newBilling, work } from "./helpers.js";

function setup() {
  const { billing } = newBilling("2026-06-15");
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  return { billing, matter };
}

describe("time entry validation", () => {
  it("trims the description and rejects an empty or whitespace-only one", () => {
    const { billing, matter } = setup();

    expect(billing.recordTime(work(matter.id, { description: "  Call with client  " })).description).toBe(
      "Call with client",
    );
    expect(errorCode(() => billing.recordTime(work(matter.id, { description: "" })))).toBe("INVALID_INPUT");
    expect(errorCode(() => billing.recordTime(work(matter.id, { description: "   " })))).toBe("INVALID_INPUT");
  });

  it("allows 200 characters and rejects 201, counting an emoji as one character", () => {
    const { billing, matter } = setup();
    const record = (description: string) => () => billing.recordTime(work(matter.id, { description }));

    expect(errorCode(record("a".repeat(200)))).toBeUndefined();
    expect(errorCode(record("a".repeat(201)))).toBe("INVALID_INPUT");
    expect(errorCode(record("📄".repeat(200)))).toBeUndefined();
    expect(errorCode(record("📄".repeat(201)))).toBe("INVALID_INPUT");
  });

  it("accepts whole minutes from 1 to 1440", () => {
    const { billing, matter } = setup();

    expect(billing.recordTime(work(matter.id, { minutes: 1 })).minutes).toBe(1);
    expect(billing.recordTime(work(matter.id, { minutes: 1440 })).minutes).toBe(1440);
  });

  it("rejects minutes that are 0, negative, fractional, over 1440 or not a number", () => {
    const { billing, matter } = setup();

    for (const minutes of [0, -5, 7.5, 1441, Number.NaN, "30" as unknown as number]) {
      expect(errorCode(() => billing.recordTime(work(matter.id, { minutes })))).toBe("INVALID_INPUT");
    }
  });

  it("rejects impossible dates and other formats", () => {
    const { billing, matter } = setup();

    for (const date of ["2026-02-30", "2026-13-01", "2026-6-1", "15/06/2026", ""]) {
      expect(errorCode(() => billing.recordTime(work(matter.id, { date })))).toBe("INVALID_INPUT");
    }
    expect(billing.recordTime(work(matter.id, { date: "2024-02-29" })).date).toBe("2024-02-29");
  });

  it("accepts today and rejects tomorrow", () => {
    const { billing, matter } = setup();

    expect(billing.recordTime(work(matter.id, { date: "2026-06-15" })).date).toBe("2026-06-15");
    expect(errorCode(() => billing.recordTime(work(matter.id, { date: "2026-06-16" })))).toBe("INVALID_INPUT");
  });

  it("rejects unknown roles, including different capitalization", () => {
    const { billing, matter } = setup();

    for (const role of ["Of Counsel", "partner", "PARALEGAL", ""]) {
      expect(errorCode(() => billing.recordTime(work(matter.id, { role })))).toBe("INVALID_INPUT");
    }
  });

  it("requires the worker's name", () => {
    const { billing, matter } = setup();

    expect(errorCode(() => billing.recordTime(work(matter.id, { workerName: "" })))).toBe("INVALID_INPUT");
    expect(errorCode(() => billing.recordTime(work(matter.id, { workerName: "  " })))).toBe("INVALID_INPUT");
  });

  it("rejects time on a matter that does not exist", () => {
    const { billing } = setup();

    expect(errorCode(() => billing.recordTime(work("M999")))).toBe("NOT_FOUND");
  });
});
