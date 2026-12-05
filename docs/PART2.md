# Part 2 – Review of AI-written code

## Problems (ordered by damage)

| Rank | Problem | Why it matters to the firm | Fix |
|---|---|---|---|
| 1 | `entries = []` is a class attribute, so every invoice shares one list. | Client A's work appears on Client B's invoice. Wrong bills and a confidentiality breach. | Create the list in `__init__` (`self.entries = []`). |
| 2 | `round(minutes / 60, 1)` rounds to the nearest tenth, not up. | 2 min bills 0.0h ($0) and 7 min bills 0.1h instead of 0.2h. The firm underbills and breaks its 0.1h minimum. | Bill `ceil(minutes / 6)` tenths, as an integer. |
| 3 | Money uses floats, and Python's `round` isn't half-up. | `round(2.675, 2)` gives 2.67, and `0.1 * 3 * 100` gives 30.000000000000004. Totals can be off by a cent. | Store integer cents and round half-up with integer maths (or `Decimal` with `ROUND_HALF_UP`). |
| 4 | Nothing stops an entry going on two invoices, or an invoice mixing matters. | The same work is billed twice, or one invoice covers several clients. | Track the active invoice per entry. Invoice takes one matter and rejects entries from others. |
| 5 | Rate overrides and flat-fee matters are ignored. | Clients with agreed rates or flat fees get the wrong bill. | Get the rate from the matter, and bill the flat fee for flat-fee matters. |
| 6 | No input validation. | 0 min with an empty description is accepted. −60 min bills −$400. A 150% discount gives a −$200 total. | Validate minutes (whole, > 0), description (1–200 chars) and discount (0–100). |
| 7 | Role lookup is case-sensitive and unchecked. | `"Partner"` crashes with `KeyError` at billing time instead of when time is recorded. | Check the role when the entry is created and give a clear error. |
| 8 | No finalize, void or invoice number. | Sent invoices can still change, and there's no INV-2026-0001 numbering. | Add draft → finalized → void states and a per-year numberer. |
| 9 | Missing fields: who did the work, and the date. | No record of who worked or when; the invoice can't list it. | Add worker name and date to `TimeEntry`. |

## Runnable example(s)

### Input

```python
# part2/snippet.py = the AI code unchanged, plus:
a, b = Invoice(), Invoice()
a.add(TimeEntry("M1", "partner", 60, "Client A work"))
print("Invoice B entries:", len(b.entries))
print("2 min hours:", TimeEntry("M1", "associate", 2, "x").billable_hours())
print("7 min hours:", TimeEntry("M1", "associate", 7, "x").billable_hours())
print("0 min amount:", TimeEntry("M1", "partner", 0, "").amount())
```

### Command run

```bash
python3 part2/snippet.py
```

### Actual (wrong) output

```text
Invoice B entries: 1
2 min hours: 0.0
7 min hours: 0.1
0 min amount: 0.0
```

### Expected output

```text
Invoice B entries: 0
2 min hours: 0.1
7 min hours: 0.2
0 min amount: error (0 minutes and an empty description are invalid)
```

## What went wrong when the AI wrote it

It got a loose prompt and wrote generic code. It skipped the spec's specific rules (round up, half-up cents, overrides, flat fees, invoice states). It used floats for money, made a common Python mistake with a shared class attribute, and wrote no tests, so none of this was caught.

## What I would have asked differently

- First list the spec's gaps and ask me to decide them.
- Use integer cents and integer tenths; no floats.
- Write failing tests first for 1, 6, 7 and 60 minutes, half-cent rounding, and invalid input.
- Implement every rule in the spec, including overrides, flat fees, and finalize/void.