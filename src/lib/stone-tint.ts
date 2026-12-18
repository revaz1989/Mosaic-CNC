const palette = [
  "#977158",
  "#30333a",
  "#efebe2",
  "#718574",
  "#b38374",
  "#576578",
  "#cfb997",
];
export function tint(name: string, color: string, i: number) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  const k = (name + " " + color).toLowerCase();
  if (/nero|black|შავი|marquina/.test(k)) return "#272729";
  if (/white|carrara|თეთრი|calacatta/.test(k)) return "#eeeae4";
  if (/emperador|brown|ყავისფერი/.test(k)) return "#80604e";
  if (/travert|beige|cream/.test(k)) return "#d8bf9c";
  if (/green|verde|მწვანე/.test(k)) return "#446458";
  if (/grey|gray|ნაცრისფერი/.test(k)) return "#848889";
  return palette[
    name
      ? Array.from(name).reduce(
          (x, c) => (x * 31 + c.charCodeAt(0)) % palette.length,
          1,
        )
      : i % palette.length
  ];
}
