import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import * as pipeline from "@/lib/api/pipeline";
import { useSelectionExport } from "./export-menu";

afterEach(() => vi.restoreAllMocks());

describe("useSelectionExport", () => {
  it("is busy while the export runs and ignores a second click meanwhile", async () => {
    let finish: (value: { file: Blob; name: string }) => void = () => {};
    const post = vi
      .spyOn(pipeline, "exportSelection")
      .mockReturnValue(new Promise((resolve) => (finish = resolve)));
    URL.createObjectURL = vi.fn(() => "blob:file");
    URL.revokeObjectURL = vi.fn();
    const { result } = renderHook(() => useSelectionExport());

    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.run([1, 2], "csv");
    });
    expect(result.current.exporting).toBe(true);
    await act(() => result.current.run([1, 2], "csv"));
    expect(post).toHaveBeenCalledOnce();

    await act(async () => {
      finish({ file: new Blob([]), name: "siteless-pipeline-selection.csv" });
      await first;
    });
    expect(result.current.exporting).toBe(false);
  });

  it("exports places picked in Find outside the CRM when asked, with crm false in the body", async () => {
    const post = vi
      .spyOn(api, "POST")
      .mockResolvedValue({ data: new Blob([]), error: undefined, response: new Response() } as never);
    URL.createObjectURL = vi.fn(() => "blob:file");
    URL.revokeObjectURL = vi.fn();
    const { result } = renderHook(() => useSelectionExport());
    await act(() => result.current.run([5], "json", { crm: false }));
    expect(post).toHaveBeenCalledWith("/pipeline/export", {
      params: { query: { format: "json" } },
      body: { ids: [5], crm: false },
      parseAs: "blob",
    });
  });
});
