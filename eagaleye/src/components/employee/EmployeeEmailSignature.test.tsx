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
import EmployeeEmailSignature from "./EmployeeEmailSignature";
import type { Employee } from "../../types";

const { postMock, showToastMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  showToastMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: { post: postMock },
}));

vi.mock("../../context/ToastContext", () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

afterEach(cleanup);

const employee: Employee = {
  _id: "employee-1",
  tenantId: "tenant-1",
  employeeCode: "EMP-101",
  name: "Alex Employee",
  mobile: "+91 9876543210",
  email: "alex@example.com",
  joiningDate: "2025-01-01",
  branchId: "branch-1",
  departmentId: "department-1",
  designationId: "designation-1",
  shiftId: "shift-1",
  employmentType: "FULL_TIME",
  status: "ACTIVE",
  isActive: true,
};

const signaturePreview = {
  to: "alex@example.com",
  subject: "Hansaria Book email signature",
  html: "<p>Signature preview</p>",
  signatureHtml: "<p>Alex Employee</p>",
  signatureText: "Alex Employee",
};

beforeEach(() => {
  postMock.mockReset();
  showToastMock.mockReset();
  postMock.mockImplementation((url: string) =>
    url.endsWith("/preview")
      ? Promise.resolve({ data: { data: signaturePreview } })
      : Promise.resolve({ data: { message: "Email signature sent." } }),
  );
});

describe("EmployeeEmailSignature", () => {
  it("requires review before sending the employee signature", async () => {
    const onClose = vi.fn();
    render(<EmployeeEmailSignature employee={employee} onClose={onClose} />);

    await screen.findByTitle("Alex Employee email signature email preview");
    const sendButton = screen.getByRole("button", {
      name: /send to employee/i,
    });
    expect(sendButton).toBeDisabled();

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /i reviewed this signature/i,
      }),
    );
    expect(sendButton).toBeEnabled();
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(postMock).toHaveBeenLastCalledWith(
        "/api/employees/employee-1/email-signature",
      );
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/signature email sent to alex@example\.com/i),
    ).toBeInTheDocument();
  });
});
