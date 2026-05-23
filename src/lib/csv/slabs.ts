import { stringify } from "csv-stringify/sync";

export interface SlabCsvRow {
  slabCode: string;
  barcodeValue: string;
  material: string;
  color: string;
  finish: string;
  supplier: string;
  group: string;
  status: string;
  widthMm: string;
  heightMm: string;
  thicknessMm: string;
  originalAreaM2: string;
  remainingUsableAreaM2: string;
  costAmount: string;
  currency: string;
  costPerM2: string;
  location: string;
  batchCode: string;
  notes: string;
  createdAt: string;
}

const COLUMNS: { key: keyof SlabCsvRow; header: string }[] = [
  { key: "slabCode", header: "Slab code" },
  { key: "barcodeValue", header: "Barcode" },
  { key: "material", header: "Material" },
  { key: "color", header: "Color" },
  { key: "finish", header: "Finish" },
  { key: "supplier", header: "Supplier" },
  { key: "group", header: "Group" },
  { key: "status", header: "Status" },
  { key: "widthMm", header: "Width (mm)" },
  { key: "heightMm", header: "Height (mm)" },
  { key: "thicknessMm", header: "Thickness (mm)" },
  { key: "originalAreaM2", header: "Original area (m2)" },
  { key: "remainingUsableAreaM2", header: "Remaining area (m2)" },
  { key: "costAmount", header: "Cost" },
  { key: "currency", header: "Currency" },
  { key: "costPerM2", header: "Cost per m2" },
  { key: "location", header: "Location" },
  { key: "batchCode", header: "Batch" },
  { key: "notes", header: "Notes" },
  { key: "createdAt", header: "Received at" },
];

export function slabsToCsv(rows: SlabCsvRow[]): string {
  return stringify(rows, {
    header: true,
    columns: COLUMNS.map((c) => ({ key: c.key, header: c.header })),
    bom: true,
  });
}
