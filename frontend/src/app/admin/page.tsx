"use client";

import { useTranslations } from "next-intl";
import { ClipboardList, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PageLoading, SideNavbar } from "@/components";
import { useAuth } from "@/context";

const adminPages = [
  {
    href: "/admin/users",
    title: "usersTitle",
    description: "usersDescription",
    icon: Users,
  },
  {
    href: "/admin/assessments",
    title: "assessmentsTitle",
    description: "assessmentsDescription",
    icon: ClipboardList,
  },
] as const;

export default function AdminPage() {
  const t = useTranslations("admin");
  const shared = useTranslations("auth.home");
  const router = useRouter();
  const { isAuthenticated, user, isSigningOut } = useAuth();

  useEffect(() => {
    if (isSigningOut) return;
    if (isAuthenticated === false) {
      router.replace("/");
    } else if (user && user.role !== "ADMIN") {
      router.replace("/dashboard");
    }
  }, [isAuthenticated, isSigningOut, router, user]);

  if (isAuthenticated === null || (isAuthenticated && !user)) {
    return <PageLoading message={t("loadingTools")} />;
  }

  if (!isAuthenticated || user?.role !== "ADMIN") {
    return <PageLoading message={shared("redirecting")} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <header className="mb-8">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-portal-action">
              {t("administration")}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              {t("title")}
            </h1>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              {t("description")}
            </p>
          </header>

          <section aria-label={t("applications")}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {adminPages.map((page) => {
                const Icon = page.icon;

                return (
                  <Link
                    key={page.href}
                    href={page.href}
                    className="group flex min-w-0 flex-col items-center rounded-2xl px-2 py-3 text-center focus:outline-none focus:ring-2 focus:ring-portal-300"
                  >
                    <span className="flex h-20 w-20 items-center justify-center rounded-2xl border border-portal-100 bg-white text-portal-action shadow-sm transition duration-200 group-hover:-translate-y-1 group-hover:border-portal-200 group-hover:bg-portal-50 group-hover:shadow-md">
                      <Icon className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="mt-3 block text-sm font-semibold text-slate-900 transition group-hover:text-portal-700">
                      {t(page.title)}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      {t(page.description)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
