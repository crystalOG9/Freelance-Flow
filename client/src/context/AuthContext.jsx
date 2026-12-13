import { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getAuthToken,
  registerUnauthorizedHandler,
  setAuthToken,
} from '../services/api';
import { AuthContext } from './authContextInstance';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const hydrateSession = useCallback(async () => {
    const existingToken = getAuthToken();
    if (!existingToken) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const userData = await apiRequest('/auth/me');
      setUser(userData);
      setAuthError(null);
      return userData;
    } catch {
      setAuthToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const existingToken = getAuthToken();
      if (!existingToken) {
        if (!cancelled) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const userData = await apiRequest('/auth/me');
        if (!cancelled) {
          setUser(userData);
          setAuthError(null);
        }
      } catch {
        if (!cancelled) {
          setAuthToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return registerUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
    });
  }, []);

  const login = useCallback(async (email, password) => {
    setAuthError(null);
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (email, password, displayName) => {
    setAuthError(null);
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const enterDemoWorkspace = useCallback(async () => {
    setAuthError(null);
    const data = await apiRequest('/auth/workspace', { method: 'POST' });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    localStorage.removeItem('freelanceflow_timer');
    setUser(null);
    setAuthError(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const userData = await apiRequest('/auth/me');
      setUser(userData);
    } catch (err) {
      console.error('Failed to refresh user', err);
    }
  }, []);

  const togglePlan = useCallback(async () => {
    try {
      const res = await apiRequest('/auth/toggle-plan', { method: 'POST' });
      setAuthToken(res.token);
      setUser(res.user);
      return res.user;
    } catch (err) {
      console.error('Failed to toggle plan', err);
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        login,
        register,
        enterDemoWorkspace,
        logout,
        retrySession: hydrateSession,
        refreshUser,
        togglePlan,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
