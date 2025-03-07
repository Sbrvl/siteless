import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import type { Pitch } from "@/lib/api/pitches";
import { makePlace } from "@/test/place";
import { renderInApp } from "@/test/render";
import { PitchTab, pitchSource, pitchText } from "./pitch-tab";

const place = makePlace({ id: 7, name: "Plomberie Exemple", presence: "none" });
const email: Pitch = {
  channel: "email",
  subject: "A website for Plomberie Exemple",
  body: "Bonjour,\nVotre fiche a 4,8 étoiles.",
  talking_points: [],
  language: "fr",
  drafter: "template",
  notes: [],
  place_id: 7,
  created_at: new Date().toISOString(),
};
const call: Pitch = {
  ...email,
  channel: "call",
  subject: "",
  body: "Hi, is this Plomberie Exemple?",
  talking_points: ["You have 132 reviews", "No website", "A site in a week"],
  language: "en",
  drafter: "llm",
  notes: ["German is not supported yet; this is in English."],
};

type Answer = { data?: unknown; error?: unknown; status: number };
const answer = ({ data, error, status }: Answer) =>
  Promise.resolve({ data, error, response: new Response(null, { status }) } as never);

afterEach(() => vi.restoreAllMocks());

describe("pitchText and pitchSource", () => {
  it("puts the subject over an email and the points under a call", () => {
    expect(pitchText(email)).toBe("A website for Plomberie Exemple\n\nBonjour,\nVotre fiche a 4,8 étoiles.");
    expect(pitchText(call)).toBe(
      "Hi, is this Plomberie Exemple?\n\n- You have 132 reviews\n- No website\n- A site in a week",
    );
  });

  it("says who drafted it and in which language", () => {
    expect(pitchSource(email)).toMatch(/^From a template, free · Français · /);
    expect(pitchSource(call)).toMatch(/^Written by the AI model · English · /);
  });
});

describe("PitchTab", () => {
  it("offers a draft when there is none, then shows it with copy, mail and redraft", async () => {
    vi.spyOn(api, "GET").mockImplementation(() => answer({ error: { detail: "No pitch" }, status: 404 }));
    const post = vi.spyOn(api, "POST").mockImplementation(() => answer({ data: email, status: 200 }));
    renderInApp(<PitchTab place={place} />);

    expect(await screen.findByText("No email yet")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "fr");
    await userEvent.click(screen.getByRole("button", { name: "Draft pitch" }));

    expect(post).toHaveBeenCalledWith("/places/{place_id}/pitch", {
      params: { path: { place_id: 7 } },
      body: { channel: "email", language: "fr" },
    });
    const card = await screen.findByRole("article", { name: "Email" });
    expect(card).toHaveTextContent("A website for Plomberie Exemple");
    expect(screen.getByText(/From a template, free · Français/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in mail app" }).getAttribute("href")).toMatch(
      /^mailto:\?subject=A%20website/,
    );
    expect(screen.getByRole("button", { name: "Redraft" })).toBeInTheDocument();
  });

  it("sends no language by default, so the plan's language is used", async () => {
    vi.spyOn(api, "GET").mockImplementation(() => answer({ error: { detail: "No pitch" }, status: 404 }));
    const post = vi.spyOn(api, "POST").mockImplementation(() => answer({ data: call, status: 200 }));
    renderInApp(<PitchTab place={place} />);
    await userEvent.click(screen.getByRole("radio", { name: "Call" }));
    await userEvent.click(await screen.findByRole("button", { name: "Draft pitch" }));
    expect(post.mock.calls[0][1]).toMatchObject({ body: { channel: "call" } });
    expect(await screen.findByText("Points to make")).toBeInTheDocument();
    expect(screen.getByText("German is not supported yet; this is in English.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open in mail app" })).not.toBeInTheDocument();
  });

  it("explains a place with its own website instead of drafting", async () => {
    const get = vi.spyOn(api, "GET");
    renderInApp(<PitchTab place={{ ...place, presence: "has_site" }} />);
    expect(screen.getByText("This place has its own website")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it("treats the API's 409 the same way", async () => {
    vi.spyOn(api, "GET").mockImplementation(() => answer({ error: { detail: "No pitch" }, status: 404 }));
    vi.spyOn(api, "POST").mockImplementation(() =>
      answer({ error: { detail: "Has a website" }, status: 409 }),
    );
    renderInApp(<PitchTab place={place} />);
    await userEvent.click(await screen.findByRole("button", { name: "Draft pitch" }));
    expect(await screen.findByText("This place has its own website")).toBeInTheDocument();
  });

  it("shows a failed draft with a retry", async () => {
    vi.spyOn(api, "GET").mockImplementation(() => answer({ error: { detail: "No pitch" }, status: 404 }));
    vi.spyOn(api, "POST").mockImplementation(() =>
      answer({ error: { detail: "The model timed out" }, status: 502 }),
    );
    renderInApp(<PitchTab place={place} />);
    await userEvent.click(await screen.findByRole("button", { name: "Draft pitch" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not draft the email"));
    expect(screen.getByRole("alert")).toHaveTextContent("The model timed out");
  });
});
