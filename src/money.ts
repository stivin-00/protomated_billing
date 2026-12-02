import { show, ValidationError } from "./errors.js";

const AT_MOST_TWO_DECIMALS = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

export function toHundredths(value: number, label: string): number {
  const match = typeof value === "number" ? AT_MOST_TWO_DECIMALS.exec(String(value)) : null;
  if (!match) throw new ValidationError(`${label} must be a number with up to 2 decimal places, got ${show(value)}`);
  const [, sign, whole = "0", fraction = ""] = match;
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(hundredths)) throw new ValidationError(`${label} is too large`);
  return sign === "-" ? -hundredths : hundredths;
}

export function divideRoundHalfUp(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator)) throw new RangeError(`amount too large to compute exactly: ${numerator}`);
  const remainder = numerator % denominator;
  const quotient = (numerator - remainder) / denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}
