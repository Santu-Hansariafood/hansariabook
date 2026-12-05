import { describe, expect, it } from "vitest";
import { extractErrorMessage } from "./errorHandler";

describe("extractErrorMessage", () => {
  it("adds a safe reference ID to server errors", () => {
    expect(
      extractErrorMessage({
        response: {
          status: 500,
          data: { message: "Internal server error", requestId: "req-123" },
        },
      }),
    ).toBe("Internal server error (Reference ID: req-123)");
  });

  it("does not expose reference IDs for client errors or malformed IDs", () => {
    expect(
      extractErrorMessage({
        response: {
          status: 400,
          data: { message: "Invalid request", requestId: "req-123" },
        },
      }),
    ).toBe("Invalid request");
    expect(
      extractErrorMessage({
        response: {
          status: 500,
          data: { message: "Internal server error", requestId: "hidden value" },
        },
      }),
    ).toBe("Internal server error");
  });
});
