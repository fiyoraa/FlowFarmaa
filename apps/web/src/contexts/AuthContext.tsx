/* eslint-disable react-refresh/only-export-components */
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getStoredSession,
  saveStoredSession,
  subscribeAuthSession,
  type StoredAuthSession,
} from '../api/client';
import { authApi } from '../api/endpoints';
import type { UserProfile, UserRole } from '../api/types';

export function getHomeRouteForRole(role: UserRole): string {
  switch (role) {
    case 'DOCTOR':
      return '/doctor';
    case 'PHARMACIST':
      return '/pharmacist';
    case 'PHARMACY_ADMIN':
      return '/admin/dashboard';
    case 'PATIENT':
      return '/patient';
  }
}

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  registerPatient: (payload: {
    email: string;
    password: string;
    medicalRecordNumber: string;
    dateOfBirth: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<StoredAuthSession | null>(() => getStoredSession());
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(() =>
    Boolean(getStoredSession()),
  );

  useEffect(() => {
    return subscribeAuthSession((next) => {
      setSession(next);
      if (!next) {
        queryClient.clear();
      }
    });
  }, [queryClient]);

  useEffect(() => {
    const initial = getStoredSession();
    if (!initial) {
      setIsBootstrapping(false);
      return;
    }

    let cancelled = false;
    authApi
      .getMe()
      .then((freshUser) => {
        if (cancelled) return;
        const latest = getStoredSession();
        if (latest) {
          saveStoredSession({ ...latest, user: freshUser });
        }
      })
      .catch(() => {
        // apiRequest already cleared stored tokens if refresh failed
      })
      .finally(() => {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<UserProfile> => {
      queryClient.clear();
      const response = await authApi.login({ email: email.trim(), password });
      saveStoredSession({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      return response.user;
    },
    [queryClient],
  );

  const registerPatient = useCallback(
    async (payload: {
      email: string;
      password: string;
      medicalRecordNumber: string;
      dateOfBirth: string;
    }): Promise<UserProfile> => {
      queryClient.clear();
      const response = await authApi.registerPatient({
        ...payload,
        email: payload.email.trim(),
        medicalRecordNumber: payload.medicalRecordNumber.trim().toUpperCase(),
      });
      saveStoredSession({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      return response.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    const current = getStoredSession();
    if (current?.refreshToken) {
      await authApi.logout(current.refreshToken).catch(() => undefined);
    }
    saveStoredSession(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.accessToken && session?.user),
      isBootstrapping,
      login,
      registerPatient,
      logout,
    }),
    [session, isBootstrapping, login, registerPatient, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
