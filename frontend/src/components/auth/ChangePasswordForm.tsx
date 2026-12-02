"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { passwordIssue } from "@/lib/authValidation";
import apiClient from "@/api/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ChangePasswordForm({
  required = false,
  showHeading = true,
  onSuccess,
}: {
  required?: boolean;
  /** Off when the form sits inside a section that already names it. */
  showHeading?: boolean;
  onSuccess: () => void;
}) {
  const t = useTranslations("auth.password");
  const errors = useTranslations("errors");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!currentPassword) { setError("passwordRequired"); return; }
    if (newPassword !== confirmPassword) {
      setError("passwordConfirmationMismatch");
      return;
    }
    if (passwordIssue(newPassword)) {
      setError("invalidNewPassword");
      return;
    }
    if (newPassword === currentPassword) {
      setError("passwordUnchanged");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.put("/api/v1/user/me/password", {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSuccess();
    } catch (error) {
      setError(requestErrorKey(error, "passwordChangeFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <div>
        {showHeading && (
          <>
            <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
            <p className="mt-2 text-sm text-slate-600">
              {required
                ? t("requiredDescription")
                : t("description")}
            </p>
          </>
        )}
        <p id="password-guidance" className="mt-2 text-sm text-slate-600">
          {t("guidance")}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="current-password">{t("current")}</Label>
        <Input id="current-password" name="currentPassword" type="password" autoComplete="current-password"
          required autoFocus value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={submitting} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-password">{t("new")}</Label>
        <Input id="new-password" name="newPassword" type="password" autoComplete="new-password"
          required minLength={12} aria-describedby="password-guidance"
          value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={submitting} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">{t("confirm")}</Label>
        <Input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password"
          required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={submitting} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{errors(error)}</p>}
      <Button type="submit" disabled={submitting} className="w-full bg-indigo-600 text-white hover:bg-indigo-700">
        {submitting ? t("submitting") : t("title")}
      </Button>
    </form>
  );
}
