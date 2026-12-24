import { expect, it } from "vitest"
import { parseCsvStatement } from "./finance"

it.each(["\n", "\r\n"])("keeps quoted line breaks with their transaction", (lineBreak) => {
  const csv = [
    "Date,Description,Amount",
    '2026-01-02,"Cafe, ""Main""',
    'Counter",-12.34',
    "2026-01-03,Train,-4",
  ].join(lineBreak)
  const rows = parseCsvStatement(csv)
  expect(rows).toHaveLength(2)
  expect(rows[0].description).toBe('Cafe, "Main"' + lineBreak + "Counter")
  expect(rows.map((row) => row.amount)).toEqual([-12.34, -4])
})

it("reports an unclosed field instead of discarding the rest of the file", () => {
  expect(() => parseCsvStatement('Date,Description,Amount\n2026-01-02,"Cafe,-12'))
    .toThrow(/unclosed quoted field/i)
})
