// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import EmployeeIdCard from "./EmployeeIdCard";
import type { Employee } from "../../types";

vi.mock("../../services/companyBrandingService", () => ({
  companyBrandingService: {
    get: vi.fn().mockResolvedValue({
      id: "company-1",
      name: "Example Company",
      tagline: "People first",
      address: "Example Street",
      email: "hello@example.com",
      phone: "1234567890",
      logoUrl: "",
    }),
  },
}));

const employee: Employee = {
  _id: "employee-1",
  tenantId: "company-1",
  employeeCode: "EMP001",
  name: "Example Employee",
  mobile: "9876543210",
  email: "employee@example.com",
  profilePhoto: "data:image/png;base64,AA==",
  joiningDate: "2024-01-15",
  branchId: "branch-1",
  departmentId: "department-1",
  designationId: "designation-1",
  shiftId: "shift-1",
  employmentType: "FULL_TIME",
  status: "ACTIVE",
  isActive: true,
};

afterEach(cleanup);

describe("EmployeeIdCard", () => {
  it("renders CR80 front and back with a Code 128 barcode", async () => {
    render(
      <EmployeeIdCard
        employee={employee}
        designation="Engineer"
        department="Technology"
        branch="Main office"
        onClose={() => {}}
      />,
    );

    expect(await screen.findAllByText("Example Company")).toHaveLength(2);
    expect(
      screen.getByRole("article", { name: "Front of employee ID card" }),
    ).toHaveStyle({ width: "85.6mm", height: "53.98mm" });
    expect(
      screen.getByRole("article", { name: "Back of employee ID card" }),
    ).toHaveStyle({ width: "85.6mm", height: "53.98mm" });

    const barcode = screen.getByRole("img", {
      name: "Barcode for employee EMP001",
    });
    await waitFor(() => {
      expect(barcode.querySelectorAll("rect").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Print front and back")).toBeInTheDocument();
  });

  it("uses a printable photo placeholder when no employee photo exists", async () => {
    render(
      <EmployeeIdCard
        employee={{ ...employee, profilePhoto: undefined }}
        designation="Engineer"
        department="Technology"
        branch="Main office"
        onClose={() => {}}
      />,
    );

    expect(
      await screen.findByText(
        "No employee photo is available. A placeholder will be printed.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("No photo")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Print front and back" }),
      ).toBeEnabled();
    });
  });
});
