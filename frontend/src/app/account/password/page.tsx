"use client";

import { useTranslations } from "next-intl";
import SettingsButton from "@/components/settings/SettingsButton";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

export default function ChangePasswordPage() {
  const t = useTranslations("auth.password");
  const { isAuthenticated, user, handleLogout, isSigningOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated === false && !isSigningOut) router.replace("/login");
  }, [isAuthenticated, isSigningOut, router]);

  if (!user) return <p className="p-8 text-slate-600">{t("loading")}</p>;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="absolute right-4 top-4"><SettingsButton /></div>
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <ChangePasswordForm onSuccess={() => handleLogout("/login?status=password-changed")} />
        <Link href="/dashboard" className="mt-5 block text-center text-sm font-medium text-indigo-600">
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
