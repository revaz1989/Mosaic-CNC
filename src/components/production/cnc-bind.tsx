"use client";
import { useState } from "react";
import { bindCncAction } from "@/server/actions/production";
export function CncBind({
  id,
  version,
  index,
  ka,
  options,
}: {
  id: string;
  version: number;
  index: number;
  ka: boolean;
  options: { code: string; label: string }[];
}) {
  const [code, set] = useState(""),
    [busy, wait] = useState(false);
  const t = (e: string, k: string) => (ka ? k : e);
  if (!options.length)
    return (
      <p>
        {t(
          "No compatible slab available.",
          "შესაბამისი თავისუფალი ფილა არ არის.",
        )}
      </p>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <select
        className="max-w-full rounded-lg border p-2"
        aria-label={t("Slab", "ფილა")}
        value={code}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">
          {t("Select physical slab", "აირჩიე რეალური ფილა")}
        </option>
        {options.map((s) => (
          <option key={s.code} value={s.code}>
            {s.label}
          </option>
        ))}
      </select>
      <button
        className="rounded-lg border p-2 disabled:opacity-50"
        disabled={busy || !code}
        onClick={async () => {
          if (
            !confirm(
              code +
                " · " +
                t(
                  "Confirm the clear rectangle and grain match the layout. Reserve this slab without changing the approved price?",
                  "გადაამოწმე თავისუფალი მართკუთხედი და ქვის მიმართულება. დაიჯავშნოს ეს ფილა დამტკიცებული ფასის შეუცვლელად?",
                ),
            )
          )
            return;
          wait(true);
          try {
            if ((await bindCncAction(id, version, index, code)).success) {
              window.location.reload();
              return;
            }
          } catch {}
          wait(false);
          alert(
            t(
              "Slab unavailable or project changed. Refresh and try again.",
              "ფილა დაკავებულია ან პროექტი შეიცვალა. განაახლე გვერდი.",
            ),
          );
        }}
      >
        {t("Bind and reserve", "მიბმა და დაჯავშნა")}
      </button>
    </div>
  );
}
