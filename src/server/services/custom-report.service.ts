import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import {
  ACCOUNTING_REPORT_SECTIONS,
  DEFAULT_ACCOUNTING_REPORT_SECTIONS,
  type AccountingReportSection,
  type CustomReportFormInput,
} from "@/lib/validation/accounting";

const VALID_SECTIONS = new Set<string>(ACCOUNTING_REPORT_SECTIONS);

function dateFromIso(value: string | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function isoDate(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : undefined;
}

export function parseReportSections(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value.join(",") : value;
  if (!raw) return [...DEFAULT_ACCOUNTING_REPORT_SECTIONS];
  const selected = raw
    .split(",")
    .map((section) => section.trim())
    .filter((section): section is AccountingReportSection =>
      VALID_SECTIONS.has(section),
    );
  return selected.length > 0 ? selected : [...DEFAULT_ACCOUNTING_REPORT_SECTIONS];
}

export function serializeReportSections(sections: readonly string[]) {
  return sections.filter((section) => VALID_SECTIONS.has(section)).join(",");
}

export function buildCustomReportHref(report: {
  fromDate?: Date | null;
  toDate?: Date | null;
  accountId?: string | null;
  sections: string[];
}) {
  const params = new URLSearchParams();
  const from = isoDate(report.fromDate);
  const to = isoDate(report.toDate);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (report.accountId) params.set("accountId", report.accountId);
  const sections = serializeReportSections(report.sections);
  if (sections) params.set("sections", sections);
  const query = params.toString();
  return query ? `/finance/reports?${query}` : "/finance/reports";
}

export async function listCustomReports(userId: string) {
  return prisma.customReport.findMany({
    where: {
      reportType: "ACCOUNTING_REPORTS",
      OR: [{ createdById: userId }, { isShared: true }],
    },
    orderBy: [{ isShared: "desc" }, { updatedAt: "desc" }],
    include: {
      account: { select: { code: true, name: true, nameI18n: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
    take: 50,
  });
}

export async function createCustomReport(
  input: CustomReportFormInput,
  actorId: string,
) {
  if (input.accountId) {
    const account = await prisma.accountingAccount.findUnique({
      where: { id: input.accountId },
      select: { id: true },
    });
    if (!account) throw new NotFoundError();
  }
  return prisma.customReport.create({
    data: {
      name: input.name,
      description: input.description || null,
      reportType: "ACCOUNTING_REPORTS",
      fromDate: dateFromIso(input.from),
      toDate: dateFromIso(input.to),
      accountId: input.accountId ?? null,
      sections: input.sections,
      isShared: input.isShared,
      createdById: actorId,
    },
  });
}

export async function deleteCustomReport(id: string, actorId: string) {
  const report = await prisma.customReport.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  });
  if (!report || report.createdById !== actorId) throw new NotFoundError();
  return prisma.customReport.delete({ where: { id } });
}
