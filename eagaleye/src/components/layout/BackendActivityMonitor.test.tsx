// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BackendActivityMonitor from "./BackendActivityMonitor";

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));

vi.mock("../../services/api", () => ({
  api: { get: getMock },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
  getMock.mockReset().mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("BackendActivityMonitor", () => {
  it("sends liveness checks while the user is active", async () => {
    render(<BackendActivityMonitor />);
    fireEvent.keyDown(document, { key: "a" });

    expect(getMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });

    expect(getMock).toHaveBeenCalledTimes(2);
    expect(getMock).toHaveBeenNthCalledWith(1, "/health", { timeout: 10_000 });
  });

  it("stops liveness checks after the user has been inactive", async () => {
    render(<BackendActivityMonitor />);
    fireEvent.pointerMove(document);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6 * 60_000);
    });
    const callsAfterInactivity = getMock.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(callsAfterInactivity).toBeGreaterThan(0);
    expect(getMock).toHaveBeenCalledTimes(callsAfterInactivity);
  });
});
