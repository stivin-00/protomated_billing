RATES = {"partner": 400, "associate": 250, "paralegal": 120}

class TimeEntry:
    def __init__(self, matter, role, minutes, description):
        self.matter = matter
        self.role = role
        self.minutes = minutes
        self.description = description

    def billable_hours(self):
        return round(self.minutes / 60, 1)

    def amount(self):
        return self.billable_hours() * RATES[self.role]

class Invoice:
    entries = []

    def __init__(self, discount=0):
        self.discount = discount

    def add(self, entry):
        self.entries.append(entry)

    def total(self):
        subtotal = sum(e.amount() for e in self.entries)
        return round(subtotal - self.discount / 100 * subtotal, 2)






# Bug 1: invoices share one entries list
a, b = Invoice(), Invoice()
a.add(TimeEntry("M1", "partner", 60, "Client A work"))
print("Invoice B entries:", len(b.entries))   # expected 0

# Bug 2: rounds to nearest, not up
print("2 min hours:", TimeEntry("M1", "associate", 2, "x").billable_hours())   # expected 0.1
print("7 min hours:", TimeEntry("M1", "associate", 7, "x").billable_hours())   # expected 0.2

# Bug 3: invalid input accepted
print("0 min amount:", TimeEntry("M1", "partner", 0, "").amount())              # expected an error