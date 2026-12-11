"use client";
import type { MaturityModelSummary } from "@/api/types";
import { useAuth } from "@/context";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";
import NewAssessmentDialog from "@/app/dashboard/components/NewAssessmentDialog";

export default function StartTeamAssessmentDialog(props: { open: boolean; models: MaturityModelSummary[]; onClose: () => void }) {
  const { user } = useAuth();
  return <NewAssessmentDialog {...props} administrator={hasOrganizationDataAccess(user) && user?.organizationAdministrator === true} organizationName={user?.organizationName} />;
}
