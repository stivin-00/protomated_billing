import { invalidInput } from "./errors.js";
import { toHundredths } from "./money.js";

export const ROLES = ["Partner", "Associate", "Paralegal"] as const;
export type Role = (typeof ROLES)[number];

export const STANDARD_RATES_CENTS: Readonly<Record<Role, number>> = Object.freeze({
  Partner: 400_00,
  Associate: 250_00,
  Paralegal: 120_00,
});

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function parseRole(value: unknown): Role {
  if (!isRole(value)) {
    throw invalidInput(`role must be one of ${ROLES.join(", ")}`);
  }
  return value;
}

export type MatterInput =
  | { readonly name: string; readonly billing: "hourly" }
  | { readonly name: string; readonly billing: "flatFee"; readonly flatFeeDollars: number };

export class Matter {
  readonly id: string;
  readonly name: string;
  readonly billing: "hourly" | "flatFee";
  readonly flatFeeCents: number | null;
  readonly #rateOverridesCents = new Map<Role, number>();

  constructor(id: string, input: MatterInput) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (name === "") {
      throw invalidInput("matter name is required");
    }
    this.id = id;
    this.name = name;

    if (input.billing === "hourly") {
      if ("flatFeeDollars" in input) {
        throw invalidInput("an hourly matter cannot have a flat fee");
      }
      this.billing = "hourly";
      this.flatFeeCents = null;
    } else if (input.billing === "flatFee") {
      const feeCents = toHundredths(input.flatFeeDollars, "flat fee");
      if (feeCents <= 0) {
        throw invalidInput("flat fee must be greater than 0");
      }
      this.billing = "flatFee";
      this.flatFeeCents = feeCents;
    } else {
      throw invalidInput('billing must be "hourly" or "flatFee"');
    }
  }

  rateCentsFor(role: Role): number {
    return this.#rateOverridesCents.get(role) ?? STANDARD_RATES_CENTS[role];
  }

  setRateOverride(role: string, dollarsPerHour: number): void {
    const knownRole = parseRole(role);
    const cents = toHundredths(dollarsPerHour, "hourly rate");
    if (cents <= 0) {
      throw invalidInput("hourly rate must be greater than 0");
    }
    this.#rateOverridesCents.set(knownRole, cents);
  }

  clearRateOverride(role: string): void {
    this.#rateOverridesCents.delete(parseRole(role));
  }
}
