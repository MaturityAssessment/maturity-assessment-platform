"use client";

import { safeReturnTo } from "@/lib/authRedirect";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { emailIssue } from "@/lib/authValidation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import apiClient from "@/api/axios";
import { useAuth } from "@/context/AuthContext";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
} from "@/config/authStorage";

interface LoginFormProps {
  registrationSubmitted?: boolean;
  passwordChanged?: boolean;
}

export default function LoginForm({
  registrationSubmitted = false,
  passwordChanged = false,
}: LoginFormProps) {
  const t = useTranslations("auth");
  const errors = useTranslations("errors");
  const [returnTo, setReturnTo] = useState("/dashboard");
  useEffect(() => { setReturnTo(safeReturnTo(new URLSearchParams(window.location.search).get("returnTo"))); }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const router = useRouter();
  const { refreshUserData } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const issue = emailIssue(email) ?? (!password ? "passwordRequired" : null);
    setError(issue);
    if (issue) return;
    setIsLoading(true);

    try {
      const response = await apiClient.post<{
        accessToken: string;
        refreshToken: string;
      }>("/api/v1/auth/login", {
        email,
        password,
      });

      localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, response.data.accessToken);
      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, response.data.refreshToken);

      await refreshUserData();

      router.push(safeReturnTo(new URLSearchParams(window.location.search).get("returnTo")));
    } catch (failure) {
      setError(requestErrorKey(failure, "loginFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-gray-50 flex items-center justify-center p-6 rounded-lg border border-gray-200">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            {t("login.title")}
          </h2>
        </div>
        {passwordChanged && (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {t("login.passwordChanged")}
          </p>
        )}
        {registrationSubmitted && (
          <div role="status" className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-md px-4 py-3">
            {t("login.registrationSubmitted")}
          </div>
        )}
        <form
          noValidate
          className="mt-8 flex flex-col gap-6"
          onSubmit={handleSubmit}
        >
          <div className="space-y-2">
            <Label htmlFor="email">{t("fields.email")}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder={t("fields.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("fields.password")}</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder={t("login.passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-white"
            />
          </div>

          {error && (
            <div role="alert" className="text-red-600 text-sm text-center">
              {errors(error)}
            </div>
          )}

          <Button type="submit" disabled={isLoading} className="w-full sm:w-auto">
            {isLoading ? t("login.submitting") : t("login.submit")}
          </Button>

          <p className="text-center text-sm text-gray-700">
            {t.rich("login.noAccount", { register: chunks => <Link
              href={returnTo.startsWith("/register?") ? returnTo : `/register?returnTo=${encodeURIComponent(returnTo)}`}
              className="font-medium text-blue-600 hover:text-blue-500"
            >
              {chunks}
            </Link> })}
          </p>
        </form>
      </div>
    </div>
  );
}
