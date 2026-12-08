"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import LanguageSettings from "@/components/settings/LanguageSettings";
import TourRecommendationSettings from "@/components/settings/TourRecommendationSettings";
import { KeyRound } from "lucide-react";
import { useAuth } from "@/context";
import { Modal } from "@/components/ui/modal";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Account settings, opened from the account menu so people keep their place. */
export default function SettingsDialog({ isOpen, onClose }: SettingsDialogProps) {
  const { user, handleLogout } = useAuth();
  const t = useTranslations("settings");
  const common = useTranslations("common");
  const [languagePending, setLanguagePending] = useState(false);
  const [tourPreferencesPending, setTourPreferencesPending] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const close = () => {
    setChangingPassword(false);
    onClose();
  };

  const details = [
    { id: "name", label: t("name"), value: user?.name?.trim() || t("notSet") },
    { id: "email", label: t("email"), value: user?.email ?? "" },
    { id: "organization", label: t("organization"), value: user?.organizationName?.trim() || t("none") },
    {
      id: "role",
      label: t("role"),
      value: [
        common(user?.organizationAdministrator ? "roles.organizationAdmin" : "roles.member"),
        ...(user?.role === "ADMIN" ? [common("roles.platformAdmin")] : []),
        ...(user?.role === "CURATOR" ? [common("roles.curator")] : []),
        ...(user?.role === "USER" ? [common("roles.user")] : []),
      ],
    },
  ];

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={t("title")}
      closeButtonDisabled={languagePending || tourPreferencesPending}
      maxWidth="lg"
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      <div className="space-y-6">
        <section aria-labelledby="settings-account">
          <h3 id="settings-account" className="text-sm font-semibold text-slate-900">
            {t("account")}
          </h3>
          <dl className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {details.map((detail) => (
              <div key={detail.id} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[8rem_1fr] sm:gap-4">
                <dt className="text-sm text-slate-500">{detail.label}</dt>
                <dd className="min-w-0 break-words text-sm text-slate-900">
                  {Array.isArray(detail.value)
                    ? detail.value.map((line, index) => <span key={index} className="block">{line}</span>)
                    : detail.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="settings-language">
          <h3 id="settings-language" className="mb-3 text-sm font-semibold text-slate-900">{t("language.title")}</h3>
          <LanguageSettings onPendingChange={setLanguagePending} />
        </section>

        <section aria-labelledby="settings-tours">
          <h3 id="settings-tours" className="text-sm font-semibold text-slate-900">{t("tours.title")}</h3>
          <TourRecommendationSettings onPendingChange={setTourPreferencesPending} />
        </section>

        <section aria-labelledby="settings-password">
          <h3 id="settings-password" className="text-sm font-semibold text-slate-900">
            {t("password")}
          </h3>
          {changingPassword ? (
            <div className="mt-3 rounded-lg border border-slate-200 p-4">
              <ChangePasswordForm
                showHeading={false}
                onSuccess={() => handleLogout("/login?status=password-changed")}
              />
              <button
                type="button"
                onClick={() => setChangingPassword(false)}
                className="mt-3 w-full rounded-md py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"
              >
                {common("actions.cancel")}
              </button>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3">
              <p className="min-w-0 flex-1 basis-48 text-sm text-slate-600">
                {t("passwordSignOut")}
              </p>
              <button
                type="button"
                onClick={() => setChangingPassword(true)}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"
              >
                <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {t("changePassword")}
              </button>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
