import type { Prisma } from "@/generated/prisma";

function yy(year: number): string {
  return String(year % 100).padStart(2, "0");
}

export function formatSlabCode(year: number, seq: number): string {
  return `SLB-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatGroupCode(year: number, seq: number): string {
  return `GRP-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatQuoteNumber(year: number, seq: number): string {
  return `Q-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatPatternCode(year: number, seq: number): string {
  return `PAT-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatJobNumber(year: number, seq: number): string {
  return `JOB-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatOrderNumber(year: number, seq: number): string {
  return `ORD-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatRevenueNumber(year: number, seq: number): string {
  return `INV-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatExpenseNumber(year: number, seq: number): string {
  return `EXP-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatDividendNumber(year: number, seq: number): string {
  return `DIV-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

export function formatJournalNumber(year: number, seq: number): string {
  return `JE-${yy(year)}-${String(seq).padStart(6, "0")}`;
}

/** Atomically increment a named counter inside a transaction. */
async function nextSequence(
  tx: Prisma.TransactionClient,
  key: string,
): Promise<number> {
  const counter = await tx.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return counter.value;
}

export async function nextSlabCode(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `slab:${year}`);
  return formatSlabCode(year, seq);
}

export async function nextGroupCode(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `group:${year}`);
  return formatGroupCode(year, seq);
}

export async function nextQuoteNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `quote:${year}`);
  return formatQuoteNumber(year, seq);
}

export async function nextPatternCode(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `pattern:${year}`);
  return formatPatternCode(year, seq);
}

export async function nextJobNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `job:${year}`);
  return formatJobNumber(year, seq);
}

export async function nextOrderNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `order:${year}`);
  return formatOrderNumber(year, seq);
}

export async function nextRevenueNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `revenue:${year}`);
  return formatRevenueNumber(year, seq);
}

export async function nextExpenseNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `expense:${year}`);
  return formatExpenseNumber(year, seq);
}

export async function nextDividendNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `dividend:${year}`);
  return formatDividendNumber(year, seq);
}

export async function nextJournalNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const seq = await nextSequence(tx, `journal:${year}`);
  return formatJournalNumber(year, seq);
}
