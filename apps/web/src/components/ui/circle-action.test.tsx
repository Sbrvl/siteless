import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Copy, Map, Phone } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { CircleAction } from "./circle-action";

describe("CircleAction", () => {
  it("is a link when it has an href, named by its visible label", () => {
    render(<CircleAction label="Call" icon={Phone} primary href="tel:+15145550140" />);
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+15145550140");
  });

  it("opens links that leave siteless in a new tab without an opener", () => {
    render(<CircleAction label="Open in Maps" icon={Map} href="https://maps.example.com/?cid=1" external />);
    const link = screen.getByRole("link", { name: "Open in Maps" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("is a button otherwise, and a disabled one cannot be used", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<CircleAction label="Copy" icon={Copy} onClick={onClick} />);
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<CircleAction label="Call" icon={Phone} href="tel:+1" disabled onClick={onClick} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Call" })).toBeDisabled();
  });
});

describe("CircleAction disabled", () => {
  it("draws a disabled primary as one grey circle, not white on white", () => {
    render(<CircleAction label="Call" icon={Phone} primary disabled />);
    const circle = screen.getByRole("button", { name: "Call" }).querySelector("span");
    expect(circle).toHaveClass("bg-surface-3", "text-fg-disabled");
    expect(circle).not.toHaveClass("bg-action");
    expect(circle).not.toHaveClass("text-on-action");
  });
});
