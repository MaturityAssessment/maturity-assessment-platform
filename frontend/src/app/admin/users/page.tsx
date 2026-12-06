"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import OrganizationChoice from "@/components/auth/OrganizationChoice";
import type { OrganizationSelection } from "@/api/organizations";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Pencil, Search, Trash2, UserPlus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { adminErrorKey } from "@/i18n/adminErrors";
import type { RequestErrorKey } from "@/i18n/requestError";
import { emailIssue, nameIssue } from "@/lib/authValidation";
import { Badge, Modal, PageLoading, SideNavbar } from "@/components";
import apiClient from "@/api/axios";
import { useAuth } from "@/context";
import type { CreateUserRequest, UpdateUserRequest, UserDTO } from "@/api/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import AdminBreadcrumb from "@/components/admin/AdminBreadcrumb";

type UserMode = UserDTO["approvalStatus"];

const roleLabels = { ADMIN: "common.roles.admin", CURATOR: "common.roles.curator", USER: "common.roles.user" } as const;

const roleColors: Record<UserDTO["role"], "red" | "violet" | "slate"> = {
  ADMIN: "red",
  CURATOR: "violet",
  USER: "slate",
};

function userInitial(user: UserDTO) {
  return (user.name?.trim() || user.email).charAt(0).toUpperCase();
}

export default function UserManagementPage() {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const { user: currentUser, handleLogout } = useAuth();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [activeMode, setActiveMode] = useState<UserMode>("PENDING");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDTO | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserDTO | null>(null);
  const [userToReset, setUserToReset] = useState<UserDTO | null>(null);
  const [success, setSuccess] = useState<{ key: "userCreated" | "passwordSent" | "registrationRejected"; values?: { email: string } } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const handleCreateUser = async (data: CreateUserRequest) => {
    const response = await apiClient.post<UserDTO>("/api/v1/admin/users", data);
    setUsers((current) => [...current, response.data]);
    setActiveMode("APPROVED");
    clearFilters();
    setError(null);
    setSuccess({ key: "userCreated", values: { email: response.data.email } });
    setIsCreateModalOpen(false);
  };

  const handleResetPassword = async () => {
    if (!userToReset) return;
    await apiClient.post(`/api/v1/admin/users/${userToReset.id}/reset-password`);
    setUsers((current) => current.map((user) => user.id === userToReset.id
      ? { ...user, passwordChangeRequired: true } : user));
    setSuccess({ key: "passwordSent", values: { email: userToReset.email } });
    setError(null);
    setUserToReset(null);
    if (userToReset.id === currentUser?.id) handleLogout("/login");
  };

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<UserDTO[]>("/api/v1/admin/users");
      setUsers(response.data);
      setError(null);
    } catch (err: any) {
      console.error("Error fetching users:", err);
      setError(adminErrorKey(err, "loadUsers"));
      if (err.response?.status === 403) router.push("/dashboard");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const pendingUsers = useMemo(
    () => users.filter((user) => user.approvalStatus === "PENDING"),
    [users]
  );
  const approvedUsers = useMemo(
    () => users.filter((user) => user.approvalStatus === "APPROVED"),
    [users]
  );

  const rejectedUsers = useMemo(() => users.filter((user) => user.approvalStatus === "REJECTED"), [users]);

  const visibleUsers = useMemo(() => {
    const source = activeMode === "PENDING" ? pendingUsers : activeMode === "REJECTED" ? rejectedUsers : approvedUsers;
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

    return source.filter((user) => {
      if (
        activeMode === "APPROVED" &&
        roleFilter !== "ALL" &&
        user.role !== roleFilter
      ) {
        return false;
      }

      return (
        !normalizedQuery ||
        [user.name, user.email, user.organizationName, user.role, t(roleLabels[user.role])].some((value) =>
          value?.toLocaleLowerCase().includes(normalizedQuery)
        )
      );
    });
  }, [activeMode, approvedUsers, pendingUsers, rejectedUsers, roleFilter, searchQuery, t]);

  const sourceUserCount =
    activeMode === "PENDING" ? pendingUsers.length : activeMode === "REJECTED" ? rejectedUsers.length : approvedUsers.length;
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    (activeMode === "APPROVED" && roleFilter !== "ALL");

  const clearFilters = () => {
    setSearchQuery("");
    setRoleFilter("ALL");
  };

  const handleUpdateUser = async (
    id: number,
    userData: UpdateUserRequest
  ) => {
    try {
      const response = await apiClient.put<UserDTO>(
        `/api/v1/admin/users/${id}`,
        userData
      );
      setUsers((current) =>
        current.map((user) => (user.id === id ? response.data : user))
      );
      setIsEditModalOpen(false);
      setEditingUser(null);
      setError(null);
    } catch (err: any) {
      console.error("Error updating user:", err);
      setError(adminErrorKey(err, "update"));
      throw err;
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;

    try {
      await apiClient.delete(`/api/v1/admin/users/${userToDelete.id}`);
      setUsers((current) =>
        current.filter((user) => user.id !== userToDelete.id)
      );
      setIsDeleteModalOpen(false);
      setUserToDelete(null);
      setError(null);
    } catch (err: any) {
      console.error("Error deleting user:", err);
      setError(adminErrorKey(err, "delete"));
    }
  };

  const handleApproveUser = async (id: number) => {
    try {
      const response = await apiClient.patch<UserDTO>(
        `/api/v1/admin/users/${id}/approve`
      );
      setUsers((current) =>
        current.map((user) => (user.id === id ? response.data : user))
      );
      setError(null);
    } catch (err: any) {
      console.error("Error approving user:", err);
      setError(adminErrorKey(err, "approve"));
    }
  };

  const handleRejectUser = async (id: number) => {
    try {
      await apiClient.patch(`/api/v1/admin/users/${id}/reject`);
      setUsers((current) => current.map((user) => user.id === id ? { ...user, approvalStatus: "REJECTED" } : user));
      setSuccess({ key: "registrationRejected" });
      setError(null);
    } catch (err: any) {
      console.error("Error rejecting user:", err);
      setError(adminErrorKey(err, "reject"));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <PageLoading message={t("admin.loadingUsers")} />
        </main>
      </div>
    );
  }

  return (
    <>
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <header className="mb-8">
              <AdminBreadcrumb current={t("admin.usersTitle")} />
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                {t("admin.usersTitle")}
              </h1>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                {t("admin.usersDescription")}
              </p>
              <button
                type="button"
                onClick={() => { setSuccess(null); setIsCreateModalOpen(true); }}
                className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-portal-action px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus:ring-2 focus:ring-portal-300"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {t("admin.createUser")}
              </button>
            </header>

            {success && (
              <p role="status" className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {t(`admin.${success.key}`, success.values)}
              </p>
            )}
            {error && !isDeleteModalOpen && !isEditModalOpen && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {t(`errors.${error}`)}
              </div>
            )}

            <DashboardPanel
              id="platform-users"
              title={t("admin.platformUsers")}
              description={t("admin.registeredUsers", { count: users.length })}
            >
              <div
                role="tablist"
                aria-label={t("admin.approvalStatus")}
                className="mb-5 flex w-fit max-w-full flex-wrap rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === "PENDING"}
                  onClick={() => setActiveMode("PENDING")}
                  className={`rounded-md px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-portal-300 ${
                    activeMode === "PENDING"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {t("admin.pending")}
                  <span className="ml-2 tabular-nums text-slate-400">
                    {format.number(pendingUsers.length)}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === "APPROVED"}
                  onClick={() => setActiveMode("APPROVED")}
                  className={`rounded-md px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-portal-300 ${
                    activeMode === "APPROVED"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {t("admin.approved")}
                  <span className="ml-2 tabular-nums text-slate-400">
                    {format.number(approvedUsers.length)}
                  </span>
                </button>
                <button type="button" role="tab" aria-selected={activeMode === "REJECTED"} onClick={() => setActiveMode("REJECTED")}
                  className={`rounded-md px-4 py-2 text-sm font-semibold ${activeMode === "REJECTED" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}>
                  {t("admin.rejected")} <span className="ml-2 tabular-nums text-slate-400">{format.number(rejectedUsers.length)}</span>
                </button>
              </div>
              {activeMode === "REJECTED" && <p className="mb-4 text-sm text-slate-600">{t("admin.rejectedHelp")}</p>}

              <div
                className={`mb-2 grid gap-3 ${
                  activeMode === "APPROVED"
                    ? "sm:grid-cols-[minmax(0,1fr)_180px]"
                    : ""
                }`}
              >
                <label className="relative block min-w-0">
                  <span className="sr-only">{t("admin.searchUsers")}</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label={t("admin.searchUsers")}
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={t("admin.searchUsersPlaceholder")}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
                      aria-label={t("common.actions.clearSearch")}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </label>

                {activeMode === "APPROVED" && (
                  <label>
                    <span className="sr-only">{t("admin.filterRole")}</span>
                    <select
                      aria-label={t("admin.filterRole")}
                      value={roleFilter}
                      onChange={(event) => setRoleFilter(event.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
                    >
                      <option value="ALL">{t("admin.allRoles")}</option>
                      <option value="ADMIN">{t("common.roles.admin")}</option>
                      <option value="CURATOR">{t("common.roles.curator")}</option>
                      <option value="USER">{t("common.roles.user")}</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="mb-2 flex min-h-6 items-center justify-between gap-4 text-xs text-slate-500">
                <span aria-live="polite">
                  {t("admin.showingUsers", { visible: visibleUsers.length, total: sourceUserCount })}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
                  >
                    {t("common.actions.clearFilters")}
                  </button>
                )}
              </div>

              {visibleUsers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
                  <h3 className="font-semibold text-slate-900">
                    {hasActiveFilters
                      ? t("admin.noMatchingUsers")
                      : activeMode === "PENDING"
                        ? t("admin.noPending")
                        : activeMode === "REJECTED" ? t("admin.noRejected") : t("admin.noApproved")}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {hasActiveFilters
                      ? t("admin.adjustUserFilters")
                      : activeMode === "PENDING"
                        ? t("admin.pendingEmptyHelp")
                        : activeMode === "REJECTED" ? t("admin.rejectedEmptyHelp") : t("admin.approvedEmptyHelp")}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 text-sm font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus:ring-2 focus:ring-portal-300"
                    >
                      {t("common.actions.clearFilters")}
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="pb-3 pr-5">{t("common.roles.user")}</th>
                        {activeMode === "PENDING" ? (
                          <th className="px-5 pb-3">{t("admin.organization")}</th>
                        ) : (
                          <>
                            <th className="px-5 pb-3">{t("admin.role")}</th>
                            <th className="px-5 pb-3">{t("admin.organization")}</th>
                          </>
                        )}
                        <th className="pb-3 pl-5 text-right">{t("common.actionsLabel")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleUsers.map((user) => (
                        <tr key={user.id} className="group">
                          <td className="py-4 pr-5">
                            <div className="flex max-w-sm items-center gap-3">
                              <span
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-portal-50 text-sm font-bold text-portal-action"
                                aria-hidden="true"
                              >
                                {userInitial(user)}
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-slate-900">
                                  {user.name?.trim() || t("admin.nameMissing")}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-slate-500">
                                  {user.email}
                                </span>
                              </span>
                            </div>
                          </td>
                          {activeMode !== "PENDING" && (
                            <td className="px-5 py-4">
                              <Badge color={roleColors[user.role]}>
                                {t(roleLabels[user.role])}
                              </Badge>
                            </td>
                          )}
                          <td className="px-5 py-4 text-sm text-slate-600">
                            {user.organizationName?.trim() || t("admin.notProvided")}
                          </td>
                          <td className="py-4 pl-5">
                            <div className="flex items-center justify-end gap-1">
                              {activeMode === "REJECTED" ? <span className="text-xs text-slate-500">{t("admin.retainedAudit")}</span> : activeMode === "PENDING" ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleApproveUser(user.id)}
                                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-300"
                                    aria-label={t("admin.approveAccess", { email: user.email })}
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("admin.approve")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRejectUser(user.id)}
                                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-300"
                                    aria-label={t("admin.rejectAccess", { email: user.email })}
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("admin.reject")}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingUser(user);
                                      setIsEditModalOpen(true);
                                    }}
                                    className="rounded-md p-2 text-slate-400 transition hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
                                    aria-label={t("admin.editUser", { email: user.email })}
                                    title={t("admin.editRole")}
                                  >
                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { setSuccess(null); setUserToReset(user); }}
                                    className="rounded-md p-2 text-slate-400 transition hover:bg-amber-50 hover:text-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-300"
                                    aria-label={t("admin.resetUserPassword", { email: user.email })}
                                    title={t("admin.resetPassword")}
                                  >
                                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                  {user.id !== currentUser?.id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setError(null);
                                        setUserToDelete(user);
                                        setIsDeleteModalOpen(true);
                                      }}
                                      className="rounded-md p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-300"
                                      aria-label={t("admin.deleteUserLabel", { email: user.email })}
                                      title={t("admin.deleteUser")}
                                    >
                                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </DashboardPanel>
          </div>
        </main>
      </div>

      {isCreateModalOpen && (
        <CreateUserModal onClose={() => setIsCreateModalOpen(false)} onSubmit={handleCreateUser} />
      )}
      {userToReset && (
        <ResetPasswordModal user={userToReset} onClose={() => setUserToReset(null)} onConfirm={handleResetPassword} />
      )}
      {editingUser && (
        <EditUserModal
          isOpen={isEditModalOpen}
          user={editingUser}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingUser(null);
          }}
          onSubmit={(userData) => handleUpdateUser(editingUser.id, userData)}
        />
      )}

      {userToDelete && (
        <DeleteConfirmModal
          isOpen={isDeleteModalOpen}
          user={userToDelete}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setUserToDelete(null);
          }}
          error={error}
          onConfirm={handleDeleteUser}
        />
      )}
    </>
  );
}

function CreateUserModal({ onClose, onSubmit }: {
  onClose: () => void;
  onSubmit: (data: CreateUserRequest) => Promise<void>;
}) {
  const t = useTranslations();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selection, setSelection] = useState<OrganizationSelection>({ organizationName: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    const issue = nameIssue(name) || emailIssue(email) ||
      ((!selection.organizationId && !selection.organizationName?.trim()) || (selection.organizationName?.trim().length ?? 0) > 255 ? "organizationRequired" : null);
    if (issue) {
      setError(issue);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), email: email.trim(), ...selection });
    } catch (error) {
      setError(adminErrorKey(error, "create"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal className="max-h-[calc(100dvh-2rem)] overflow-y-auto" isOpen onClose={onClose} title={t("admin.createUser")} maxWidth="md" closeButtonDisabled={submitting} footer={
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} disabled={submitting}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60">{t("common.actions.cancel")}</button>
        <button type="submit" form="create-user-form" disabled={submitting}
          className="rounded-lg bg-portal-action px-4 py-2 text-sm font-semibold text-white hover:bg-portal-action-hover disabled:opacity-60">
          {submitting ? t("admin.creatingSending") : t("admin.createEmailPassword")}
        </button>
      </div>
    }>
      <form id="create-user-form" noValidate onSubmit={submit} className="space-y-5">
        <p className="text-sm leading-6 text-slate-600">
          {t("admin.createHelp")}
        </p>
        {error && <p role="alert" className="text-sm text-red-700">{t(`errors.${error}`)}</p>}
        <div className="space-y-2">
          <Label htmlFor="create-user-name">{t("admin.name")}</Label>
          <Input id="create-user-name" name="name" autoComplete="name" required autoFocus maxLength={255}
            value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="create-user-email">{t("settings.email")}</Label>
          <Input id="create-user-email" name="email" type="email" autoComplete="email" required maxLength={255}
            value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} />
        </div>
        <OrganizationChoice value={selection} onChange={setSelection} disabled={submitting} />
        <p className="text-sm text-slate-600">{t("admin.organizationHelp")}</p>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onConfirm }: {
  user: UserDTO;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const t = useTranslations();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);

  const reset = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
    } catch (error) {
      setError(adminErrorKey(error, "reset"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal className="max-h-[calc(100dvh-2rem)] overflow-y-auto" isOpen onClose={onClose} title={t("admin.resetPassword")} closeButtonDisabled={submitting} footer={
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} disabled={submitting}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60">{t("common.actions.cancel")}</button>
        <button type="button" onClick={() => void reset()} disabled={submitting}
          className="rounded-lg bg-portal-action px-4 py-2 text-sm font-semibold text-white hover:bg-portal-action-hover disabled:opacity-60">
          {submitting ? t("admin.sending") : t("admin.resetEmailPassword")}
        </button>
      </div>
    }>
      <p className="text-sm leading-6 text-slate-600">
        {t.rich("admin.resetConfirm", { address: user.email, email: (chunks) => <strong>{chunks}</strong> })}
      </p>
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{t(`errors.${error}`)}</p>}
    </Modal>
  );
}

function EditUserModal({
  user,
  onClose,
  onSubmit,
  isOpen,
}: {
  user: UserDTO;
  onClose: () => void;
  onSubmit: (data: UpdateUserRequest) => Promise<void>;
  isOpen: boolean;
}) {
  const t = useTranslations();
  const [role, setRole] = useState<UserDTO["role"]>(user.role);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (role === user.role) {
      setError("adminDifferentRole");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ role });
    } catch (error) {
      setError(adminErrorKey(error, "update"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      isOpen={isOpen}
      onClose={onClose}
      title={t("admin.editRole")}
      maxWidth="md"
      footer={
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            {t("common.actions.cancel")}
          </button>
          <button
            type="submit"
            form="edit-user-form"
            disabled={submitting}
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-portal-action px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? t("common.actions.saving") : t("admin.saveChanges")}
          </button>
        </div>
      }
    >
      <form id="edit-user-form" onSubmit={handleSubmit}>
        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {t(`errors.${error}`)}
          </div>
        )}
        <div className="mb-4">
          <label
            htmlFor="edit-email-display"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            {t("settings.email")}
          </label>
          <input
            type="email"
            id="edit-email-display"
            value={user.email}
            disabled
            className="h-10 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500"
          />
        </div>
        <div>
          <label
            htmlFor="edit-role"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            {t("admin.role")}
          </label>
          <select
            id="edit-role"
            required
            value={role}
            onChange={(event) =>
              setRole(event.target.value as UserDTO["role"])
            }
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-portal-400 focus:ring-2 focus:ring-portal-100"
          >
            <option value="USER">{t("common.roles.user")}</option>
            <option value="CURATOR">{t("common.roles.curator")}</option>
            <option value="ADMIN">{t("common.roles.admin")}</option>
          </select>
        </div>
      </form>
    </Modal>
  );
}

function DeleteConfirmModal({
  user,
  onClose,
  onConfirm,
  isOpen,
  error,
}: {
  user: UserDTO;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isOpen: boolean;
  error: RequestErrorKey | null;
}) {
  const t = useTranslations();
  return (
    <Modal
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      isOpen={isOpen}
      onClose={onClose}
      title={t("admin.deleteUser")}
      maxWidth="md"
      footer={
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            {t("common.actions.cancel")}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-300"
          >
            {t("admin.deleteUser")}
          </button>
        </div>
      }
    >
      {error && <p role="alert" className="mb-4 text-sm text-red-700">{t(`errors.${error}`)}</p>}
      <p className="text-sm leading-6 text-slate-600">
        {t.rich("admin.deleteUserConfirm", { address: user.email, email: (chunks) => <span className="font-semibold text-slate-900">{chunks}</span> })}
      </p>
    </Modal>
  );
}
