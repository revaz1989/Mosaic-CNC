declare module "dxf" {
  export interface DxfParsed {
    header?: Record<string, unknown>;
    [key: string]: unknown;
  }
  export interface DxfPolyline {
    vertices: [number, number][];
    rgb?: [number, number, number];
  }
  export interface DxfPolylines {
    bbox: { min: { x: number; y: number }; max: { x: number; y: number } };
    polylines: DxfPolyline[];
  }
  export function parseString(text: string): DxfParsed;
  export function toPolylines(parsed: DxfParsed): DxfPolylines;
  export function toSVG(parsed: DxfParsed): string;
}
