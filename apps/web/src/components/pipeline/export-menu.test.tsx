import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});
