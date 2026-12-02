import { invalidInput } from "./errors.js";
import { parseRole, type Role } from "./matter.js";

export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_MINUTES_PER_ENTRY = 24 * 60;
const MINUTES_PER_TENTH = 6;

export interface TimeEntryInput {
  readonly matterId: string;
  readonly workerName: string;
  readonly role: string;
  readonly date: string;
  readonly minutes: number;
  readonly description: string;
}

export interface TimeEntry {
  readonly id: string;
  readonly matterId: string;
  readonly workerName: string;
  readonly role: Role;
  readonly date: string;
  readonly minutes: number;
  readonly description: string;
}

export function billedTenths(minutes: number): number {
  return Math.ceil(minutes / MINUTES_PER_TENTH);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateTimeEntry(
  input: Omit<TimeEntryInput, "matterId">,
  today: string,
): Omit<TimeEntry, "id" | "matterId"> {
  const workerName = typeof input.workerName === "string" ? input.workerName.trim() : "";
  if (workerName === "") {
    throw invalidInput("the name of the person who did the work is required");
  }

  const role = parseRole(input.role);

  if (!isIsoDate(input.date)) {
    throw invalidInput("date must be a real date written as YYYY-MM-DD");
  }
  if (input.date > today) {
    throw invalidInput("date cannot be in the future");
  }

  const { minutes } = input;
  if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES_PER_ENTRY) {
    throw invalidInput(`minutes must be a whole number from 1 to ${MAX_MINUTES_PER_ENTRY}`);
  }

  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description === "") {
    throw invalidInput("description is required");
  }
  if ([...description].length > MAX_DESCRIPTION_LENGTH) { // code points, so an emoji counts as one
    throw invalidInput(`description must be at most ${MAX_DESCRIPTION_LENGTH} characters`);
  }

  return { workerName, role, date: input.date, minutes, description };
}
