// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InputField } from "./Field";

afterEach(cleanup);

describe("InputField number controls", () => {
  it("prevents up and down arrow keys from changing the value", () => {
    render(<InputField aria-label="Quantity" type="number" defaultValue={5} />);
    const input = screen.getByRole("spinbutton", { name: "Quantity" });

    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(false);
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(false);
    expect(input).toHaveValue(5);
  });

  it("blurs number inputs on mouse wheel", () => {
    render(<InputField aria-label="Quantity" type="number" defaultValue={5} />);
    const input = screen.getByRole("spinbutton", { name: "Quantity" });
    input.focus();

    fireEvent.wheel(input);

    expect(input).not.toHaveFocus();
    expect(input).toHaveValue(5);
  });
});
