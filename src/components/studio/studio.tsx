"use client";
import { useState, useMemo } from "react";
import {
  Plus,
  Columns2,
  Presentation,
  FolderOpen,
  Save,
  ArrowDownToLine,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import {
  standard,
  setStone,
  type Recipe,
  type Design,
  type Config,
  type Catalog,
  type Variant,
  type Saved,
  type Board,
} from "@/lib/studio/model";
import { calculate } from "@/lib/studio/price";
import {
  storeRecipe,
  saveStudioVariant,
  saveStudioBoard,
  quoteStudio,
} from "@/server/actions/studio";
import { Mosaic, viewOf } from "./preview";
import { Option } from "./options";
import { Importer } from "./importer";
import { Num } from "./controls";
import "./studio.css";
export type StudioProps = {
  locale: string;
  designs: Design[];
  catalog: Catalog;
  initial?: string;
  manage: boolean;
  customers: { id: string; displayName: string }[];
  variants: Variant[];
  saved: Saved[];
  previous?: Config;
  boardId?: string;
};
export function Studio(props: StudioProps) {
  const { locale, manage } = props;
  const [cat, setCatalog] = useState(props.catalog);
  const ka = locale === "ka",
    t = (en: string, k: string) => (ka ? k : en);
  const [library, setLibrary] = useState(props.designs);
  const find = (id?: string) => library.find((d) => d.id === id) ?? library[0];
  const usable = (c: Config) =>
    library.some(
      (d) =>
        d.id === c.design &&
        c.version === d.version &&
        c.items.length === d.parts.length,
    );
  const [boards, setBoards] = useState(props.saved);
  const [variants, setVariants] = useState(props.variants);
  const [board, setBoard] = useState<Board>(() => {
    const selected = boards.find((b) => b.id === props.boardId)?.board;
    if (selected && selected.options.every(usable)) return selected;
    return {
      base: 0,
      locked: false,
      options: [
        props.previous && usable(props.previous)
          ? props.previous
          : standard(find(props.initial), cat),
      ],
    };
  });
  const { options, base, locked } = board;
  const multi = options.length > 1;
  const [shared, share] = useState(1);
  const [previousSale, rememberSale] = useState<number>();
  const [name, title] = useState("");
  const [customer, setCustomer] = useState("");
  const [search, query] = useState("");
  const [category, filter] = useState("");
  const [importing, open] = useState<Design | null | false>(false);
  const [busy, pending] = useState(false);
  const [message, notify] = useState("");
  const [modal, setModal] = useState<{
    i: number;
    price: number;
    order: boolean;
  } | null>(null);
  const active = options[base];
  const baseline = useMemo(
    () => calculate(library.find((d) => d.id === active.design)!, active, cat),
    [library, active, cat],
  );
  const filtered = library.filter(
    (d) =>
      (!category || d.category === category) &&
      [d.name, d.code, d.category]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  function apply(i: number, patch: Partial<Config>) {
    const current = options[i];
    const updated = { ...current, ...patch };
    if (
      !multi &&
      baseline.valid &&
      Object.keys(patch).some(
        (k) =>
          !["title", "installed", "gap", "labels", "dimensions"].includes(k),
      )
    )
      rememberSale(baseline.order.sale);
    setBoard({
      ...board,
      options: options.map((c, j) => {
        if (j === i) return updated;
        if (
          !locked ||
          !patch.items ||
          patch.items.every((val, k) => val.id === current.items[k].id)
        )
          return c;
        const parts = find(current.design).parts;
        const items = c.items.map((a, k) => {
          const key = find(c.design).parts[k].key;
          const index = parts.findIndex((p) => p.key === key);
          const next = patch.items?.[index];
          if (
            !next ||
            next.id === current.items[index].id ||
            !cat.stones
              .find((s) => s.id === next.id)
              ?.stock.some((l) => l.cost && (!l.mm || l.mm === c.mm))
          )
            return a;
          return setStone(
            a,
            cat.stones.find((s) => s.id === next.id),
            c.mm,
            cat.rates.defaultYieldPercent,
          );
        });
        return { ...c, items };
      }),
    });
  }
  function choose(d: Design, append = false, i = base) {
    const c = standard(d, cat);
    rememberSale(undefined);
    const ref = options[i];
    const match = ref.byArea
      ? ref.target
      : ref.target * find(ref.design).coverage * ref.scale ** 2;
    if (multi || append) c.target = match;
    if (append) setBoard({ ...board, options: [...options, c] });
    else
      setBoard({ ...board, options: options.map((a, j) => (i === j ? c : a)) });
  }
  function load(b: Board) {
    if (!b.options.every(usable)) {
      notify(
        t(
          "A saved design is unavailable. Check the library.",
          "შენახული ორნამენტი არ არის ხელმისაწვდომი.",
        ),
      );
      return;
    }
    rememberSale(undefined);
    setBoard(b);
    notify("");
  }
  function remove(i: number) {
    rememberSale(undefined);
    setBoard({
      ...board,
      base: i === base ? 0 : base > i ? base - 1 : base,
      options: options.filter((_, j) => i !== j),
    });
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    pending(true);
    notify("");
    try {
      await fn();
    } catch {
      notify(
        t(
          "Could not save. Check required fields, current stock prices and permissions.",
          "შენახვა ვერ მოხერხდა. შეამოწმე ველები, მარაგის ფასები და უფლებები.",
        ),
      );
    } finally {
      pending(false);
    }
  }
  function save(present: boolean, single?: Config) {
    return run(async () => {
      const data = single
        ? { options: [single], base: 0, locked: false }
        : board;
      const record = await saveStudioBoard(
        single?.title || name.trim() || data.options[0].title,
        data,
        present,
      );
      setBoards([record, ...boards]);
      if (present) {
        window.history.replaceState(
          null,
          "",
          "/" + locale + "/calculator?board=" + record.id,
        );
        window.location.assign("/" + locale + "/presentation/" + record.id);
      } else notify(t("Saved", "შენახულია") + " · " + record.name);
    });
  }
  function saveProfile(r: Recipe) {
    return run(async () => {
      const recipe = await storeRecipe(r);
      setCatalog((old) => ({
        ...old,
        stones: old.stones.map((s) =>
          s.id === recipe.id
            ? {
                ...s,
                profiles: [
                  ...(s.profiles ?? []).filter(
                    (p) => p.kind !== recipe.kind || p.mm !== recipe.mm,
                  ),
                  recipe,
                ],
              }
            : s,
        ),
      }));
      notify(t("Workshop profile saved", "საამქროს პროფილი შენახულია"));
    });
  }
  function saveVariant(c: Config) {
    if (!manage) return save(false, c);
    return run(async () => {
      const v = await saveStudioVariant(c.title, c);
      setVariants([v, ...variants]);
      notify(t("Saved variant", "ვარიანტი შენახულია") + " · " + v.name);
    });
  }
  function quote() {
    if (!modal) return;
    return run(async () => {
      const id = await quoteStudio(
        options[modal.i],
        customer,
        locale,
        modal.price,
      );
      if (!id) {
        notify(
          t(
            "Prices changed. Reload and check the new price.",
            "ფასები შეიცვალა. განაახლე გვერდი და გადაამოწმე ფასი.",
          ),
        );
        setModal(null);
        return;
      }
      window.location.assign(
        "/" + locale + "/quotes/" + id + (modal.order ? "#accept" : ""),
      );
    });
  }
  return (
    <div className="ds">
      <header className="ds-head">
        <div>
          <small>PIETRA DURA · {t("CALCULATOR", "კალკულატორი")}</small>
          <h1>Design Studio</h1>
        </div>
        <div className="ds-tools">
          {manage && (
            <button onClick={() => open(null)}>
              <Plus size={16} /> {t("New design", "ახალი ორნამენტი")} · DXF
            </button>
          )}
          <button
            onClick={() =>
              setBoard({
                ...board,
                options: [
                  ...options,
                  {
                    ...active,
                    title: active.title + " · " + (options.length + 1),
                  },
                ],
              })
            }
          >
            <Columns2 size={16} />
            {t("Compare", "შედარება")}
          </button>
          <button
            disabled={busy}
            className="ds-main"
            onClick={() => save(true)}
          >
            <Presentation size={16} />
            {t("Client mode", "კლიენტის რეჟიმი")}
          </button>
        </div>
      </header>
      <div className="ds-live">
        <span>
          {multi
            ? t("Baseline", "საბაზო")
            : t("Business mode", "ბიზნეს რეჟიმი")}{" "}
          · {active.title}
        </span>
        {baseline.valid ? (
          <>
            <span>
              {baseline.quantity} ×{" "}
              {formatCurrency(
                String(baseline.tile.sale),
                baseline.currency,
                locale,
              )}{" "}
              ·{" "}
              {formatCurrency(
                String(baseline.square.sale),
                baseline.currency,
                locale,
              )}
              /m²
            </span>
            <b>
              {formatCurrency(
                String(baseline.order.sale),
                baseline.currency,
                locale,
              )}
            </b>
            {!multi && previousSale && baseline.order.sale !== previousSale ? (
              <span className="ds-change">
                {t("vs previous", "წინასთან შედარებით")} ·{" "}
                {baseline.order.sale > previousSale ? "+" : ""}
                {formatCurrency(
                  String(baseline.order.sale - previousSale),
                  baseline.currency,
                  locale,
                )}{" "}
                ({((baseline.order.sale / previousSale - 1) * 100).toFixed(1)}%)
              </span>
            ) : null}
          </>
        ) : (
          <span>
            {t("Check pricing inputs", "გადაამოწმე ფასის მონაცემები")}
          </span>
        )}
      </div>
      {message && (
        <button className="ds-alert" role="status" onClick={() => notify("")}>
          {message} ×
        </button>
      )}
      {props.previous && (
        <small>
          {t(
            "Recalculated with live rates. The original quote is unchanged.",
            "გადათვლილია მიმდინარე ფასებით. ძველი შეთავაზება უცვლელია.",
          )}
        </small>
      )}
      <div className="ds-body" data-multi={multi}>
        <aside className="ds-panel ds-library">
          <h3>
            <FolderOpen size={16} />
            {t("Designs", "ორნამენტები")} · {library.length}
          </h3>
          <input
            type="search"
            value={search}
            placeholder={t("Search name or code", "სახელი ან კოდი")}
            onChange={(e) => query(e.target.value)}
          />
          <select
            aria-label={t("Category", "კატეგორია")}
            value={category}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">{t("All categories", "ყველა კატეგორია")}</option>
            {[...new Set(library.map((d) => d.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <div className="ds-list">
            {filtered.map((d) => (
              <div
                key={d.id}
                className="ds-card"
                data-active={d.id === active.design}
              >
                <button onClick={() => choose(d)}>
                  <Mosaic
                    mini
                    view={viewOf(d, standard(d, cat), cat)}
                    ka={ka}
                  />
                  <span>
                    <b>{d.name}</b>
                    <small>
                      {d.code} {d.legacy ? "· " + t("Review", "შემოწმება") : ""}
                    </small>
                  </span>
                </button>
                <button
                  onClick={() => choose(d, true)}
                  title={t("Add to compare", "შედარებაში დამატება")}
                  aria-label={t("Compare", "შედარება") + " " + d.name}
                >
                  <Plus size={15} />
                </button>
              </div>
            ))}
            {!filtered.length && (
              <small>{t("No results", "ვერ მოიძებნა")}</small>
            )}
          </div>
          <hr />
          <label>
            {t("Saved variants", "შენახული ვარიანტები")}
            <select
              value=""
              onChange={(e) => {
                const v = variants.find((v) => v.id === e.target.value);
                if (v)
                  load({
                    base,
                    locked,
                    options: options.map((o, i) => (i === base ? v.config : o)),
                  });
              }}
            >
              <option value="">— {variants.length}</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {find(v.config.design).name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("My comparisons", "ჩემი შედარებები")}
            <select
              value=""
              onChange={(e) => {
                const b = boards.find((v) => v.id === e.target.value);
                if (b) {
                  load(b.board);
                  title(b.name);
                }
              }}
            >
              <option value="">— {boards.length}</option>
              {boards.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.board.options.length}
                </option>
              ))}
            </select>
          </label>
          <a href={"/" + locale + "/inventory/materials"}>
            {t("Stone catalog", "ქვის კატალოგი")} ↗
          </a>
          {manage && (
            <a href={"/" + locale + "/settings/machine"}>
              {t("Machine settings", "დანადგარი")} ↗
            </a>
          )}
        </aside>
        <div className="ds-work">
          {multi && (
            <div className="ds-panel ds-shared">
              <Num
                name={t("Shared m²", "საერთო მ²")}
                value={shared}
                set={share}
              />
              <button
                disabled={shared <= 0}
                onClick={() =>
                  setBoard({
                    ...board,
                    options: options.map((c) => ({
                      ...c,
                      target: shared,
                      byArea: true,
                      asSample: false,
                    })),
                  })
                }
              >
                {t("Apply area", "ფართობის გამოყენება")}
              </button>
              <button
                aria-pressed={locked}
                title={t(
                  "Match groups by name and thickness",
                  "ემთხვევა ჯგუფი და სისქე",
                )}
                onClick={() => setBoard({ ...board, locked: !locked })}
              >
                {t("Link stones", "ქვების დაკავშირება")}
              </button>
              <input
                value={name}
                placeholder={t("Comparison name", "შედარების სახელი")}
                onChange={(e) => title(e.target.value)}
              />
              <button disabled={busy} onClick={() => save(false)}>
                <Save size={14} />
                {t("Save", "შენახვა")}
              </button>
              <button disabled={busy} onClick={() => save(true)}>
                <ArrowDownToLine size={14} /> PDF / CSV
              </button>
            </div>
          )}
          <div className={multi ? "ds-comparison" : ""}>
            {options.map((c, i) => (
              <Option
                onRecipe={manage ? saveProfile : undefined}
                key={i + "-" + c.design}
                d={find(c.design)}
                c={c}
                cat={cat}
                designs={library}
                ka={ka}
                multi={multi}
                isBase={i === base}
                baseline={
                  !multi
                    ? previousSale
                    : i !== base && baseline.valid
                      ? baseline.order.sale
                      : undefined
                }
                busy={busy}
                manage={manage}
                update={(p) => apply(i, p)}
                replace={(id) => choose(find(id), false, i)}
                remove={() => remove(i)}
                mark={() => setBoard({ ...board, base: i })}
                edit={() => open(find(c.design))}
                duplicate={() =>
                  setBoard({
                    ...board,
                    options: [
                      ...options,
                      { ...c, title: c.title + " · " + (options.length + 1) },
                    ],
                  })
                }
                variant={() => saveVariant(c)}
                order={(order, price) => {
                  notify("");
                  setModal({ i, order, price });
                }}
              />
            ))}
          </div>
        </div>
      </div>
      {importing !== false && (
        <Importer
          initial={importing ?? undefined}
          ka={ka}
          close={() => open(false)}
          created={(d) => {
            setLibrary([d, ...library]);
            choose(d);
            open(false);
            query("");
            filter("");
          }}
        />
      )}
      {modal && (
        <div className="ds-overlay" role="dialog" aria-modal="true">
          <div className="ds-panel ds-confirm">
            <h2>{options[modal.i].title}</h2>
            <p>
              {modal.order
                ? t(
                    "Review the draft and accept it on the next page to create the order and project.",
                    "შეკვეთისა და პროექტის შესაქმნელად შემდეგ გვერდზე გადაამოწმე და დაამტკიცე შეთავაზება.",
                  )
                : t(
                    "Save a priced quote for this entire order.",
                    "შეინახე შეთავაზება მთელი შეკვეთისთვის.",
                  )}
            </p>
            <b>
              {cat.rates.currency} {modal.price.toFixed(2)}
            </b>
            <label>
              {t("Customer (optional)", "კლიენტი (სურვილისამებრ)")}
              <select
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
              >
                <option value="">—</option>
                {props.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
              </select>
            </label>
            {message && <p role="alert">{message}</p>}
            <div className="ds-tools">
              <button onClick={() => setModal(null)}>
                {t("Cancel", "გაუქმება")}
              </button>
              <button disabled={busy} className="ds-main" onClick={quote}>
                {t("Save quote", "შეთავაზების შენახვა")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
