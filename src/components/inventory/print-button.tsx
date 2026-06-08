"use client";

import type { ComponentProps } from "react";
import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface PrintButtonProps {
  label?: string;
  ariaLabel?: string;
  targetId?: string;
  targetRootId?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
}

export function PrintButton({
  label,
  ariaLabel,
  targetId,
  targetRootId,
  variant,
  size,
}: PrintButtonProps = {}) {
  const t = useTranslations();
  const text = label ?? t("common.print");

  function handlePrint() {
    const target = targetId ? document.getElementById(targetId) : null;
    const root = targetRootId ? document.getElementById(targetRootId) : null;

    if (!target || !root) {
      window.print();
      return;
    }

    let fallback: number | undefined;
    const cleanup = () => {
      if (fallback !== undefined) window.clearTimeout(fallback);
      root.classList.remove("print-single");
      target.classList.remove("print-target");
      window.removeEventListener("afterprint", cleanup);
    };

    root.classList.add("print-single");
    target.classList.add("print-target");
    window.addEventListener("afterprint", cleanup, { once: true });
    fallback = window.setTimeout(cleanup, 1500);
    window.print();
  }

  return (
    <Button
      onClick={handlePrint}
      className="no-print"
      aria-label={ariaLabel}
      title={ariaLabel}
      variant={variant}
      size={size}
    >
      <Printer className="size-4" />
      {size === "icon" ? <span className="sr-only">{text}</span> : text}
    </Button>
  );
}
