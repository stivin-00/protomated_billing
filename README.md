# Harbor & Finch Time & Billing Module

## How to run

Needs Node 20.19+ (`.nvmrc`: 20). Checked on Node 24.9.0.

```bash
npm install
npm test
npm run typecheck
```

## Design

- `TimeEntry` – validates one piece of work and gives its billed tenths. Immutable; an edit is revalidated.
- `RateTable` – standard rates and a matter's overrides. A new role is one line here; `Invoice` and `TimeEntry` don't change.
- `Matter` – billing type, flat fee and its own `RateTable`. Frozen, so type and fee can't change.
- `Invoice` – draft → finalized → void, and the amount maths. Private fields protect finalized invoices.
- `InvoiceNumberer` – yearly `INV-YYYY-NNNN` numbers from an injected clock. Separate so one counter can be shared or seeded.
- `Billing` – stores everything and is the entry point.
- `BillingError` subclasses – callers can tell bad input, missing items, clashes and wrong states apart.

Money is integer cents, time is integer tenths, and finalized amounts are frozen.

Billing is a coordinator, not a god object: rules for one object live in that object; Billing only handles cross-object rules.

## Spec gaps and decisions

1. Each entry rounds up to ⌈minutes ÷ 6⌉ tenths; each line rounds half-up to the cent.
2. Discount = subtotal × %, rounded half-up. Out-of-range values are rejected, not clamped.
3. An entry or flat fee can be on only one active (draft or finalized) invoice.
4. Numbers are given at finalization, per year, never reused. Voided invoices keep theirs.
5. Minutes 1–1440 and no future dates (both my additions, not in the spec).

Full list: [docs/DECISIONS.md](docs/DECISIONS.md)

## What I'd do next

Add a repository interface so the in-memory maps can be swapped for PostgreSQL, with a unique constraint on (year, number) and a transaction around number assignment to prevent duplicates under concurrency.

## Repository map

- `src/` – the module
- `tests/` – Vitest tests, one file per DECISIONS.md test file
- [`docs/DECISIONS.md`](docs/DECISIONS.md) – spec gaps, decisions and their tests
- [`docs/PART2.md`](docs/PART2.md) – review of the AI-written code
- [`docs/AI_LOG.md`](docs/AI_LOG.md) – how AI was used, step by step
- [`docs/NOTES.md`](docs/NOTES.md) – short notes
- `part2/snippet.py` – the AI-written code under review, plus bug demos
