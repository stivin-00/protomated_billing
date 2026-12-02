export type BillingErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "ENTRY_ON_ACTIVE_INVOICE"
  | "FLAT_FEE_ALREADY_INVOICED"
  | "INVALID_STATE";

export class BillingError extends Error {
  readonly code: BillingErrorCode;

  constructor(code: BillingErrorCode, message: string) {
    super(message);
    this.name = "BillingError";
    this.code = code;
  }
}

export function invalidInput(message: string): BillingError {
  return new BillingError("INVALID_INPUT", message);
}
