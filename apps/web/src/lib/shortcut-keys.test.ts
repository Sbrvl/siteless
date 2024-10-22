import { describe, expect, it } from "vitest";
import { keyAction } from "./shortcut-keys";

describe("keyAction", () => {
  it("maps single keys", () => {
    expect(keyAction("j", false).action).toEqual({ type: "step", by: 1 });
    expect(keyAction("k", false).action).toEqual({ type: "step", by: -1 });
    expect(keyAction("3", false).action).toEqual({ type: "status", status: "meeting" });
    expect(keyAction("5", false).action).toEqual({ type: "status", status: "lost" });
    expect(keyAction("x", false).action).toEqual({ type: "select" });
    expect(keyAction("q", false).action).toBeNull();
  });

  it("reads g then m, p or l as a go-to", () => {
    expect(keyAction("g", false)).toEqual({ action: null, afterG: true });
    expect(keyAction("p", true)).toEqual({ action: { type: "go", to: "/pipeline" }, afterG: false });
    expect(keyAction("l", true).action).toEqual({ type: "go", to: "/lists" });
    expect(keyAction("m", true).action).toEqual({ type: "go", to: "/" });
  });

  it("drops the sequence on any other key after g", () => {
    expect(keyAction("j", true)).toEqual({ action: null, afterG: false });
  });
});
