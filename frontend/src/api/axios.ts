import { currentReturnTo } from "@/lib/authRedirect";
import { authSessionGeneration, endAuthSession, isCurrentAuthSession } from "@/lib/authSession";
import axios, { CanceledError, type InternalAxiosRequestConfig, type AxiosError } from "axios";
import { ACCESS_TOKEN_STORAGE_KEY, REFRESH_TOKEN_STORAGE_KEY } from "@/config/authStorage";

type SessionRequest = InternalAxiosRequestConfig & { _authGeneration?: number; _retry?: boolean };

const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: { "Content-Type": "application/json" },
});

function requireCurrentSession(generation: number | undefined) {
  if (generation !== undefined && !isCurrentAuthSession(generation)) {
    throw new CanceledError("The authentication session changed.");
  }
}

// Every caller waiting for a refresh shares its promise only within that session.
let refresh: { generation: number; promise: Promise<string> } | undefined;

async function refreshAccessToken(generation: number): Promise<string> {
  try {
    requireCurrentSession(generation);
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    if (!refreshToken) throw new Error("No refresh token available");
    const response = await axios.post<{ accessToken: string; refreshToken: string }>(
      `${process.env.NEXT_PUBLIC_API_URL}/api/v1/auth/refresh`, { refreshToken }
    );
    requireCurrentSession(generation);
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, response.data.accessToken);
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, response.data.refreshToken);
    return response.data.accessToken;
  } catch (error) {
    // Neither a late failure nor a late success belongs to the next account.
    requireCurrentSession(generation);
    const returnTo = currentReturnTo();
    endAuthSession();
    if (!window.location.pathname.includes("/login")) {
      window.location.href = `/filipevm/login?returnTo=${encodeURIComponent(returnTo)}`;
    }
    throw error;
  }
}

function refreshedToken(generation: number) {
  if (refresh?.generation === generation) return refresh.promise;
  const promise = refreshAccessToken(generation).finally(() => {
    if (refresh?.promise === promise) refresh = undefined;
  });
  refresh = { generation, promise };
  return promise;
}

apiClient.interceptors.request.use(
  (config: SessionRequest) => {
    config._authGeneration ??= authSessionGeneration();
    requireCurrentSession(config._authGeneration);
    const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    else config.headers.delete("Authorization");
    if (config.data instanceof FormData) config.headers.delete("Content-Type");
    return config;
  },
  error => { throw error; },
  // Capture identity when the request is made, before logout can run.
  { synchronous: true }
);

apiClient.interceptors.response.use(
  response => {
    requireCurrentSession((response.config as SessionRequest)._authGeneration);
    return response;
  },
  async (error: AxiosError<{ errorCode?: string; message?: string }>) => {
    const original = error.config as SessionRequest | undefined;
    requireCurrentSession(original?._authGeneration);
    if (error.response?.data?.errorCode) Object.assign(error, { errorCode: error.response.data.errorCode });
    if (error.response?.data?.message) Object.assign(error, { errorMessage: error.response.data.message });

    if (error.response?.status === 401 && original && !original._retry &&
        !/\/auth\/(?:refresh|login)(?:$|\?)/.test(original.url || "")) {
      original._retry = true;
      const generation = original._authGeneration!;
      await refreshedToken(generation);
      requireCurrentSession(generation);
      return apiClient(original);
    }

    if (error.response?.status === 403 && error.response.data?.errorCode === "ORGANIZATION_ACCESS_REQUIRED") {
      window.dispatchEvent(new Event("organization-access-changed"));
    }
    return Promise.reject(error);
  }
);

export default apiClient;
