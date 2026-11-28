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
import { MemoryRouter } from "react-router-dom";
import LeaveApplicationForm from "./LeaveApplicationForm";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: { _id: "admin-1", role: "admin", employeeId: undefined },
  }),
}));

vi.mock("../../context/ToastContext", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../services/employeeService", () => ({
  employeeService: { getAllPages: vi.fn().mockResolvedValue([]) },
}));

const { createTypeMock, getTypesMock } = vi.hoisted(() => ({
  createTypeMock: vi.fn(),
  getTypesMock: vi.fn(),
}));

vi.mock("../../services/leaveService", () => ({
  leaveService: {
    getTypes: getTypesMock,
    createType: createTypeMock,
  },
}));

afterEach(cleanup);

beforeEach(() => {
  getTypesMock.mockResolvedValue([]);
  createTypeMock.mockResolvedValue({
    _id: "leave-type-annual",
    name: "Annual Leave",
    code: "ANNUAL",
    defaultDaysPerYear: 20,
    isActive: true,
  });
});

describe("LeaveApplicationForm", () => {
  it("lets an admin add a leave type and selects it in the dropdown", async () => {
    render(
      <MemoryRouter>
        <LeaveApplicationForm />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: "Apply for leave" });
    fireEvent.click(screen.getByRole("button", { name: "Add leave type" }));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Annual Leave" },
    });
    fireEvent.change(screen.getByLabelText("Code"), {
      target: { value: "ANNUAL" },
    });
    fireEvent.change(screen.getByLabelText("Default days per year"), {
      target: { value: "20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save and select" }));

    await waitFor(() => {
      expect(createTypeMock).toHaveBeenCalledWith({
        name: "Annual Leave",
        code: "ANNUAL",
        defaultDaysPerYear: 20,
      });
    });
    expect(
      await screen.findByRole("option", { name: "Annual Leave" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Leave type" })).toHaveValue(
      "leave-type-annual",
    );
  });
});
