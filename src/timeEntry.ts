import { requireText, show, ValidationError } from "./errors.js";
import { parseRole, type Role } from "./rates.js";

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_MINUTES = 24 * 60;
const MAX_AGE_YEARS = 3;
const MINUTES_PER_TENTH = 6;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface TimeEntryInput {
  readonly matterId: string;
  readonly workerName: string;
  readonly role: string;
  readonly date: string;
  readonly minutes: number;
  readonly description: string;
}

export type TimeEntryChanges = Partial<Omit<TimeEntryInput, "matterId">>;

export function billedTenths(minutes: number): number {
  const remainder = minutes % MINUTES_PER_TENTH;
  return (minutes - remainder) / MINUTES_PER_TENTH + (remainder > 0 ? 1 : 0);
}

export class TimeEntry {
  readonly id: string;
  readonly matterId: string;
  readonly workerName: string;
  readonly role: Role;
  readonly date: string;
  readonly minutes: number;
  readonly description: string;

  constructor(id: string, input: TimeEntryInput, today: string) {
    this.id = id;
    this.matterId = input.matterId;
    this.workerName = requireText(input.workerName, "worker name");
    this.role = parseRole(input.role);
    this.date = parseWorkDate(input.date, today);
    this.minutes = parseMinutes(input.minutes);
    this.description = parseDescription(input.description);
    Object.freeze(this);
  }

  get tenths(): number { return billedTenths(this.minutes); }

  withChanges(changes: TimeEntryChanges, today: string): TimeEntry {
    return new TimeEntry(this.id, { ...this, ...changes, matterId: this.matterId }, today);
  }
}

function parseWorkDate(value: unknown, today: string): string {
  if (!isRealDate(value)) throw new ValidationError(`date must be a real YYYY-MM-DD date, got ${show(value)}`);
  if (value > today) throw new ValidationError(`date ${value} is in the future (today is ${today})`);
  const earliest = yearsBefore(today, MAX_AGE_YEARS);
  if (value < earliest) {
    throw new ValidationError(`date ${value} is more than ${MAX_AGE_YEARS} years ago (earliest ${earliest})`);
  }
  return value;
}

const yearsBefore = (date: string, years: number) => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

function isRealDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function parseMinutes(value: unknown): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_MINUTES) return value;
  throw new ValidationError(`minutes must be a whole number from 1 to ${MAX_MINUTES}, got ${show(value)}`);
}

function parseDescription(value: unknown): string {
  const description = requireText(value, "description");
  const length = [...description].length;
  if (length <= MAX_DESCRIPTION_LENGTH) return description;
  throw new ValidationError(`description must be at most ${MAX_DESCRIPTION_LENGTH} characters, got ${length}`);
}
