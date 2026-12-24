import { expect, it } from "vitest"
import { parseCsvStatement, summarizeTransactions } from "./finance"

it("keeps a New Year transaction in January on calendars west of UTC", () => {
  const rows = parseCsvStatement("Date,Description,Amount\n2026-01-01,Lunch,-12")
  const summary = summarizeTransactions(rows)
  expect(summary.recentTransactions[0].formattedDate).toBe("Jan 1, 2026")
  expect(summary.monthlyCashflow[0].month).toBe("Jan 2026")
  expect(summary.monthlyExpenses[0].month).toBe("Jan 2026")
})
