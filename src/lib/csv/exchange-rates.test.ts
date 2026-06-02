import { describe, expect, it } from "vitest";
import {
  exchangeRateTemplateCsv,
  exchangeRatesToCsv,
  parseExchangeRatesCsv,
} from "@/lib/csv/exchange-rates";

describe("exchange rate CSV", () => {
  it("exports a BOM CSV and template with stable headers", () => {
    expect(exchangeRateTemplateCsv()).toContain(
      "currencyCode,validOn,rateToGel,source",
    );
    expect(
      exchangeRatesToCsv([
        {
          currencyCode: "USD",
          validOn: "2026-06-02",
          rateToGel: "2.7",
          source: "NBG",
        },
      ]),
    ).toContain("USD,2026-06-02,2.7,NBG");
  });

  it("parses aliases, quoted fields, and trims values", () => {
    const parsed = parseExchangeRatesCsv(
      '\uFEFFcurrency,date,rate,source\n usd ,2026-06-02,2.700000,"NBG, official"\n',
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.rows).toHaveLength(1);
      expect(parsed.rows[0]).toMatchObject({
        currencyCode: "usd",
        rateToGel: 2.7,
        rowNumber: 2,
        source: "NBG, official",
      });
      expect(parsed.rows[0].validOn.toISOString().slice(0, 10)).toBe(
        "2026-06-02",
      );
    }
  });

  it("rejects missing columns, invalid rows, and duplicates", () => {
    expect(parseExchangeRatesCsv("currencyCode,validOn\nUSD,2026-06-02").ok).toBe(
      false,
    );
    expect(
      parseExchangeRatesCsv("currencyCode,validOn,rateToGel\nUSD,nope,2.7").ok,
    ).toBe(false);
    expect(
      parseExchangeRatesCsv(
        "currencyCode,validOn,rateToGel\nUSD,2026-06-02,2.7\nusd,2026-06-02,2.8\n",
      ).ok,
    ).toBe(false);
  });
});
