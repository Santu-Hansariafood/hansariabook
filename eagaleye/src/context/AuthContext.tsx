import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { authService } from "../services/authService";
import { authUserSchema } from "../services/authSchemas";
import type { AuthUser } from "../types";
import { extractErrorMessage } from "../utils/errorHandler";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isInitialized: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  setSession: (token: string, loggedInUser: AuthUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const readStoredUser = (): AuthUser | null => {
  const stored = localStorage.getItem("auth_user");
  if (!stored) return null;
  try {
    const value: unknown = JSON.parse(stored);
    const result = authUserSchema.safeParse(value);
    if (result.success) return result.data;
  } catch {
    // Invalid persisted data is cleared below.
  }
  localStorage.removeItem("auth_user");
  return null;
};

const clearStoredSession = () => {
  localStorage.removeItem("authToken");
  localStorage.removeItem("auth_user");
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);

  const setSession = useCallback((token: string, loggedInUser: AuthUser) => {
    localStorage.setItem("authToken", token);
    localStorage.setItem("auth_user", JSON.stringify(loggedInUser));
    setUser(loggedInUser);
  }, []);

  useEffect(() => {
    const cachedUser = readStoredUser();
    if (cachedUser) setUser(cachedUser);
    const restoreSession = authService
      .refresh()
      .then(({ token: refreshedToken, user: loggedInUser }) => {
        setSession(refreshedToken, loggedInUser);
      });

    restoreSession
      .catch((error: { response?: { status?: number } }) => {
        if (error.response?.status === 401 || error.response?.status === 404) {
          clearStoredSession();
          setUser(null);
        } else if (!cachedUser) {
          setUser(null);
        }
      })
      .finally(() => setIsInitialized(true));

    const onSessionExpired = () => {
      clearStoredSession();
      setUser(null);
    };
    window.addEventListener("auth:expired", onSessionExpired);
    return () => window.removeEventListener("auth:expired", onSessionExpired);
  }, [setSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      setIsLoading(true);
      try {
        const { token, user: loggedInUser } = await authService.login(
          email,
          password,
        );
        setSession(token, loggedInUser);
        return loggedInUser;
      } catch (error) {
        throw new Error(extractErrorMessage(error));
      } finally {
        setIsLoading(false);
      }
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // ignore — proceed with local logout regardless of backend response
    } finally {
      clearStoredSession();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isInitialized, login, setSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
