import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { employeeService } from "../../services/employeeService";
import { extractErrorMessage } from "../../utils/errorHandler";
import PunchInOut from "../employee/PunchInOut";
import type { Employee } from "../../types";

const AttendanceKiosk = () => {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role !== "admin" && user?.role !== "hr") {
      setIsLoading(false);
      return;
    }
    let isCurrent = true;
    employeeService
      .getAllPages()
      .then((result) => {
        if (!isCurrent) return;
        const activeEmployees = result.filter((employee) => employee.isActive);
        setEmployees(activeEmployees);
        setSelectedEmployeeId(activeEmployees[0]?._id ?? "");
      })
      .catch((loadError) => {
        if (isCurrent) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [user?.role]);

  if (user?.role !== "admin" && user?.role !== "hr") {
    return (
      <div className="alert-error" role="alert">
        This attendance station is for admin and HR accounts.
      </div>
    );
  }

  const filteredEmployees = employees.filter((employee) =>
    `${employee.name} ${employee.employeeCode} ${employee.mobile}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const selectedEmployee = employees.find(
    (employee) => employee._id === selectedEmployeeId,
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="page-kicker">Shared device</p>
        <h1 className="page-title">Attendance station</h1>
        <p className="page-subtitle">
          Select an employee to record a manual punch. Employees use their own
          signed-in account for optional face verification.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <section
        className="surface p-4 sm:p-5"
        aria-label="Choose employee for attendance"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)] sm:items-end">
          <label className="relative block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Find employee
            <Search
              className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-primary-400 dark:text-ink-faint"
              aria-hidden="true"
            />
            <input
              className="field pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, employee code, or mobile"
            />
          </label>
          <label className="block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Employee
            <select
              className="field"
              value={selectedEmployeeId}
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
              disabled={isLoading || !filteredEmployees.length}
            >
              <option value="">Select employee</option>
              {filteredEmployees.map((employee) => (
                <option key={employee._id} value={employee._id}>
                  {employee.name} · {employee.employeeCode}
                </option>
              ))}
            </select>
          </label>
        </div>
        {isLoading && (
          <div className="mt-5 flex items-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading employees...
          </div>
        )}
        {!isLoading && employees.length === 0 && (
          <p className="mt-4 text-sm text-primary-500 dark:text-ink-muted">
            No active employees are available for attendance.
          </p>
        )}
        {!isLoading && employees.length > 0 && !filteredEmployees.length && (
          <p className="mt-4 text-sm text-primary-500 dark:text-ink-muted">
            No employees match that search.
          </p>
        )}
      </section>

      {selectedEmployee ? (
        <>
          <p className="text-sm text-primary-600 dark:text-ink-muted">
            Selected:{" "}
            <strong className="font-semibold text-primary-900 dark:text-ink">
              {selectedEmployee.name}
            </strong>{" "}
            · {selectedEmployee.employeeCode}
          </p>
          <PunchInOut
            key={selectedEmployee._id}
            employeeId={selectedEmployee._id}
            allowFace={false}
          />
        </>
      ) : (
        !isLoading && (
          <div className="surface border-dashed px-5 py-10 text-center text-sm text-primary-500 dark:text-ink-muted">
            Select an employee to record attendance.
          </div>
        )
      )}
    </div>
  );
};

export default AttendanceKiosk;
