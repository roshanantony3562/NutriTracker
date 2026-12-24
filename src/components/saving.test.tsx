// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveNudge, useNudge } from "./saving";

describe("save nudge", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("redraws while a save is pending, and only then", () => {
    let draws = 0;
    render(
      <Profiler id="n" onRender={() => void draws++}>
        <SaveNudge />
      </Profiler>,
    );
    const { rerender } = renderHook(({ pending }) => useNudge(pending), { initialProps: { pending: false } });
    const wait = () => act(() => void vi.advanceTimersByTime(1000));
    const start = draws;
    wait();
    expect(draws).toBe(start);
    rerender({ pending: true });
    wait();
    expect(draws).toBeGreaterThan(start);
    rerender({ pending: false });
    const after = draws;
    wait();
    expect(draws).toBe(after);
  });
});
