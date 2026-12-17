"use client";

import { useActionState, useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { computeCosting } from "@/lib/costing/costing-engine";
import { isCostingDesignSavable } from "@/lib/costing/save-validation";
import type { CostingRates } from "@/lib/costing/costing-input.schema";
import {
  resolveCutRate,
  checkFeasibility,
  MACHINE_MATERIAL_TYPES,
  type MachineProfile,
} from "@/lib/costing/machine";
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
  geometry: unknown;
}
interface SavedPatternMaterial {
  materialId?: string | null;
  name?: string;
  costPerM2?: number | string | null;
  sharePercent?: number | string | null;
  isMetal?: boolean;
  componentYield?: string;
  dxfLayer?: string | null;
}
interface SavedPatternConsumable {
  consumableId?: string | null;
  name?: string;
  unit?: string;
  unitCost?: number | string | null;
  quantity?: number | string | null;
}
interface SavedPatternMachine {
  materialType?: string | null;
  thicknessMm?: number | string | null;
  widthMm?: number | string | null;
  heightMm?: number | string | null;
  smallestHoleMm?: number | string | null;
  smallestPartMm?: number | string | null;
  setupMinutes?: number | string | null;
}
type Drawing = import("@/lib/dxf/measure").DxfMeasurement["drawing"];
interface SavedPatternGeometry {
  drawing?: Drawing;
  coverage?: string;
  pierces?: string;
  svg?: string;
  calculator?: {
    design?: {
      yieldPercent?: number | string | null;
      cutSpeed?: number | string | null;
    };
    materials?: SavedPatternMaterial[];
    consumables?: SavedPatternConsumable[];
    machine?: SavedPatternMachine;
  };
}
interface MaterialRow {
  key: string;
  materialId: string;
  name: string;
  costPerM2: string;
  sharePercent: string;
  isMetal: boolean;
  /** DXF layer this row was auto-filled from (when importing a layered DXF). */
  componentYield?: string;
  dxfLayer?: string;
}
interface ConsumableOption {
  id: string;
  name: string;
  unit: string;
  unitCost: string;
}
interface ConsumableRow {
  key: string;
  consumableId: string;
  name: string;
  unit: string;
  unitCost: string;
  quantity: string;
}

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

// Workshop rates shown read-only in the calculator (edited on the Settings page).
const RATE_KEYS = [
  "garnetPrice",
  "garnetRate",
  "elecPrice",
  "machinePower",
  "waterCost",
  "wearCost",
  "laborRate",
  "overheadPerTile",
  "marginPercent",
  "cutSpeed",
  "assemblyMinPerPiece",
  "pierceSeconds",
  "defaultYieldPercent",
] as const;

function newRow(): MaterialRow {
  return { key: crypto.randomUUID(), materialId: "", name: "", costPerM2: "0", sharePercent: "100", isMetal: false };
}

function newConsumableRow(): ConsumableRow {
  return { key: crypto.randomUUID(), consumableId: "", name: "", unit: "PIECE", unitCost: "0", quantity: "1" };
}

function patternById(options: PatternOption[], id: string | undefined) {
  return id ? options.find((o) => o.id === id) : undefined;
}

function patternGeometry(pattern: PatternOption | undefined): SavedPatternGeometry | null {
  if (!pattern?.geometry || typeof pattern.geometry !== "object" || Array.isArray(pattern.geometry)) return null;
  return pattern.geometry as SavedPatternGeometry;
}

function finiteNumber(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function numberInput(value: unknown, fallback: string) {
  const parsed = finiteNumber(value);
  return parsed == null ? fallback : String(parsed);
}

function textInput(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function objectRows<T>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row) => row && typeof row === "object" && !Array.isArray(row)) as T[];
}

function materialRowsFromPattern(pattern: PatternOption | undefined, materialOptions: MaterialOption[]) {
  const savedRows = objectRows<SavedPatternMaterial>(patternGeometry(pattern)?.calculator?.materials);
  if (savedRows.length === 0) return [newRow()];
  const rows = savedRows.map((m) => {
    const savedId = textInput(m.materialId);
    const option = savedId ? materialOptions.find((o) => o.id === savedId) : undefined;
    return {
      key: crypto.randomUUID(),
      materialId: option ? savedId : "",
      name: textInput(m.name, option?.name ?? ""),
      costPerM2: numberInput(m.costPerM2, option?.costPerM2 ?? "0"),
      sharePercent: numberInput(m.sharePercent, "0"),
      isMetal: typeof m.isMetal === "boolean" ? m.isMetal : (option?.isMetal ?? false),
      componentYield: textInput(m.componentYield),
      dxfLayer: textInput(m.dxfLayer) || undefined,
    };
  });
  return rows.length > 0 ? rows : [newRow()];
}

function consumableRowsFromPattern(pattern: PatternOption | undefined, consumableOptions: ConsumableOption[]) {
  const savedRows = objectRows<SavedPatternConsumable>(patternGeometry(pattern)?.calculator?.consumables);
  return savedRows.map((c) => {
    const savedId = textInput(c.consumableId);
    const option = savedId ? consumableOptions.find((o) => o.id === savedId) : undefined;
    return {
      key: crypto.randomUUID(),
      consumableId: option ? savedId : "",
      name: textInput(c.name, option?.name ?? ""),
      unit: textInput(c.unit, option?.unit ?? "PIECE"),
      unitCost: numberInput(c.unitCost, option?.unitCost ?? "0"),
      quantity: numberInput(c.quantity, "1"),
    };
  });
}

// Seed the design fields from a pattern when arriving via ?patternId=.
function patternSeed(
  options: PatternOption[],
  id: string | undefined,
  fallbackYield: number,
): { area: string; cutLen: string; pieces: string; yieldPct: string; cutSpeed: string; dxfSvg: string | null } {
  const p = patternById(options, id);
  const geometry = patternGeometry(p);
  const savedYield = finiteNumber(geometry?.calculator?.design?.yieldPercent);
  const savedCutSpeed = finiteNumber(geometry?.calculator?.design?.cutSpeed);
  return {
    area: p ? p.figureAreaM2.toFixed(4) : "0",
    cutLen: p ? p.cutLengthMm.toFixed(1) : "0",
    pieces: p ? String(p.pieceCount) : "0",
    yieldPct:
      savedYield != null && savedYield > 0
        ? String(savedYield)
        : p && p.defaultYieldPercent > 0
        ? String(p.defaultYieldPercent)
        : String(fallbackYield),
    cutSpeed: savedCutSpeed != null && savedCutSpeed > 0 ? String(savedCutSpeed) : "",
    dxfSvg: typeof geometry?.svg === "string" ? geometry.svg : null,
  };
}

function numOrEmpty(value: unknown): string {
  const n = finiteNumber(value);
  return n == null ? "" : String(n);
}

// Seed the machine/material fields from a saved pattern (geometry.calculator.machine).
function machineSeed(
  options: PatternOption[],
  id: string | undefined,
  profile: MachineProfile,
) {
  const m = patternGeometry(patternById(options, id))?.calculator?.machine;
  const savedSetup = finiteNumber(m?.setupMinutes);
  return {
    materialType: textInput(m?.materialType),
    thicknessMm: numOrEmpty(m?.thicknessMm),
    widthMm: numOrEmpty(m?.widthMm),
    heightMm: numOrEmpty(m?.heightMm),
    smallestHoleMm: numOrEmpty(m?.smallestHoleMm),
    smallestPartMm: numOrEmpty(m?.smallestPartMm),
    setupMinutes: savedSetup != null ? String(savedSetup) : String(profile.setupMinutes),
  };
}

export function CalculatorClient({
  locale,
  rates,
  materialOptions,
  patternOptions,
  customers,
  canSavePattern,
  initialPatternId,
  consumableOptions,
  canEditRates,
  machineProfile,
}: {
  locale: string;
  rates: CostingRates;
  materialOptions: MaterialOption[];
  patternOptions: PatternOption[];
  customers: { id: string; displayName: string }[];
  canSavePattern: boolean;
  initialPatternId?: string;
  consumableOptions: ConsumableOption[];
  canEditRates?: boolean;
  machineProfile: MachineProfile;
}) {
  const t = useTranslations();

  // Lazy initializers so the pattern lookup runs once at mount (no render-time
  // derived const for the React Compiler to track).
  const [area, setArea] = useState(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).area,
  );
  const [cutLen, setCutLen] = useState(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).cutLen,
  );
  const [pieces, setPieces] = useState(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).pieces,
  );
  const [yieldPct, setYieldPct] = useState(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).yieldPct,
  );
  const [cutSpeed, setCutSpeed] = useState(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).cutSpeed,
  );
  const [materials, setMaterials] = useState<MaterialRow[]>(() =>
    materialRowsFromPattern(patternById(patternOptions, initialPatternId), materialOptions),
  );
  const [consumableRows, setConsumableRows] = useState<ConsumableRow[]>(() =>
    consumableRowsFromPattern(patternById(patternOptions, initialPatternId), consumableOptions),
  );
  const [title, setTitle] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const initialGeometry = patternGeometry(patternById(patternOptions,initialPatternId));
  const [drawing,setDrawing]=useState(initialGeometry?.drawing);
  const [coverage,setCoverage]=useState(initialGeometry?.coverage ?? "");
  const [pierces,setPierces]=useState(initialGeometry?.pierces ?? "");
  const [target,setTarget]=useState("");
  const [byArea,setByArea]=useState(true);
  const [repeat,setRepeat]=useState(false);
  const [variants,setVariants]=useState<{name:string;price:number;quantity:number;area:string}[]>([]);
  const ka=locale==="ka";
  const [dxfSvg, setDxfSvg] = useState<string | null>(
    () => patternSeed(patternOptions, initialPatternId, rates.defaultYieldPercent).dxfSvg,
  );
  const [dxfStatus, setDxfStatus] = useState("");

  // Machine & material (drives feed rate from the cut table + feasibility).
  const [materialType, setMaterialType] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).materialType,
  );
  const [thicknessMm, setThicknessMm] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).thicknessMm,
  );
  const [widthMm, setWidthMm] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).widthMm,
  );
  const [heightMm, setHeightMm] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).heightMm,
  );
  const [smallestHoleMm, setSmallestHoleMm] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).smallestHoleMm,
  );
  const [smallestPartMm, setSmallestPartMm] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).smallestPartMm,
  );
  const [setupMinutes, setSetupMinutes] = useState(
    () => machineSeed(patternOptions, initialPatternId, machineProfile).setupMinutes,
  );

  const [quoteState, saveQuote, savingQuote] = useActionState<QuoteFormState, FormData>(saveQuoteAction, {});
  const [patternState, savePattern, savingPattern] = useActionState<PatternFormState, FormData>(savePatternAction, {});
  const customerSearchTerm = customerSearch.trim().toLowerCase();
  const filteredCustomers = useMemo(
    () =>
      customerSearchTerm
        ? customers.filter((c) =>
            c.displayName.toLowerCase().includes(customerSearchTerm),
          )
        : customers,
    [customers, customerSearchTerm],
  );
  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId],
  );
  const customerOptionsForSelect = useMemo(
    () =>
      selectedCustomer &&
      !filteredCustomers.some((c) => c.id === selectedCustomer.id)
        ? [selectedCustomer, ...filteredCustomers]
        : filteredCustomers,
    [filteredCustomers, selectedCustomer],
  );

  const onMeasure = useCallback((m: DesignMeasure) => {
    setArea(m.figureAreaM2.toFixed(4));
    setCutLen(m.cutLengthMm.toFixed(1));
    setPieces(String(m.pieceCount));
    setDrawing(undefined); setCoverage(""); setPierces(""); setDxfSvg(null);
  }, []);

  // Cut-table lookup + feasibility from the machine profile.
  const hasMachineCtx = materialType !== "" && (Number(thicknessMm) || 0) > 0;
  const resolved = useMemo(
    () => resolveCutRate(machineProfile, materialType || null, Number(thicknessMm) || null),
    [machineProfile, materialType, thicknessMm],
  );
  const feasibility = useMemo(
    () =>
      checkFeasibility(machineProfile, {
        widthMm: Number(widthMm) || null,
        heightMm: Number(heightMm) || null,
        thicknessMm: Number(thicknessMm) || null,
        materialType: materialType || null,
        smallestHoleMm: Number(smallestHoleMm) || null,
        smallestPartMm: Number(smallestPartMm) || null,
      }),
    [machineProfile, widthMm, heightMm, thicknessMm, materialType, smallestHoleMm, smallestPartMm],
  );
  // Effective cut speed: manual override > cut-table feed > engine default.
  const effectiveCutSpeed = cutSpeed
    ? Number(cutSpeed)
    : hasMachineCtx
      ? resolved.feedRateMmMin
      : undefined;
  const setupMin = Number(setupMinutes) || 0;
  const savableDesign = useMemo(
    () =>
      isCostingDesignSavable({
        figureAreaM2: Number(area) || 0,
        pieceCount: Number(pieces) || 0,
      }),
    [area, pieces],
  );

  const measurements=useMemo(()=>({
    ...(Number(coverage)>0?{coverageM2:Number(coverage)}:{}),
    ...(pierces!==""?{pierceCount:Number(pierces)}:{}),
  }),[coverage,pierces]);
  const result = useMemo(() => {
    return computeCosting({
      design: {
        figureAreaM2: Number(area) || 0,
        ...measurements,
        cutLengthMm: Number(cutLen) || 0,
        pieceCount: Number(pieces) || 0,
        yieldPercent: Number(yieldPct) || 100,
        ...(effectiveCutSpeed && effectiveCutSpeed > 0 ? { cutSpeed: effectiveCutSpeed } : {}),
        ...(hasMachineCtx ? { pierceSeconds: resolved.pierceSeconds } : {}),
        ...(setupMin > 0 ? { setupMinutes: setupMin } : {}),
      },
      materials: materials.map((m) => ({
        materialId: m.materialId || null,
        name: m.name,
        costPerM2: Number(m.costPerM2) || 0,
        ...(m.componentYield ? {yieldPercent:Number(m.componentYield)} : {}),
          sharePercent: Number(m.sharePercent) || 0,
        isMetal: m.isMetal,
      })),
      consumables: consumableRows.map((c) => ({
        consumableId: c.consumableId || null,
        name: c.name,
        unit: c.unit,
        unitCost: Number(c.unitCost) || 0,
        quantity: Number(c.quantity) || 0,
      })),
      rates,
    });
  }, [measurements, area, cutLen, pieces, yieldPct, effectiveCutSpeed, hasMachineCtx, resolved, setupMin, materials, consumableRows, rates]);

  const payload = useMemo(
    () =>
      JSON.stringify({
        design: {
          figureAreaM2: Number(area) || 0,
          ...measurements,
          cutLengthMm: Number(cutLen) || 0,
          pieceCount: Number(pieces) || 0,
          yieldPercent: Number(yieldPct) || 100,
          ...(effectiveCutSpeed && effectiveCutSpeed > 0 ? { cutSpeed: effectiveCutSpeed } : {}),
          ...(hasMachineCtx ? { pierceSeconds: resolved.pierceSeconds } : {}),
          ...(setupMin > 0 ? { setupMinutes: setupMin } : {}),
        },
        materials: materials.map((m) => ({
          materialId: m.materialId || null,
          name: m.name,
          costPerM2: Number(m.costPerM2) || 0,
          ...(m.componentYield ? {yieldPercent:Number(m.componentYield)} : {}),
          sharePercent: Number(m.sharePercent) || 0,
          isMetal: m.isMetal,
        })),
        consumables: consumableRows.map((c) => ({
          consumableId: c.consumableId || null,
          name: c.name,
          unit: c.unit,
          unitCost: Number(c.unitCost) || 0,
          quantity: Number(c.quantity) || 0,
        })),
      }),
    [measurements, area, cutLen, pieces, yieldPct, effectiveCutSpeed, hasMachineCtx, resolved, setupMin, materials, consumableRows],
  );

  const patternPayload = useMemo(
    () =>
      JSON.stringify({
        figureAreaM2: Number(area) || 0,
        ...measurements,
        cutLengthMm: Number(cutLen) || 0,
        pieceCount: Number(pieces) || 0,
        defaultYieldPercent: Number(yieldPct) || 70,
        geometry: {
          drawing, coverage, pierces,
          ...(dxfSvg ? { kind: "dxf", svg: dxfSvg } : { kind: "manual" }),
          calculator: {
            design: {
              yieldPercent: Number(yieldPct) || 70,
              ...(cutSpeed ? { cutSpeed: Number(cutSpeed) || 0 } : {}),
            },
            materials: materials.map((m) => ({
              materialId: m.materialId || null,
              name: m.name,
              costPerM2: Number(m.costPerM2) || 0,
              ...(m.componentYield ? {yieldPercent:Number(m.componentYield)} : {}),
          sharePercent: Number(m.sharePercent) || 0,
              isMetal: m.isMetal,
              componentYield:m.componentYield,
              ...(m.dxfLayer ? { dxfLayer: m.dxfLayer } : {}),
            })),
            consumables: consumableRows.map((c) => ({
              consumableId: c.consumableId || null,
              name: c.name,
              unit: c.unit,
              unitCost: Number(c.unitCost) || 0,
              quantity: Number(c.quantity) || 0,
            })),
            machine: {
              materialType: materialType || null,
              thicknessMm: Number(thicknessMm) || 0,
              widthMm: Number(widthMm) || 0,
              heightMm: Number(heightMm) || 0,
              smallestHoleMm: Number(smallestHoleMm) || 0,
              smallestPartMm: Number(smallestPartMm) || 0,
              setupMinutes: setupMin,
            },
          },
        },
      }),
    [
      area,
      cutLen,
      pieces,
      yieldPct,
      cutSpeed,
      materials,
      consumableRows,
      drawing, coverage, pierces, measurements, dxfSvg,
      materialType,
      thicknessMm,
      widthMm,
      heightMm,
      smallestHoleMm,
      smallestPartMm,
      setupMin,
    ],
  );

  function updateRow(key: string, patch: Partial<MaterialRow>) {
    setMaterials((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function pickMaterial(key: string, id: string) {
    const opt = materialOptions.find((o) => o.id === id);
    updateRow(key, opt ? { materialId: id, name: opt.name, costPerM2: opt.costPerM2, isMetal: opt.isMetal } : { materialId: "" });
  }

  function updateConsumable(key: string, patch: Partial<ConsumableRow>) {
    setConsumableRows((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function pickConsumable(key: string, id: string) {
    const opt = consumableOptions.find((o) => o.id === id);
    updateConsumable(
      key,
      opt
        ? { consumableId: id, name: opt.name, unit: opt.unit, unitCost: opt.unitCost }
        : { consumableId: "" },
    );
  }

  function loadPattern(id: string) {
    const p = patternOptions.find((o) => o.id === id);
    if (!p) return;
    const seed = patternSeed(patternOptions, id, rates.defaultYieldPercent);
    setArea(seed.area);
    setCutLen(seed.cutLen);
    setPieces(seed.pieces);
    setYieldPct(seed.yieldPct);
    setCutSpeed(seed.cutSpeed);
    setMaterials(materialRowsFromPattern(p, materialOptions));
    setConsumableRows(consumableRowsFromPattern(p, consumableOptions));
    const geo=patternGeometry(p); setDrawing(geo?.drawing); setCoverage(geo?.coverage ?? ""); setPierces(geo?.pierces ?? "");
    setDxfSvg(seed.dxfSvg);
    const ms = machineSeed(patternOptions, id, machineProfile);
    setMaterialType(ms.materialType);
    setThicknessMm(ms.thicknessMm);
    setWidthMm(ms.widthMm);
    setHeightMm(ms.heightMm);
    setSmallestHoleMm(ms.smallestHoleMm);
    setSmallestPartMm(ms.smallestPartMm);
    setSetupMinutes(ms.setupMinutes);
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
    setWidthMm(res.widthMm);
    setHeightMm(res.heightMm);
    setDrawing(res.drawing); setCoverage(""); setPierces(String(res.pierceCount));
    setDxfSvg(res.svg);
    if (!res.layers.length) setMaterials([newRow()]);
    if (res.layers.length >= 1) {
      // Multiple material layers — pre-fill one material row per layer, with the
      // layer's area share as the percentage. The user just picks a material.
      setMaterials(
        res.layers.map((ly) => ({
          key: crypto.randomUUID(),
          materialId: "",
          name: ly.name,
          costPerM2: "0",
          sharePercent: ly.areaPercent,
          isMetal: false,
          dxfLayer: ly.name,
        })),
      );
      setDxfStatus(
        `✓ ${res.pieceCount} ${t("costing.figures")} · ${res.layers.length} ${t("costing.layersDetected")}`,
      );
    } else {
      setDxfStatus(`✓ ${res.pieceCount} ${t("costing.figures")}`);
    }
  }

  const unitArea=Number(coverage || area);
  const quantity=byArea && unitArea>0 ? Math.ceil(Number((Number(target)/unitArea).toPrecision(14))) : Number(target);
  const valid=savableDesign && unitArea>0 && Number(yieldPct)>0 && Number(yieldPct)<=100 &&
    (!pierces || (Number.isInteger(Number(pierces)) && Number(pierces)>=0)) &&
    materials.some(m=>Number(m.sharePercent)>0) && materials.every(m=>
      (!m.componentYield || (Number(m.componentYield)>0 && Number(m.componentYield)<=100)) &&
      (Number(m.sharePercent)===0 || Number(m.costPerM2)>0));
  const setupPrice=setupMin*rates.laborRate/60*(1+rates.marginPercent/100);
  const total=Number(result.quotedPrice)*quantity+setupPrice;
  const money = (v: string) => formatCurrency(v, result.currency, locale);
  const breakdown = [
    { key: "materialCost", val: result.materialCost },
    { key: "cuttingCost", val: result.cuttingCost },
    { key: "labourCost", val: result.labourCost },
    { key: "consumablesCost", val: result.consumablesCost },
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
              <Input id="area" type="number" step="any" min="0" value={area} onChange={(e) => setArea(e.target.value)} />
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
            <input
              id="dxf"
              type="file"
              accept=".dxf"
              className="text-sm"
              onChange={async (e) => {
                const input = e.currentTarget;
                const file = input.files?.[0];
                input.value = "";
                await handleDxf(file);
              }}
            />
            {dxfStatus ? <span className="text-xs text-[var(--color-muted-foreground)]">{dxfStatus}</span> : null}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label>{ka?"ფილის დაფარვა (მ²)":"Tile coverage (m²)"}<Input type="number" step="any" min="0" placeholder={area} value={coverage} onChange={e=>setCoverage(e.target.value)}/></label>
              <label>{ka?"გახვრეტები":"Piercings"}<Input type="number" min="0" placeholder={pieces} value={pierces} onChange={e=>setPierces(e.target.value)}/></label>
            </div>
            {drawing?.paths?.length ? <>
              <label><input type="checkbox" checked={repeat} onChange={e=>setRepeat(e.target.checked)}/> {ka?"გამეორება":"Repeat"} 3 × 3</label>
              <div className={repeat?"grid grid-cols-3":"grid"}>
              {Array.from({length:repeat?9:1},(_,i)=><svg key={i} viewBox={drawing.viewBox} className="w-full max-h-80">
                {drawing.paths.map(({layer,d})=>{
                  const row=materials.find(m=>m.dxfLayer===layer);
                  const hue=Array.from(row?.materialId || layer).reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);
                  return <path key={layer} d={d} fillRule="evenodd" fill={"hsl("+hue+" 32% 68%)"} stroke="white" vectorEffect="non-scaling-stroke" className="cursor-pointer hover:brightness-90" onClick={()=>document.getElementById("material-"+row?.key)?.focus()}><title>{layer} · {row?.name}</title></path>
                })}
              </svg>)}</div>
              <small>{ka?"ფერები პირობითია. მასალის ასარჩევად დააჭირეთ ფენას.":"Illustrative colors. Click a layer to choose stone."}</small>
            </> : dxfSvg ? (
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
          {materials.length>1 && <label className="grid gap-1 text-sm">
            {ka?"ერთი მასალა ყველა ფენაზე":"Apply one material to all layers"}
            <select className={selectClass} value="" onChange={e=>{
              const opt=materialOptions.find(o=>o.id===e.target.value);
              if(opt) setMaterials(rows=>rows.map(row=>({...row,materialId:opt.id,name:opt.name,costPerM2:opt.costPerM2,isMetal:opt.isMetal})));
            }}>
              <option value="">—</option>
              {materialOptions.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>}
          {materials.some((m) => m.dxfLayer) ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {t("costing.layerMapHint")}
            </p>
          ) : null}
          {materials.map((row) => (
            <div key={row.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border border-[var(--color-border)] p-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-3 flex flex-col gap-1">
                  {row.dxfLayer ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {t("costing.dxfLayer")}:{" "}
                      <b className="font-medium text-[var(--color-foreground)]">
                        {row.dxfLayer}
                      </b>
                    </span>
                  ) : null}
                  <label className="text-xs">{ka?"გამოსავლიანობა %":"Yield %"}<Input type="number" min="1" max="100" placeholder={yieldPct} value={row.componentYield ?? ""} onChange={e=>updateRow(row.key,{componentYield:e.target.value})}/></label>
                  <select id={"material-"+row.key} className={selectClass} value={row.materialId} onChange={(e) => pickMaterial(row.key, e.target.value)}>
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
                  <Input type="number" step="any" min="0" max="100" value={row.sharePercent} onChange={(e) => updateRow(row.key, { sharePercent: e.target.value })} />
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

      {/* Machine & material */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("costing.machineSection")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {t("costing.machineHint")}
          </p>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="materialType">{t("inventory.materialType")}</Label>
              <select
                id="materialType"
                className={selectClass}
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value)}
              >
                <option value="">—</option>
                {MACHINE_MATERIAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="thicknessMm">{t("inventory.thickness")}</Label>
              <Input id="thicknessMm" type="number" step="1" min="0" value={thicknessMm} onChange={(e) => setThicknessMm(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="widthMm">{t("inventory.width")}</Label>
              <Input id="widthMm" type="number" step="1" min="0" value={widthMm} onChange={(e) => setWidthMm(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="heightMm">{t("inventory.height")}</Label>
              <Input id="heightMm" type="number" step="1" min="0" value={heightMm} onChange={(e) => setHeightMm(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="smallestHoleMm">
                {t("costing.smallestHole")}{" "}
                <span className="text-[var(--color-muted-foreground)]">({t("common.optional")})</span>
              </Label>
              <Input id="smallestHoleMm" type="number" step="0.1" min="0" value={smallestHoleMm} onChange={(e) => setSmallestHoleMm(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="smallestPartMm">
                {t("costing.smallestPart")}{" "}
                <span className="text-[var(--color-muted-foreground)]">({t("common.optional")})</span>
              </Label>
              <Input id="smallestPartMm" type="number" step="1" min="0" value={smallestPartMm} onChange={(e) => setSmallestPartMm(e.target.value)} />
            </div>
          </div>

          {hasMachineCtx ? (
            <p className="text-sm">
              {t("costing.resolvedFeed")}:{" "}
              <b className="text-[var(--color-foreground)]">{Math.round(resolved.feedRateMmMin)} mm/min</b>{" "}
              <span className="text-xs text-[var(--color-muted-foreground)]">
                ·{" "}
                {resolved.source === "table"
                  ? t("costing.feedSourceTable")
                  : resolved.source === "interpolated"
                    ? t("costing.feedSourceInterpolated")
                    : t("costing.feedSourceFallback")}
              </span>
            </p>
          ) : null}

          <div className="rounded-md border border-[var(--color-border)] p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {t("feas.title")}
            </p>
            {feasibility.issues.length > 0 ? (
              <ul className="mt-2 list-inside list-disc text-sm">
                {feasibility.issues.map((iss, idx) => (
                  <li
                    key={`${iss.code}-${idx}`}
                    className={
                      iss.level === "error"
                        ? "text-[var(--color-destructive)]"
                        : "text-[var(--color-warning)]"
                    }
                  >
                    {t(iss.code, iss.params)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
                {t("feas.feasible")}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Consumables */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("consumables.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {consumableRows.map((row) => (
            <div key={row.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border border-[var(--color-border)] p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <select className={selectClass} value={row.consumableId} onChange={(e) => pickConsumable(row.key, e.target.value)}>
                    <option value="">{t("costing.selectConsumable")}</option>
                    {consumableOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({t(`units.${o.unit}`)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-muted-foreground)]">{t("consumables.unitCost")}</span>
                  <Input type="number" step="0.01" min="0" value={row.unitCost} onChange={(e) => updateConsumable(row.key, { unitCost: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--color-muted-foreground)]">{t("costing.quantityPerTile")}</span>
                  <Input type="number" step="0.01" min="0" value={row.quantity} onChange={(e) => updateConsumable(row.key, { quantity: e.target.value })} />
                </div>
              </div>
              <button type="button" className="self-start text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]" onClick={() => setConsumableRows((r) => r.filter((x) => x.key !== row.key))} aria-label={t("common.delete")}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setConsumableRows((r) => [...r, newConsumableRow()])}>
            <Plus className="size-4" /> {t("costing.addConsumableRow")}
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
              <p>{ka?"საერთო მარჟა":"Gross margin"}: {(100*rates.marginPercent/(100+rates.marginPercent)).toFixed(2)}%</p>
              <p>{t("costing.productionCost")}: {money(result.productionCost)}</p>
              <p>{t("costing.cutMinutes")}: {result.cutMinutes}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-6">
            {breakdown.map((b) => (
              <div key={b.key} className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">{t(`costing.${b.key}`)}</p>
                <p className="font-semibold">{money(b.val)}</p>
              </div>
            ))}
          </div>

          {!valid ? <p role="alert">{ka?"შეამოწმეთ ფართობი, დეტალები, გამოსავლიანობა და მასალების ფასები.":"Check area, pieces, yield and material prices."}</p> : <>
            <div className="grid gap-2 border-t pt-3">
              <b>{ka?"შეკვეთის შეფასება":"Order estimate"}</b>
              <select className={selectClass} value={byArea?"area":"tiles"} onChange={e=>{setByArea(e.target.value==="area");setTarget("");setVariants([])}}>
                <option value="area">m²</option><option value="tiles">{ka?"ფილები":"Tiles"}</option>
              </select>
              <Input aria-label={ka?"რაოდენობა":"Quantity"} type="number" min="0" step={byArea?"any":1} value={target} onChange={e=>{setTarget(e.target.value);setVariants([])}}/>
              {Number.isSafeInteger(quantity)&&quantity>0 && <>
                <strong>{quantity} × {unitArea} m² = {+(quantity*unitArea).toFixed(8)} m² · {money(String(total))}</strong>
                <small>{ka?"მომზადება ერთხელ, შრომის ტარიფით. შეთავაზებაში ინახება ფილის ფასი მომზადების გარეშე.":"Includes setup once at labor rate. Saved quote is per tile excluding setup."}</small>
                <Button type="button" variant="secondary" onClick={()=>setVariants([...variants,{name:materials.map(m=>m.name).join(" / "),price:total,quantity,area}])}>{ka?"შედარებაში დამატება":"Add to comparison"}</Button>
                {variants.map((v,i)=><p key={i}>{v.name} · {v.quantity} × {v.area} m² · {money(String(v.price))} · Δ {money(String(total-v.price))}</p>)}
                {!!variants.length && <button type="button" onClick={()=>setVariants([])}>{ka?"გასუფთავება":"Clear comparison"}</button>}
              </>}
            </div>
          </>}
          {result.warnings.length > 0 ? (
            <ul className="mt-3 list-inside list-disc text-sm text-[var(--color-warning)]">
              {result.warnings.map((w) => (
                <li key={w}>{t(w)}</li>
              ))}
            </ul>
          ) : null}

          <details className="mt-4 rounded-md border border-[var(--color-border)] p-3">
            <summary className="cursor-pointer text-sm font-medium">
              {t("costing.workshopRatesTitle")}
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
              {RATE_KEYS.map((k) => (
                <div
                  key={k}
                  className="flex justify-between gap-2 border-b border-[var(--color-border)] py-1 text-sm"
                >
                  <span className="text-[var(--color-muted-foreground)]">{t(`costing.${k}`)}</span>
                  <span className="font-medium">{String(rates[k])}</span>
                </div>
              ))}
            </div>
            {canEditRates ? (
              <a
                href={`/${locale}/settings/costing`}
                className="mt-3 inline-block text-sm text-[var(--color-primary)] hover:underline"
              >
                {t("costing.editRates")}
              </a>
            ) : null}
          </details>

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
                <Input
                  id="customerSearch"
                  aria-label={t("crm.customerSearch")}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={t("crm.customerSearch")}
                  className="w-52"
                />
                <select
                  id="customerId"
                  name="customerId"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className={selectClass + " w-52"}
                >
                  <option value="">—</option>
                  {customerOptionsForSelect.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" disabled={savingQuote || !valid}>{t("costing.saveQuote")}</Button>
            </form>

            {canSavePattern ? (
              <form action={savePattern} className="flex items-end gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="payload" value={patternPayload} />
                <div className="flex flex-col gap-1">
                  <Label htmlFor="patternName">{t("costing.patternName")}</Label>
                  <Input id="patternName" name="name" className="w-56" />
                </div>
                <Button type="submit" variant="secondary" disabled={savingPattern || !savableDesign}>{t("costing.savePattern")}</Button>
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
