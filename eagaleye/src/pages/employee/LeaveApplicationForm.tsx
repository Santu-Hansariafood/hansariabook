import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus, Send } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DatePicker from "../../components/ui/DatePicker";
import {
  InputField,
  SelectField,
  TextareaField,
} from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { employeeService } from "../../services/employeeService";
import {
  leaveService,
  type LeaveTypeOption,
} from "../../services/leaveService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Employee, LeaveRequest } from "../../types";

const LeaveApplicationForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [isAddingLeaveType, setIsAddingLeaveType] = useState(false);
  const [newLeaveTypeName, setNewLeaveTypeName] = useState("");
  const [newLeaveTypeCode, setNewLeaveTypeCode] = useState("");
  const [newLeaveTypeDays, setNewLeaveTypeDays] = useState("");
  const [isCreatingLeaveType, setIsCreatingLeaveType] = useState(false);
  const [request, setRequest] = useState<LeaveRequest | null>(null);
  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? "");
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const canChooseEmployee = user?.role !== "employee";
  const canManageLeaveTypes = user?.role === "admin" || user?.role === "hr";
  const isEditing = Boolean(id);

  useEffect(() => {
    let isCurrent = true;

    const loadForm = async () => {
      try {
        const [employeeItems, availableLeaveTypes, existingRequest] =
          await Promise.all([
            canChooseEmployee
              ? employeeService.getAllPages()
              : Promise.resolve([]),
            leaveService.getTypes(),
            id ? leaveService.getById(id) : Promise.resolve(null),
          ]);
        if (!isCurrent) return;
        setEmployees(
          employeeItems.filter((employee) => employee.isActive),
        );
        setLeaveTypes(
          availableLeaveTypes.filter((leaveType) => leaveType.isActive),
        );

        if (existingRequest) {
          if (existingRequest.status !== "PENDING") {
            setError("Only pending requests can be edited.");
          } else if (
            user?.role === "employee" &&
            existingRequest.employeeId !== user.employeeId
          ) {
            setError("You can only edit your own leave requests.");
          }
          setRequest(existingRequest);
          setEmployeeId(existingRequest.employeeId);
          setLeaveTypeId(existingRequest.leaveTypeId);
          setStartDate(existingRequest.startDate.slice(0, 10));
          setEndDate(existingRequest.endDate.slice(0, 10));
          setReason(existingRequest.reason ?? "");
          setAttachmentUrl(existingRequest.attachmentUrl ?? "");
        }
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    void loadForm();
    return () => {
      isCurrent = false;
    };
  }, [id, user?.employeeId, user?.role]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedEmployeeId = canChooseEmployee
      ? employeeId
      : user?.employeeId;
    if (!selectedEmployeeId) {
      setError(
        "Your account is not linked to an employee profile. Ask an administrator to link it first.",
      );
      return;
    }
    if (!startDate || !endDate) {
      setError("Select both a start and end date.");
      return;
    }
    if (endDate < startDate) {
      setError("The end date must be on or after the start date.");
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      const payload = {
        employeeId: selectedEmployeeId,
        leaveTypeId,
        startDate,
        endDate,
        reason,
        attachmentUrl,
      };
      if (id) await leaveService.update(id, payload);
      else await leaveService.create(payload);
      showToast(
        isEditing ? "Leave request updated." : "Leave request submitted.",
        "success",
      );
      navigate(
        user?.role === "employee" ? "/dashboard" : "/admin/leave-approvals",
      );
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateLeaveType = async () => {
    const name = newLeaveTypeName.trim();
    const code = newLeaveTypeCode.trim().toUpperCase();
    const defaultDaysPerYear = Number(newLeaveTypeDays);
    if (!name) {
      setError("Enter a name for the leave type.");
      return;
    }
    if (!/^[A-Z0-9_-]{1,20}$/.test(code)) {
      setError(
        "Use 1 to 20 letters, numbers, hyphens, or underscores for the code.",
      );
      return;
    }
    if (
      !newLeaveTypeDays.trim() ||
      !Number.isFinite(defaultDaysPerYear) ||
      defaultDaysPerYear < 0 ||
      defaultDaysPerYear > 365
    ) {
      setError("Enter default leave days between 0 and 365.");
      return;
    }

    setIsCreatingLeaveType(true);
    setError("");
    try {
      const createdType = await leaveService.createType({
        name,
        code,
        defaultDaysPerYear,
      });
      setLeaveTypes((current) => [...current, createdType]);
      setLeaveTypeId(createdType._id);
      setNewLeaveTypeName("");
      setNewLeaveTypeCode("");
      setNewLeaveTypeDays("");
      setIsAddingLeaveType(false);
      showToast("Leave type added and selected.", "success");
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setIsCreatingLeaveType(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
        <Spinner /> Loading leave form...
      </div>
    );
  }

  const requestIsEditable = !request || request.status === "PENDING";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link
          to={
            user?.role === "employee" ? "/dashboard" : "/admin/leave-approvals"
          }
          className="inline-flex items-center gap-2 text-sm font-medium text-primary-500 hover:text-primary-700 dark:text-ink-muted dark:hover:text-ink-soft"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
        </Link>
        <p className="mt-5 page-kicker">Time away</p>
        <h1 className="page-title">
          {isEditing ? "Edit leave request" : "Apply for leave"}
        </h1>
        <p className="page-subtitle">
          Choose the leave period and type for this request.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {requestIsEditable ? (
        <Card
          variant="input"
          as="form"
          className="space-y-5"
          onSubmit={handleSubmit}
        >
          {canChooseEmployee && (
            <SelectField
              label="Employee"
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              required
            >
              <option value="">Select employee</option>
              {employees.map((employee) => (
                <option key={employee._id} value={employee._id}>
                  {employee.name} · {employee.employeeCode}
                </option>
              ))}
            </SelectField>
          )}

          <SelectField
            label="Leave type"
            value={leaveTypeId}
            onChange={(event) => setLeaveTypeId(event.target.value)}
            required
            hint={
              leaveTypes.length === 0
                ? "No active leave types are configured yet."
                : undefined
            }
          >
            <option value="">Select leave type</option>
            {leaveTypes.map((leaveType) => (
              <option key={leaveType._id} value={leaveType._id}>
                {leaveType.name}
              </option>
            ))}
          </SelectField>
          {canManageLeaveTypes && (
            <div className="space-y-3">
              {!isAddingLeaveType ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setError("");
                    setIsAddingLeaveType(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add leave type
                </Button>
              ) : (
                <section className="space-y-4 rounded-xl border border-primary-100 bg-canvas/60 p-4 dark:border-night-line dark:bg-night/80">
                  <h2 className="text-sm font-semibold text-primary-900 dark:text-ink">
                    Add a leave type
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <InputField
                      label="Name"
                      value={newLeaveTypeName}
                      maxLength={80}
                      onChange={(event) =>
                        setNewLeaveTypeName(event.target.value)
                      }
                      required
                    />
                    <InputField
                      label="Code"
                      value={newLeaveTypeCode}
                      maxLength={20}
                      onChange={(event) =>
                        setNewLeaveTypeCode(event.target.value.toUpperCase())
                      }
                      required
                    />
                    <InputField
                      label="Default days per year"
                      type="number"
                      min="0"
                      max="365"
                      step="any"
                      value={newLeaveTypeDays}
                      onChange={(event) =>
                        setNewLeaveTypeDays(event.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      isLoading={isCreatingLeaveType}
                      onClick={() => void handleCreateLeaveType()}
                    >
                      Save and select
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isCreatingLeaveType}
                      onClick={() => {
                        setIsAddingLeaveType(false);
                        setError("");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </section>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <DatePicker
              label="Start date"
              value={startDate}
              onChange={setStartDate}
              required
            />
            <DatePicker
              label="End date"
              value={endDate}
              onChange={setEndDate}
              min={startDate || undefined}
              required
            />
          </div>

          <TextareaField
            label="Reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={2000}
            placeholder="Add a note for the approver"
          />
          <InputField
            label={
              <>
                Supporting document URL{" "}
                <span className="font-normal text-primary-400 dark:text-ink-faint">
                  (optional)
                </span>
              </>
            }
            type="url"
            value={attachmentUrl}
            onChange={(event) => setAttachmentUrl(event.target.value)}
            maxLength={2048}
            placeholder="https://..."
          />

          <div className="flex flex-col-reverse gap-3 border-t border-primary-100 pt-5 sm:flex-row sm:justify-end dark:border-night-line">
            <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={isSaving}
              disabled={
                !leaveTypes.length || (canChooseEmployee && !employees.length)
              }
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {isEditing ? "Save changes" : "Submit request"}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="text-sm text-primary-600 dark:text-ink-muted">
          This request is no longer pending and cannot be edited.
          <Link
            to="/admin/leave-approvals"
            className="ml-1 font-medium text-primary-700 hover:underline dark:text-ink-soft"
          >
            Return to approvals
          </Link>
        </Card>
      )}
    </div>
  );
};

export default LeaveApplicationForm;
