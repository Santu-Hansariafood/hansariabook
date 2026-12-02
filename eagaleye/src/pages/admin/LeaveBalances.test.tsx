// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import LeaveBalances from "./LeaveBalances";

const {
  assignMock,
  getBalancesMock,
  getEmployeesMock,
  getTypesMock,
  showToastMock,
  updateTypeMock,
} = vi.hoisted(() => ({
  assignMock: vi.fn(),
  getBalancesMock: vi.fn(),
  getEmployeesMock: vi.fn(),
  getTypesMock: vi.fn(),
  showToastMock: vi.fn(),
  updateTypeMock: vi.fn(),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: { _id: "admin-1", role: "admin" },
  }),
}));

vi.mock("../../context/ToastContext", () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../services/employeeService", () => ({
  employeeService: { getAllPages: getEmployeesMock },
}));

vi.mock("../../services/leaveBalanceService", () => ({
  leaveBalanceService: {
    assign: assignMock,
    getAll: getBalancesMock,
  },
}));

vi.mock("../../services/leaveService", () => ({
  leaveService: {
    getTypes: getTypesMock,
    updateType: updateTypeMock,
  },
}));

const employeeId = "507f1f77bcf86cd799439011";
const leaveTypeId = "507f1f77bcf86cd799439012";
const leaveType = {
  _id: leaveTypeId,
  name: "Annual leave",
  code: "ANNUAL",
  isActive: true,
  defaultDaysPerYear: 12,
  carryForwardEnabled: false,
  maxCarryForwardDays: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  getEmployeesMock.mockResolvedValue([
    {
      _id: employeeId,
      name: "Alex Employee",
      employeeCode: "EMP001",
      isActive: true,
    },
  ]);
  getTypesMock.mockResolvedValue([leaveType]);
  getBalancesMock.mockResolvedValue({
    items: [
      {
        _id: "balance-1",
        employeeId,
        leaveTypeId: { _id: leaveTypeId, name: "Annual leave" },
        year: new Date().getFullYear(),
        allotted: 12,
        carryForwarded: 2,
        used: 7,
        remaining: 7,
        isActive: true,
      },
    ],
    pagination: { total: 1, page: 1, limit: 50, totalPages: 1 },
  });
  assignMock.mockResolvedValue({
    allotted: 8,
    carryForwarded: 2,
  });
  updateTypeMock.mockResolvedValue({
    ...leaveType,
    carryForwardEnabled: true,
    maxCarryForwardDays: 5,
  });
});

afterEach(cleanup);

describe("LeaveBalances", () => {
  it("assigns an individual yearly quota and saves the carry-forward cap", async () => {
    render(
      <MemoryRouter>
        <LeaveBalances />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: "Leave balances" });
    const balanceRow = await screen.findByRole("row", {
      name: /Alex Employee.*Annual leave/,
    });
    expect(within(balanceRow).getByText("2")).toBeInTheDocument();
    expect(within(balanceRow).getAllByText("7")).toHaveLength(2);

    fireEvent.change(screen.getByLabelText("Employee"), {
      target: { value: employeeId },
    });
    fireEvent.change(screen.getByLabelText("Leave type"), {
      target: { value: leaveTypeId },
    });
    fireEvent.change(screen.getByLabelText("Annual days assigned"), {
      target: { value: "8" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save assignment" }));

    await waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith({
        employeeId,
        leaveTypeId,
        year: new Date().getFullYear(),
        allotted: 8,
      });
    });
    fireEvent.click(screen.getByLabelText("Allow carry-forward"));
    fireEvent.change(screen.getByLabelText("Maximum days"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));

    await waitFor(() => {
      expect(updateTypeMock).toHaveBeenCalledWith(leaveTypeId, {
        carryForwardEnabled: true,
        maxCarryForwardDays: 5,
      });
    });
  });
});
