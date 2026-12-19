import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { apiRequest, invalidateApiCache } from '../services/apiClient';

const AuthContext = createContext(null);

const DEFAULT_SETTINGS = {
  companyName: 'CHIVEN SPINNING',
  companyLogoUrl: '',
  registerCompanyName: 'CHIVEN SPINNING',
  registerAddress: '',
  registerPhone: '',
  registerEmail: '',
  appName: 'Stock Management System',
  appVersion: '2.0.0',
};

const PROFILE_CACHE_KEY = 'chiven_profile_cache_v1';
const SETTINGS_CACHE_KEY = 'chiven_settings_cache_v1';

function readSessionJson(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionJson(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota/disabled errors
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(() => readSessionJson(PROFILE_CACHE_KEY));
  const [companySettings, setCompanySettings] = useState(
    () => readSessionJson(SETTINGS_CACHE_KEY) || DEFAULT_SETTINGS
  );
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadProfileAndSettings = useCallback(async (user) => {
    if (!user) {
      setProfile(null);
      writeSessionJson(PROFILE_CACHE_KEY, null);
      setLoading(false);
      return;
    }

    // Hydrate cached profile immediately for instant rendering if UID matches
    const cached = readSessionJson(PROFILE_CACHE_KEY);
    if (cached && cached.uid === user.uid) {
      setProfile(cached);
      setLoading(false);
    }

    try {
      const [userSnap, settingsSnap] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)),
        getDoc(doc(db, 'settings', 'company')).catch(() => null),
      ]);

      if (!userSnap.exists()) {
        setAuthError('User profile not provisioned in Firestore users collection.');
        setProfile(null);
        writeSessionJson(PROFILE_CACHE_KEY, null);
      } else {
        const data = userSnap.data();
        if (data.isActive === false) {
          setAuthError('User account is inactive.');
          setProfile(null);
          writeSessionJson(PROFILE_CACHE_KEY, null);
        } else {
          setAuthError('');
          const nextProfile = { uid: user.uid, ...data };
          setProfile(nextProfile);
          writeSessionJson(PROFILE_CACHE_KEY, nextProfile);
        }
      }

      if (settingsSnap && settingsSnap.exists()) {
        const nextSettings = { ...DEFAULT_SETTINGS, ...settingsSnap.data() };
        setCompanySettings(nextSettings);
        writeSessionJson(SETTINGS_CACHE_KEY, nextSettings);
      }
    } catch (err) {
      setAuthError(err?.message || 'Failed to load user profile from Firestore.');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      loadProfileAndSettings(user);
    });
    return unsub;
  }, [loadProfileAndSettings]);

  const login = async (email, password) => {
    setAuthError('');
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await loadProfileAndSettings(cred.user);
    return cred.user;
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setFirebaseUser(null);
    writeSessionJson(PROFILE_CACHE_KEY, null);
    invalidateApiCache();
  };

  const changePassword = async (currentPassword, newPassword) => {
    if (!firebaseUser || !firebaseUser.email) {
      throw new Error('No active user session.');
    }
    const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
    await reauthenticateWithCredential(firebaseUser, credential);
    await updatePassword(firebaseUser, newPassword);
  };

  const refreshSettings = async () => {
    const res = await apiRequest('/settings');
    if (res?.settings) {
      const next = { ...DEFAULT_SETTINGS, ...res.settings };
      setCompanySettings(next);
      writeSessionJson(SETTINGS_CACHE_KEY, next);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user: profile,
        companySettings,
        loading,
        authError,
        login,
        logout,
        changePassword,
        refreshSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
