import { describe, expect, it } from "vitest";
import { mailtoHref } from "./pitches";

describe("mailtoHref", () => {
  it("carries subject and body, spaces and line breaks encoded for mail apps", () => {
    const href = mailtoHref({ subject: "A site for Plomberie Test", body: "Hello,\nA + B & C" });
    expect(href).toBe(
      "mailto:?subject=A%20site%20for%20Plomberie%20Test&body=Hello%2C%0AA%20%2B%20B%20%26%20C",
    );
  });
});
