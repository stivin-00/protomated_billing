import { requireText, show, ValidationError } from "./errors.js";
import { toHundredths } from "./money.js";
import { RateTable, type Role } from "./rates.js";

export type MatterInput =
  | { readonly name: string; readonly billing: "hourly" }
  | { readonly name: string; readonly billing: "flatFee"; readonly flatFeeDollars: number };

export class Matter {
  readonly id: string;
  readonly name: string;
  readonly billing: "hourly" | "flatFee";
  readonly flatFeeCents: number | null;
  readonly #rates = new RateTable();

  constructor(id: string, input: MatterInput) {
    this.id = id;
    this.name = requireText(input.name, "matter name");
    this.billing = parseBilling(input.billing);
    this.flatFeeCents = parseFlatFee(input);
    Object.freeze(this);
  }

  rateCentsFor(role: Role): number { return this.#rates.rateCentsFor(role); }
  setRateOverride(role: string, dollarsPerHour: number): void { this.#rates.override(role, dollarsPerHour); }
  clearRateOverride(role: string): void { this.#rates.clearOverride(role); }
}

function parseBilling(value: unknown): "hourly" | "flatFee" {
  if (value === "hourly" || value === "flatFee") return value;
  throw new ValidationError(`billing must be "hourly" or "flatFee", got ${show(value)}`);
}

function parseFlatFee(input: MatterInput): number | null {
  if (input.billing === "hourly") {
    if ("flatFeeDollars" in input) throw new ValidationError("an hourly matter cannot have a flat fee");
    return null;
  }
  const cents = toHundredths(input.flatFeeDollars, "flat fee");
  if (cents <= 0) throw new ValidationError(`flat fee must be more than $0, got ${input.flatFeeDollars}`);
  return cents;
}
