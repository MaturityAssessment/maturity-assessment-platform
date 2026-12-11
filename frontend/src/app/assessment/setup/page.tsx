"use client";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context";
import { PageLoading, TopNavbar } from "@/components";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";
import NewAssessmentDialog from "@/app/dashboard/components/NewAssessmentDialog";
import useMaturityModelCatalog from "@/app/maturity-models/useMaturityModelCatalog";

export default function AssessmentSetupPage() { return <Suspense fallback={<PageLoading />}><Setup /></Suspense>; }
function Setup() {
  const t = useTranslations("dashboard.home");
  const catalog = useMaturityModelCatalog(); const { user } = useAuth(); const router = useRouter(); const query = useSearchParams();
  const models = catalog.modelGroups.map(group => group.activeVersion).filter((model): model is NonNullable<typeof model> => !!model);
  return <><TopNavbar title={t("dialogTitle")} />{catalog.loading ? <PageLoading /> : <NewAssessmentDialog open onClose={() => router.push("/assessments")}
    models={models} administrator={hasOrganizationDataAccess(user) && user?.organizationAdministrator === true}
    organizationName={user?.organizationName} selectedModelId={Number(query.get("modelId")) || undefined} />}</>;
}
