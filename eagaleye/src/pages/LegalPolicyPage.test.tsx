// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import LegalPolicyPage from "./LegalPolicyPage";

afterEach(cleanup);

describe("LegalPolicyPage", () => {
  it("renders privacy content, retention details, and review placeholders", () => {
    render(<LegalPolicyPage slug="privacy-policy" />);

    expect(
      screen.getByRole("heading", { name: "Privacy Policy" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/after 90 days/i)).toBeInTheDocument();
    expect(screen.getByText(/replace bracketed placeholders/i)).toBeInTheDocument();
  });

  it("renders the employee offboarding document", () => {
    render(<LegalPolicyPage slug="employee-exit-policy" />);

    expect(
      screen.getByRole("heading", { name: "Employee Exit Policy" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/return organization property/i)).toBeInTheDocument();
  });
});
