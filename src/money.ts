import { invalidInput } from "./errors.js";

export function toHundredths(value: number, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw invalidInput(`${what} must be a number`);
  }
  const hundredths = Math.round(value * 100);
  if (Math.abs(value * 100 - hundredths) > 1e-6) {
    throw invalidInput(`${what} must have at most two decimal places`);
  }
  if (!Number.isSafeInteger(hundredths)) {
    throw invalidInput(`${what} is too large`);
  }
  return hundredths;
}

export function divideRoundHalfUp(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || numerator < 0 || denominator <= 0) {
    throw new RangeError(`cannot divide ${numerator} by ${denominator} exactly`);
  }
  const remainder = numerator % denominator;
  const quotient = (numerator - remainder) / denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}
