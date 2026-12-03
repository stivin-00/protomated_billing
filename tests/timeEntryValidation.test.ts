import { describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "../src/index.js";
import { expectError, newBilling, work } from "./helpers.js";

function setup() {
  const { billing } = newBilling("2026-06-15");
  const matter = billing.addMatter({ name: "Lease review", billing: "hourly" });
  const record = (changes: Parameters<typeof work>[1]) => () => billing.recordTime(work(matter.id, changes));
  return { billing, matter, record };
}

describe("Decision 11: role must be exactly Partner, Associate or Paralegal", () => {
  it.each(["Partner", "Associate", "Paralegal"])("stores %s", (role) => {
    const { record } = setup();

    expect(record({ role })().role).toBe(role);
  });

  it.each(["Of Counsel", "partner", "PARALEGAL", ""])("rejects %j with ValidationError and stores nothing", (role) => {
    const { billing, matter, record } = setup();

    expectError(record({ role }), ValidationError);
    expect(billing.unbilledEntries(matter.id)).toEqual([]);
  });
});

describe("Decision 12: description is trimmed, then 1–200 characters", () => {
  it("stores the description trimmed", () => {
    const { record } = setup();

    expect(record({ description: "  Call with client  " })().description).toBe("Call with client");
  });

  it.each([
    ["empty", ""],
    ["only spaces", "   "],
  ])("rejects a description that is %s with ValidationError", (_label, description) => {
    const { record } = setup();

    expectError(record({ description }), ValidationError);
  });

  it("accepts 200 characters and rejects 201", () => {
    const { record } = setup();

    expect(record({ description: "a".repeat(200) })().description).toBe("a".repeat(200));
    expectError(record({ description: "a".repeat(201) }), ValidationError);
  });

  it("counts an emoji as one character: 200 accepted, 201 rejected", () => {
    const { record } = setup();

    expect(record({ description: "📄".repeat(200) })().description).toBe("📄".repeat(200));
    expectError(record({ description: "📄".repeat(201) }), ValidationError);
  });

  it("counts the length after trimming", () => {
    const { record } = setup();

    expect(record({ description: `  ${"a".repeat(200)}  ` })().description).toBe("a".repeat(200));
  });
});

describe("Decision 13: minutes are a whole number from 1 to 1440", () => {
  it("stores 1 and 1440", () => {
    const { record } = setup();

    expect([record({ minutes: 1 })().minutes, record({ minutes: 1440 })().minutes]).toEqual([1, 1440]);
  });

  it.each([
    ["0", 0],
    ["negative", -5],
    ["a fraction", 7.5],
    ["1441", 1441],
    ["NaN", Number.NaN],
    ["the text '30'", "30" as unknown as number],
  ])("rejects %s with ValidationError", (_label, minutes) => {
    const { record } = setup();

    expectError(record({ minutes }), ValidationError);
  });
});

describe("Decision 14: real date not in the future, name required, matter must exist", () => {
  it.each(["2026-02-30", "2026-13-01", "2026-6-1", "15/06/2026", ""])(
    "rejects the date %j with ValidationError",
    (date) => {
      const { record } = setup();

      expectError(record({ date }), ValidationError);
    },
  );

  it("accepts a leap day", () => {
    const { record } = setup();

    expect(record({ date: "2024-02-29" })().date).toBe("2024-02-29");
  });

  it("accepts today and rejects tomorrow", () => {
    const { record } = setup();

    expect(record({ date: "2026-06-15" })().date).toBe("2026-06-15");
    expectError(record({ date: "2026-06-16" }), ValidationError);
  });

  it.each([
    ["empty", ""],
    ["only spaces", "  "],
  ])("rejects a name that is %s with ValidationError", (_label, workerName) => {
    const { record } = setup();

    expectError(record({ workerName }), ValidationError);
  });

  it("stores the name trimmed", () => {
    const { record } = setup();

    expect(record({ workerName: "  Dana Reyes " })().workerName).toBe("Dana Reyes");
  });

  it("an unknown matter throws NotFoundError", () => {
    const { billing } = setup();

    expectError(() => billing.recordTime(work("no-such-matter")), NotFoundError);
  });
});

describe("Decision 14: a date more than 3 years old is rejected", () => {
  it("accepts exactly 3 years ago and rejects the day before", () => {
    const { record } = setup();

    expect(record({ date: "2023-06-15" })().date).toBe("2023-06-15");
    expectError(record({ date: "2023-06-14" }), ValidationError);
  });

  it("rejects a mistyped year such as 1926", () => {
    const { record } = setup();

    expectError(record({ date: "1926-06-15" }), ValidationError);
  });
});
