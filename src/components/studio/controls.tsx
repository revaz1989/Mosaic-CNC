"use client";
import { useState } from "react";
export function Num({
  name,
  value,
  set,
  min = 0,
  max,
  optional = false,
}: {
  name: string;
  value?: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  optional?: boolean;
}) {
  const [draft, change] = useState<string | null>(null);
  return (
    <label>
      {name}
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="any"
        placeholder={optional ? "Auto" : ""}
        value={draft ?? value ?? ""}
        onChange={(e) => {
          const text = e.target.value;
          change(text);
          set(text === "" && optional ? NaN : Number(text));
        }}
        onBlur={() => change(null)}
      />
    </label>
  );
}
export const issues: Record<string, [string, string]> = {
  thickness: [
    "Verify slab thickness before release",
    "შეკვეთამდე გადაამოწმე ქვის სისქე",
  ],
  units: ["Confirm drawing units", "დააზუსტე საზომი ერთეული"],
  open: ["Open chains excluded", "ღია ხაზები გამორიცხულია"],
  layer: ["Review layer 0", "შეამოწმე ფენა 0"],
  duplicate: ["Duplicate excluded", "დუბლიკატი გამორიცხულია"],
  auxiliary: [
    "Construction or secondary layers excluded",
    "დამხმარე ფენები გამორიცხულია",
  ],
  self: ["Self-intersecting curve", "თვითგადამკვეთი მრუდი"],
  unsupported: [
    "Unsupported entities ignored",
    "მხარდაუჭერელი ობიექტები გამოტოვებულია",
  ],
  invalid: ["Invalid geometry", "არასწორი გეომეტრია"],
  nested: [
    "Check nested layers for double counting",
    "შეამოწმე ჩადგმული ფენების ფართობები",
  ],
  overlap: ["Review overlapping pieces", "შეამოწმე გადაფარული დეტალები"],
  input: [
    "Check quantities, yield, dimensions and rates",
    "შეამოწმე რაოდენობა, გამოსავლიანობა, ზომები და ტარიფები",
  ],
  dimensions: [
    "Review coverage and supported thickness",
    "შეამოწმე დაფარვა და სისქე",
  ],
  quantity: [
    "Enter whole tiles or a positive area",
    "მიუთითე სრული ფილები ან დადებითი ფართობი",
  ],
  legacy: [
    "Verify the legacy measurements",
    "შეამოწმე ძველი ორნამენტის მონაცემები",
  ],
  bed: ["Outside machine limits", "ზომები დანადგარის ლიმიტს აჭარბებს"],
  machine: ["Check machine constraints", "შეამოწმე დანადგარის შეზღუდვები"],
  layout: [
    "Recheck nesting, stock and prices or remove the applied layout.",
    "გადაამოწმე ნესტინგი, მარაგი და ფასები ან მოხსენი ნესტინგის ფასი.",
  ],
  price: [
    "Choose stock with a price at this thickness and currency",
    "აირჩიე ამ სისქისა და ვალუტის ფასიანი მარაგი",
  ],
  geometry: [
    "Review cut length, area and counts",
    "შეამოწმე ჭრის სიგრძე, ფართობი და რაოდენობა",
  ],
  rates: ["Missing manufacturing rate", "აკლია საწარმოო ტარიფი"],
  supply: ["Missing supply cost", "აკლია სახარჯი მასალის ფასი"],
  range: ["Price outside supported range", "ფასი დასაშვებ ზღვარს სცდება"],
  stock: [
    "Required area exceeds available stock",
    "საჭირო ფართობი მარაგს აჭარბებს",
  ],
  fallback: [
    "Default machine profile used",
    "გამოყენებულია დანადგარის საწყისი პროფილი",
  ],
  loss: [
    "Below cost. Review the discount",
    "ფასი თვითღირებულებაზე დაბალია. შეამოწმე ფასდაკლება",
  ],
  pierces: ["Review piercings", "შეამოწმე გახვრეტა"],
};
export function Warnings({ list, ka }: { list: string[]; ka: boolean }) {
  return list.length ? (
    <p className="ds-alert" role="status">
      {list.map((s) => issues[s]?.[ka ? 1 : 0] ?? s).join(" · ")}
    </p>
  ) : null;
}
