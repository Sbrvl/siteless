import { describe, expect, it } from "vitest";
import { isTyping } from "./plan-preview";

const el = (tag: string) => document.createElement(tag);

describe("isTyping", () => {
  it("leaves Enter to text fields, selects, buttons, links and editable content", () => {
    for (const tag of ["input", "textarea", "select", "button", "a"]) expect(isTyping(el(tag))).toBe(true);
    const editable = el("div");
    editable.contentEditable = "true";
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(isTyping(editable)).toBe(true);
  });

  it("lets Enter start the run from page regions whose tag merely contains one of those names", () => {
    for (const tag of ["main", "span", "label", "table", "nav", "body"])
      expect(isTyping(el(tag))).toBe(false);
  });
});
