"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { PencilLine } from "lucide-react";
import { Input } from "@/components/ui/input";

const TileDraft = createContext<{
  saved: number | null;
  value: string;
  update: (s: string) => void;
} | null>(null);
export function TileQuantityProvider({
  saved,
  children,
}: {
  saved: number | null;
  children: ReactNode;
}) {
  const [value, update] = useState(saved?.toString() ?? "");
  return (
    <TileDraft.Provider value={{ saved, value, update }}>
      {children}
    </TileDraft.Provider>
  );
}
function useDraft() {
  const draft = useContext(TileDraft);
  if (!draft) throw Error("Tile quantity provider missing");
  return draft;
}
function valid(value: string) {
  return /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 10000000;
}
export function TileShortcut({ ka }: { ka: boolean }) {
  const { saved, value } = useDraft();
  const label = ka ? "ფილების რაოდენობის მითითება" : "Enter tile quantity";
  return (
    <div className="text-right">
      <button
        type="button"
        className="no-print inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 font-semibold text-primary"
        title={label}
        aria-label={label}
        onClick={() => {
          const field = document.getElementById(
            "job-tiles",
          ) as HTMLInputElement | null;
          field?.scrollIntoView({ block: "center" });
          field?.focus({ preventScroll: true });
          field?.select();
        }}
      >
        <PencilLine size={16} />
        {valid(value)
          ? Number(value) + " " + (ka ? "ფილა" : "tiles")
          : ka
            ? "რაოდენობის მითითება"
            : "Enter tiles"}
      </button>
      {valid(value) && Number(value) !== saved && (
        <small
          className="no-print block text-muted-foreground"
          aria-live="polite"
        >
          {ka ? "ჯერ არ შენახულა" : "Not saved yet"}
        </small>
      )}
      <span className="hidden print:inline">
        {saved ?? "—"} {ka ? "ფილა" : "tiles"}
      </span>
    </div>
  );
}
export function TileQuantity({ ka }: { ka: boolean }) {
  const { value, update } = useDraft();
  const error = value !== "" && !valid(value);
  return (
    <div className="grid gap-1">
      <label htmlFor="job-tiles">{ka ? "ფილების რაოდენობა" : "Tiles"}</label>
      <Input
        id="job-tiles"
        name="tileQuantity"
        type="text"
        inputMode="numeric"
        pattern="0*([1-9][0-9]{0,6}|10000000)"
        required
        placeholder={ka ? "მაგ. 10 ფილა" : "e.g. 10"}
        value={value}
        onChange={(e) => update(e.target.value)}
        aria-invalid={error}
        aria-describedby="job-tiles-help"
      />
      <small
        id="job-tiles-help"
        className={error ? "text-destructive" : "text-muted-foreground"}
      >
        {error
          ? ka
            ? "ჩაწერეთ მთელი რიცხვი 1-დან 10 000 000-მდე."
            : "Enter a whole number from 1 to 10,000,000."
          : ka
            ? "მიუთითეთ ცალობა. რაოდენობა შეინახება მომზადების დადასტურებისას."
            : "Enter the number of tiles. Saved when you confirm preparation."}
      </small>
    </div>
  );
}
