export class BillingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends BillingError {}
export class NotFoundError extends BillingError {}
export class ConflictError extends BillingError {}
export class InvalidStateError extends BillingError {}

export const show = (value: unknown): string => (typeof value === "string" ? `"${value}"` : String(value));

export function requireText(value: unknown, label: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") throw new ValidationError(`${label} is required`);
  return text;
}
