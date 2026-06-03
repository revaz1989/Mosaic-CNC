import { ValidationError } from "@/lib/errors";
import type { CostingDesign } from "./costing-input.schema";

type SavableDesign = Pick<CostingDesign, "figureAreaM2" | "pieceCount">;

export function isCostingDesignSavable(design: SavableDesign): boolean {
  return design.figureAreaM2 > 0 && Number.isInteger(design.pieceCount) && design.pieceCount > 0;
}

export function assertCostingDesignSavable(design: SavableDesign) {
  if (!isCostingDesignSavable(design)) {
    throw new ValidationError();
  }
}
