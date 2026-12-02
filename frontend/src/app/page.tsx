"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button, PageLoading } from "@/components";
import { useAuth } from "@/context";
import SettingsButton from "@/components/settings/SettingsButton";
import Link from "next/link";

export default function Home() {
  const t = useTranslations("auth.home");
  const common = useTranslations("common");
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      router.push("/dashboard");
    }
  }, [isAuthenticated, router]);

  if (isAuthenticated === null) {
    return <PageLoading message={common("loading")} />;
  }

  if (isAuthenticated) {
    return <PageLoading message={t("redirecting")} />;
  }

  return (
    <div className="relative min-h-screen bg-gray-50 flex items-center justify-center px-4 py-16">
      <div className="absolute right-4 top-4"><SettingsButton /></div>
      <div className="text-center space-y-6">
        <div>
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            {t("title")}
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            {t("description")}
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <Button asChild>
              <Link href="/login">{t("login")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/register">{t("register")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
