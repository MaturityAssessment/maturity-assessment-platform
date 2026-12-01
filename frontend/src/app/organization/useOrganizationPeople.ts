"use client";
import { useCallback, useEffect, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError, type OrganizationInvitation, type OrganizationMember } from "@/api/organizations";
import { useAuth } from "@/context/AuthContext";

/** Members and invitations of the user's organization. Only administrators can read them. */
export default function useOrganizationPeople() {
  const { user } = useAuth();
  const administrator = user?.organizationAdministrator === true && user.organizationAccess === "ACTIVE";
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [loading, setLoading] = useState(administrator);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!administrator) { setLoading(false); return; }
    try {
      const [people, invites] = await Promise.all([
        apiClient.get<OrganizationMember[]>("/api/v1/organizations/me/members"),
        apiClient.get<OrganizationInvitation[]>("/api/v1/organizations/me/invitations"),
      ]);
      setMembers(people.data); setInvitations(invites.data); setError("");
    } catch (loadError) { setError(organizationError(loadError)); }
    finally { setLoading(false); }
  }, [administrator]);

  useEffect(() => { void load(); }, [load]);
  return { administrator, members, invitations, loading, error, reload: load };
}
