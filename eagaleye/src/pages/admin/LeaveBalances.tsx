import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, Save } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField, SelectField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { employeeService } from "../../services/employeeService";
import { leaveBalanceService } from "../../services/leaveBalanceService";
import {
  leaveService,
  type LeaveTypeOption,
} from "../../services/leaveService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Employee, LeaveBalance } from "../../types";

const pageSize = 50;

const getLeaveTypeId = (balance: LeaveBalance) =>
  typeof balance.leaveTypeId === "string"
    ? balance.leaveTypeId
    : balance.leaveTypeId._id;

const LeaveBalances = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [typeSettings, setTypeSettings] = useState<
    Record<string, { enabled: boolean; maxDays: string }>
  >({});
  const [employeeId, setEmployeeId] = useState("");
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [allotted, setAllotted] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingAssignment, setIsSavingAssignment] = useState(false);
  const [savingPolicyId, setSavingPolicyId] = useState("");
  const [editingBalanceId, setEditingBalanceId] = useState("");
  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const loadOptions = async () => {
      try {
        const [employeeItems, types] = await Promise.all([
          employeeService.getAllPages(),
          leaveService.getTypes(),
        ]);
        if (!isCurrent) return;
        setEmployees(employeeItems.filter((employee) => employee.isActive));
        setLeaveTypes(types);
        setTypeSettings(
          Object.fromEntries(
            types.map((type) => [
              type._id,
              {
                enabled: type.carryForwardEnabled ?? false,
                maxDays: String(type.maxCarryForwardDays ?? 0),
              },
            ]),
          ),
        );
      } catch (loadError) {
        if (isCurrent) setOptionsError(extractErrorMessage(loadError));
      }
    };
    void loadOptions();
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;
    const loadBalances = async () => {
      const selectedYear = Number(year);
      if (
        !Number.isInteger(selectedYear) ||
        selectedYear < 2000 ||
        selectedYear > 9999
      ) {
        setBalances([]);
        setTotalPages(0);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const result = await leaveBalanceService.getAll(
          page,
          pageSize,
          selectedYear,
        );
        if (!isCurrent) return;
        setBalances(result.items);
        setTotalPages(result.pagination.totalPages);
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadBalances();
    return () => {
      isCurrent = false;
    };
  }, [page, reloadKey, year]);

  const resetAssignmentForm = () => {
    setEmployeeId("");
    setLeaveTypeId("");
    setAllotted("");
    setEditingBalanceId("");
  };

  const handleAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedYear = Number(year);
    const annualDays = Number(allotted);
    if (!employeeId || !leaveTypeId) {
      setError("Select an employee and leave type.");
      return;
    }
    if (
      !Number.isInteger(selectedYear) ||
      selectedYear < 2000 ||
      selectedYear > 9999
    ) {
      setError("Enter a valid leave year.");
      return;
    }
    if (
      !allotted.trim() ||
      !Number.isFinite(annualDays) ||
      annualDays < 0 ||
      annualDays > 365
    ) {
      setError("Annual leave assignment must be between 0 and 365 days.");
      return;
    }
    setIsSavingAssignment(true);
    setError("");
    try {
      const result = await leaveBalanceService.assign({
        employeeId,
        leaveTypeId,
        year: selectedYear,
        allotted: annualDays,
      });
      setYear(String(selectedYear));
      setPage(1);
      setReloadKey((current) => current + 1);
      showToast(
        `${result.allotted} days assigned; ${result.carryForwarded ?? 0} days carried forward.`,
        "success",
      );
      resetAssignmentForm();
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSavingAssignment(false);
    }
  };

  const handlePolicySave = async (type: LeaveTypeOption) => {
    const setting = typeSettings[type._id];
    if (!setting) return;
    const maxDays = Number(setting.maxDays);
    if (
      setting.enabled &&
      (!Number.isFinite(maxDays) || maxDays <= 0 || maxDays > 365)
    ) {
      setError("Enabled carry-forward requires a maximum from 1 to 365 days.");
      return;
    }
    setSavingPolicyId(type._id);
    setError("");
    try {
      const updated = await leaveService.updateType(type._id, {
        carryForwardEnabled: setting.enabled,
        maxCarryForwardDays: Number.isFinite(maxDays) ? maxDays : 0,
      });
      setLeaveTypes((current) =>
        current.map((item) => (item._id === type._id ? updated : item)),
      );
      setTypeSettings((current) => ({
        ...current,
        [type._id]: {
          enabled: updated.carryForwardEnabled ?? false,
          maxDays: String(updated.maxCarryForwardDays ?? 0),
        },
      }));
      showToast(`${type.name} carry-forward settings saved.`, "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSavingPolicyId("");
    }
  };

  if (user?.role !== "admin" && user?.role !== "hr") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to="/admin/leave-approvals"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary-500 hover:text-primary-700 dark:text-ink-muted dark:hover:text-ink-soft"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Leave approvals
          </Link>
          <p className="mt-4 page-kicker">Annual entitlement</p>
          <h1 className="page-title">Leave balances</h1>
          <p className="page-subtitle">
            Assign each employee’s annual leave and review unused days.
          </p>
        </div>
        <label className="grid gap-1 text-sm font-medium text-primary-700 dark:text-ink-soft">
          Leave year
          <input
            className="field mt-0 min-h-11 w-36"
            type="number"
            min="2000"
            max="9999"
            step="1"
            value={year}
            disabled={Boolean(editingBalanceId)}
            onChange={(event) => {
              setYear(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </header>

      {(error || optionsError) && (
        <div role="alert" className="alert-error">
          {error || optionsError}
        </div>
      )}

      <Card
        variant="input"
        as="form"
        className="space-y-4"
        onSubmit={handleAssignment}
      >
        <div>
          <h2 className="text-base font-semibold text-primary-900 dark:text-ink">
            Assign annual leave
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            Each employee receives an individual yearly assignment. For a new
            year, eligible unused days from the previous year are added
            automatically within the leave type’s carry-forward cap.
            Defaults shown when choosing a leave type are suggestions only.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SelectField
            label="Employee"
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
            disabled={Boolean(editingBalanceId)}
            required
          >
            <option value="">Select employee</option>
            {employees.map((employee) => (
              <option key={employee._id} value={employee._id}>
                {employee.name} · {employee.employeeCode}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Leave type"
            value={leaveTypeId}
            onChange={(event) => {
              const selectedType = leaveTypes.find(
                (type) => type._id === event.target.value,
              );
              setLeaveTypeId(event.target.value);
              if (!editingBalanceId) {
                setAllotted(
                  selectedType?.defaultDaysPerYear === undefined
                    ? ""
                    : String(selectedType.defaultDaysPerYear),
                );
              }
            }}
            disabled={Boolean(editingBalanceId)}
            required
          >
            <option value="">Select leave type</option>
            {leaveTypes
              .filter((type) => type.isActive)
              .map((type) => (
                <option key={type._id} value={type._id}>
                  {type.name}
                </option>
              ))}
          </SelectField>
          <InputField
            label="Annual days assigned"
            type="number"
            min="0"
            max="365"
            step="0.5"
            value={allotted}
            onChange={(event) => setAllotted(event.target.value)}
            required
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            isLoading={isSavingAssignment}
            disabled={
              !employees.length || !leaveTypes.some((type) => type.isActive)
            }
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {editingBalanceId ? "Update assignment" : "Save assignment"}
          </Button>
          {editingBalanceId && (
            <Button type="button" variant="ghost" onClick={resetAssignmentForm}>
              Cancel edit
            </Button>
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-primary-900 dark:text-ink">
            Carry-forward options
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            Choose whether unused leave can roll into the next calendar year and
            set the maximum days allowed for each leave type.
          </p>
        </div>
        {leaveTypes.length ? (
          <div className="divide-y divide-primary-100 dark:divide-night-line">
            {leaveTypes.map((type) => {
              const setting = typeSettings[type._id] ?? {
                enabled: type.carryForwardEnabled ?? false,
                maxDays: String(type.maxCarryForwardDays ?? 0),
              };
              return (
                <div
                  key={type._id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-primary-900 dark:text-ink">
                      {type.name}
                    </p>
                    <p className="text-xs text-primary-500 dark:text-ink-muted">
                      {type.code}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={setting.enabled}
                        onChange={(event) =>
                          setTypeSettings((current) => ({
                            ...current,
                            [type._id]: {
                              ...setting,
                              enabled: event.target.checked,
                            },
                          }))
                        }
                      />
                      Allow carry-forward
                    </label>
                    <InputField
                      label="Maximum days"
                      type="number"
                      min="0"
                      max="365"
                      step="0.5"
                      value={setting.maxDays}
                      disabled={!setting.enabled}
                      onChange={(event) =>
                        setTypeSettings((current) => ({
                          ...current,
                          [type._id]: {
                            ...setting,
                            maxDays: event.target.value,
                          },
                        }))
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={savingPolicyId === type._id}
                      onClick={() => void handlePolicySave(type)}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-primary-500 dark:text-ink-muted">
            No leave types are configured yet.
          </p>
        )}
      </Card>

      <section className="surface overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-primary-100 p-4 dark:border-night-line">
          <div>
            <h2 className="text-base font-semibold text-primary-900 dark:text-ink">
              {year} employee balances
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              Remaining days include any carry-forward already assigned for
              this year.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 text-sm text-primary-500 dark:text-ink-muted">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Page {page} of {Math.max(totalPages, 1)}
          </span>
        </div>

        {isLoading ? (
          <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading balances...
          </div>
        ) : balances.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-primary-50 text-xs uppercase text-primary-500 dark:bg-night-raised dark:text-ink-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-4 py-3 font-medium">Leave type</th>
                    <th className="px-4 py-3 font-medium">Assigned</th>
                    <th className="px-4 py-3 font-medium">Carry-forward</th>
                    <th className="px-4 py-3 font-medium">Used</th>
                    <th className="px-4 py-3 font-medium">Remaining</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-100 dark:divide-night-line">
                  {balances.map((balance) => {
                    const employee = employees.find(
                      (item) => item._id === balance.employeeId,
                    );
                    const leaveType = leaveTypes.find(
                      (item) => item._id === getLeaveTypeId(balance),
                    );
                    return (
                      <tr key={balance._id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-primary-900 dark:text-ink">
                            {employee?.name ?? "Employee"}
                          </p>
                          <p className="text-xs text-primary-500 dark:text-ink-muted">
                            {employee?.employeeCode ?? balance.employeeId}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-primary-800 dark:text-ink-soft">
                          {leaveType?.name ?? "Leave type"}
                        </td>
                        <td className="px-4 py-3">{balance.allotted}</td>
                        <td className="px-4 py-3">
                          {balance.carryForwarded ?? 0}
                        </td>
                        <td className="px-4 py-3">{balance.used}</td>
                        <td className="px-4 py-3 font-semibold">
                          {balance.remaining}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEmployeeId(balance.employeeId);
                              setLeaveTypeId(getLeaveTypeId(balance));
                              setYear(String(balance.year));
                              setAllotted(String(balance.allotted));
                              setEditingBalanceId(balance._id);
                            }}
                          >
                            Edit
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 p-4">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-primary-800 dark:text-ink-soft">
              No leave balances have been assigned for {year}.
            </p>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              Assign an employee and leave type above to set the annual quota.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

export default LeaveBalances;
