import { afterEach, describe, expect, it, vi } from "vitest";
import { api, refreshAuthSession } from "./api";

describe("refreshAuthSession", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shares one refresh request between concurrent callers", async () => {
    const responseData = {
      success: true,
      data: {
        token: "access-token",
        user: {
          _id: "user-id",
          name: "Test User",
          email: "test@example.com",
          role: "employee",
          isActive: true,
        },
      },
    };
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValue({ data: responseData } as never);
    const setItem = vi.fn();
    vi.stubGlobal("localStorage", { setItem });

    const first = refreshAuthSession();
    const second = refreshAuthSession();

    expect(post).toHaveBeenCalledOnce();
    await expect(Promise.all([first, second])).resolves.toEqual([
      responseData.data,
      responseData.data,
    ]);
    expect(setItem).toHaveBeenCalledWith("authToken", "access-token");
  });
});
