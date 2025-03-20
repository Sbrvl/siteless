import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makePlace } from "@/test/place";
import { ResultList } from "./result-list";

const props = {
  label: "Results",
  places: [makePlace({ id: 1 })],
  loading: false,
  empty: null,
  activeId: null,
  picked: new Set<number>(),
  selecting: false,
  onPick: () => {},
  onOpen: () => {},
  onHover: () => {},
};

describe("ResultList", () => {
  it("leaves room under the last row while the bulk bar covers the end of the list", () => {
    const { rerender } = render(<ResultList {...props} barShown={false} />);
    const scroller = screen.getByRole("list", { name: "Results" }).parentElement!;
    expect(scroller).not.toHaveClass("pb-20");
    rerender(<ResultList {...props} barShown />);
    expect(scroller).toHaveClass("pb-20");
  });
});
