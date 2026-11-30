// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";

describe("useHighlightTarget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("scrolls once, activates highlight, and ignores freshly allocated itemIds arrays on rerenders", () => {
    const el = document.createElement("div");
    el.id = "comment-c-1";
    document.body.appendChild(el);

    let renderCount = 0;
    const { result, rerender } = renderHook(
      ({ itemIds }: { itemIds: string[] }) => {
        renderCount += 1;
        return useHighlightTarget({
          targetId: "c-1",
          domIdPrefix: "comment-",
          ready: true,
          itemIds,
          durationMs: 3500,
        });
      },
      { initialProps: { itemIds: ["c-1", "c-2"] } },
    );

    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(result.current.highlightedId).toBe("c-1");
    expect(result.current.isHighlighted("c-1")).toBe(true);
    expect(result.current.notFound).toBe(false);

    const rendersAfterHighlight = renderCount;

    // Rerender repeatedly with freshly allocated arrays containing the same matched ID
    rerender({ itemIds: ["c-1", "c-2", "c-3"] });
    rerender({ itemIds: ["c-0", "c-1"] });

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Exactly +2 renders from the 2 rerender() calls — zero extra state churn from the hook
    expect(renderCount).toBe(rendersAfterHighlight + 2);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(result.current.highlightedId).toBe("c-1");

    // Advance remaining durationMs to expire cleanly
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.highlightedId).toBeNull();
    expect(result.current.isHighlighted("c-1")).toBe(false);

    document.body.removeChild(el);
  });

  it("reports notFound: true when target ID is missing from itemIds", () => {
    const { result } = renderHook(() =>
      useHighlightTarget({
        targetId: "c-missing",
        domIdPrefix: "comment-",
        ready: true,
        itemIds: ["c-1", "c-2"],
        durationMs: 3500,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(result.current.highlightedId).toBeNull();
    expect(result.current.notFound).toBe(true);
  });
});
