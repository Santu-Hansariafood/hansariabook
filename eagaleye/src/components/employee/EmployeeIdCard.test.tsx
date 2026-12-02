// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EmployeeIdCard from "./EmployeeIdCard";
import type { Employee } from "../../types";

vi.mock("../../services/employeeService", () => ({
  employeeService: {
    getFaceProfile: vi.fn().mockResolvedValue({
      hasFaceProfile: false,
      consentAt: null,
      profileImageUrl: null,
    }),
    updateProfilePhoto: vi.fn(),
  },
}));

import { employeeService } from "../../services/employeeService";

vi.mock("../../services/companyBrandingService", () => ({
  companyBrandingService: {
    get: vi.fn().mockResolvedValue({
      id: "company-1",
      name: "Example Company",
      tagline: "People first",
      address: "77 Example Road,\nSector 4, Kolkata, West Bengal 700001",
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
  emergencyContactNumber: "9876543211",
  bloodGroup: "AB+",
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

beforeEach(() => {
  vi.mocked(employeeService.getFaceProfile).mockResolvedValue({
    hasFaceProfile: false,
    consentAt: null,
    profileImageUrl: null,
  });
  vi.mocked(employeeService.updateProfilePhoto).mockResolvedValue({
    profilePhoto: "https://example.com/updated-photo.jpg",
    faceProfile: {
      hasFaceProfile: true,
      consentAt: "2026-12-01T00:00:00.000Z",
      profileImageUrl: "https://example.com/face-photo.jpg",
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EmployeeIdCard", () => {
  it("renders CR80 front and back with a Code 128 barcode", async () => {
    render(
      <EmployeeIdCard
        employee={employee}
        designation="Engineer"
        department="Technology"
        branch="Main office"
        canCustomize
        canUpdateFaceProfile
        onPhotoUpdated={() => {}}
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
    expect(
      screen.getByText("Employee mobile:").parentElement,
    ).toHaveTextContent(
      "9876543210",
    );
    expect(
      screen.getByText("Employee email:").parentElement,
    ).toHaveTextContent(
      "employee@example.com",
    );
    expect(screen.getByText("Emergency:").parentElement).toHaveTextContent(
      "9876543211",
    );
    expect(screen.getByText("Blood:").parentElement).toHaveTextContent("AB+");
    expect(
      screen.getByText("Office address").nextElementSibling,
    ).toHaveTextContent(
      "77 Example Road, Sector 4, Kolkata, West Bengal 700001",
    );
    expect(screen.queryByText("1234567890")).not.toBeInTheDocument();
    expect(screen.queryByText("hello@example.com")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("ID card orientation"), {
      target: { value: "portrait" },
    });
    expect(
      screen.getByRole("article", { name: "Front of employee ID card" }),
    ).toHaveStyle({ width: "53.98mm", height: "85.6mm" });
    expect(
      screen.getByRole("article", { name: "Back of employee ID card" }),
    ).toHaveAttribute("data-orientation", "portrait");
    fireEvent.change(screen.getByLabelText("ID card color"), {
      target: { value: "#cc0000" },
    });
    expect(
      screen
        .getByRole("article", { name: "Front of employee ID card" })
        .querySelector(".employee-id-card-header"),
    ).toHaveStyle({ backgroundColor: "#cc0000" });

    const barcode = screen.getByRole("img", {
      name: "Barcode for employee EMP001",
    });
    await waitFor(() => {
      expect(barcode.querySelectorAll("rect").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Print front and back")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Both sides print centered on one A4 page at 100% / actual size.",
      ),
    ).toBeInTheDocument();
  });

  it("uses a printable photo placeholder when no employee photo exists", async () => {
    render(
      <EmployeeIdCard
        employee={{
          ...employee,
          profilePhoto: undefined,
          email: "",
        }}
        designation="Engineer"
        department="Technology"
        branch="Main office"
        canUpdateFaceProfile={false}
        onPhotoUpdated={() => {}}
        onClose={() => {}}
      />,
    );

    expect(
      await screen.findByText(
        "No employee photo is available. A placeholder will be printed.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("No photo")).toBeInTheDocument();
    expect(screen.queryByText("Employee email:")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("ID card orientation"),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Print front and back" }),
      ).toBeEnabled();
    });
  });

  it("updates the employee photo and face reference only after consent", async () => {
    const updated = vi.mocked(employeeService.updateProfilePhoto);
    const onPhotoUpdated = vi.fn();
    vi.mocked(employeeService.getFaceProfile).mockResolvedValue({
      hasFaceProfile: true,
      consentAt: "2026-11-01T00:00:00.000Z",
      profileImageUrl: "https://example.com/face-photo.jpg",
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn().mockReturnValue("blob:employee-photo"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    const file = new File(["photo"], "employee.jpg", { type: "image/jpeg" });

    render(
      <EmployeeIdCard
        employee={employee}
        designation="Engineer"
        department="Technology"
        branch="Main office"
        canUpdateFaceProfile
        onPhotoUpdated={onPhotoUpdated}
        onClose={() => {}}
      />,
    );

    const consentCheckbox = screen.getByRole("checkbox");
    await waitFor(() => expect(consentCheckbox).toBeEnabled());
    fireEvent.change(
      screen.getByLabelText("Choose employee photo for ID card and profile"),
      { target: { files: [file] } },
    );
    const saveButton = screen.getByRole("button", {
      name: "Save employee photo",
    });
    expect(saveButton).toBeDisabled();
    fireEvent.click(consentCheckbox);
    await waitFor(() => expect(saveButton).toBeEnabled());
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updated).toHaveBeenCalledWith("employee-1", file, true);
      expect(onPhotoUpdated).toHaveBeenCalledWith(
        "https://example.com/updated-photo.jpg",
      );
    });
  });
});
