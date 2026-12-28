import { it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SlabQr } from "./slab-qr";
it("renders a self-contained QR code for the warehouse scanner", () => {
  vi.stubGlobal("React", React);
  try {
    const markup = renderToStaticMarkup(<SlabQr value="SLB-26-000018" />);
    expect(markup).toContain("<svg");
    expect(markup).toContain("QR · SLB-26-000018");
    expect(markup).toContain("<path");
  } finally {
    vi.unstubAllGlobals();
  }
});
