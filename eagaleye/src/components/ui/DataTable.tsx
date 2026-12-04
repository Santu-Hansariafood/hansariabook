import type { Key, ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "./Button";
import Spinner from "./Spinner";

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

interface DataTablePagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => Key;
  loading?: boolean;
  emptyMessage?: ReactNode;
  minWidthClassName?: string;
  pagination?: DataTablePagination;
  renderTabletRow?: (row: T) => ReactNode;
  renderMobileRow?: (row: T) => ReactNode;
  mobileHeader?: ReactNode;
}

/** Column headers become the field labels on the mobile card layout. */
const tableHeaderLabel = (header: ReactNode): string | null =>
  typeof header === "string" || typeof header === "number"
    ? String(header)
    : null;

/** Staggered entrance so long lists ease in instead of snapping into place. */
const MAX_STAGGER_ITEMS = 12;
const staggerDelay = (index: number) => ({
  animationDelay: `${Math.min(index, MAX_STAGGER_ITEMS) * 35}ms`,
});

const DataTable = <T,>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyMessage = "No records found.",
  minWidthClassName = "min-w-full",
  pagination,
  renderTabletRow,
  renderMobileRow,
  mobileHeader,
}: DataTableProps<T>) => {
  const pageCount = Math.max(pagination?.totalPages ?? 1, 1);
  const firstItem =
    pagination && pagination.total > 0
      ? (pagination.page - 1) * pagination.pageSize + 1
      : 0;
  const lastItem = pagination
    ? Math.min(pagination.page * pagination.pageSize, pagination.total)
    : data.length;

  return (
    <>
      {/* Large screens: full table */}
      <div
        className={`hidden overflow-x-auto ${renderTabletRow ? "lg:block" : "md:block"}`}
      >
        <table
          className={`w-full ${minWidthClassName} text-left text-sm`}
          aria-busy={loading}
        >
          <thead className="bg-primary-50/80 text-[11px] uppercase tracking-[0.08em] text-primary-500 dark:bg-night-raised/80 dark:text-ink-muted">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={`px-5 py-3 font-semibold ${column.headerClassName ?? ""}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-primary-100 dark:divide-night-line">
            {loading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-5 py-12 text-center text-primary-500 dark:text-ink-muted"
                >
                  <span className="inline-flex items-center gap-3">
                    <Spinner /> Loading...
                  </span>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-12 text-center">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, index) => (
                <tr
                  key={rowKey(row)}
                  style={staggerDelay(index)}
                  className="animate-fade-in-up transition-colors duration-150 hover:bg-primary-50/60 dark:hover:bg-night-raised/50"
                >
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={`px-5 py-4 ${column.cellClassName ?? ""}`}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {renderMobileRow ? (
        <div className="overflow-x-auto md:hidden" aria-busy={loading}>
          <ul
            className="min-w-[680px] divide-y divide-primary-100 dark:divide-night-line"
            aria-label="Compact rows"
          >
            {mobileHeader && (
              <li
                className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted"
                aria-hidden="true"
              >
                {mobileHeader}
              </li>
            )}
            {loading ? (
              <li className="px-4 py-10 text-center text-primary-500 dark:text-ink-muted">
                <span className="inline-flex items-center gap-3">
                  <Spinner /> Loading...
                </span>
              </li>
            ) : data.length === 0 ? (
              <li className="px-4 py-10 text-center">{emptyMessage}</li>
            ) : (
              data.map((row, index) => (
                <li
                  key={rowKey(row)}
                  style={staggerDelay(index)}
                  className="animate-fade-in-up px-4 py-3"
                >
                  {renderMobileRow(row)}
                </li>
              ))
            )}
          </ul>
        </div>
      ) : (
        <ul className="grid gap-3 p-3 md:hidden" aria-busy={loading}>
          {loading ? (
            <li className="rounded-2xl border border-primary-100 bg-white/75 px-4 py-12 text-center text-primary-500 shadow-soft dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
              <span className="inline-flex items-center gap-3">
                <Spinner /> Loading...
              </span>
            </li>
          ) : data.length === 0 ? (
            <li className="rounded-2xl border border-primary-100 bg-white/75 px-4 py-12 text-center shadow-soft dark:border-night-line dark:bg-night-panel/80">
              {emptyMessage}
            </li>
          ) : (
            data.map((row, index) => (
              <li
                key={rowKey(row)}
                style={staggerDelay(index)}
                className="animate-fade-in-up rounded-2xl border border-primary-100 bg-white/80 px-4 py-4 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.65)] dark:border-night-line dark:bg-night-panel/85"
              >
                <dl className="grid gap-2.5">
                  {columns.map((column) => {
                    const label = tableHeaderLabel(column.header);
                    return (
                      <div
                        key={column.id}
                        className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1"
                      >
                        {label ? (
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                            {label}
                          </dt>
                        ) : (
                          <dt aria-hidden="true" />
                        )}
                        <dd
                          className={`min-w-0 text-primary-900 dark:text-ink ${column.cellClassName ?? ""} max-sm:text-left max-sm:whitespace-normal`}
                        >
                          {column.render(row)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </li>
            ))
          )}
        </ul>
      )}

      {renderTabletRow && (
        <ul
          className="hidden divide-y divide-primary-100 dark:divide-night-line md:block lg:hidden"
          aria-busy={loading}
          aria-label="Compact table rows"
        >
          {loading ? (
            <li className="px-4 py-10 text-center text-primary-500 dark:text-ink-muted">
              <span className="inline-flex items-center gap-3">
                <Spinner /> Loading...
              </span>
            </li>
          ) : data.length === 0 ? (
            <li className="px-4 py-10 text-center">{emptyMessage}</li>
          ) : (
            data.map((row, index) => (
              <li
                key={rowKey(row)}
                style={staggerDelay(index)}
                className="animate-fade-in-up px-4 py-3"
              >
                {renderTabletRow(row)}
              </li>
            ))
          )}
        </ul>
      )}

      {pagination && (
        <footer className="flex flex-col items-stretch gap-3 border-t border-primary-100 px-4 py-3 text-sm text-primary-500 dark:border-night-line dark:text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="text-center sm:text-left">
            Showing {firstItem}–{lastItem} of {pagination.total} · Page{" "}
            {pagination.page} of {pageCount}
          </span>
          <div className="flex justify-between gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page >= pageCount || loading}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </footer>
      )}
    </>
  );
};

export default DataTable;
