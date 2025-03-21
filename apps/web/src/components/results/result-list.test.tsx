import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makePlace } from "@/test/place";
import { renderInApp } from "@/test/render";
import { ResultList } from "./result-list";
import { ResultRow } from "./result-row";

const props = {
  label: "Results",
  places: [makePlace({ id: 1 })],
  loading: false,
  empty: null,
  activeId: null,
  hoveredId: null,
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

describe("ResultRow", () => {
  it("is the current row for the keyboard cursor only, not for a hovered pin", () => {
    const row = (active: boolean, hovered: boolean) => (
      <ResultRow
        place={makePlace({ id: 1, name: "Alpha" })}
        index={0}
        active={active}
        hovered={hovered}
        selecting={false}
        picked={false}
        onPick={() => {}}
        onOpen={() => {}}
        onHover={() => {}}
      />
    );
    const { rerender } = renderInApp(<ul>{row(false, true)}</ul>);
    expect(screen.getByRole("button", { name: "Alpha" })).not.toHaveAttribute("aria-current");
    rerender(<ul>{row(true, false)}</ul>);
    expect(screen.getByRole("button", { name: "Alpha" })).toHaveAttribute("aria-current", "true");
  });
});
