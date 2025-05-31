import { describe, expect, it } from "vitest";
import { isTextEntry, isTyping } from "./keyboard";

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

describe("isTextEntry", () => {
  it("keeps single-letter shortcuts out of text fields only", () => {
    for (const tag of ["input", "textarea", "select"]) expect(isTextEntry(el(tag))).toBe(true);
    for (const tag of ["button", "a", "li", "body"]) expect(isTextEntry(el(tag))).toBe(false);
  });

  it("lets letter shortcuts through checkboxes, so x and j work with a row's box focused", () => {
    const box = el("input") as HTMLInputElement;
    box.type = "checkbox";
    expect(isTextEntry(box)).toBe(false);
  });
});
