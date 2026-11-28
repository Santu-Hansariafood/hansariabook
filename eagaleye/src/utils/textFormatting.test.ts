// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { installTextFormatting, toTitleCase } from "./textFormatting";

describe("display text capitalization", () => {
  it("capitalizes the first letter after spaces, commas, and periods", () => {
    expect(toTitleCase("hANSARIA book, EMPLOYEE Attendance. api key ID")).toBe(
      "Hansaria Book, Employee Attendance. Api Key Id",
    );
  });

  it("formats rendered text and labels without changing form values", () => {
    const root = document.createElement("div");
    root.innerHTML =
      '<p>hANSARIA book</p><input placeholder="enter your EMAIL" value="USER@example.com"><textarea>keep THIS</textarea>';
    const uninstall = installTextFormatting(root);

    expect(root.querySelector("p")?.textContent).toBe("Hansaria Book");
    expect(root.querySelector("input")?.placeholder).toBe("Enter Your Email");
    expect(root.querySelector("input")?.value).toBe("USER@example.com");
    expect(root.querySelector("textarea")?.value).toBe("keep THIS");

    uninstall();
  });

  it("formats content and text attributes added after installation", async () => {
    const root = document.createElement("div");
    const uninstall = installTextFormatting(root);
    const added = document.createElement("span");
    added.textContent = "NEW employee";
    added.setAttribute("aria-label", "view PROFILE");
    root.appendChild(added);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(added.textContent).toBe("New Employee");
    expect(added.getAttribute("aria-label")).toBe("View Profile");
    uninstall();
  });
});
