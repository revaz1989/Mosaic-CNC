"use client";
import { useState, useMemo } from "react";
import { ContactPicker } from "@/components/crm/contact-search";
import type { Contact } from "@/lib/contact-search";
import { Plus, Columns2, Presentation, Save, FolderOpen } from "lucide-react";
import { StudioPicker, libraryUrl } from "./home";
import { formatCurrency } from "@/lib/format";
import {
  standard,
  matchesDesign,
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
  saveDesignColors,
  saveStudioBoard,
  previewStudio,
  quoteStudio,
} from "@/server/actions/studio";
import { DesignLibrary } from "./library";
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
  importOnOpen?: boolean;
  customers: Contact[];
  initialCustomer?: string;
  variants: Variant[];
  saved: Saved[];
  previous?: {
    id: string;
    quoteNumber: string;
    revision: number;
    config: Config;
    customerId: string | null;
    total: number;
    currency: string;
    copy: boolean;
    amendment?: boolean;
  };
  boardId?: string;
  preview?: Board;
};

export function StudioUnavailable({
  locale,
  quoteId,
  currencyChanged,
}: {
  locale: string;
  quoteId?: string;
  currencyChanged?: boolean;
}) {
  const ka = locale === "ka";
  return (
    <div className="ds">
      <section className="ds-panel">
        <h2>{ka ? "ვერსია მიუწვდომელია" : "Version unavailable"}</h2>
        <p role="alert">
          {currencyChanged
            ? ka
              ? "ვალუტა შეიცვალა. ახალი გარიგებისთვის შექმენი ცალკე შეთავაზება."
              : "The currency has changed. Create a separate quote for a new deal."
            : ka
              ? "ვერ გაიხსნა არჩეული ვერსია. გადაამოწმე შეთავაზება ან შენახული ორნამენტი."
              : "This version could not be opened. Check the original quote or saved design."}
        </p>
        {quoteId && (
          <a href={"/" + locale + "/quotes/" + encodeURIComponent(quoteId)}>
            {ka ? "შეთავაზებაზე დაბრუნება" : "Back to quote"}
          </a>
        )}
        <a href={"/" + locale + "/calculator"}>
          {ka ? "ახალი შეთავაზება" : "Start a new quote"}
        </a>
      </section>
    </div>
  );
}

export function Studio(props: StudioProps) {
  const [selected, setSelected] = useState<StudioProps>();
  if (selected) return <OpenStudio {...selected} />;
  if (
    props.initial === undefined &&
    props.boardId === undefined &&
    !props.previous &&
    !props.preview
  )
    return (
      <StudioPicker
        props={props}
        open={(d, boardId, template) => {
          const v = props.variants.find((t) => t.id === template);
          setSelected({
            ...props,
            designs: props.designs.some((t) => t.id === d.id)
              ? props.designs
              : [d, ...props.designs],
            initial: boardId || v ? undefined : d.id,
            boardId,
            preview: v
              ? { base: 0, locked: false, options: [v.config] }
              : undefined,
          });
        }}
      />
    );
  return <OpenStudio {...props} />;
}
function OpenStudio(props: StudioProps) {
  const { designs, initial, previous, boardId, preview } = props;
  const saved = props.saved.find((b) => b.id === boardId);
  const draft = preview ?? saved?.board;
  const design =
    initial === undefined ? designs[0] : designs.find((d) => d.id === initial);
  const usable = (c: Config) =>
    designs.some((d) => matchesDesign(c, d, props.catalog));
  if (
    !design ||
    (boardId !== undefined && !saved) ||
    (previous && !usable(previous.config)) ||
    (draft && !draft.options.every(usable))
  ) {
    return <StudioUnavailable locale={props.locale} quoteId={previous?.id} />;
  }
  return (
    <StudioEditor
      {...props}
      start={
        draft ?? {
          base: 0,
          locked: false,
          options: [previous?.config ?? standard(design, props.catalog)],
        }
      }
      savedName={saved?.name}
    />
  );
}

function StudioEditor(
  props: StudioProps & { start: Board; savedName?: string },
) {
  const { locale, manage } = props;
  const [cat, setCatalog] = useState(props.catalog);
  const ka = locale === "ka",
    t = (en: string, k: string) => (ka ? k : en);
  const [library, setLibrary] = useState(props.designs);
  const find = (id: string) => library.find((d) => d.id === id)!;
  const previous = props.previous;
  const revisionId = previous && !previous.copy ? previous.id : undefined;
  const [boards, setBoards] = useState(props.saved);
  const [variants, setVariants] = useState(props.variants);
  const [board, setBoard] = useState(props.start);
  const [draftId, setDraftId] = useState(props.boardId);
  const { options, base, locked } = board;
  const multi = options.length > 1;
  const [shared, share] = useState(1);
  const [previousSale, rememberSale] = useState<number>();
  const [name, title] = useState(props.savedName ?? "");
  const [customer, setCustomer] = useState(
    previous?.customerId ?? props.initialCustomer ?? "",
  );
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  const [importing, open] = useState<Design | null | false>(false);
  const [busy, pending] = useState(false);
  const [message, notify] = useState("");
  const [modal, setModal] = useState<{
    i: number;
    price: number;
  } | null>(null);
  const active = options[base];
  const baseline = useMemo(
    () => calculate(library.find((d) => d.id === active.design)!, active, cat),
    [library, active, cat],
  );
  const draftName = (multi ? name.trim() : "") || options[0].title;
  const updateId = boards.find(
    (b) => b.id === draftId && b.name === draftName,
  )?.id;
  const priorTotal =
    previous?.currency === cat.rates.currency ? previous.total : undefined;
  const comparison = previous ? priorTotal : previousSale;
  const priceChanged = t(
    "Prices changed. Reload and check the new price.",
    "ფასები შეიცვალა. განაახლე გვერდი და გადაამოწმე ფასი.",
  );
  function difference(price: number) {
    if (!previous || priorTotal === undefined) return null;
    const delta = price - priorTotal;
    return (
      <span className="ds-change">
        {previous.quoteNumber} ·{" "}
        {formatCurrency(String(priorTotal), previous.currency, locale)}
        {" · Δ "}
        {delta > 0 ? "+" : ""}
        {formatCurrency(String(delta), cat.rates.currency, locale)}
        {" ("}
        {((delta / priorTotal) * 100).toFixed(1)}%)
      </span>
    );
  }
  function apply(i: number, patch: Partial<Config>) {
    const current = options[i];
    const updated = { ...current, ...patch };
    if (
      current.nesting?.length &&
      (
        [
          "mm",
          "scale",
          "target",
          "byArea",
          "asSample",
          "extra",
          "allowance",
        ] as const
      ).some((k) => updated[k] !== current[k])
    )
      updated.nesting = undefined;
    if (
      current.nesting?.length &&
      updated.items.some(
        (a, j) =>
          a.id !== current.items[j].id ||
          a.remnant !== current.items[j].remnant,
      )
    )
      updated.nesting = undefined;
    if (
      !multi &&
      !previous &&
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
        return {
          ...c,
          items,
          nesting: items.some((a, k) => a.id !== c.items[k].id)
            ? undefined
            : c.nesting,
        };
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
    if (multi || append || previous) c.target = match;
    if (append) setBoard({ ...board, options: [...options, c] });
    else
      setBoard({ ...board, options: options.map((a, j) => (i === j ? c : a)) });
  }
  function load(b: Board, saved?: Saved) {
    if (
      !b.options.every((c) => library.some((d) => matchesDesign(c, d, cat)))
    ) {
      notify(
        t(
          "A saved design is unavailable. Check the library.",
          "შენახული ორნამენტი არ არის ხელმისაწვდომი.",
        ),
      );
      return;
    }
    rememberSale(undefined);
    setDraftId(saved?.id);
    title(saved?.name ?? "");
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
  function savePrivate() {
    return run(async () => {
      const record = await saveStudioBoard(draftName, board, updateId);
      setBoards([record, ...boards.filter((b) => b.id !== record.id)]);
      setDraftId(record.id);
      notify(
        t("Private draft saved", "პირადი მონახაზი შენახულია") +
          " · " +
          record.name,
      );
    });
  }
  function preview() {
    return run(async () => {
      const totals: number[] = [];
      for (const option of options) {
        const price = calculate(find(option.design), option, cat);
        if (!price.valid) {
          notify(
            t(
              "Check pricing for each option before presenting.",
              "წარდგენამდე ყველა ვარიანტის ფასი გადაამოწმე.",
            ),
          );
          return;
        }
        totals.push(price.order.sale);
      }
      const token = await previewStudio(board, totals, revisionId);
      if (!token) {
        notify(priceChanged);
        return;
      }
      const params = new URLSearchParams({ preview: token });
      if (previous) params.set(previous.copy ? "copy" : "quote", previous.id);
      if (draftId) params.set("board", draftId);
      window.history.replaceState(
        null,
        "",
        "/" + locale + "/calculator?" + params,
      );
      window.location.assign("/" + locale + "/presentation/" + token);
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
  function saveColors(c: Config) {
    if (!manage) return;
    const d = find(c.design);
    if (
      !window.confirm(
        d.code +
          " · " +
          d.name +
          "\n" +
          t(
            "Use these stones as defaults for everyone? Existing quotes and orders will stay unchanged.",
            "შევინახოთ ეს ქვები საწყის ფერებად ყველასთვის? არსებული შეთავაზებები და შეკვეთები უცვლელი დარჩება.",
          ),
      )
    )
      return;
    return run(async () => {
      const groups = d.parts.map((p, i) => ({
        key: p.key,
        previous: p.material ?? null,
        material: c.items[i].id,
      }));
      const ok = await saveDesignColors({
        id: d.id,
        version: d.version,
        groups,
      });
      if (!ok) {
        notify(
          t(
            "Design or stone changed. Reload and try again.",
            "დიზაინი ან ქვა შეიცვალა. განაახლე გვერდი და ხელახლა სცადე.",
          ),
        );
        return;
      }
      setLibrary((list) =>
        list.map((v) =>
          v.id !== d.id
            ? v
            : {
                ...v,
                parts: v.parts.map((p, i) => ({
                  ...p,
                  material: groups[i].material,
                })),
              },
        ),
      );
      notify(
        t("Default colors saved", "საწყისი ფერები შენახულია") + " · " + d.code,
      );
    });
  }
  function saveVariant(c: Config) {
    if (!manage) return;
    return run(async () => {
      const v = await saveStudioVariant(c.title, c);
      setVariants([v, ...variants]);
      notify(
        t("Shared template saved", "საერთო შაბლონი შენახულია") + " · " + v.name,
      );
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
        revisionId,
      );
      if (!id) {
        notify(priceChanged);
        setModal(null);
        return;
      }
      window.location.assign("/" + locale + "/quotes/" + id);
    });
  }
  return (
    <div className="ds">
      <header className="ds-head">
        <div>
          <small>
            PIETRA DURA · {t("INTERNAL SALES VIEW", "გაყიდვები · შიდა ხედი")}
          </small>
          <h1>Design Studio</h1>
          <a
            className="ds-link"
            href={libraryUrl(locale, props.initialCustomer)}
            title={t(
              "Save your draft before leaving",
              "გასვლამდე შეინახე მონახაზი",
            )}
          >
            <FolderOpen size={16} />
            {t("Design library", "ნახაზების ბიბლიოთეკა")}
          </a>
          {customer && (
            <span className="text-sm font-medium">
              {t("Customer", "კლიენტი")} ·{" "}
              {props.customers.find((c) => c.id === customer)?.displayName}
            </span>
          )}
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
          <button disabled={busy} onClick={savePrivate}>
            <Save size={16} />
            {updateId
              ? t("Update private draft", "პირადი მონახაზის განახლება")
              : t("Save private draft", "პირადი მონახაზის შენახვა")}
          </button>
          <button
            disabled={busy}
            className="ds-main"
            onClick={preview}
            title={t(
              "Show prices without internal costs and export PDF or CSV",
              "ფასების ჩვენება თვითღირებულების გარეშე და PDF ან CSV ექსპორტი",
            )}
          >
            <Presentation size={16} />
            {t("Client mode", "კლიენტის რეჟიმი")}
            <span aria-hidden="true" className="ds-export">
              PDF / CSV
            </span>
          </button>
        </div>
      </header>
      {previous && (
        <div className="ds-panel ds-revision">
          <div className="ds-row">
            <h3>
              {previous.copy
                ? t("New deal from", "ახალი გარიგება")
                : t("Revising", "ახალი ვერსია")}
              <a
                href={
                  "/" + locale + "/quotes/" + encodeURIComponent(previous.id)
                }
              >
                {previous.quoteNumber} · v{previous.revision}
              </a>
              {
                props.customers.find((c) => c.id === previous.customerId)
                  ?.displayName
              }
            </h3>
            <span>
              {t("Previous total", "წინა ჯამი")} ·{" "}
              {formatCurrency(
                String(previous.total),
                previous.currency,
                locale,
              )}
            </span>
          </div>
          <p>
            {previous.copy
              ? t(
                  "This creates a separate quote using current prices.",
                  "შეიქმნება ცალკე შეთავაზება მიმდინარე ფასებით.",
                )
              : t(
                  "Current prices apply. Saving a revision keeps the original quote in the history.",
                  "გამოიყენება მიმდინარე ფასები. ძველი შეთავაზება ისტორიაში დარჩება.",
                )}
          </p>
          {priorTotal === undefined && (
            <small>
              {t(
                "Currencies differ. No price comparison is available.",
                "ვალუტა განსხვავდება. ფასის შედარება შეუძლებელია.",
              )}
            </small>
          )}
        </div>
      )}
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
            {difference(baseline.order.sale)}
            {!previous &&
            !multi &&
            previousSale &&
            baseline.order.sale !== previousSale ? (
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
      <div className="ds-body" data-multi={multi}>
        <DesignLibrary
          key={library.length}
          designs={library}
          active={active.design}
          ka={ka}
          catalog={cat}
          choose={(d) => {
            if (d.id !== active.design) choose(d);
          }}
          compare={(d) => choose(d, true)}
        >
          <hr />
          <label>
            {t("Shared templates", "საერთო შაბლონები")}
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
            {t("My private drafts", "ჩემი პირადი მონახაზები")}
            <select
              value=""
              onChange={(e) => {
                const b = boards.find((v) => v.id === e.target.value);
                if (b) {
                  load(b.board, b);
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
        </DesignLibrary>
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
                    ? comparison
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
                saveColors={() => saveColors(c)}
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
                isRevision={!!revisionId}
                quote={(price) => {
                  notify("");
                  setSearchingCustomer(false);
                  setModal({ i, price });
                }}
              />
            ))}
          </div>
        </div>
      </div>
      {importing !== false && (
        <Importer
          catalog={cat}
          initial={importing ?? undefined}
          ka={ka}
          close={() => open(false)}
          created={(d) => {
            setLibrary([d, ...library]);
            choose(d);
            open(false);
          }}
        />
      )}
      {modal && (
        <div className="ds-overlay" role="dialog" aria-modal="true">
          <div className="ds-panel ds-confirm">
            <h2>{options[modal.i].title}</h2>
            <p>
              {revisionId && previous
                ? t("Save a new revision of", "შეინახე ახალი ვერსია") +
                  " " +
                  previous.quoteNumber +
                  " · v" +
                  (previous.revision + 1)
                : t(
                    "Save a priced quote for this entire order.",
                    "შეინახე შეთავაზება მთელი შეკვეთისთვის.",
                  )}
            </p>
            <b>
              {t("Total payable", "გადასახდელი")}
              {cat.vat > 0 && t(" incl. VAT", " დღგ-ით")} ·{" "}
              {formatCurrency(String(modal.price), cat.rates.currency, locale)}
            </b>
            {!!options[modal.i].nesting?.length && (
              <p>
                {t(
                  "Nesting applied to quote",
                  "შეთავაზებაში გამოყენებულია ნესტინგი",
                )}{" "}
                ·{" "}
                {options[modal.i].nesting
                  ?.map((n) => cat.stones.find((s) => s.id === n.id)?.name)
                  .join(", ")}
              </p>
            )}
            {difference(modal.price)}
            {revisionId && previous?.amendment && (
              <p className="ds-alert">
                {t(
                  "Saving this revision pauses production until the new version is approved.",
                  "ახალი ვერსიის შენახვის შემდეგ წარმოება მის დამტკიცებამდე შეჩერდება.",
                )}
              </p>
            )}
            <ContactPicker
              customers={props.customers}
              ka={locale === "ka"}
              value={customer}
              onSelect={setCustomer}
              onSearching={setSearchingCustomer}
              locked={!!(revisionId && previous?.customerId)}
              label={
                revisionId && previous?.customerId
                  ? t("Customer", "კლიენტი")
                  : t("Customer (optional)", "კლიენტი (სურვილისამებრ)")
              }
            />
            {message && <p role="alert">{message}</p>}
            <div className="ds-tools">
              <button onClick={() => setModal(null)}>
                {t("Cancel", "გაუქმება")}
              </button>
              <button
                disabled={busy || searchingCustomer}
                className="ds-main"
                onClick={quote}
              >
                {revisionId
                  ? t("Save revision", "ახალი ვერსიის შენახვა")
                  : t("Save quote", "შეთავაზების შენახვა")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
