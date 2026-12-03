import { show, ValidationError } from "./errors.js";
import { toHundredths } from "./money.js";

export const STANDARD_RATES_CENTS = Object.freeze({
  Partner: 40000,
  Associate: 25000,
  Paralegal: 12000,
});

export type Role = keyof typeof STANDARD_RATES_CENTS;

const MAX_OVERRIDE_MULTIPLE = 10;

const isRole = (value: unknown): value is Role =>
  typeof value === "string" && Object.hasOwn(STANDARD_RATES_CENTS, value);

export function parseRole(value: unknown): Role {
  if (isRole(value)) return value;
  const roles = Object.keys(STANDARD_RATES_CENTS).join(", ");
  throw new ValidationError(`role must be one of ${roles} (exact spelling), got ${show(value)}`);
}

export class RateTable {
  readonly #overridesCents = new Map<Role, number>();

  rateCentsFor(role: Role): number { return this.#overridesCents.get(role) ?? STANDARD_RATES_CENTS[role]; }
  clearOverride(role: string): void { this.#overridesCents.delete(parseRole(role)); }

  override(role: string, dollarsPerHour: number): void {
    const knownRole = parseRole(role);
    const cents = toHundredths(dollarsPerHour, "hourly rate");
    const maxCents = STANDARD_RATES_CENTS[knownRole] * MAX_OVERRIDE_MULTIPLE;
    if (cents <= 0 || cents > maxCents) {
      throw new ValidationError(
        `${knownRole} rate must be from $0.01 to $${maxCents / 100} (in dollars, not cents), got ${dollarsPerHour}`,
      );
    }
    this.#overridesCents.set(knownRole, cents);
  }
}
