import { expect, it } from "vitest"
import { parseCsvStatement } from "./finance"

const read = (date: string) =>
  parseCsvStatement(`Date,Description,Amount\n"${date}",Lunch,-12`)

it.each(["not-a-date", "2026-02-30", "02/29/2025"])(
  "reports %s as an invalid statement date before import",
  (date) => {
    expect(() => read(date)).toThrow(/invalid statement date/i)
  }
)

it.each(["2024-02-29", "02/29/2024", "29/02/2024", "Feb 29, 2024", "29 Feb 2024"])(
  "accepts the supported leap day format %s",
  (date) => {
    expect(read(date)[0].date).toBe("2024-02-29")
  }
)
