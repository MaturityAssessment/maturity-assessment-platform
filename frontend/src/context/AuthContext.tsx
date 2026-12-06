"use client";

import {
  useCallback,
  createContext,
  useContext,
  useState,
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
import { currentReturnTo } from "@/lib/authRedirect";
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
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => { setIsSigningOut(false); }, [pathname]);

  const refreshUserData = useCallback(async () => {
    try {
      const response = await apiClient.get<UserDTO>("/api/v1/user/me");
      setIsAuthenticated(true);
      setIsSigningOut(false);
      setUser(response.data);
    } catch (error) {
      console.error("Failed to fetch user data:", error);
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
    const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    if (token && refreshToken) {
      void refreshUserData().catch(() => undefined);
    } else {
      setIsAuthenticated(false);
      setUser(null);
    }
  }, [refreshUserData]);

  useEffect(() => {
    const update = () => { void refreshUserData().catch(() => undefined); };
    window.addEventListener("organization-access-changed", update);
    return () => window.removeEventListener("organization-access-changed", update);
  }, [refreshUserData]);

  const handleLogout = useCallback((redirectTo = "/") => {
    setIsSigningOut(true);
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    setIsAuthenticated(false);
    setUser(null);
    router.push(redirectTo);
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
      {user?.passwordChangeRequired ? (
        <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="absolute right-4 top-4"><SettingsButton /></div>
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <ChangePasswordForm required onSuccess={() => handleLogout(`/login?status=password-changed&returnTo=${encodeURIComponent(currentReturnTo())}`)} />
            <button type="button" onClick={() => handleLogout("/login")}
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
            <button className="mt-5 text-sm" onClick={() => handleLogout(`/login?returnTo=${encodeURIComponent(currentReturnTo())}`)}>{navigation("signOut")}</button>
          </div>
        </div>
      ) : user && user.organizationAccess !== "ACTIVE" ? (
        <div className="relative">
          <div className="absolute right-4 top-4"><SettingsButton /></div>
          <OrganizationAccessStatus user={user} refresh={refreshUserData} signOut={() => handleLogout(`/login?returnTo=${encodeURIComponent(currentReturnTo())}`)} />
        </div>
      ) : children}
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
