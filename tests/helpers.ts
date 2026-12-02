import { Billing, BillingError, type Clock, type TimeEntryInput } from "../src/index.js";

export class TestClock implements Clock {
  date: string;

  constructor(date: string) {
    this.date = date;
  }

  today(): string {
    return this.date;
  }
}

export function newBilling(today = "2026-06-15"): { billing: Billing; clock: TestClock } {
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

export function errorCode(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof BillingError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}
