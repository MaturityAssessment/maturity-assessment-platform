"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import OrganizationChoice from "@/components/auth/OrganizationChoice";
import type { OrganizationSelection } from "@/api/organizations";
import { useRouter } from "next/navigation";
import { Clock, Shield, Upload, UserPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { adminErrorKey } from "@/i18n/adminErrors";
import type { RequestErrorKey } from "@/i18n/requestError";
import { emailIssue, nameIssue } from "@/lib/authValidation";
import { Modal, PageLoading, SideNavbar } from "@/components";
import apiClient from "@/api/axios";
import { useAuth } from "@/context";
import type { CreateUserRequest, UpdateUserRequest, UserDTO } from "@/api/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UserAccounts from "@/components/admin/UserAccounts";
import OrganizationDirectory from "@/components/admin/OrganizationDirectory";
import useManagementCounts from "@/components/admin/useManagementCounts";
import MemberImportManagement from "@/components/member-imports/MemberImportManagement";
import AccountDeletionModal from "@/components/admin/AccountDeletionModal";
import type { DeletionOutcome } from "@/api/accountDeletion";
import type { ImportBatch } from "@/api/memberImports";
import MemberImports from "@/components/member-imports/MemberImports";
import { countImportBatches, importCounts } from "@/lib/memberImports";
import AdminBreadcrumb from "@/components/admin/AdminBreadcrumb";

const managementViews = ["users", "onboarding", "imports", "organizations"] as const;
type ManagementView = (typeof managementViews)[number];

export default function UserManagementPage() {
  const t = useTranslations();
  const totals = useManagementCounts();
  const router = useRouter();
  const { user: currentUser, handleLogout } = useAuth();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [view, setView] = useState<ManagementView>("users");
  const [focusedEmail, setFocusedEmail] = useState("");
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [importsVersion, setImportsVersion] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDTO | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserDTO | null>(null);
  const [userToReset, setUserToReset] = useState<UserDTO | null>(null);
  const [success, setSuccess] = useState<{ key: "userCreated" | "passwordSent" | "registrationRejected" | "accountsDeleted" | "organizationClosed" | "importApplied" | "importRejected"; values?: { email?: string; count?: number; organization?: string } } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const handleCreateUser = async (data: CreateUserRequest) => {
    const response = await apiClient.post<UserDTO>("/api/v1/admin/users", data);
    setUsers((current) => [...current, response.data]);
    setView("users");
    setFocusedEmail(response.data.email);
    setError(null);
    setSuccess({ key: "userCreated", values: { email: response.data.email } });
    setIsCreateModalOpen(false);
    void totals.refresh();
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

  const handleDeleted = async (outcome: DeletionOutcome) => {
    setUserToDelete(null);
    await fetchUsers();
    void totals.refresh();
    setSuccess({ key: outcome.organizationClosed ? "organizationClosed" : "accountsDeleted", values: { count: outcome.deletedAccountCount } });
  };

  const reloadUsers = () => apiClient.get<UserDTO[]>("/api/v1/admin/users").then((response) => setUsers(response.data)).catch(err => setError(adminErrorKey(err, "loadUsers")));

  const handleImportApplied = (batch: ImportBatch) => {
    void reloadUsers();
    setError(null);
    setSuccess({ key: "importApplied", values: { count: importCounts(batch).create, organization: batch.organizationName } });
  };

  const handleApproveUser = async (id: number) => {
    setDecisionBusy(true);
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
    } finally { setDecisionBusy(false); }
  };

  const handleRejectUser = async (id: number) => {
    setDecisionBusy(true);
    try {
      await apiClient.patch(`/api/v1/admin/users/${id}/reject`);
      setUsers((current) => current.map((user) => user.id === id ? { ...user, approvalStatus: "REJECTED" } : user));
      setSuccess({ key: "registrationRejected" });
      setError(null);
    } catch (err: any) {
      console.error("Error rejecting user:", err);
      setError(adminErrorKey(err, "reject"));
    } finally { setDecisionBusy(false); }
  };

  const countByView: Record<ManagementView, number | null> = {
    users: users.length,
    onboarding: users.filter(user => user.approvalStatus === "PENDING").length,
    imports: countImportBatches(totals.importCounts, "SUBMITTED"),
    organizations: totals.organizationCount,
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
            <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 flex-1">
                <AdminBreadcrumb current={t("admin.usersTitle")} />
                <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                  {t("admin.usersTitle")}
                </h1>
                <p className="mt-2 text-sm text-slate-600 sm:text-base">
                  {t("admin.usersDescription")}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 sm:max-w-sm sm:shrink-0">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => { setSuccess(null); setView("onboarding"); setIsCreateModalOpen(true); }}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-portal-action px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus:ring-2 focus:ring-portal-300"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {t("admin.createUser")}
                </button>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => { setSuccess(null); setView("imports"); setIsImportOpen(true); }}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-portal-300"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {t("memberImports.title")}
                </button>
              </div>
            </header>

            {success && (
              <p role="status" className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {t(`admin.${success.key}`, success.values)}
              </p>
            )}
            {error && !userToDelete && !isEditModalOpen && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {t(`errors.${error}`)}
              </div>
            )}

            <div role="tablist" aria-label={t("userManagement.sections")} className="mb-6 flex flex-wrap gap-1 border-b border-slate-200">
              {managementViews.map(item => <button key={item} type="button" role="tab"
                id={`management-tab-${item}`} aria-controls={`management-panel-${item}`} aria-selected={view === item}
                aria-label={t(`userManagement.${item}`)} aria-describedby={`management-count-${item}`}
                tabIndex={view === item ? 0 : -1}
                onKeyDown={event => {
                  const tabs = managementViews;
                  const index = tabs.indexOf(item);
                  const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
                  if (next !== -1) { event.preventDefault(); setView(tabs[next]); setFocusedEmail(""); document.getElementById(`management-tab-${tabs[next]}`)?.focus(); }
                }}
                onClick={() => { setView(item); setFocusedEmail(""); }}
                className={`min-h-12 border-b-2 px-4 py-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${view === item ? "border-portal-action text-portal-action" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
                {t(`userManagement.${item}`)}
                <ManagementCount view={item} count={countByView[item]} />
              </button>)}
            </div>
            <div role="tabpanel" id={`management-panel-${view}`} aria-labelledby={`management-tab-${view}`}>
              {view === "organizations" ? <OrganizationDirectory onCountChanged={totals.setOrganizationCount} /> : view === "imports" ? <MemberImportManagement refreshVersion={importsVersion} onApplied={handleImportApplied}
                counts={totals.importCounts} countsLoading={totals.loading} onRefreshCounts={totals.refresh}
                onResetPassword={id => {
                  const account = users.find(user => user.id === id);
                  if (account) { setUserToReset(account); setSuccess(null); }
                  else setError("resourceNotFound");
                }} /> : <>
                <UserAccounts key={`${view}-${focusedEmail}`} users={users} onboarding={view === "onboarding"} initialQuery={focusedEmail}
                  currentUserId={currentUser?.id} busy={decisionBusy}
                  onEdit={user => { setEditingUser(user); setIsEditModalOpen(true); }}
                  onReset={user => { setSuccess(null); setUserToReset(user); }}
                  onDelete={user => { setError(null); setUserToDelete(user); }}
                  onReview={user => { setView("onboarding"); setFocusedEmail(user.email); }}
                  onView={user => { setView("users"); setFocusedEmail(user.email); }}
                  onApprove={id => void handleApproveUser(id)} onReject={id => void handleRejectUser(id)} />
              </>}
            </div>
          </div>
        </main>
      </div>

      {isImportOpen && (
        <MemberImports
          platform
          onClose={() => setIsImportOpen(false)}
          onChanged={() => setImportsVersion(value => value + 1)}
          onApplied={(batch) => {
            setIsImportOpen(false);
            handleImportApplied(batch);
          }}
        />
      )}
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
        <AccountDeletionModal userId={userToDelete.id} onClose={() => setUserToDelete(null)} onDeleted={handleDeleted} />
      )}
    </>
  );
}

function ManagementCount({ view, count }: { view: ManagementView; count: number | null }) {
  const t = useTranslations("userManagement"), format = useFormatter();
  const description = count === null ? t("countUnavailable") : t(`tabCounts.${view}`, { count });
  return <>
    <span aria-hidden="true" title={description} className={`ml-2 rounded-full px-2 py-0.5 text-xs tabular-nums ${count && (view === "onboarding" || view === "imports") ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600"}`}>{count === null ? "—" : format.number(count)}</span>
    <span id={`management-count-${view}`} className="sr-only">{description}</span>
  </>;
}

function CreateUserModal({ onClose, onSubmit }: {
  onClose: () => void;
  onSubmit: (data: CreateUserRequest) => Promise<void>;
}) {
  const t = useTranslations();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selection, setSelection] = useState<OrganizationSelection>({});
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
        <OrganizationChoice value={selection} onChange={setSelection} disabled={submitting} label={t("admin.organization")} hints={{
          join: <span className="flex items-center gap-1.5"><Clock className="size-3.5 shrink-0 text-slate-500" aria-hidden="true" />{t("admin.organizationJoinHelp")}</span>,
          create: <span className="flex items-center gap-1.5"><Shield className="size-3.5 shrink-0 text-violet-700" aria-hidden="true" />{t("admin.organizationCreateHelp")}</span>,
        }} />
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
