import { expect } from "vitest";
import { Billing, type Clock, type TimeEntryInput } from "../src/index.js";

export class TestClock implements Clock {
  date: string;

  constructor(date: string) {
    this.date = date;
  }

  today(): string {
    return this.date;
  }
}

export function newBilling(today = "2026-06-15") {
  const clock = new TestClock(today);
  return { billing: new Billing(clock), clock };
}

export function work(matterId: string, changes: Partial<TimeEntryInput> = {}): TimeEntryInput {
  return {
    matterId,
    workerName: "Dana Reyes",
    role: "Partner",
    date: "2026-06-01",
    minutes: 60,
    description: "Reviewed lease",
    ...changes,
  };
}

type ErrorClass = abstract new (...args: never[]) => Error;

export function expectError(action: () => unknown, errorClass: ErrorClass): void {
  let thrown: unknown;
  try {
    action();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(errorClass);
}

export const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

export const lineIds = (invoice: { lines: readonly { entryId: string }[] }) =>
  invoice.lines.map((line) => line.entryId);
