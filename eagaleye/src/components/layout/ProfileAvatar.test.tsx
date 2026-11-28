// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProfileAvatar, { getNameInitials } from "./ProfileAvatar";

afterEach(cleanup);

describe("ProfileAvatar", () => {
  it("uses uppercase initials from the first and last names", () => {
    expect(getNameInitials("  mary jane watson ")).toBe("MW");
    render(<ProfileAvatar name="mary jane watson" />);
    expect(screen.getByText("MW")).toBeInTheDocument();
  });

  it("shows the profile photo when one is available", () => {
    render(
      <ProfileAvatar
        name="Mary Watson"
        profilePhoto="https://example.com/profile.jpg"
      />,
    );

    expect(
      screen.getByRole("img", { name: "Mary Watson profile photo" }),
    ).toHaveAttribute("src", "https://example.com/profile.jpg");
  });

  it("falls back to initials when the photo fails to load", () => {
    render(
      <ProfileAvatar
        name="Mary Watson"
        profilePhoto="https://example.com/missing.jpg"
      />,
    );

    fireEvent.error(
      screen.getByRole("img", { name: "Mary Watson profile photo" }),
    );

    expect(screen.getByText("MW")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
