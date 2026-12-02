import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <div className="mx-auto max-w-lg px-6 py-20 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">{t("errors.notFoundTitle")}</h1>
      <p className="mt-3 text-slate-600">{t("errors.notFoundDescription")}</p>
      <Link href="/" className="mt-6 inline-block rounded-md bg-indigo-700 px-4 py-2 text-white">
        {t("actions.home")}
      </Link>
    </div>
  );
}
