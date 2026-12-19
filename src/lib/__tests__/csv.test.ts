import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../csv";

describe("csv", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell('Dangote, "Ltd"')).toBe('"Dangote, ""Ltd"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(1234.5)).toBe("1234.5");
    expect(csvCell(null)).toBe("");
  });
  it("neutralises spreadsheet formulas in text, but not in numbers", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+255700000000")).toBe("'+255700000000");
    expect(csvCell(-500)).toBe("-500");
  });
  it("starts with a byte-order mark and uses Windows line endings", () => {
    expect(toCsv([["a", "b"], [1, 2]])).toBe("\uFEFFa,b\r\n1,2");
  });
});
