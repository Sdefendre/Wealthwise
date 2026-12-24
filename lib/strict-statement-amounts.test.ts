import { expect, it } from "vitest"
import { parseCsvStatement } from "./finance"

const read = (amount: string) =>
  parseCsvStatement(`Date,Description,Amount\n2026-01-02,Lunch,"${amount}"`)[0].amount

it.each(["oops", "12.20oops", "Infinity", "1e999", "1,23", "1.5.2", "$", "-20-"])(
  "rejects %s instead of silently altering the balance",
  (amount) => {
    expect(() => read(amount)).toThrow(/invalid statement amount/i)
  }
)

it.each([
  ["1e-3", 0.001],
  ["($1,250.25)", -1250.25],
  ["-$4.50", -4.5],
  ["$-4.50", -4.5],
  ["12.25-", -12.25],
  [".50", 0.5],
  ["0", 0],
] as const)("parses %s without losing its sign", (amount, expected) => {
  expect(read(amount)).toBe(expected)
})
