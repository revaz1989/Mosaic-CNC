import { formatCurrency } from "@/lib/format";
import { Link } from "@/i18n/navigation";
import { payable, type publicDesign } from "@/lib/commercial";
import { getTranslations } from "next-intl/server";
import { tint } from "@/lib/stone-tint";

export function Specification({
  design,
  locale,
  currency,
}: {
  design: ReturnType<typeof publicDesign>;
  locale: string;
  currency: string;
}) {
  if (!design) return null;
  const d = design,
    ka = locale === "ka";
  const fmt = (n: number) => formatCurrency(String(n), currency, locale);
  return (
    <div className="flex flex-wrap items-center gap-4">
      {d.parts.some((p) => p.paths.length > 0) && (
        <svg
          className="size-28 shrink-0 rounded-md bg-stone-100 p-2"
          viewBox={d.box.join(" ")}
          role="img"
          aria-label={d.name}
        >
          {d.parts.map((p, i) => (
            <path
              key={i}
              d={p.paths.join(" ")}
              fillRule="evenodd"
              fill={tint(p.name, p.color, i)}
              stroke="#fff"
              strokeWidth={0.65}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      )}
      <div className="space-y-1 text-sm">
        <p className="font-semibold">
          {d.name} · {d.quantity} {ka ? "ფილა" : "tiles"} ·{" "}
          {d.actual.toFixed(4)} m²
        </p>
        <p>
          {+d.width.toFixed(2)} × {+d.height.toFixed(2)} × {d.mm} mm
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {d.parts.map((p, i) => (
            <span key={i}>
              <span
                className="mr-1 inline-block size-3 rounded-sm border align-middle"
                style={{ backgroundColor: tint(p.name, p.color, i) }}
              />
              {p.key} · {p.name}
            </span>
          ))}
        </div>
        <p>
          {fmt(d.tile)} / {ka ? "ფილა" : "tile"} · {fmt(d.square)} / m²
        </p>
      </div>
    </div>
  );
}

type Version = {
  id: string;
  quoteNumber: string;
  revision: number;
  status: string;
  currency: string;
  calculationOutput: unknown;
  quotedPrice: { toString(): string };
};
export async function RevisionTrail({
  history,
  locale,
  selected,
}: {
  history: Version[];
  locale: string;
  selected: string;
}) {
  const t = await getTranslations();
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">
        {locale === "ka" ? "შეთავაზების ვერსიები" : "Quote revisions"}
      </h3>
      <div className="flex flex-wrap gap-2">
        {history.map((q, i) => {
          const total = payable(q).total;
          const delta =
            i > 0 ? +(total - payable(history[i - 1]).total).toFixed(2) : 0;
          return (
            <Link
              key={q.id}
              href={"/quotes/" + q.id}
              aria-current={q.id === selected ? "page" : undefined}
              className="rounded-lg border px-3 py-2 text-xs hover:bg-[var(--color-accent)] aria-[current=page]:border-[var(--color-primary)]"
            >
              <b>
                V{q.revision} · {q.quoteNumber}
              </b>{" "}
              · {t("quoteStatus." + q.status)}
              <br />
              {formatCurrency(String(total), q.currency, locale)}{" "}
              {delta !== 0 && (
                <span>
                  {" "}
                  · Δ {delta > 0 ? "+" : ""}
                  {formatCurrency(String(delta), q.currency, locale)}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
