import { afterEach, describe, expect, it } from "vitest";
import { rememberShape, shapeOf } from "./run-shapes";

const shape = [
  { lat: 45.5, lng: -73.7 },
  { lat: 45.5, lng: -73.5 },
  { lat: 45.6, lng: -73.6 },
];

afterEach(() => localStorage.clear());

describe("run shapes", () => {
  it("remembers the shape a run was drawn as", () => {
    rememberShape("run-1", shape);
    expect(shapeOf("run-1")).toEqual(shape);
    expect(shapeOf("run-2")).toBeNull();
  });

  it("treats a corrupt entry as no shape", () => {
    localStorage.setItem("siteless:run-shapes", "{not json");
    expect(shapeOf("run-1")).toBeNull();
    localStorage.setItem("siteless:run-shapes", JSON.stringify({ "run-1": "1,2" }));
    expect(shapeOf("run-1")).toBeNull();
  });
});
