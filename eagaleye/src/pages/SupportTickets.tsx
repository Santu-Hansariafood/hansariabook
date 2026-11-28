import { useEffect, useState, type FormEvent } from "react";
import { LifeBuoy, RefreshCw, Send } from "lucide-react";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import DataTable, {
  type DataTableColumn,
} from "../components/ui/DataTable";
import { InputField, SelectField, TextareaField } from "../components/ui/Field";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { assetService } from "../services/assetService";
import type { AssetItem } from "../services/assetService";
import {
  supportTicketService,
  type SupportIssueType,
  type SupportTicket,
  type SupportTicketStatus,
} from "../services/supportTicketService";
import { extractErrorMessage } from "../utils/errorHandler";

const statusOptions: SupportTicketStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

const statusClass = (status: SupportTicketStatus) =>
  status === "RESOLVED" || status === "CLOSED"
    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
    : status === "IN_PROGRESS"
      ? "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
      : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));

const readEmployee = (ticket: SupportTicket) =>
  typeof ticket.employeeId === "object" ? ticket.employeeId : undefined;

const readAsset = (ticket: SupportTicket) =>
  typeof ticket.assetId === "object" && ticket.assetId !== null
    ? ticket.assetId
    : undefined;

const SupportTickets = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin" || user?.role === "hr";
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyTicketId, setBusyTicketId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [issueType, setIssueType] = useState<SupportIssueType>("COMPUTER_SYSTEM");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assetId, setAssetId] = useState("");
  const [statusDrafts, setStatusDrafts] = useState<
    Record<string, SupportTicketStatus>
  >({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    supportTicketService
      .list(page)
      .then((result) => {
        if (!active) return;
        setTickets(result.items);
        setPagination(result.pagination);
        setStatusDrafts({});
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, refreshKey]);

  useEffect(() => {
    if (isAdmin) return;
    let active = true;
    assetService
      .getMyAssetsAllPages()
      .then((result) => {
        if (active) setAssets(result);
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const submitTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await supportTicketService.create({
        issueType,
        title: title.trim(),
        description: description.trim(),
        ...(issueType === "COMPUTER_SYSTEM" && assetId && { assetId }),
      });
      setTitle("");
      setDescription("");
      setAssetId("");
      setPage(1);
      setRefreshKey((current) => current + 1);
      showToast("Support ticket submitted.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (ticket: SupportTicket) => {
    const nextStatus = statusDrafts[ticket._id] ?? ticket.status;
    setBusyTicketId(ticket._id);
    setError("");
    try {
      await supportTicketService.updateStatus(ticket._id, nextStatus);
      showToast("Ticket status updated.", "success");
      setRefreshKey((current) => current + 1);
    } catch (updateError) {
      setError(extractErrorMessage(updateError));
    } finally {
      setBusyTicketId("");
    }
  };

  const columns: DataTableColumn<SupportTicket>[] = [
    {
      id: "issue",
      header: "Issue",
      render: (ticket) => (
        <div className="max-w-56">
          <span className="block font-medium text-primary-900 dark:text-ink">
            {ticket.title}
          </span>
          <span className="text-xs text-primary-500 dark:text-ink-muted">
            {ticket.issueType === "PRINTER" ? "Printer" : "Computer / system"}
          </span>
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            id: "employee",
            header: "Reported by",
            render: (ticket: SupportTicket) => {
              const employee = readEmployee(ticket);
              return employee
                ? `${employee.name} · ${employee.employeeCode}`
                : "Employee";
            },
          },
        ]
      : []),
    {
      id: "asset",
      header: "Assigned asset",
      render: (ticket) => {
        const asset = readAsset(ticket);
        return asset ? `${asset.assetName} · ${asset.assetTag}` : "—";
      },
    },
    {
      id: "details",
      header: "Details",
      render: (ticket) => (
        <p className="max-w-md whitespace-pre-wrap text-primary-600 dark:text-ink-soft">
          {ticket.description}
        </p>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (ticket) =>
        isAdmin ? (
          <div className="min-w-40 space-y-2">
            <select
              aria-label={`Status for ${ticket.title}`}
              className="field"
              value={statusDrafts[ticket._id] ?? ticket.status}
              onChange={(event) =>
                setStatusDrafts((current) => ({
                  ...current,
                  [ticket._id]: event.target.value as SupportTicketStatus,
                }))
              }
            >
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status.replace("_", " ")}
                </option>
              ))}
            </select>
            {(statusDrafts[ticket._id] ?? ticket.status) !== ticket.status && (
              <Button
                type="button"
                size="sm"
                isLoading={busyTicketId === ticket._id}
                disabled={Boolean(busyTicketId && busyTicketId !== ticket._id)}
                onClick={() => void updateStatus(ticket)}
              >
                Save status
              </Button>
            )}
          </div>
        ) : (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(ticket.status)}`}
          >
            {ticket.status.replace("_", " ").toLowerCase()}
          </span>
        ),
    },
    {
      id: "createdAt",
      header: "Submitted",
      render: (ticket) => formatDate(ticket.createdAt),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <div>
          <p className="page-kicker">{isAdmin ? "Workspace" : "Employee services"}</p>
          <h1 className="page-title">IT support</h1>
          <p className="page-subtitle max-w-2xl">
            {isAdmin
              ? "Review employee computer and printer issues, and keep ticket statuses up to date."
              : "Report a computer, system, or printer issue and follow its progress."}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setError("");
            setRefreshKey((current) => current + 1);
          }}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {!isAdmin && (
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
              <LifeBuoy className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Raise a support ticket
              </h2>
              <p className="text-sm text-primary-500 dark:text-ink-muted">
                Include enough detail so the support team can investigate.
              </p>
            </div>
          </div>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => void submitTicket(event)}
          >
            <SelectField
              id="support-issue-type"
              label="Issue type"
              value={issueType}
              onChange={(event) => {
                const nextType = event.target.value as SupportIssueType;
                setIssueType(nextType);
                if (nextType === "PRINTER") setAssetId("");
              }}
            >
              <option value="COMPUTER_SYSTEM">Computer / system issue</option>
              <option value="PRINTER">Printer issue</option>
            </SelectField>
            <InputField
              id="support-ticket-title"
              label="Issue title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={4}
              maxLength={120}
              required
            />
            {issueType === "COMPUTER_SYSTEM" && (
              <SelectField
                id="support-ticket-asset"
                label="Assigned computer (optional)"
                value={assetId}
                onChange={(event) => setAssetId(event.target.value)}
              >
                <option value="">Not related to a listed asset</option>
                {assets.map((asset) => (
                  <option key={asset._id} value={asset._id}>
                    {asset.assetName} · {asset.assetTag}
                  </option>
                ))}
              </SelectField>
            )}
            <TextareaField
              id="support-ticket-description"
              label="Describe the issue"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              minLength={10}
              maxLength={3000}
              rows={4}
              required
              wrapperClassName="sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <Button type="submit" isLoading={saving}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Submit ticket
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden p-0">
        <div className="p-5 sm:px-6">
          <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
            {isAdmin ? "Support tickets" : "My tickets"}
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            {pagination.total} ticket{pagination.total === 1 ? "" : "s"} · 20 per page
          </p>
        </div>
        <DataTable
          columns={columns}
          data={tickets}
          rowKey={(ticket) => ticket._id}
          loading={loading}
          emptyMessage={
            isAdmin
              ? "No support tickets have been submitted."
              : "You have not submitted any support tickets."
          }
          minWidthClassName="min-w-[900px]"
          pagination={{
            page: pagination.page,
            pageSize: pagination.limit,
            total: pagination.total,
            totalPages: pagination.totalPages,
            onPageChange: setPage,
          }}
        />
      </Card>
    </div>
  );
};

export default SupportTickets;
