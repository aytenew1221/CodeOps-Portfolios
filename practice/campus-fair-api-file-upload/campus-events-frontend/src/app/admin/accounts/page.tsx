"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  getAccounts,
  createStaffAccount,
  createOrganizerAccount,
  updateAccountStatus,
  type ManagedAccount,
} from "@/services/accountService";

import {
  getStoredUser,
  type AuthUser,
} from "@/services/authService";

type AccountFilter = "ALL" | "ADMIN" | "ORGANIZER" | "STAFF" | "STUDENT";

export default function AdminAccountsPage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState<"ORGANIZER" | "STAFF">("ORGANIZER");

  const [filter, setFilter] = useState<AccountFilter>("ALL");
  const [search, setSearch] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getAccounts();
      setAccounts(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const storedUser = getStoredUser();

    if (!storedUser) {
      router.replace("/login");
      return;
    }

    if (storedUser.role !== "ADMIN") {
      router.replace("/");
      return;
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentUser(storedUser);
    void loadAccounts();
  }, [router, loadAccounts]);

  const filteredAccounts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return accounts.filter((account) => {
      const matchesRole =
        filter === "ALL" || account.role === filter;

      const matchesSearch =
        !normalizedSearch ||
        account.name.toLowerCase().includes(normalizedSearch) ||
        account.email.toLowerCase().includes(normalizedSearch);

      return matchesRole && matchesSearch;
    });
  }, [accounts, filter, search]);

  const counts = useMemo(
    () => ({
      total: accounts.length,
      admins: accounts.filter((account) => account.role === "ADMIN").length,
      organizers: accounts.filter((account) => account.role === "ORGANIZER").length,
      staff: accounts.filter((account) => account.role === "STAFF").length,
      students: accounts.filter((account) => account.role === "STUDENT").length,
      active: accounts.filter((account) => account.isActive).length,
      inactive: accounts.filter((account) => !account.isActive).length,
    }),
    [accounts],
  );

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const createAccount = newRole === "ORGANIZER" ? createOrganizerAccount : createStaffAccount;
      const result = await createAccount({
        name: name.trim(),
        email: email.trim(),
        password,
      });

      setAccounts((previous) => [
        result.user,
        ...previous.filter((account) => account.id !== result.user.id),
      ]);

      setName("");
      setEmail("");
      setPassword("");

      setSuccess(
        `${newRole === "ORGANIZER" ? "Organizer" : "Staff"} account created successfully for ${result.user.email}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create Staff account.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(account: ManagedAccount) {
    const nextStatus = !account.isActive;

    const confirmed = window.confirm(
      `${nextStatus ? "Activate" : "Deactivate"} the account for ${account.email}?`,
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setBusyAccountId(account.id);

    try {
      const updated = await updateAccountStatus(account.id, nextStatus);

      setAccounts((previous) =>
        previous.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      );

      setSuccess(
        `${updated.email} has been ${updated.isActive ? "activated" : "deactivated"}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update account status.",
      );
    } finally {
      setBusyAccountId(null);
    }
  }

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-7xl px-5 py-16">
        <p className="text-slate-600">Checking administrator access...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-10">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-green-700">
            Administration
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
            Account Management
          </h1>
          <p className="mt-2 text-slate-600">
            Create organizer or legacy Staff accounts and manage registered users.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAccounts()}
          disabled={loading}
          className="rounded-lg border border-green-700 px-4 py-2.5 font-semibold text-green-700 transition hover:bg-green-50 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Accounts"}
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: "Total Accounts", value: counts.total },
          { label: "Administrators", value: counts.admins },
          { label: "Organizers", value: counts.organizers },
          { label: "Staff Members", value: counts.staff },
          { label: "Students", value: counts.students },
          { label: "Active Accounts", value: counts.active },
          { label: "Inactive Accounts", value: counts.inactive },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm font-medium text-slate-500">{item.label}</p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {item.value}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            Create Staff Account
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            New accounts are created with the STAFF role and activated by default.
          </p>
        </div>

        <form onSubmit={handleCreateStaff} className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Account Role
            <select
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as "ORGANIZER" | "STAFF")}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 font-normal"
            >
              <option value="ORGANIZER">Organizer</option>
              <option value="STAFF">Legacy Staff</option>
            </select>
          </label>
          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Full Name
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={80}
              required
              autoComplete="name"
              placeholder="Enter full name"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 font-normal outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
            />
          </label>

          <label className="space-y-2 text-sm font-semibold text-slate-700">
            Email Address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={150}
              required
              autoComplete="email"
              placeholder="organizer@example.com"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 font-normal outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
            />
          </label>

          <label className="space-y-2 text-sm font-semibold text-slate-700 md:col-span-2">
            Temporary Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={64}
              required
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 font-normal outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
            />
          </label>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-green-700 px-6 py-3 font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Creating Account..." : `Create ${newRole === "ORGANIZER" ? "Organizer" : "Staff"} Account`}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-4 border-b border-slate-200 p-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Registered Accounts
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              View accounts and change their active status.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-4 py-2.5 outline-none focus:border-green-700"
            />

            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as AccountFilter)
              }
              className="rounded-lg border border-slate-300 px-4 py-2.5 outline-none focus:border-green-700"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">Administrators</option>
            <option value="ORGANIZER">Organizers</option>
              <option value="STAFF">Staff</option>
              <option value="STUDENT">Students</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="p-8 text-center text-slate-600">
            Loading accounts...
          </p>
        ) : filteredAccounts.length === 0 ? (
          <p className="p-8 text-center text-slate-600">
            No matching accounts found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Account</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Created</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.map((account) => (
                  <tr key={account.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">
                        {account.name}
                      </p>
                      <p className="mt-1 text-slate-500">{account.email}</p>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                        {account.role}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {Number.isNaN(Date.parse(account.createdAt))
                        ? "—"
                        : new Date(account.createdAt).toLocaleDateString()}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          account.isActive
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {account.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(account)}
                        disabled={busyAccountId === account.id}
                        className={`rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                          account.isActive
                            ? "border border-red-300 text-red-700 hover:bg-red-50"
                            : "border border-green-300 text-green-700 hover:bg-green-50"
                        }`}
                      >
                        {busyAccountId === account.id
                          ? "Updating..."
                          : account.isActive
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-200 px-5 py-4 text-sm text-slate-500">
          Showing {filteredAccounts.length} of {accounts.length} accounts
        </div>
      </section>
    </main>
  );
}
