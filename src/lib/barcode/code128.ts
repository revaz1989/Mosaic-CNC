import bwipjs from "bwip-js/node";

/** Render a Code 128 linear barcode as an inline SVG string. */
export function generateCode128Svg(text: string): string {
  return bwipjs.toSVG({
    bcid: "code128",
    text,
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: "center",
  });
}
