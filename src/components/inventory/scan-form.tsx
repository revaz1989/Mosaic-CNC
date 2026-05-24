"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ScanLine } from "lucide-react";
import { scanLookupAction, type ScanState } from "@/server/actions/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ScanForm({
  locale,
  autoFocus = true,
}: {
  locale: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, formAction, pending] = useActionState<ScanState, FormData>(
    scanLookupAction,
    {},
  );

  // After a not-found result, clear and refocus so the next scan just works.
  useEffect(() => {
    if (state.notFound && inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.focus();
    }
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex items-end gap-2">
        <input type="hidden" name="locale" value={locale} />
        <div className="flex flex-1 flex-col gap-2">
          <Input
            ref={inputRef}
            name="barcode"
            autoFocus={autoFocus}
            autoComplete="off"
            required
            placeholder={t("inventory.scanPrompt")}
          />
        </div>
        <Button type="submit" disabled={pending}>
          <ScanLine className="size-4" />
          {t("inventory.lookup")}
        </Button>
      </form>
      {state.notFound ? (
        <p className="text-sm text-[var(--color-destructive)]" role="alert">
          {t("inventory.scanNotFound")}
          {state.code ? ` (${state.code})` : ""}
        </p>
      ) : null}
    </div>
  );
}
