import { describe, expect, it } from "vitest";
import {
  searchKey,
  areaOfView,
  areaPlanHref,
  hrefWith,
  pillsParam,
  planHref,
  readShell,
  runHref,
  shellMode,
} from "./shell-url";

const read = (query: string) => readShell(new URLSearchParams(query));

describe("readShell", () => {
  it("defaults to the explorer with leads only and best match", () => {
    expect(read("")).toEqual({
      run: null,
      niche: "",
      where: "",
      area: null,
      shape: null,
      place: null,
      status: null,
      pills: { leads: true, rated: false, phone: false, fresh: false },
      sort: "best",
      bbox: null,
    });
    expect(shellMode(read(""))).toBe("explore");
  });

  it("reads a run with an open place, pills, sort and viewport", () => {
    const state = read("run=abc&place=42&f=all,rated,phone&sort=rating&bbox=-73.9,45.4,-73.4,45.7");
    expect(state).toMatchObject({
      run: "abc",
      place: 42,
      pills: { leads: false, rated: true, phone: true, fresh: false },
      sort: "rating",
      bbox: [-73.9, 45.4, -73.4, 45.7],
    });
    expect(shellMode(state)).toBe("run");
  });

  it("reads a plan by place name or by area", () => {
    expect(shellMode(read("niche=plumbers&where=Laval"))).toBe("plan");
    expect(read("niche=plumbers&area=45.5,-73.6,12").area).toEqual({ lat: 45.5, lng: -73.6, radius_km: 12 });
  });

  it.each([
    ["place=-3", "place", null],
    ["place=abc", "place", null],
    ["status=skipped", "status", null],
    ["sort=random", "sort", "best"],
    ["bbox=1,2,3", "bbox", null],
    ["bbox=0,50,10,40", "bbox", null],
    ["area=45,-73,80", "area", null],
    ["area=95,-73,5", "area", null],
  ] as const)("drops a malformed %s", (query, key, value) => {
    expect(read(query)[key]).toEqual(value);
  });
});

describe("hrefs", () => {
  it("sets and removes parameters on the current URL", () => {
    const params = new URLSearchParams("run=abc&place=4");
    expect(hrefWith(params, { place: null, sort: "rating" })).toBe("/?run=abc&sort=rating");
    expect(hrefWith(params, { run: null, place: null })).toBe("/");
  });

  it("writes only non-default pills", () => {
    expect(pillsParam({ leads: true, rated: false, phone: false, fresh: false })).toBeNull();
    expect(pillsParam({ leads: false, rated: true, phone: false, fresh: true })).toBe("all,rated,fresh");
  });

  it("builds plan and run links", () => {
    expect(planHref("plumbers", "Laval, QC")).toBe("/?niche=plumbers&where=Laval%2C+QC");
    expect(areaPlanHref("roofers", { lat: 45.5, lng: -73.6, radius_km: 8 })).toBe(
      "/?niche=roofers&area=45.50000%2C-73.60000%2C8.0",
    );
    expect(runHref("abc")).toBe("/?run=abc");
  });
});

describe("areaOfView", () => {
  it("centres the circle and reaches the nearer edge", () => {
    const area = areaOfView([-73.8, 45.4, -73.4, 45.6]);
    expect(area.lat).toBeCloseTo(45.5);
    expect(area.lng).toBeCloseTo(-73.6);
    expect(area.radius_km).toBeCloseTo(11.1, 0);
    expect(area.capped).toBe(false);
  });

  it("caps a continent-wide view at 50 km and says so", () => {
    expect(areaOfView([-80, 40, -60, 50])).toMatchObject({ radius_km: 50, capped: true });
  });

  it("crosses the antimeridian", () => {
    expect(Math.abs(areaOfView([170, -10, -170, 10]).lng)).toBeCloseTo(180, 0);
  });
});

describe("searchKey", () => {
  const at = (query: string) => searchKey(readShell(new URLSearchParams(query)));
  it("names the search on screen: a run, a plan, or the explorer", () => {
    expect(at("run=r1&place=4&f=rated")).toBe("run:r1");
    expect(at("run=r2")).not.toBe(at("run=r1"));
    expect(at("niche=plumbers&where=Laval")).not.toBe(at("niche=plumbers&where=Lisbon"));
    expect(at("niche=plumbers&area=45.5,-73.6,5.0")).not.toBe(at("niche=plumbers&area=45.6,-73.6,5.0"));
    expect(at("bbox=1,2,3,4&status=won")).toBe("explore");
  });
});

describe("shapes", () => {
  const shape = [
    { lat: 45.5, lng: -73.8 },
    { lat: 45.5, lng: -73.66 },
    { lat: 45.6, lng: -73.7 },
  ];
  const area = { lat: 45.55, lng: -73.73, radius_km: 7.5 };

  it("round-trips a drawn shape through a plan link and a run link", () => {
    const plan = new URL(areaPlanHref("roofers", area, shape), "http://x").searchParams;
    expect(readShell(plan)).toMatchObject({ niche: "roofers", area, shape });
    const run = new URL(runHref("abc", shape), "http://x").searchParams;
    expect(readShell(run)).toMatchObject({ run: "abc", shape });
    expect(runHref("abc")).toBe("/?run=abc");
  });

  it("drops a malformed shape", () => {
    expect(read("shape=45.5,-73.8;45.6,-73.7").shape).toBeNull();
    expect(read("shape=45.5,-73.8;45.6,-73.7;95,-73").shape).toBeNull();
    expect(read("shape=a,b;c,d;e,f").shape).toBeNull();
    expect(read("shape=,;,;,").shape).toBeNull();
    expect(read("shape=1,;2,;3,").shape).toBeNull();
    expect(read("area=45.5,,5").area).toBeNull();
  });

  it("makes a new shape a new search, so the map frames it again", () => {
    const one = readShell(new URL(areaPlanHref("roofers", area, shape), "http://x").searchParams);
    const two = readShell(
      new URL(areaPlanHref("roofers", area, shape.slice(1).concat(shape[0])), "http://x").searchParams,
    );
    expect(searchKey(one)).not.toBe(searchKey(two));
  });
});
