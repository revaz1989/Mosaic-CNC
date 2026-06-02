import { describe, expect, it, vi } from "vitest";
import {
  buildCustomReportHref,
  parseReportSections,
  serializeReportSections,
} from "@/server/services/custom-report.service";
import { DEFAULT_ACCOUNTING_REPORT_SECTIONS } from "@/lib/validation/accounting";

vi.mock("@/lib/db", () => ({ prisma: {} }));

describe("custom report helpers", () => {
  it("defaults to every accounting report section", () => {
    expect(parseReportSections(undefined)).toEqual([
      ...DEFAULT_ACCOUNTING_REPORT_SECTIONS,
    ]);
  });

  it("keeps only known report sections from query values", () => {
    expect(parseReportSections("trialBalance,unknown,chess")).toEqual([
      "trialBalance",
      "chess",
    ]);
    expect(parseReportSections(["generalLedger", "bad"])).toEqual([
      "generalLedger",
    ]);
  });

  it("builds report preset links with dates, account, and selected sections", () => {
    const href = buildCustomReportHref({
      fromDate: new Date("2026-01-01T00:00:00.000Z"),
      toDate: new Date("2026-01-31T00:00:00.000Z"),
      accountId: "acct_1",
      sections: ["trialBalance", "chess"],
    });
    const url = new URL(href, "http://local.test");

    expect(url.pathname).toBe("/finance/reports");
    expect(url.searchParams.get("from")).toBe("2026-01-01");
    expect(url.searchParams.get("to")).toBe("2026-01-31");
    expect(url.searchParams.get("accountId")).toBe("acct_1");
    expect(url.searchParams.get("sections")).toBe("trialBalance,chess");
  });

  it("serializes only valid report sections", () => {
    expect(serializeReportSections(["trialBalance", "x", "generalLedger"])).toBe(
      "trialBalance,generalLedger",
    );
  });
});
