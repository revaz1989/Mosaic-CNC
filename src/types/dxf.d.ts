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
  export interface DxfEntity {
    type?: string;
    /** Layer name the entity belongs to (DXF group code 8). */
    layer?: string;
    [key: string]: unknown;
  }
  export function parseString(text: string): DxfParsed;
  export function toPolylines(parsed: DxfParsed): DxfPolylines;
  export function toSVG(parsed: DxfParsed): string;
  /**
   * Flatten blocks/inserts to a flat entity list. `toPolylines` maps over this
   * same list in order, so denormalise(parsed)[i] is the source entity for
   * toPolylines(parsed).polylines[i] — used to recover each polyline's layer.
   */
  export function denormalise(parsed: DxfParsed): DxfEntity[];
}
