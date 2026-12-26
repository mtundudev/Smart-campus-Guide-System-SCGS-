import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as authService from "@/services/auth.service";
import { tokenStore } from "@/services/api";
import type { LoginPayload, User } from "@/types";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [hasToken, setHasToken] = useState<boolean>(() => tokenStore.getAccess() !== null);

  const userQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: authService.fetchCurrentUser,
    enabled: hasToken,
    retry: false,
  });

  const login = useCallback(
    async (payload: LoginPayload, remember = true) => {
      await authService.login(payload, remember);
      setHasToken(true);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setHasToken(false);
    queryClient.setQueryData(["auth", "me"], null);
    await queryClient.invalidateQueries({ queryKey: ["auth"] });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: userQuery.data ?? null,
      isAuthenticated: hasToken && userQuery.data != null,
      isLoading: hasToken && userQuery.isPending,
      login,
      logout,
    }),
    [userQuery.data, userQuery.isPending, hasToken, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
