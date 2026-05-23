const LOCALE_TAG: Record<string, string> = {
  ka: "ka-GE",
  en: "en-US",
};

function intlLocale(locale: string): string {
  return LOCALE_TAG[locale] ?? locale;
}

export function formatCurrency(
  value: string | number,
  currency: string,
  locale: string,
): string {
  const amount = typeof value === "string" ? Number(value) : value;
  try {
    return new Intl.NumberFormat(intlLocale(locale), {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatNumber(
  value: string | number,
  locale: string,
  maximumFractionDigits = 4,
): string {
  const amount = typeof value === "string" ? Number(value) : value;
  return new Intl.NumberFormat(intlLocale(locale), {
    maximumFractionDigits,
  }).format(amount);
}

export function formatDateTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
  }).format(date);
}
