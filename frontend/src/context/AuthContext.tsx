"use client";

import {
  useCallback,
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import { UserDTO } from "@/api/types";
import SettingsButton from "@/components/settings/SettingsButton";
import OrganizationAccessStatus from "@/components/auth/OrganizationAccessStatus";
import CompleteProfileForm from "@/components/auth/CompleteProfileForm";
import Link from "next/link";
import { isAccountBrowsePath, hasOrganizationDataAccess } from "@/lib/accountAccess";
import { currentReturnTo } from "@/lib/authRedirect";
import { endAuthSession } from "@/lib/authSession";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
} from "@/config/authStorage";

export interface AuthContextType {
  isAuthenticated: boolean | null;
  user: UserDTO | null;
  /** Prevent route guards from replacing an explicit sign-out destination. */
  isSigningOut?: boolean;
  handleLogout: (redirectTo?: string) => void;
  refreshUserData: () => Promise<void>;
  completeHelpTour: (tourKey: string, version: number) => Promise<void>;
  dismissHelpTourPrompt: (tourKey: string, version: number) => Promise<void>;
  setTourRecommendationsEnabled: (enabled: boolean) => Promise<void>;
}

// Create the context
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Auth provider component
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigation = useTranslations("navigation");
  const common = useTranslations("common");
  const authText = useTranslations("auth.organization");
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [user, setUser] = useState<UserDTO | null>(null);
  const refreshSequence = useRef(0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const publicReport = /^\/reports\/campaigns\/\d+$/.test(pathname);

  useEffect(() => { setIsSigningOut(false); }, [pathname]);

  const refreshUserData = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    try {
      const response = await apiClient.get<UserDTO>("/api/v1/user/me");
      if (sequence !== refreshSequence.current) return;
      setIsAuthenticated(true);
      setIsSigningOut(false);
      setUser(response.data);
    } catch (error) {
      if (sequence !== refreshSequence.current) return;
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403 || !localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)) {
        setUser(null);
        setIsAuthenticated(false);
      } else {
        // A failed access check must retain the current gate and its retry guidance.
        setIsAuthenticated(current => current === null ? false : current);
      }
      throw error;
    }
  }, []);

  const completeHelpTour = useCallback(
    async (tourKey: string, version: number) => {
      const response = await apiClient.put<UserDTO>(
        `/api/v1/user/me/help-tours/${encodeURIComponent(tourKey)}/complete`,
        { version }
      );
      setUser(current => current ? {
        ...current,
        completedHelpTours: response.data.completedHelpTours,
        dismissedHelpTourPrompts: response.data.dismissedHelpTourPrompts,
      } : current);
    },
    []
  );

  const setTourRecommendationsEnabled = useCallback(async (enabled: boolean) => {
    const response = await apiClient.put<UserDTO>("/api/v1/user/me/help-tour-preferences", {
      recommendationsEnabled: enabled,
    });
    setUser(current => current ? { ...current, helpBalloonsEnabled: response.data.helpBalloonsEnabled } : current);
  }, []);

  const dismissHelpTourPrompt = useCallback(
    async (tourKey: string, version: number) => {
      const response = await apiClient.put<UserDTO>(
        `/api/v1/user/me/help-tours/${encodeURIComponent(tourKey)}/dismiss-prompt`,
        { version }
      );
      setUser(current => current ? {
        ...current,
        completedHelpTours: response.data.completedHelpTours,
        dismissedHelpTourPrompts: response.data.dismissedHelpTourPrompts,
      } : current);
    },
    []
  );

  useEffect(() => {
    if (publicReport) return;
    const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    if (token && refreshToken) {
      void refreshUserData().catch(() => undefined);
    } else {
      setIsAuthenticated(false);
      setUser(null);
    }
  }, [refreshUserData, publicReport]);

  useEffect(() => {
    if (publicReport) return;
    const update = () => {
      if (localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)) void refreshUserData().catch(() => undefined);
    };
    window.addEventListener("organization-access-changed", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("organization-access-changed", update);
      window.removeEventListener("focus", update);
    };
  }, [refreshUserData, publicReport]);

  const handleLogout = useCallback((redirectTo = "/") => {
    ++refreshSequence.current;
    setIsSigningOut(true);
    endAuthSession();
    setIsAuthenticated(false);
    setUser(null);
    router.replace(redirectTo);
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        user,
        isSigningOut,
        handleLogout,
        refreshUserData,
        completeHelpTour,
        dismissHelpTourPrompt,
        setTourRecommendationsEnabled,
      }}
    >
      {publicReport ? children : isAuthenticated === null ? <div role="status" className="p-6">{common("loading")}</div> : user?.passwordChangeRequired ? (
        <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="absolute right-4 top-4"><SettingsButton /></div>
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <ChangePasswordForm required onSuccess={() => handleLogout(`/login?status=password-changed&returnTo=${encodeURIComponent(currentReturnTo())}`)} />
            <button type="button" onClick={() => handleLogout()}
              className="mt-5 w-full text-sm font-medium text-slate-600 hover:text-slate-900">
              {navigation("signOut")}
            </button>
          </div>
        </div>
      ) : user?.profileCompletionRequired ? (
        <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="absolute right-4 top-4"><SettingsButton /></div>
          <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-sm">
            <CompleteProfileForm onSuccess={refreshUserData} />
            <button className="mt-5 text-sm" onClick={() => handleLogout()}>{navigation("signOut")}</button>
          </div>
        </div>
      ) : user && !hasOrganizationDataAccess(user) ? (
        user.approvalStatus === "APPROVED" && isAccountBrowsePath(pathname) ? (
          <div key={`${user.id}-${user.organizationAccess}`}>
            <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p>{authText(`browse.${user.organizationAccess === "DENIED" ? "denied" : user.organizationAccess === "REVOKED" ? "revoked" : "requested"}`)}</p>
              <div className="mt-2 flex flex-wrap gap-4">
                <Link className="underline" href="/maturity-models">{navigation("modelLibrary")}</Link>
                <Link className="underline" href="/account/organization-access">{authText("title")}</Link>
                <SettingsButton />
              </div>
            </div>
            {children}
          </div>
        ) : (
        <div className="relative">
          <div className="absolute right-4 top-4"><SettingsButton /></div>
          <OrganizationAccessStatus user={user} refresh={refreshUserData} signOut={() => handleLogout()} />
        </div>
        )
      ) : <div key={user ? `${user.id}-${user.organizationAccess}` : "signed-out"}>{children}</div>}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
