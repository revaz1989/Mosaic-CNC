import { notFound, redirect } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/permissions";
import { getQuote } from "@/server/services/quote.service";
import { PrintButton } from "@/components/inventory/print-button";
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

  const [t, quote] = await Promise.all([getTranslations(), getQuote(id)]);
  if (!quote) notFound();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print mb-4 flex justify-end">
        <PrintButton />
      </div>

      {/* Customer-facing document: shows the quoted price, not internal costs. */}
      <div className="rounded-lg border border-[var(--color-border)] bg-white p-8 text-black">
        <div className="flex items-start justify-between border-b border-neutral-300 pb-4">
          <div>
            <h1 className="font-brand text-2xl font-bold">{t("app.name")}</h1>
            <p className="text-sm text-neutral-600">{t("app.tagline")}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-mono text-lg font-bold">{quote.quoteNumber}</p>
            <p className="text-neutral-600">{formatDate(quote.createdAt, locale)}</p>
          </div>
        </div>

        {quote.customer ? (
          <div className="mt-4">
            <p className="text-xs uppercase tracking-wide text-neutral-500">
              {t("crm.customer")}
            </p>
            <p className="font-medium">{quote.customer.displayName}</p>
          </div>
        ) : null}

        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-left">
              <th className="py-2">{t("crm.description")}</th>
              <th className="py-2 text-right">{t("costing.price")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-neutral-200">
              <td className="py-3">
                {quote.title || t("app.tagline")}
              </td>
              <td className="py-3 text-right">
                {formatCurrency(quote.quotedPrice.toString(), quote.currency, locale)}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr className="text-lg font-bold">
              <td className="py-3 text-right">{t("crm.total")}</td>
              <td className="py-3 text-right">
                {formatCurrency(quote.quotedPrice.toString(), quote.currency, locale)}
              </td>
            </tr>
          </tfoot>
        </table>

        <p className="mt-8 text-xs text-neutral-500">{t("crm.quoteFooter")}</p>
      </div>
    </div>
  );
}
