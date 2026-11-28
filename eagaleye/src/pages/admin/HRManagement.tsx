import { useEffect, useState, type FormEvent } from "react";
import { UserPlus, Users } from "lucide-react";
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
}

const emptyForm = { name: "", email: "" };

const HRManagement = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<HrUser[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadHrUsers = async () => {
    try {
      const response = await api.get("/api/users/hr");
      setUsers(Array.isArray(response.data.data) ? response.data.data : []);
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
      await api.post("/api/users/hr", form);
      setForm(emptyForm);
      showToast("HR account registered for your company.", "success");
      await loadHrUsers();
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setIsSubmitting(false);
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
          Register HR staff for this company. HR accounts can access this
          company&apos;s employee and HR data only.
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
                  </div>
                  <span
                    className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${
                      hr.isActive
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                        : "bg-primary-100 text-primary-700 dark:bg-night-raised dark:text-ink-muted"
                    }`}
                  >
                    {hr.isActive ? "Active" : "Inactive"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};

export default HRManagement;
