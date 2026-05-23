"use client";

import { useActionState, useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { computeCosting } from "@/lib/costing/costing-engine";
import type { CostingRates } from "@/lib/costing/costing-input.schema";
import { parseDxfAction, saveQuoteAction, savePatternAction, type QuoteFormState, type PatternFormState } from "@/server/actions/costing";
import { DesignCanvas, type DesignMeasure } from "@/components/costing/design-canvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

interface MaterialOption {
  id: string;
  name: string;
  type: string;
  isMetal: boolean;
  costPerM2: string;
}
interface PatternOption {
  id: string;
  code: string;
  name: string;
  figureAreaM2: number;
  cutLengthMm: number;
  pieceCount: number;
  defaultYieldPercent: number;
}
interface MaterialRow {
  key: string;
  materialId: string;
  name: string;
  costPerM2: string;
  sharePercent: string;
  isMetal: boolean;
}

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

let rowSeq = 0;
function newRow(): MaterialRow {
  return { key: `r${rowSeq++}`, materialId: "", name: "", costPerM2: "0", sharePercent: "100", isMetal: false };
}

export function CalculatorClient({
  locale,
  rates,
  materialOptions,
  patternOptions,
  customers,
  canSavePattern,
}: {
  locale: string;
  rates: CostingRates;
  materialOptions: MaterialOption[];
  patternOptions: PatternOption[];
  customers: { id: string; displayName: string }[];
  canSavePattern: boolean;
}) {
  const t = useTranslations();

  const [area, setArea] = useState("0");
  const [cutLen, setCutLen] = useState("0");
  const [pieces, setPieces] = useState("0");
  const [yieldPct, setYieldPct] = useState(String(rates.defaultYieldPercent));
  const [cutSpeed, setCutSpeed] = useState("");
  const [materials, setMaterials] = useState<MaterialRow[]>([newRow()]);
  const [title, setTitle] = useState("");
  const [dxfSvg, setDxfSvg] = useState<string | null>(null);
  const [dxfStatus, setDxfStatus] = useState("");

  const [quoteState, saveQuote, savingQuote] = useActionState<QuoteFormState, FormData>(saveQuoteAction, {});
  const [patternState, savePattern, savingPattern] = useActionState<PatternFormState, FormData>(savePatternAction, {});

  const onMeasure = useCallback((m: DesignMeasure) => {
    setArea(m.figureAreaM2.toFixed(4));
    setCutLen(m.cutLengthMm.toFixed(1));
    setPieces(String(m.pieceCount));
    setDxfSvg(null);
  }, []);

  const result = useMemo(() => {
    return computeCosting({
      design: {
        figureAreaM2: Number(area) || 0,
        cutLengthMm: Number(cutLen) || 0,
        pieceCount: Number(pieces) || 0,
        yieldPercent: Number(yieldPct) || 100,
        cutSpeed: cutSpeed ? Number(cutSpeed) : undefined,
      },
      materials: materials.map((m) => ({
        materialId: m.materialId || null,
        name: m.name,
        costPerM2: Number(m.costPerM2) || 0,
        sharePercent: Number(m.sharePercent) || 0,
        isMetal: m.isMetal,
      })),
      rates,
    });
  }, [area, cutLen, pieces, yieldPct, cutSpeed, materials, rates]);

  const payload = useMemo(
    () =>
      JSON.stringify({
        design: {
          figureAreaM2: Number(area) || 0,
          cutLengthMm: Number(cutLen) || 0,
          pieceCount: Number(pieces) || 0,
          yieldPercent: Number(yieldPct) || 100,
          ...(cutSpeed ? { cutSpeed: Number(cutSpeed) } : {}),
        },
        materials: materials.map((m) => ({
          materialId: m.materialId || null,
          name: m.name,
          costPerM2: Number(m.costPerM2) || 0,
          sharePercent: Number(m.sharePercent) || 0,
          isMetal: m.isMetal,
        })),
      }),
    [area, cutLen, pieces, yieldPct, cutSpeed, materials],
  );

  const patternPayload = useMemo(
    () =>
      JSON.stringify({
        figureAreaM2: Number(area) || 0,
        cutLengthMm: Number(cutLen) || 0,
        pieceCount: Number(pieces) || 0,
        defaultYieldPercent: Number(yieldPct) || 70,
        geometry: dxfSvg ? { kind: "dxf" } : { kind: "manual" },
      }),
    [area, cutLen, pieces, yieldPct, dxfSvg],
  );

  function updateRow(key: string, patch: Partial<MaterialRow>) {
    setMaterials((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function pickMaterial(key: string, id: string) {
    const opt = materialOptions.find((o) => o.id === id);
    updateRow(key, opt ? { materialId: id, name: opt.name, costPerM2: opt.costPerM2, isMetal: opt.isMetal } : { materialId: "" });
  }

  function loadPattern(id: string) {
    const p = patternOptions.find((o) => o.id === id);
    if (!p) return;
    setArea(p.figureAreaM2.toFixed(4));
    setCutLen(p.cutLengthMm.toFixed(1));
    setPieces(String(p.pieceCount));
    if (p.defaultYieldPercent > 0) setYieldPct(String(p.defaultYieldPercent));
    setDxfSvg(null);
  }

  async function handleDxf(file: File | undefined) {
    if (!file) return;
    setDxfStatus(t("common.loading"));
    const text = await file.text();
    const res = await parseDxfAction(text);
    if ("error" in res) {
      setDxfStatus(t(res.error));
      return;
    }
    setArea(res.areaM2);
    setCutLen(res.cutLengthMm);
    setPieces(String(res.pieceCount));
    setDxfSvg(res.svg);
    setDxfStatus(`✓ ${res.pieceCount} ${t("costing.figures")}`);
  }

  const money = (v: string) => formatCurrency(v, result.currency, locale);
  const breakdown = [
    { key: "materialCost", val: result.materialCost },
    { key: "cuttingCost", val: result.cuttingCost },
    { key: "labourCost", val: result.labourCost },
    { key: "overheadCost", val: result.overheadCost },
    { key: "marginAmount", val: result.marginAmount },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Design */}
      <Card>
        <CardHeader>
          <CardTitle>{t("costing.design")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {patternOptions.length > 0 ? (
            <div className="flex flex-col gap-2">
              <Label>{t("costing.loadPattern")}</Label>
              <select className={selectClass} defaultValue="" onChange={(e) => loadPattern(e.target.value)}>
                <option value="">—</option>
                {patternOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="area">{t("costing.figureArea")}</Label>
              <Input id="area" type="number" step="0.0001" min="0" value={area} onChange={(e) => setArea(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cutLen">{t("costing.cutLength")}</Label>
              <Input id="cutLen" type="number" step="1" min="0" value={cutLen} onChange={(e) => setCutLen(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pieces">{t("costing.pieces")}</Label>
              <Input id="pieces" type="number" step="1" min="0" value={pieces} onChange={(e) => setPieces(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="yieldPct">{t("costing.yield")}</Label>
              <Input id="yieldPct" type="number" step="1" min="1" max="100" value={yieldPct} onChange={(e) => setYieldPct(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cutSpeed">{t("costing.cutSpeedOverride")}</Label>
              <Input id="cutSpeed" type="number" step="5" min="0" value={cutSpeed} placeholder={String(rates.cutSpeed)} onChange={(e) => setCutSpeed(e.target.value)} />
            </div>
          </div>

          <details className="rounded-md border border-[var(--color-border)] p-3">
            <summary className="cursor-pointer text-sm font-medium">{t("costing.drawTool")}</summary>
            <div className="mt-3">
              <DesignCanvas onMeasure={onMeasure} />
            </div>
          </details>

          <div className="flex flex-col gap-2">
            <Label htmlFor="dxf" className="flex items-center gap-2">
              <UploadCloud className="size-4" /> {t("costing.uploadDxf")}
            </Label>
            <input id="dxf" type="file" accept=".dxf" className="text-sm" onChange={(e) => handleDxf(e.target.files?.[0])} />
            {dxfStatus ? <span className="text-xs text-[var(--color-muted-foreground)]">{dxfStatus}</span> : null}
            {dxfSvg ? (
              <div
                className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)] bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: dxfSvg }}
              />
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Materials */}
      <Card>
        <CardHeader>
          <CardTitle>{t("costing.materials")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {materials.map((row) => (
            <div key={row.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border border-[var(--color-border)] p-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-3">
                  <select className={selectClass} value={row.materialId} onChange={(e) => pickMaterial(row.key, e.target.value)}>
                    <option value="">{t("costing.selectMaterial")}</option>
                    {materialOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.type}){o.isMetal ? " ⚙" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-muted-foreground)]">{t("inventory.costPerM2")}</span>
                  <Input type="number" step="1" min="0" value={row.costPerM2} onChange={(e) => updateRow(row.key, { costPerM2: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-muted-foreground)]">{t("costing.areaShare")}</span>
                  <Input type="number" step="1" min="0" max="100" value={row.sharePercent} onChange={(e) => updateRow(row.key, { sharePercent: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 self-end text-xs">
                  <input type="checkbox" checked={row.isMetal} onChange={(e) => updateRow(row.key, { isMetal: e.target.checked })} />
                  {t("inventory.isMetal")}
                </label>
              </div>
              <button type="button" className="self-start text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]" onClick={() => setMaterials((r) => r.filter((x) => x.key !== row.key))} aria-label={t("common.delete")}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setMaterials((r) => [...r, newRow()])}>
            <Plus className="size-4" /> {t("costing.addMaterialRow")}
          </Button>
        </CardContent>
      </Card>

      {/* Result */}
      <Card className="lg:col-span-2">
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">{t("costing.recommendedPrice")}</p>
              <p className="text-4xl font-bold text-[var(--color-primary)]">{money(result.quotedPrice)}</p>
            </div>
            <div className="text-right text-sm text-[var(--color-muted-foreground)]">
              <p>{t("costing.pricePerM2")}: <b className="text-[var(--color-foreground)]">{money(result.pricePerM2)}</b></p>
              <p>{t("costing.productionCost")}: {money(result.productionCost)}</p>
              <p>{t("costing.cutMinutes")}: {result.cutMinutes}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-5">
            {breakdown.map((b) => (
              <div key={b.key} className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">{t(`costing.${b.key}`)}</p>
                <p className="font-semibold">{money(b.val)}</p>
              </div>
            ))}
          </div>

          {result.warnings.length > 0 ? (
            <ul className="mt-3 list-inside list-disc text-sm text-[var(--color-warning)]">
              {result.warnings.map((w) => (
                <li key={w}>{t(w)}</li>
              ))}
            </ul>
          ) : null}

          <div className="mt-6 flex flex-wrap items-end gap-4 border-t border-[var(--color-border)] pt-4">
            <form action={saveQuote} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="payload" value={payload} />
              <div className="flex flex-col gap-1">
                <Label htmlFor="title">{t("costing.quoteTitle")}</Label>
                <Input id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("costing.quoteTitlePlaceholder")} className="w-64" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="customerId">{t("crm.customer")}</Label>
                <select id="customerId" name="customerId" defaultValue="" className={selectClass + " w-52"}>
                  <option value="">—</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" disabled={savingQuote}>{t("costing.saveQuote")}</Button>
            </form>

            {canSavePattern ? (
              <form action={savePattern} className="flex items-end gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="payload" value={patternPayload} />
                <div className="flex flex-col gap-1">
                  <Label htmlFor="patternName">{t("costing.patternName")}</Label>
                  <Input id="patternName" name="name" className="w-56" />
                </div>
                <Button type="submit" variant="secondary" disabled={savingPattern}>{t("costing.savePattern")}</Button>
              </form>
            ) : null}
          </div>
          {quoteState.error ? <p className="mt-2 text-sm text-[var(--color-destructive)]">{t(quoteState.error)}</p> : null}
          {patternState.error ? <p className="mt-2 text-sm text-[var(--color-destructive)]">{t(patternState.error)}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
