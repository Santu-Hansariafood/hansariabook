import { useEffect, useState, type FormEvent } from "react";
import { Save, UserPlus, Users } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { extractErrorMessage } from "../../utils/errorHandler";

interface HrUser {
  _id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  employeeIds: string[];
}

interface AssignableEmployee {
  _id: string;
  name: string;
  employeeCode: string;
}

interface EmployeePickerProps {
  employees: AssignableEmployee[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  label: string;
}

const EmployeePicker = ({
  employees,
  selectedIds,
  onChange,
  label,
}: EmployeePickerProps) => {
  const [query, setQuery] = useState("");
  const filteredEmployees = employees.filter((employee) => {
    const search = query.trim().toLowerCase();
    return (
      !search ||
      employee.name.toLowerCase().includes(search) ||
      employee.employeeCode.toLowerCase().includes(search)
    );
  });

  const toggleEmployee = (employeeId: string) => {
    onChange(
      selectedIds.includes(employeeId)
        ? selectedIds.filter((id) => id !== employeeId)
        : [...selectedIds, employeeId],
    );
  };

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-primary-700 dark:text-ink-soft">
        {label} ({selectedIds.length} selected)
      </legend>
      <input
        className="field"
        type="search"
        placeholder="Search by name or employee ID"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="Search employees"
      />
      <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-primary-200 p-2 dark:border-night-line">
        {filteredEmployees.length === 0 ? (
          <p className="p-2 text-sm text-primary-500 dark:text-ink-muted">
            No employees found.
          </p>
        ) : (
          filteredEmployees.map((employee) => (
            <label
              key={employee._id}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-primary-700 hover:bg-primary-50 dark:text-ink-soft dark:hover:bg-night-raised"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(employee._id)}
                onChange={() => toggleEmployee(employee._id)}
              />
              <span>
                {employee.name}{" "}
                <span className="text-primary-500 dark:text-ink-muted">
                  ({employee.employeeCode})
                </span>
              </span>
            </label>
          ))
        )}
      </div>
    </fieldset>
  );
};

const emptyForm = { name: "", email: "" };

const HRManagement = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<HrUser[]>([]);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [newEmployeeIds, setNewEmployeeIds] = useState<string[]>([]);
  const [editingHrId, setEditingHrId] = useState<string | null>(null);
  const [editingEmployeeIds, setEditingEmployeeIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingAssignments, setIsSavingAssignments] = useState(false);
  const [error, setError] = useState("");

  const loadHrUsers = async () => {
    try {
      const [usersResponse, employeesResponse] = await Promise.all([
        api.get("/api/users/hr"),
        api.get("/api/users/hr/assignable-employees"),
      ]);
      setUsers(Array.isArray(usersResponse.data.data) ? usersResponse.data.data : []);
      setEmployees(
        Array.isArray(employeesResponse.data.data)
          ? employeesResponse.data.data
          : [],
      );
      setError("");
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === "admin") void loadHrUsers();
    else setIsLoading(false);
  }, [user?.role]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      await api.post("/api/users/hr", {
        ...form,
        employeeIds: newEmployeeIds,
      });
      setForm(emptyForm);
      setNewEmployeeIds([]);
      showToast("HR account registered for your company.", "success");
      await loadHrUsers();
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveAssignments = async () => {
    if (!editingHrId) return;
    setIsSavingAssignments(true);
    setError("");
    try {
      await api.put(`/api/users/hr/${editingHrId}/employees`, {
        employeeIds: editingEmployeeIds,
      });
      setUsers((current) =>
        current.map((hr) =>
          hr._id === editingHrId
            ? { ...hr, employeeIds: editingEmployeeIds }
            : hr,
        ),
      );
      setEditingHrId(null);
      showToast("HR employee access updated.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSavingAssignments(false);
    }
  };

  if (user?.role !== "admin") {
    return (
      <div className="alert-error" role="alert">
        Only a company administrator can register HR accounts.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="page-kicker">Company access</p>
        <h1 className="page-title">HR accounts</h1>
        <p className="page-subtitle">
          Assign employees to each HR account. Unassigned employees are not
          visible to HR.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
        <Card as="form" onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                Register HR
              </h2>
              <p className="text-sm text-primary-500 dark:text-ink-muted">
                HR signs in using a one-time email code.
              </p>
            </div>
          </div>
          <label className="block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Full name
            <input
              className="field mt-1"
              maxLength={120}
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              required
            />
          </label>
          <label className="block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Work email
            <input
              className="field mt-1"
              type="email"
              maxLength={254}
              autoComplete="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
              required
            />
          </label>
          <EmployeePicker
            employees={employees}
            selectedIds={newEmployeeIds}
            onChange={setNewEmployeeIds}
            label="Employees this HR account can manage"
          />
          <Button type="submit" isLoading={isSubmitting} fullWidth>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Register HR
          </Button>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                HR list
              </h2>
              <p className="text-sm text-primary-500 dark:text-ink-muted">
                {users.length} HR account{users.length === 1 ? "" : "s"} in this
                company
              </p>
            </div>
          </div>
          {isLoading ? (
            <div className="mt-6 flex items-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
              <Spinner /> Loading HR accounts...
            </div>
          ) : users.length === 0 ? (
            <p className="mt-6 text-sm text-primary-500 dark:text-ink-muted">
              No HR accounts registered for this company.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-primary-100 dark:divide-night-line">
              {users.map((hr) => (
                <li
                  key={hr._id}
                  className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-primary-900 dark:text-ink">
                      {hr.name}
                    </p>
                    <p className="truncate text-sm text-primary-500 dark:text-ink-muted">
                      {hr.email}
                    </p>
                    <p className="text-xs text-primary-500 dark:text-ink-muted">
                      {hr.employeeIds.length} employee
                      {hr.employeeIds.length === 1 ? "" : "s"} assigned
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${
                        hr.isActive
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                          : "bg-primary-100 text-primary-700 dark:bg-night-raised dark:text-ink-muted"
                      }`}
                    >
                      {hr.isActive ? "Active" : "Inactive"}
                    </span>
                    <Button
                      type="button"
                      onClick={() => {
                        setEditingHrId(hr._id);
                        setEditingEmployeeIds(hr.employeeIds);
                      }}
                    >
                      Manage employees
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {editingHrId && (
            <div className="mt-5 space-y-4 rounded-xl border border-primary-200 p-4 dark:border-night-line">
              <h3 className="font-medium text-primary-900 dark:text-ink">
                Employee access for{" "}
                {users.find((hr) => hr._id === editingHrId)?.name}
              </h3>
              <EmployeePicker
                employees={employees}
                selectedIds={editingEmployeeIds}
                onChange={setEditingEmployeeIds}
                label="Employees this HR account can manage"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  isLoading={isSavingAssignments}
                  onClick={() => void saveAssignments()}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save access
                </Button>
                <Button
                  type="button"
                  onClick={() => setEditingHrId(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default HRManagement;
