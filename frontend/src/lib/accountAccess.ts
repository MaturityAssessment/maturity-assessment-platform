import type { UserDTO } from "../api/types.ts";

type Account = Pick<UserDTO, "organizationAccess" | "approvalStatus" | "passwordChangeRequired" | "profileCompletionRequired">;

export function hasOrganizationDataAccess(user: Account | null | undefined): boolean {
  return !!user && user.approvalStatus === "APPROVED" && user.organizationAccess === "ACTIVE"
    && !user.passwordChangeRequired && !user.profileCompletionRequired;
}

/** An exact browsing boundary: editing, exports and assessment deep links stay guarded. */
export function isAccountBrowsePath(path: string): boolean {
  return /^\/maturity-models(?:\/\d+(?:\/versions\/\d+)?)?$/.test(path)
    || /^\/domains(?:\/\d+)?$/.test(path)
    || path === "/account/password";
}
