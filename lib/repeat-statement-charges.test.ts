import { expect, it } from "vitest"
import { mergeTransactions, parseCsvStatement, summarizeTransactions } from "./finance"

const charges = parseCsvStatement(
  "Date,Description,Amount,Account\n2026-01-02,Coffee,-5,Card\n2026-01-02,Coffee,-5,Card"
)

it("includes both charges and keeps reimporting the file idempotent", () => {
  const first = mergeTransactions([], charges)
  expect(summarizeTransactions(first).totalExpenses).toBe(10)
  expect(mergeTransactions(first, charges)).toEqual(first)
})

it("matches previous rows one for one without losing additional charges", () => {
  expect(mergeTransactions(charges.slice(0, 1), charges)).toEqual(charges)
  expect(mergeTransactions(charges, charges.slice(0, 1))).toEqual(charges)
  const other = { ...charges[0], account: "Other" }
  expect(mergeTransactions(charges, [other])).toHaveLength(3)
})
