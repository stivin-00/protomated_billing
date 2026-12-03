# Spec gaps and decisions

Each gap in spec v0.2, what I decided, and why. Each decision has a test.

| # | Gap | Decision | Why | Test file |
|---|---|---|---|---|
| 1 | Round each entry, or the total? | Each entry rounds up on its own: tenths = ⌈minutes ÷ 6⌉. | Line hours add up to the invoice hours. | timeRounding |
| 2 | Which amounts are rounded, and when? | Money is integer cents. Each line rounds half-up to the cent. Subtotal = sum of lines. | Lines always add up; no float errors. | money |
| 3 | How is the discount rounded? | Discount = subtotal × %, rounded half-up. Total = subtotal − discount. | The printed numbers always add up. | money |
| 4 | What counts as a valid discount? | 0–100, up to 2 decimals. Out of range is rejected, not clamped. Can only change on a draft. | Bad input shouldn't quietly change a bill. | discount |
| 5 | Flat fee: how much, how often? | Set on the matter (more than $0). Billed once: one active invoice per flat-fee matter. Billing type is checked; a matter can't change after creation. | Prevents double billing. | flatFee |
| 6 | What's on a flat-fee invoice? | Subtotal = the fee; discount applies to it. Entries show hours, no amounts. | Spec says the discount applies to the subtotal. | flatFee |
| 7 | What is an "active" invoice? | Draft or finalized. Checked when an entry is added. Discarding a draft frees its entries. | One entry can never be on two invoices. | invoiceLifecycle |
| 8 | What can't be changed? | Entries on an active invoice can't be edited. Unbilled entries can. | One simple rule. | invoiceLifecycle |
| 9 | Rate changes after invoicing? | Drafts use current rates. Finalized amounts are stored and never change. Finalizing can take the reviewed total and refuses if it changed. | A sent invoice must not change, or differ from what was approved. | invoiceLifecycle |
| 10 | What overrides are valid? | More than $0, at most 10× the standard rate, at most 2 decimals, only for the three roles. | A cent is the smallest unit. The cap catches a rate typed in cents. | rates |
| 11 | Unknown role or wrong case? | Must be exactly Partner, Associate or Paralegal. Rejected when recorded. | Catch mistakes early. | timeEntryValidation |
| 12 | Blank or long descriptions? | Trimmed, then 1–200 characters (an emoji counts as 1). | Spaces aren't a description. | timeEntryValidation |
| 13 | Upper limit on minutes? | 1 to 1440 (one day). | Catches typos like 6000 for 60. | timeEntryValidation |
| 14 | Date, name and matter rules? | Real YYYY-MM-DD date, not in the future, at most 3 years old. Name required. Matter must exist. | Bad data breaks billing and reports. | timeEntryValidation |
| 15 | Which entries go on an invoice? | The caller picks them: same matter, no repeats. Hourly invoices need at least one. | The spec has no billing period. | invoiceLifecycle |
| 16 | When is a number given? | At finalization. Voided invoices keep theirs. Never reused, no gaps. The counter can continue from numbers already issued. | Auditors expect gap-free numbers. | invoiceNumbers |
| 17 | Which "year"? | Year of finalization, in the firm's time zone. One firm-wide count, restarting each year. The invoice stores that date. | Matches the date on the invoice. | invoiceNumbers |
| 18 | What can be voided? | Only finalized invoices. Voided ones are kept, with their lines as shown, and can't be undone. | Keeps history; prevents double billing. | invoiceLifecycle |

**Not handled:** taxes, expenses, payments, rate history, permissions, saving data, multiple users.