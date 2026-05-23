import { describe, it, expect } from "vitest";
import en from "../messages/en.json";
import ka from "../messages/ka.json";

type Json = { [key: string]: string | Json };

function keyPaths(obj: Json, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "object" && value !== null
      ? keyPaths(value as Json, path)
      : [path];
  });
}

describe("translation completeness", () => {
  const enKeys = keyPaths(en as Json).sort();
  const kaKeys = keyPaths(ka as Json).sort();

  it("Georgian (ka) defines exactly the same keys as English (en)", () => {
    expect(kaKeys).toEqual(enKeys);
  });

  it("has no empty translation values", () => {
    for (const messages of [en, ka]) {
      const values = keyPaths(messages as Json).map((path) =>
        path.split(".").reduce<unknown>((acc, k) => (acc as Json)[k], messages),
      );
      for (const value of values) {
        expect(String(value).trim().length).toBeGreaterThan(0);
      }
    }
  });
});
