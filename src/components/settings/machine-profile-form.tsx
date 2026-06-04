"use client";

import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import {
  updateMachineProfileAction,
  type SettingsFormState,
} from "@/server/actions/settings";
import {
  MACHINE_MATERIAL_TYPES,
  type MachineProfile,
  type CutRateRow,
} from "@/lib/costing/machine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ScalarField = Exclude<keyof MachineProfile, "cutRates">;

const SECTIONS: {
  titleKey: string;
  fields: { name: ScalarField; step: string; min?: string }[];
}[] = [
  {
    titleKey: "machine.sectionEnvelope",
    fields: [
      { name: "bedWidthMm", step: "any", min: "0.000001" },
      { name: "bedHeightMm", step: "any", min: "0.000001" },
      { name: "maxThicknessMm", step: "any", min: "0.000001" },
      { name: "minHoleMm", step: "0.1" },
      { name: "minInternalRadiusMm", step: "0.1" },
      { name: "minPartMm", step: "1" },
      { name: "edgeMarginMm", step: "1" },
    ],
  },
  {
    titleKey: "machine.sectionJet",
    fields: [
      { name: "pressureMpa", step: "5" },
      { name: "orificeMm", step: "any", min: "0.000001" },
      { name: "mixingTubeMm", step: "any", min: "0.000001" },
      { name: "abrasiveMesh", step: "5" },
      { name: "kerfWidthMm", step: "0.1" },
      { name: "standoffMm", step: "0.5" },
    ],
  },
  {
    titleKey: "machine.sectionTime",
    fields: [
      { name: "rapidSpeedMmMin", step: "any", min: "0.000001" },
      { name: "setupMinutes", step: "1" },
      { name: "pierceSecondsDefault", step: "1" },
      { name: "cutSpeedDefaultMmMin", step: "any", min: "0.000001" },
    ],
  },
];

interface EditRow extends CutRateRow {
  key: string;
}

const selectClass =
  "flex h-10 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-background)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

export function MachineProfileForm({
  locale,
  profile,
}: {
  locale: string;
  profile: MachineProfile;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    updateMachineProfileAction,
    {},
  );
  const [rows, setRows] = useState<EditRow[]>(() =>
    profile.cutRates.map((r) => ({ ...r, key: crypto.randomUUID() })),
  );

  useEffect(() => {
    if (state.success) toast.success(t("settings.saved"));
  }, [state, t]);

  function updateRow(key: string, patch: Partial<CutRateRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function addRow() {
    setRows((rs) => [
      ...rs,
      {
        key: crypto.randomUUID(),
        id: crypto.randomUUID(),
        materialType: "Marble",
        thicknessMm: 20,
        feedRateMmMin: 100,
        pierceSeconds: 6,
      },
    ]);
  }

  // Serialised cut table sent to the action (client key stripped).
  const cutRatesJson = JSON.stringify(
    rows.map((r) => ({
      id: r.id,
      materialType: r.materialType,
      thicknessMm: Number(r.thicknessMm) || 0,
      feedRateMmMin: Number(r.feedRateMmMin) || 0,
      pierceSeconds: Number(r.pierceSeconds) || 0,
    })),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="cutRates" value={cutRatesJson} />

      {SECTIONS.map((section) => (
        <div key={section.titleKey} className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
            {t(section.titleKey)}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {section.fields.map((f) => (
              <div key={f.name} className="flex flex-col gap-2">
                <Label htmlFor={f.name}>{t(`machine.${f.name}`)}</Label>
                <Input
                  id={f.name}
                  name={f.name}
                  type="number"
                  step={f.step}
                  min={f.min ?? "0"}
                  defaultValue={String(profile[f.name])}
                  required
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Cutting table */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
          {t("machine.cutTableTitle")}
        </h3>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {t("machine.cutTableHint")}
        </p>

        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_auto] gap-2 px-1 text-xs font-medium text-[var(--color-muted-foreground)]">
          <span>{t("machine.colMaterial")}</span>
          <span>{t("machine.colThickness")}</span>
          <span>{t("machine.colFeed")}</span>
          <span>{t("machine.colPierce")}</span>
          <span className="sr-only">{t("common.actions")}</span>
        </div>

        {rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[1.4fr_1fr_1fr_1fr_auto] items-center gap-2"
          >
            <select
              className={selectClass}
              value={row.materialType}
              onChange={(e) => updateRow(row.key, { materialType: e.target.value })}
            >
              {MACHINE_MATERIAL_TYPES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <Input
              type="number"
              step="1"
              min="1"
              value={String(row.thicknessMm)}
              onChange={(e) => updateRow(row.key, { thicknessMm: Number(e.target.value) })}
            />
            <Input
              type="number"
              step="1"
              min="1"
              value={String(row.feedRateMmMin)}
              onChange={(e) => updateRow(row.key, { feedRateMmMin: Number(e.target.value) })}
            />
            <Input
              type="number"
              step="0.5"
              min="0"
              value={String(row.pierceSeconds)}
              onChange={(e) => updateRow(row.key, { pierceSeconds: Number(e.target.value) })}
            />
            <button
              type="button"
              className="justify-self-center text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
              onClick={() => setRows((rs) => rs.filter((r) => r.key !== row.key))}
              aria-label={t("common.delete")}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}

        <Button type="button" variant="outline" size="sm" onClick={addRow} className="self-start">
          <Plus className="size-4" /> {t("machine.addCutRow")}
        </Button>
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t(state.error)}
        </p>
      ) : null}

      <div>
        <Button type="submit" disabled={pending}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
