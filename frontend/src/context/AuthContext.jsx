import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { clearLegacyLocalStore } from '../services/localDocStore';

const AuthContext = createContext(null);

const clearUnscopedUserSettings = () => {
  try {
    ['onlineApiKey', 'onlineBaseUrl', 'onlineModel', 'useWebSearch', 'aiMode'].forEach((k) =>
      localStorage.removeItem(k)
    );
    sessionStorage.removeItem('sb_chat_draft');
  } catch {
    // ignore
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setToken(null);
    };
    window.addEventListener('auth-expired', handleAuthExpired);
    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, []);

  useEffect(() => {
    async function verifyAuth() {
      if (token) {
        try {
          const res = await api.get('/auth/me');
          setUser(res.data.user);
          localStorage.setItem('user', JSON.stringify(res.data.user));
        } catch (err) {
          setUser(null);
          setToken(null);
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
      }
      setLoading(false);
    }
    verifyAuth();
  }, [token]);

  const login = async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    const { token: jwtToken, user: userData } = res.data;
    localStorage.setItem('token', jwtToken);
    localStorage.setItem('user', JSON.stringify(userData));
    clearLegacyLocalStore();
    clearUnscopedUserSettings();
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const signup = async (username, password) => {
    const res = await api.post('/auth/signup', { username, password });
    const { token: jwtToken, user: userData } = res.data;
    localStorage.setItem('token', jwtToken);
    localStorage.setItem('user', JSON.stringify(userData));
    clearLegacyLocalStore();
    clearUnscopedUserSettings();
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const getSignupStatus = async (email) => {
    const res = await api.get('/auth/signup-status', { params: { email } });
    return res.data;
  };

  const requestOtp = async (email) => {
    const res = await api.post('/auth/request-otp', { email });
    return res.data;
  };

  const verifyOtp = async (email, otp) => {
    const res = await api.post('/auth/verify-otp', { email, otp });
    return res.data;
  };

  const registerWithOtp = async ({ verificationToken, password }) => {
    const res = await api.post('/auth/register', { verificationToken, password });
    const { token: jwtToken, user: userData } = res.data;
    localStorage.setItem('token', jwtToken);
    localStorage.setItem('user', JSON.stringify(userData));
    clearLegacyLocalStore();
    clearUnscopedUserSettings();
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const updateOnboardingProfile = async ({ username, displayName }) => {
    const res = await api.patch('/users/me/profile', { username, displayName });
    const { user: userData, token: refreshedToken } = res.data;
    if (refreshedToken) {
      localStorage.setItem('token', refreshedToken);
      setToken(refreshedToken);
    }
    if (userData) {
      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
    }
    return res.data;
  };

  const skipOnboardingProfile = async () => {
    const res = await api.post('/users/me/profile/skip');
    if (res.data?.user) {
      setUser(res.data.user);
      localStorage.setItem('user', JSON.stringify(res.data.user));
    }
    return res.data;
  };

  const updateUsername = async (username) => {
    const res = await api.patch('/users/me/username', { username });
    const { user: userData, token: refreshedToken } = res.data;
    if (refreshedToken) {
      localStorage.setItem('token', refreshedToken);
      setToken(refreshedToken);
    }
    if (userData) {
      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
    }
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    clearLegacyLocalStore();
    clearUnscopedUserSettings();
    setToken(null);
    setUser(null);
  };

  const updateUser = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: !!token && !!user,
    isAdmin: user?.role === 'ROLE_ADMIN',
    login,
    signup,
    getSignupStatus,
    requestOtp,
    verifyOtp,
    registerWithOtp,
    updateOnboardingProfile,
    skipOnboardingProfile,
    updateUsername,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
