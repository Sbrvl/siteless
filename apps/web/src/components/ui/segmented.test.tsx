import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Segmented } from "./segmented";
import { Stepper } from "./stepper";
import { STAGES, type Stage } from "./status-tag";

const VIEWS = [
  { value: "map", label: "Map" },
  { value: "pipeline", label: "Pipeline" },
  { value: "lists", label: "Lists" },
] as const;

function Views() {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("map");
  return <Segmented label="View" options={VIEWS} value={view} onValueChange={setView} />;
}

function Stages() {
  const [stage, setStage] = useState<Stage>("new");
  return <Stepper label="Stage" steps={STAGES} value={stage} onValueChange={setStage} />;
}

describe("Segmented", () => {
  it("is a named radio group with one tab stop", () => {
    render(<Views />);
    expect(screen.getByRole("radiogroup", { name: "View" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Map" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Map" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Lists" })).toHaveAttribute("tabindex", "-1");
  });

  it("moves selection and focus together with the arrow keys", async () => {
    render(<Views />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Pipeline" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Pipeline" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Lists" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Lists" })).toBeChecked();
  });

  it("selects on click", async () => {
    render(<Views />);
    await userEvent.click(screen.getByRole("radio", { name: "Lists" }));
    expect(screen.getByRole("radio", { name: "Lists" })).toBeChecked();
  });
});

describe("Stepper", () => {
  it("sets the stage by click and by keyboard, in ink rather than a colour", async () => {
    render(<Stages />);
    expect(screen.getByRole("radiogroup", { name: "Stage" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Meeting" }));
    const meeting = screen.getByRole("radio", { name: "Meeting" });
    expect(meeting).toBeChecked();
    expect(meeting).toHaveClass("bg-ink");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Lost" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Lost" })).toHaveFocus();
  });
});

describe("Stepper with a stage outside its steps", () => {
  it("stays reachable with Tab through its first step", async () => {
    render(<Stepper label="Stage" steps={STAGES.slice(0, 4)} value="lost" onValueChange={() => {}} />);
    await userEvent.tab();
    expect(screen.getByRole("radio", { name: "New" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "New" })).not.toBeChecked();
  });
});
