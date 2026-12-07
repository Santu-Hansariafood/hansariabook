import { useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  Check,
  Eye,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DataTable, {
  type DataTableColumn,
} from "../../components/ui/DataTable";
import { InputField, SelectField, TextareaField } from "../../components/ui/Field";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { assetService } from "../../services/assetService";
import type {
  AssetEmailPreview,
  AssetItem,
  AssetRequest,
  AvailableAssetStock,
} from "../../services/assetService";
import { employeeService } from "../../services/employeeService";
import type { Employee, PaginationMeta } from "../../types";
import { extractErrorMessage } from "../../utils/errorHandler";

const emptyPagination: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 0,
};

const defaultAssetCategories = [
  "IT & Electronics",
  "Office Equipment",
  "Furniture",
  "Communication",
  "Vehicles",
  "Safety Equipment",
];
const addCategoryOption = "__add_asset_category__";

const getStockOptionValue = (item: AvailableAssetStock) =>
  JSON.stringify([item.assetKey, item.category]);

const formatDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "Asia/Kolkata",
      }).format(new Date(value))
    : "—";

const readEmployee = (
  employee: AssetItem["employeeId"] | AssetRequest["employeeId"],
) => (typeof employee === "object" ? employee : undefined);

const readAssetReference = (
  asset:
    | AssetRequest["existingAssetId"]
    | AssetRequest["assignedAssetId"],
) => (typeof asset === "object" ? asset : undefined);

const statusClass = (status: string) =>
  status === "AVAILABLE" || status === "APPROVED"
    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
    : status === "PENDING" || status === "PROCESSING"
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
      : status === "ASSIGNED"
        ? "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
        : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300";

const AssetsManagement = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin" || user?.role === "hr";
  const [stock, setStock] = useState<AssetItem[]>([]);
  const [availableStock, setAvailableStock] = useState<AvailableAssetStock[]>(
    [],
  );
  const [assetCategories, setAssetCategories] = useState<string[]>(
    defaultAssetCategories,
  );
  const [requests, setRequests] = useState<AssetRequest[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [myAssets, setMyAssets] = useState<AssetItem[]>([]);
  const [allMyAssets, setAllMyAssets] = useState<AssetItem[]>([]);
  const [myAssetPagination, setMyAssetPagination] =
    useState<PaginationMeta>(emptyPagination);
  const [stockPagination, setStockPagination] =
    useState<PaginationMeta>(emptyPagination);
  const [requestPagination, setRequestPagination] =
    useState<PaginationMeta>(emptyPagination);
  const [stockPage, setStockPage] = useState(1);
  const [requestPage, setRequestPage] = useState(1);
  const [myAssetPage, setMyAssetPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadingStock, setLoadingStock] = useState(isAdmin);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [loadingEmployees, setLoadingEmployees] = useState(isAdmin);
  const [error, setError] = useState("");
  const [assetName, setAssetName] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [categorySelection, setCategorySelection] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [imeiNumbers, setImeiNumbers] = useState([""]);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [selectedStockKey, setSelectedStockKey] = useState("");
  const [requestType, setRequestType] = useState<"NEW" | "REPLACEMENT">("NEW");
  const [requestedStockKey, setRequestedStockKey] = useState("");
  const [existingAssetId, setExistingAssetId] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [editingAsset, setEditingAsset] = useState<AssetItem | null>(null);
  const [editAssetName, setEditAssetName] = useState("");
  const [editModelNumber, setEditModelNumber] = useState("");
  const [editCompanyName, setEditCompanyName] = useState("");
  const [editAssetCategory, setEditAssetCategory] = useState("");
  const [editImeiNumber, setEditImeiNumber] = useState("");
  const [emailPreview, setEmailPreview] =
    useState<AssetEmailPreview | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const selectedStock = availableStock
    .flatMap((item) =>
      item.units.map((unit) => ({
        ...unit,
        assetName: item.assetName,
        modelNumber: item.modelNumber,
        companyName: item.companyName,
        category: item.category,
      })),
    )
    .find((item) => item._id === selectedStockKey);
  const requestedStock = availableStock.find(
    (item) => getStockOptionValue(item) === requestedStockKey,
  );

  useEffect(() => {
    let active = true;
    setLoadingRequests(true);
    assetService
      .getRequests(requestPage)
      .then((result) => {
        if (!active) return;
        setRequests(result.items);
        setRequestPagination(result.pagination);
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingRequests(false);
      });
    return () => {
      active = false;
    };
  }, [requestPage, refreshKey]);

  useEffect(() => {
    if (!isAdmin) {
      let active = true;
      setLoadingStock(true);
      Promise.all([
        assetService.getMyAssetsPage(myAssetPage),
        assetService.getAvailableStock(),
      ])
        .then(([assetPage, available]) => {
          if (!active) return;
          setMyAssets(assetPage.items);
          setMyAssetPagination(assetPage.pagination);
          setAvailableStock(available);
        })
        .catch((loadError) => {
          if (active) setError(extractErrorMessage(loadError));
        })
        .finally(() => {
          if (active) setLoadingStock(false);
        });
      return () => {
        active = false;
      };
    }

    let active = true;
    setLoadingStock(true);
    Promise.all([
      assetService.getStock(stockPage),
      assetService.getAvailableStock(),
      assetService.getCategories(),
    ])
      .then(([stockResult, available, categories]) => {
        if (!active) return;
        setStock(stockResult.items);
        setStockPagination(stockResult.pagination);
        setAvailableStock(available);
        setAssetCategories(
          () =>
            [...new Set([...defaultAssetCategories, ...categories])].sort(
              (left, right) => left.localeCompare(right),
            ),
        );
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingStock(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, stockPage, myAssetPage, refreshKey]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    employeeService
      .getAllPages()
      .then((result) => {
        if (active) {
          setEmployees(
            result.filter(
              (employee) => employee.isActive && employee.email?.trim(),
            ),
          );
        }
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingEmployees(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) return;
    let active = true;
    assetService
      .getMyAssetsAllPages()
      .then((result) => {
        if (active) setAllMyAssets(result);
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [isAdmin, refreshKey]);

  const submitStock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const selectedCategory =
      categorySelection === addCategoryOption
        ? newCategory.trim()
        : categorySelection;
    try {
      const result = await assetService.addStock({
        assetName: assetName.trim(),
        modelNumber: modelNumber.trim(),
        companyName: companyName.trim(),
        category: selectedCategory,
        quantity: Number(quantity),
        imeiNumbers: imeiNumbers.map((value) => value.trim()),
      });
      showToast(`${result.added} asset(s) added to stock.`, "success");
      setAssetName("");
      setModelNumber("");
      setCompanyName("");
      setCategorySelection("");
      setNewCategory("");
      setAssetCategories((current) =>
        current.includes(selectedCategory)
          ? current
          : [...current, selectedCategory].sort((left, right) =>
              left.localeCompare(right),
            ),
      );
      setQuantity("1");
      setImeiNumbers([""]);
      setStockPage(1);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedStock) {
      setError("Select an available asset from stock.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await assetService.assign({
        assetId: selectedStock._id,
        employeeId: selectedEmployee,
      });
      showToast(result.message, "success");
      setEmailPreview(result.emailPreview);
      setSelectedStockKey("");
      setRefreshKey((current) => current + 1);
    } catch (assignError) {
      setError(extractErrorMessage(assignError));
      setRefreshKey((current) => current + 1);
    } finally {
      setSaving(false);
    }
  };

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!requestedStock) {
      setError("Select an available asset from stock.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await assetService.request({
        requestType,
        assetName: requestedStock.assetName,
        category: requestedStock.category,
        ...(requestType === "REPLACEMENT" && { existingAssetId }),
        reason: reason.trim(),
      });
      showToast("Asset request sent to HR for review.", "success");
      setRequestedStockKey("");
      setExistingAssetId("");
      setReason("");
      setRequestPage(1);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(extractErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const reviewRequest = async (
    request: AssetRequest,
    decision: "APPROVE" | "REJECT",
  ) => {
    setBusyAction(request._id);
    setError("");
    try {
      const result = await assetService.review(request._id, decision);
      showToast(result.message, "success");
      if (result.emailPreview) setEmailPreview(result.emailPreview);
      setRefreshKey((current) => current + 1);
    } catch (reviewError) {
      setError(extractErrorMessage(reviewError));
      setRefreshKey((current) => current + 1);
    } finally {
      setBusyAction("");
    }
  };

  const openAssignmentEmail = async (asset: AssetItem) => {
    setBusyAction(asset._id);
    setError("");
    try {
      setEmailPreview(await assetService.getEmailPreview(asset._id));
    } catch (previewError) {
      setError(extractErrorMessage(previewError));
    } finally {
      setBusyAction("");
    }
  };

  const sendAssignmentEmail = async () => {
    if (!emailPreview) return;
    setIsSendingEmail(true);
    setError("");
    try {
      await assetService.resendEmail(emailPreview.assetId);
      showToast(`Asset email sent to ${emailPreview.to}.`, "success");
      setEmailPreview(null);
      setRefreshKey((current) => current + 1);
    } catch (sendError) {
      setError(extractErrorMessage(sendError));
    } finally {
      setIsSendingEmail(false);
    }
  };

  const startEditingAsset = (asset: AssetItem) => {
    setEditingAsset(asset);
    setEditAssetName(asset.assetName);
    setEditModelNumber(asset.modelNumber ?? "");
    setEditCompanyName(asset.companyName ?? "");
    setEditAssetCategory(asset.category);
    setEditImeiNumber(asset.imeiNumber ?? "");
    setError("");
  };

  const saveAssetEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingAsset) return;
    setSaving(true);
    setError("");
    try {
      await assetService.updateStockItem(editingAsset._id, {
        assetName: editAssetName.trim(),
        modelNumber: editModelNumber.trim(),
        companyName: editCompanyName.trim(),
        category: editAssetCategory.trim(),
        imeiNumber: editImeiNumber.trim(),
      });
      showToast("Asset details updated.", "success");
      setEditingAsset(null);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const deleteAsset = async (asset: AssetItem) => {
    if (
      asset.status !== "AVAILABLE" ||
      !window.confirm(`Delete available asset ${asset.assetTag}?`)
    ) {
      return;
    }
    setBusyAction(asset._id);
    setError("");
    try {
      await assetService.deleteStockItem(asset._id);
      showToast("Asset removed from stock.", "success");
      setRefreshKey((current) => current + 1);
    } catch (deleteError) {
      setError(extractErrorMessage(deleteError));
    } finally {
      setBusyAction("");
    }
  };

  const retireAsset = async (asset: AssetItem) => {
    if (
      asset.status !== "ASSIGNED" ||
      !window.confirm(
        `Retire ${asset.assetTag}? Its assignment history will be kept.`,
      )
    ) {
      return;
    }
    setBusyAction(asset._id);
    setError("");
    try {
      await assetService.retireAssignedItem(asset._id);
      showToast("Assigned asset retired; its history was preserved.", "success");
      setRefreshKey((current) => current + 1);
    } catch (retireError) {
      setError(extractErrorMessage(retireError));
    } finally {
      setBusyAction("");
    }
  };

  const refresh = () => {
    setError("");
    setRefreshKey((current) => current + 1);
  };

  const stockColumns: DataTableColumn<AssetItem>[] = [
    {
      id: "asset",
      header: "Asset",
      render: (item) => (
        <span>
          <span className="block font-medium text-primary-900 dark:text-ink">
            {item.assetName}
          </span>
          <span className="text-xs text-primary-500 dark:text-ink-muted">
            {item.assetTag}
          </span>
        </span>
      ),
    },
    {
      id: "modelNumber",
      header: "Model number",
      render: (item) => item.modelNumber || "—",
    },
    {
      id: "companyName",
      header: "Company name",
      render: (item) => item.companyName || "—",
    },
    { id: "category", header: "Category", render: (item) => item.category },
    {
      id: "imeiNumber",
      header: "IMEI number",
      render: (item) => item.imeiNumber || "—",
    },
    {
      id: "status",
      header: "Status",
      render: (item) => (
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.status)}`}
        >
          {item.status.toLowerCase()}
        </span>
      ),
    },
    {
      id: "assignedTo",
      header: "Assigned to",
      render: (item) => {
        const employee = readEmployee(item.employeeId);
        return employee ? `${employee.name} · ${employee.employeeCode}` : "—";
      },
    },
    {
      id: "issuedAt",
      header: "Issue date",
      render: (item) => formatDate(item.issuedAt),
    },
    {
      id: "email",
      header: "Email",
      render: (item) =>
        item.status !== "ASSIGNED" ? (
          "—"
        ) : (
          <div className="flex items-center gap-2">
            <span className="min-w-20 text-xs text-primary-500 dark:text-ink-muted">
              {item.emailSentAt
                ? `Sent ${formatDate(item.emailSentAt)}`
                : "Not sent"}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={busyAction === item._id}
              onClick={() => void openAssignmentEmail(item)}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              View email
            </Button>
          </div>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      render: (item) => (
        <div className="flex flex-wrap gap-2">
          {item.status !== "RETIRED" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={Boolean(busyAction)}
              onClick={() => startEditingAsset(item)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
          {item.status === "AVAILABLE" && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={busyAction === item._id}
              disabled={Boolean(busyAction && busyAction !== item._id)}
              onClick={() => void deleteAsset(item)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          )}
          {item.status === "ASSIGNED" && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={busyAction === item._id}
              disabled={Boolean(busyAction && busyAction !== item._id)}
              onClick={() => void retireAsset(item)}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Retire
            </Button>
          )}
          {item.status === "RETIRED" && (
            <span className="text-xs text-primary-500 dark:text-ink-muted">
              Archived
            </span>
          )}
        </div>
      ),
    },
  ];

  const requestColumns: DataTableColumn<AssetRequest>[] = [
    {
      id: "request",
      header: "Request",
      render: (request) => (
        <span>
          <span className="block font-medium text-primary-900 dark:text-ink">
            {request.assetName}
          </span>
          <span className="text-xs text-primary-500 dark:text-ink-muted">
            {request.category ?? "Uncategorized"} ·{" "}
            {request.requestType === "REPLACEMENT"
              ? `Replace ${readAssetReference(request.existingAssetId)?.assetTag ?? "assigned asset"}`
              : "New asset"}
          </span>
        </span>
      ),
    },
    {
      id: "employee",
      header: "Employee",
      render: (request) => {
        const employee = readEmployee(request.employeeId);
        return employee
          ? `${employee.name} · ${employee.employeeCode}`
          : "Employee";
      },
    },
    {
      id: "reason",
      header: "Reason",
      render: (request) => request.reason || "—",
    },
    {
      id: "date",
      header: "Requested",
      render: (request) => formatDate(request.createdAt),
    },
    {
      id: "status",
      header: "Status",
      render: (request) => (
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(request.status)}`}
        >
          {request.status.toLowerCase()}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      render: (request) =>
        request.status === "PENDING" ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              isLoading={busyAction === request._id}
              disabled={Boolean(busyAction && busyAction !== request._id)}
              onClick={() => void reviewRequest(request, "APPROVE")}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={Boolean(busyAction)}
              onClick={() => void reviewRequest(request, "REJECT")}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject
            </Button>
          </div>
        ) : (
          request.reviewNote || "—"
        ),
    },
  ];

  const myAssetColumns: DataTableColumn<AssetItem>[] = [
    { id: "name", header: "Asset", render: (item) => item.assetName },
    { id: "tag", header: "Asset tag", render: (item) => item.assetTag },
    {
      id: "modelNumber",
      header: "Model number",
      render: (item) => item.modelNumber || "—",
    },
    {
      id: "companyName",
      header: "Company name",
      render: (item) => item.companyName || "—",
    },
    { id: "category", header: "Category", render: (item) => item.category },
    {
      id: "imeiNumber",
      header: "IMEI number",
      render: (item) => item.imeiNumber || "—",
    },
    {
      id: "issuedAt",
      header: "Issue date",
      render: (item) => formatDate(item.issuedAt),
    },
    {
      id: "emailSentAt",
      header: "Email sent",
      render: (item) => formatDate(item.emailSentAt),
    },
  ];

  const availableAssetColumns: DataTableColumn<AvailableAssetStock>[] = [
    { id: "asset", header: "Asset", render: (item) => item.assetName },
    {
      id: "modelNumber",
      header: "Model number",
      render: (item) => item.modelNumber || "—",
    },
    {
      id: "companyName",
      header: "Company name",
      render: (item) => item.companyName || "—",
    },
    { id: "category", header: "Category", render: (item) => item.category },
    {
      id: "available",
      header: "Available",
      render: (item) => item.available,
    },
  ];

  const employeeRequestColumns: DataTableColumn<AssetRequest>[] = [
    {
      id: "assetName",
      header: "Asset",
      render: (request) =>
        `${request.assetName} · ${request.category ?? "Uncategorized"}`,
    },
    {
      id: "requestType",
      header: "Type",
      render: (request) =>
        request.requestType === "REPLACEMENT" ? "Replacement" : "New request",
    },
    {
      id: "date",
      header: "Requested",
      render: (request) => formatDate(request.createdAt),
    },
    {
      id: "status",
      header: "Status",
      render: (request) => (
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(request.status)}`}
        >
          {request.status.toLowerCase()}
        </span>
      ),
    },
    {
      id: "reviewNote",
      header: "HR note",
      render: (request) => request.reviewNote || "—",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <div>
          <p className="page-kicker">{isAdmin ? "Workspace" : "Employee services"}</p>
          <h1 className="page-title">Assets management</h1>
          <p className="page-subtitle max-w-2xl">
            {isAdmin
              ? "Track asset stock, issue items to employees, and review requests or replacements."
              : "View your assigned assets and request a new item or replacement from HR."}
          </p>
        </div>
        <Button type="button" variant="outline" onClick={refresh}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {isAdmin ? (
        <>
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
                  <Package className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Add stock
                  </h2>
                  <p className="text-sm text-primary-500 dark:text-ink-muted">
                    Create available units to assign from inventory.
                  </p>
                </div>
              </div>
              <form className="space-y-4" onSubmit={(event) => void submitStock(event)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    id="asset-name"
                    label="Asset name"
                    placeholder="Use a unique stock name"
                    value={assetName}
                    onChange={(event) => setAssetName(event.target.value)}
                    maxLength={120}
                    required
                  />
                  <InputField
                    id="asset-model-number"
                    label="Model number"
                    value={modelNumber}
                    onChange={(event) => setModelNumber(event.target.value)}
                    maxLength={80}
                    required
                  />
                  <InputField
                    id="asset-company-name"
                    label="Company name"
                    value={companyName}
                    onChange={(event) => setCompanyName(event.target.value)}
                    maxLength={120}
                    required
                  />
                  <SelectField
                    id="asset-category"
                    label="Category"
                    value={categorySelection}
                    onChange={(event) =>
                      setCategorySelection(event.target.value)
                    }
                    required
                  >
                    <option value="">Select a category</option>
                    {assetCategories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    <option value={addCategoryOption}>
                      + Add a new category
                    </option>
                  </SelectField>
                </div>
                {categorySelection === addCategoryOption && (
                  <InputField
                    id="asset-new-category"
                    label="New category"
                    placeholder="Enter a category name"
                    value={newCategory}
                    onChange={(event) => setNewCategory(event.target.value)}
                    maxLength={80}
                    required
                  />
                )}
                <div className="flex flex-wrap items-end gap-3">
                  <InputField
                    id="asset-quantity"
                    label="Quantity to add"
                    type="number"
                    min={1}
                    max={500}
                    value={quantity}
                    onChange={(event) => {
                      const value = event.target.value;
                      setQuantity(value);
                      const count = Number(value);
                      if (
                        Number.isSafeInteger(count) &&
                        count >= 1 &&
                        count <= 500
                      ) {
                        setImeiNumbers((current) =>
                          Array.from(
                            { length: count },
                            (_, index) => current[index] ?? "",
                          ),
                        );
                      }
                    }}
                    wrapperClassName="w-40"
                    required
                  />
                  <Button type="submit" isLoading={saving}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add to stock
                  </Button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {imeiNumbers.map((imeiNumber, index) => (
                    <InputField
                      key={index}
                      id={`asset-imei-${index + 1}`}
                      label={`IMEI number · Unit ${index + 1}`}
                      value={imeiNumber}
                      onChange={(event) =>
                        setImeiNumbers((current) =>
                          current.map((value, itemIndex) =>
                            itemIndex === index
                              ? event.target.value
                              : value,
                          ),
                        )
                      }
                      maxLength={40}
                      required
                    />
                  ))}
                </div>
              </form>
            </Card>

            <Card>
              <div className="mb-5">
                <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                  Assign from stock
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  An available unit is reserved first. Review its email and send
                  it separately.
                </p>
              </div>
              <form
                className="space-y-4"
                onSubmit={(event) => void submitAssignment(event)}
              >
                <SelectField
                  id="asset-stock-name"
                  label="Available asset"
                  value={selectedStockKey}
                  onChange={(event) => setSelectedStockKey(event.target.value)}
                  required
                >
                  <option value="">Select asset stock</option>
                  {availableStock.map((item) => (
                    item.units.map((unit) => (
                      <option key={unit._id} value={unit._id}>
                        {item.assetName} · {item.modelNumber} · {item.companyName} · {item.category} · IMEI {unit.imeiNumber} · {unit.assetTag}
                      </option>
                    ))
                  ))}
                </SelectField>
                <SelectField
                  id="asset-employee"
                  label="Employee"
                  value={selectedEmployee}
                  onChange={(event) => setSelectedEmployee(event.target.value)}
                  required
                >
                  <option value="">Select employee</option>
                  {employees.map((employee) => (
                    <option key={employee._id} value={employee._id}>
                      {employee.name} · {employee.employeeCode}
                    </option>
                  ))}
                </SelectField>
                <Button
                  type="submit"
                  isLoading={saving}
                  disabled={!availableStock.length || loadingEmployees}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Assign asset
                </Button>
              </form>
            </Card>
          </section>

          {editingAsset && (
            <Card as="section" aria-labelledby="edit-asset-title">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="edit-asset-title"
                    className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
                  >
                    Edit asset · {editingAsset.assetTag}
                  </h2>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    Asset tags and assignment history cannot be changed here.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingAsset(null)}
                  aria-label="Close asset editor"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <form
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={(event) => void saveAssetEdit(event)}
              >
                <InputField
                  id="edit-asset-name"
                  label="Asset name"
                  value={editAssetName}
                  onChange={(event) => setEditAssetName(event.target.value)}
                  maxLength={120}
                  required
                />
                <InputField
                  id="edit-asset-model-number"
                  label="Model number"
                  value={editModelNumber}
                  onChange={(event) => setEditModelNumber(event.target.value)}
                  maxLength={80}
                  required
                />
                <InputField
                  id="edit-asset-company-name"
                  label="Company name"
                  value={editCompanyName}
                  onChange={(event) => setEditCompanyName(event.target.value)}
                  maxLength={120}
                  required
                />
                <InputField
                  id="edit-asset-category"
                  label="Category"
                  value={editAssetCategory}
                  onChange={(event) => setEditAssetCategory(event.target.value)}
                  maxLength={80}
                  required
                />
                <InputField
                  id="edit-asset-imei-number"
                  label="IMEI number"
                  value={editImeiNumber}
                  onChange={(event) => setEditImeiNumber(event.target.value)}
                  maxLength={40}
                  required
                />
                <div className="flex items-end gap-2">
                  <Button type="submit" isLoading={saving}>
                    Save changes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingAsset(null)}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-end justify-between gap-3 p-5 sm:px-6">
              <div>
                <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                  Asset stock
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  {stockPagination.total} inventory units · 20 items per page
                </p>
              </div>
            </div>
            <DataTable
              columns={stockColumns}
              data={stock}
              rowKey={(item) => item._id}
              loading={loadingStock}
              emptyMessage="No assets in stock yet. Add stock above to get started."
              minWidthClassName="min-w-[1400px]"
              pagination={{
                page: stockPagination.page,
                pageSize: stockPagination.limit,
                total: stockPagination.total,
                totalPages: stockPagination.totalPages,
                onPageChange: setStockPage,
              }}
            />
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-5 sm:px-6">
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Employee asset requests
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Approval issues an available matching unit; review the email
                before sending. Replacement approvals return the old item to
                stock.
              </p>
            </div>
            <DataTable
              columns={requestColumns}
              data={requests}
              rowKey={(request) => request._id}
              loading={loadingRequests}
              emptyMessage="There are no asset requests to review."
              minWidthClassName="min-w-[1000px]"
              pagination={{
                page: requestPagination.page,
                pageSize: requestPagination.limit,
                total: requestPagination.total,
                totalPages: requestPagination.totalPages,
                onPageChange: setRequestPage,
              }}
            />
          </Card>
        </>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <div className="p-5 sm:px-6">
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Available to request
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Stock availability is updated when items are assigned or returned.
              </p>
            </div>
            <DataTable
              columns={availableAssetColumns}
              data={availableStock}
              rowKey={(item) => getStockOptionValue(item)}
              loading={loadingStock}
              emptyMessage="No assets are currently available in stock."
            />
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-5 sm:px-6">
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                My assigned assets
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Assignment dates and email delivery are recorded for each item.
              </p>
            </div>
            <DataTable
              columns={myAssetColumns}
              data={myAssets}
              rowKey={(item) => item._id}
              loading={loadingStock}
              emptyMessage="No assets are currently assigned to you."
              minWidthClassName="min-w-[1200px]"
              pagination={{
                page: myAssetPagination.page,
                pageSize: myAssetPagination.limit,
                total: myAssetPagination.total,
                totalPages: myAssetPagination.totalPages,
                onPageChange: setMyAssetPage,
              }}
            />
          </Card>

          <section className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <Card>
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Request an asset
              </h2>
              <p className="mb-5 mt-1 text-sm text-primary-500 dark:text-ink-muted">
                HR will review your request and issue an item from available stock.
              </p>
              <form className="space-y-4" onSubmit={(event) => void submitRequest(event)}>
                <SelectField
                  id="asset-request-type"
                  label="Request type"
                  value={requestType}
                  onChange={(event) => {
                    const nextType = event.target.value as "NEW" | "REPLACEMENT";
                    setRequestType(nextType);
                    setExistingAssetId("");
                  }}
                >
                  <option value="NEW">New asset</option>
                  <option value="REPLACEMENT">Replace an assigned asset</option>
                </SelectField>
                {requestType === "REPLACEMENT" && (
                  <SelectField
                    id="asset-to-replace"
                    label="Assigned asset to replace"
                    value={existingAssetId}
                    onChange={(event) => setExistingAssetId(event.target.value)}
                    required
                  >
                    <option value="">Select your asset</option>
                    {allMyAssets.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.assetName} · {item.assetTag}
                      </option>
                    ))}
                  </SelectField>
                )}
                <SelectField
                  id="requested-asset-name"
                  label="Available asset to request"
                  value={requestedStockKey}
                  onChange={(event) => setRequestedStockKey(event.target.value)}
                  required
                >
                  <option value="">Select available stock</option>
                  {availableStock.map((item) => (
                    <option
                      key={getStockOptionValue(item)}
                      value={getStockOptionValue(item)}
                    >
                      {item.assetName} · {item.category} ({item.available} available)
                    </option>
                  ))}
                </SelectField>
                <TextareaField
                  id="asset-request-reason"
                  label="Reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={1000}
                  rows={3}
                />
                <Button type="submit" isLoading={saving}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Send request
                </Button>
              </form>
            </Card>

            <Card className="overflow-hidden p-0">
              <div className="p-5 sm:px-6">
                <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                  My asset requests
                </h2>
              </div>
              <DataTable
                columns={employeeRequestColumns}
                data={requests}
                rowKey={(request) => request._id}
                loading={loadingRequests}
                emptyMessage="You have not requested an asset."
                minWidthClassName="min-w-[650px]"
                pagination={{
                  page: requestPagination.page,
                  pageSize: requestPagination.limit,
                  total: requestPagination.total,
                  totalPages: requestPagination.totalPages,
                  onPageChange: setRequestPage,
                }}
              />
            </Card>
          </section>
        </>
      )}

      {emailPreview && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-primary-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="asset-email-preview-title"
        >
          <section className="surface w-full max-w-2xl p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="asset-email-preview-title"
                  className="font-heading text-xl font-semibold text-primary-900 dark:text-ink"
                >
                  Review asset email
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  The email will not be sent until you confirm below.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEmailPreview(null)}
                aria-label="Close email preview"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <dl className="mt-5 grid gap-3 text-sm">
              <div>
                <dt className="font-semibold text-primary-700 dark:text-ink-soft">
                  To
                </dt>
                <dd className="text-primary-600 dark:text-ink-muted">
                  {emailPreview.to}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-primary-700 dark:text-ink-soft">
                  Subject
                </dt>
                <dd className="text-primary-600 dark:text-ink-muted">
                  {emailPreview.subject}
                </dd>
              </div>
            </dl>
            <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-primary-100 bg-white p-4 text-sm text-primary-800 dark:border-night-line dark:bg-night-raised dark:text-ink-soft">
              {emailPreview.text}
            </pre>
            {error && (
              <div role="alert" className="alert-error mt-4">
                {error}
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEmailPreview(null)}
                disabled={isSendingEmail}
              >
                Close
              </Button>
              <Button
                type="button"
                isLoading={isSendingEmail}
                onClick={() => void sendAssignmentEmail()}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {emailPreview.emailSentAt ? "Send again" : "Send email"}
              </Button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
};

export default AssetsManagement;
