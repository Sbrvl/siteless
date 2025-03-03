import { screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moveCards, type Card, type Stage } from "@/lib/api/board";
import { makeBoard, makePlace } from "@/test/place";
import { renderInApp } from "@/test/render";
import { Board } from "./board";

const alpha = makePlace({ id: 1, name: "Alpha", score: 90 });
const bravo = makePlace({ id: 2, name: "Bravo", score: 80 });
const charlie = makePlace({ id: 3, name: "Charlie", status: "won" });

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

function renderBoard() {
  const board = makeBoard([alpha, bravo, charlie], { won: "more" });
  board.columns[3].count = 4;
  const onMove = vi.fn();
  const onToggleSelect = vi.fn();
  const onLoadMore = vi.fn();
  renderInApp(
    <Board
      board={board}
      today="2026-12-19"
      selected={new Set()}
      loading={new Set()}
      onLoadMore={onLoadMore}
      onMove={onMove}
      onToggleSelect={onToggleSelect}
    />,
  );
  return { onMove, onToggleSelect, onLoadMore, user: userEvent.setup() };
}

describe("Board", () => {
  it("shows five neutral columns with their counts", () => {
    renderBoard();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["New2", "Contacted0", "Meeting0", "Won4", "Lost0"]);
  });

  it("moves the focused card with keys 1 to 5 and selects it with x", async () => {
    const { onMove, onToggleSelect, user } = renderBoard();
    screen.getByRole("link", { name: "Alpha" }).focus();
    await user.keyboard("3");
    expect(onMove).toHaveBeenCalledWith(alpha, "meeting");
    await user.keyboard("x");
    expect(onToggleSelect).toHaveBeenCalledWith(alpha);
  });

  it("walks a column with j and k too, as on the map", async () => {
    const { user } = renderBoard();
    screen.getByRole("link", { name: "Alpha" }).focus();
    await user.keyboard("j");
    expect(screen.getByRole("link", { name: "Bravo" })).toHaveFocus();
    await user.keyboard("k");
    expect(screen.getByRole("link", { name: "Alpha" })).toHaveFocus();
  });

  it("describes each card's link with how to move it", () => {
    renderBoard();
    expect(screen.getByRole("link", { name: "Alpha" })).toHaveAccessibleDescription(/press 1 to 5/);
  });

  it("walks the cards with the arrows", async () => {
    const { user } = renderBoard();
    screen.getByRole("link", { name: "Alpha" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("link", { name: "Bravo" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("link", { name: "Charlie" })).toHaveFocus();
  });

  it("moves a card from its Move to menu, whose own keys stay in the menu", async () => {
    const { onMove, user } = renderBoard();
    await user.click(screen.getByRole("button", { name: "Move Bravo" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /New/ })).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("2");
    expect(onMove).not.toHaveBeenCalled();
    await user.click(within(menu).getByRole("menuitem", { name: /Won/ }));
    expect(onMove).toHaveBeenCalledWith(bravo, "won");
  });

  it("offers the next page of a column that has more", async () => {
    const { onLoadMore, user } = renderBoard();
    await user.click(screen.getByRole("button", { name: "Show 3 more of 3" }));
    expect(onLoadMore).toHaveBeenCalledWith("won");
  });
});

/** A board whose moves land, as on the page, so focus can be checked after the card remounts. */
function LiveBoard() {
  const [board, setBoard] = useState(makeBoard([alpha, bravo, charlie]));
  return (
    <Board
      board={board}
      today="2026-12-19"
      selected={new Set()}
      loading={new Set()}
      onLoadMore={() => {}}
      onMove={(card: Card, stage: Stage) =>
        setBoard((current) => moveCards(current, new Map([[card.id, stage]])))
      }
      onToggleSelect={() => {}}
    />
  );
}

describe("Board focus after a move", () => {
  it("follows the card to its new column after a Move to menu move", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    renderInApp(<LiveBoard />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Move Bravo" }));
    await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: /Won/ }));
    const won = screen.getByRole("region", { name: /^Won/ });
    await waitFor(() => expect(within(won).getByRole("link", { name: "Bravo" })).toHaveFocus());
  });

  it("follows the card after keys 1 to 5", async () => {
    renderInApp(<LiveBoard />);
    const user = userEvent.setup();
    screen.getByRole("link", { name: "Alpha" }).focus();
    await user.keyboard("5");
    const lost = screen.getByRole("region", { name: /^Lost/ });
    await waitFor(() => expect(within(lost).getByRole("link", { name: "Alpha" })).toHaveFocus());
  });
});
