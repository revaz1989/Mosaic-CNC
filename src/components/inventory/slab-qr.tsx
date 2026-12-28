import bwipjs from "bwip-js/node";
export function SlabQr({ value }: { value: string }) {
  const svg = bwipjs.toSVG({
    bcid: "qrcode",
    text: value,
    scale: 2,
    paddingwidth: 5,
    paddingheight: 5,
    backgroundcolor: "FFFFFF",
  });
  return (
    <span
      className="inline-block shrink-0 [&_svg]:size-20"
      role="img"
      aria-label={"QR · " + value}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
