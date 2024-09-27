import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Tab, TabList, TabPanel, Tabs } from "./tabs";

describe("Tabs", () => {
  it("switches panels with the arrow keys and names each panel by its tab", async () => {
    render(
      <Tabs defaultValue="overview">
        <TabList aria-label="Place">
          <Tab value="overview">Overview</Tab>
          <Tab value="pitch">Pitch</Tab>
          <Tab value="activity">Activity</Tab>
        </TabList>
        <TabPanel value="overview">Address and phone</TabPanel>
        <TabPanel value="pitch">Drafted pitch</TabPanel>
        <TabPanel value="activity">Calls and notes</TabPanel>
      </Tabs>,
    );
    expect(screen.getByRole("tablist", { name: "Place" })).toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "Overview" })).toHaveTextContent("Address and phone");
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Pitch" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Pitch" })).toHaveTextContent("Drafted pitch");
  });
});
