"use client";

import { useActionState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DeleteFormState {
  error?: string;
  success?: boolean;
}

type DeleteAction = (
  prev: DeleteFormState,
  formData: FormData,
) => Promise<DeleteFormState>;

interface DeleteButtonProps {
  action: DeleteAction;
  id: string;
  locale: string;
  label: string;
  redirectTo?: string;
}

export function DeleteButton({
  action,
  id,
  locale,
  label,
  redirectTo,
}: DeleteButtonProps) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState<DeleteFormState, FormData>(
    action,
    {},
  );

  useEffect(() => {
    if (state.success) toast.success(t("common.deleted"));
  }, [state.success, t]);

  return (
    <form action={formAction} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      {redirectTo ? (
        <input type="hidden" name="redirectTo" value={redirectTo} />
      ) : null}
      <details className="group">
        <summary
          aria-label={t("common.deleteRecord", { name: label })}
          className={cn(
            buttonVariants({ variant: "destructive", size: "sm" }),
            "cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden",
          )}
        >
          <Trash2 className="size-4" />
          {t("common.delete")}
        </summary>
        <div className="mt-1 flex items-center gap-2">
          <Button
            type="submit"
            variant="destructive"
            size="sm"
            disabled={pending}
            aria-label={t("common.deleteRecord", { name: label })}
          >
            <Trash2 className="size-4" />
            {t("common.confirm")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
          >
            {t("common.cancel")}
          </Button>
        </div>
      </details>
      {state.error ? (
        <span
          className="max-w-56 text-right text-xs text-[var(--color-destructive)]"
          role="alert"
        >
          {t(state.error)}
        </span>
      ) : null}
    </form>
  );
}
