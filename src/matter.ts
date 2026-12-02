import { requireText, ValidationError } from "./errors.js";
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
    this.billing = input.billing;
    this.flatFeeCents = input.billing === "flatFee" ? parseFlatFee(input.flatFeeDollars) : null;
  }

  rateCentsFor(role: Role): number { return this.#rates.rateCentsFor(role); }
  setRateOverride(role: string, dollarsPerHour: number): void { this.#rates.override(role, dollarsPerHour); }
  clearRateOverride(role: string): void { this.#rates.clearOverride(role); }
}

function parseFlatFee(dollars: number): number {
  const cents = toHundredths(dollars, "flat fee");
  if (cents <= 0) throw new ValidationError(`flat fee must be more than $0, got ${dollars}`);
  return cents;
}
