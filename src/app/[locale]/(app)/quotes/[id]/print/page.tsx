import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getQuote } from "@/server/services/quote.service";
import { getCompanyProfile } from "@/server/services/settings.service";
import { resolveBankAccounts } from "@/lib/company/company-profile.schema";
import { PrintButton } from "@/components/inventory/print-button";
import { Decimal } from "@/lib/decimal";
import { snapshotInfo } from "@/lib/studio/price";
import { formatCurrency, formatDate } from "@/lib/format";

export default async function QuotePrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "QUOTES_VIEW")) {
    redirect(`/${locale}/dashboard`);
  }

  const [t, quote, company] = await Promise.all([
    getTranslations(),
    getQuote(id),
    getCompanyProfile(),
  ]);
  if (!quote) notFound();

  const net = new Decimal(quote.quotedPrice.toString());
  const studio = snapshotInfo(quote.calculationInput);
  const vatRate = studio?.vat ?? (company.vatPayer ? company.vatRate : 0);
  const showVat = vatRate > 0;
  const vat = showVat
    ? net.mul(vatRate).div(100).toDecimalPlaces(2)
    : new Decimal(0);
  const total = net.add(vat);
  const fmt = (d: Decimal) =>
    formatCurrency(d.toDecimalPlaces(2).toString(), quote.currency, locale);

  const c = quote.customer;
  const contactLine = c ? [c.phone, c.email].filter(Boolean).join(" · ") : "";
  const sellerContact = [company.phone, company.email]
    .filter(Boolean)
    .join(" · ");
  const bankAccounts = resolveBankAccounts(company);
  const beneficiary = company.legalNameEn || company.legalName;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex justify-end">
        <PrintButton />
      </div>

      <div className="rounded-lg border border-[var(--color-border)] bg-white p-8 text-black print:border-0 print:p-0">
        {/* Header: seller (left) + document meta (right) */}
        <div className="flex items-start justify-between gap-6 border-b-2 border-neutral-800 pb-4">
          <div>
            <p className="font-brand text-2xl font-bold leading-none">
              {t("app.name")}
            </p>
            {company.legalName ? (
              <p className="mt-1 text-sm font-medium">{company.legalName}</p>
            ) : null}
            {company.legalNameEn ? (
              <p className="text-xs text-neutral-600">{company.legalNameEn}</p>
            ) : null}
            <div className="mt-1 space-y-0.5 text-xs leading-relaxed text-neutral-600">
              {company.address ? <p>{company.address}</p> : null}
              {company.taxId ? (
                <p>
                  {t("invoice.taxId")}: {company.taxId}
                </p>
              ) : null}
              {sellerContact ? <p>{sellerContact}</p> : null}
              {company.website ? <p>{company.website}</p> : null}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xl font-bold uppercase tracking-wide">
              {t("invoice.estimateTitle")}
            </p>
            <p className="mt-1 font-mono text-sm">
              {quote.quoteNumber} · V{quote.revision}
            </p>
            {quote.nextQuote && (
              <b>{locale === "ka" ? "წინა ვერსია" : "Superseded"}</b>
            )}
            <p className="text-sm text-neutral-600">
              {t("invoice.date")}: {formatDate(quote.createdAt, locale)}
            </p>
          </div>
        </div>

        {/* Bill to */}
        {c ? (
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {t("invoice.billTo")}
            </p>
            <p className="font-medium">{c.displayName}</p>
            <div className="space-y-0.5 text-xs leading-relaxed text-neutral-600">
              {c.contactName ? <p>{c.contactName}</p> : null}
              {c.address ? <p>{c.address}</p> : null}
              {contactLine ? <p>{contactLine}</p> : null}
            </div>
          </div>
        ) : null}

        {/* Line items */}
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-left">
              <th className="py-2 font-medium">{t("invoice.description")}</th>
              <th className="w-16 py-2 text-right font-medium">
                {t("invoice.qty")}
              </th>
              <th className="py-2 text-right font-medium">
                {t("invoice.unitPrice")}
              </th>
              <th className="py-2 text-right font-medium">
                {t("invoice.amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-neutral-200">
              <td className="py-3">
                {quote.title || t("invoice.item")}
                {studio && (
                  <div className="text-xs">
                    {studio.materials.join(" · ")}
                    <br />
                    {studio.config.mm} mm · {studio.actual.toFixed(4)} m²
                  </div>
                )}
              </td>
              <td className="py-3 text-right tabular-nums">
                {studio?.quantity ?? 1}
              </td>
              <td className="py-3 text-right tabular-nums">
                {fmt(net.div(studio?.quantity ?? 1))}
              </td>
              <td className="py-3 text-right tabular-nums">{fmt(net)}</td>
            </tr>
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <table className="w-64 text-sm">
            <tbody>
              <tr>
                <td className="py-1 text-neutral-600">
                  {t("invoice.subtotal")}
                </td>
                <td className="py-1 text-right tabular-nums">{fmt(net)}</td>
              </tr>
              {showVat ? (
                <tr>
                  <td className="py-1 text-neutral-600">
                    {t("invoice.vat")} ({vatRate}%)
                  </td>
                  <td className="py-1 text-right tabular-nums">{fmt(vat)}</td>
                </tr>
              ) : null}
              <tr className="border-t border-neutral-800 text-base font-bold">
                <td className="py-1.5">{t("invoice.total")}</td>
                <td className="py-1.5 text-right tabular-nums">{fmt(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Payment details */}
        {bankAccounts.length > 0 ? (
          <div className="mt-6 rounded-md border border-neutral-300 p-3 text-xs">
            <p className="mb-1.5 font-semibold uppercase tracking-wide text-neutral-500">
              {t("invoice.paymentDetails")}
            </p>
            {beneficiary || company.taxId ? (
              <div className="mb-2 grid grid-cols-1 gap-0.5 sm:grid-cols-2">
                {beneficiary ? (
                  <p>
                    <span className="text-neutral-500">
                      {t("invoice.beneficiary")}:
                    </span>{" "}
                    {beneficiary}
                  </p>
                ) : null}
                {company.taxId ? (
                  <p>
                    <span className="text-neutral-500">
                      {t("invoice.taxId")}:
                    </span>{" "}
                    {company.taxId}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-2">
              {bankAccounts.map((account, i) => (
                <div
                  key={i}
                  className="border-t border-neutral-200 pt-2 first:border-t-0 first:pt-0"
                >
                  {account.label ? (
                    <p className="font-medium">{account.label}</p>
                  ) : null}
                  <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
                    {account.bankName ? (
                      <p>
                        <span className="text-neutral-500">
                          {t("invoice.bank")}:
                        </span>{" "}
                        {account.bankName}
                      </p>
                    ) : null}
                    {account.iban ? (
                      <p>
                        <span className="text-neutral-500">
                          {t("invoice.account")}:
                        </span>{" "}
                        <span className="font-mono">{account.iban}</span>
                      </p>
                    ) : null}
                    {account.swift ? (
                      <p>
                        <span className="text-neutral-500">
                          {t("invoice.swift")}:
                        </span>{" "}
                        {account.swift}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Signatures */}
        <div className="mt-12 flex justify-between gap-10 text-xs text-neutral-500">
          <div className="flex-1 border-t border-neutral-400 pt-1">
            {t("invoice.sellerSignature")}
          </div>
          <div className="flex-1 border-t border-neutral-400 pt-1">
            {t("invoice.customerSignature")}
          </div>
        </div>
      </div>
    </div>
  );
}
