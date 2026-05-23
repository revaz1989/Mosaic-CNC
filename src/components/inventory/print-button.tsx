"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const t = useTranslations();
  return (
    <Button onClick={() => window.print()} className="no-print">
      <Printer className="size-4" />
      {t("common.print")}
    </Button>
  );
}
