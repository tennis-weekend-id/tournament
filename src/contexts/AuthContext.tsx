import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  appleProvider,
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  isFirebaseConfigured,
  requireAuth,
} from '../lib/firebase';
import type { UserProfile, UserRole } from '../types/tournament';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  role: UserRole;
  loading: boolean;
  isConfigured: boolean;
  isAdmin: boolean;
  isOrganizer: boolean;
  isBootstrapEmailPendingAdmin: boolean;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInApple: () => Promise<void>;
  signInGuest: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!db) {
    return {
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? 'Player',
      photoURL: user.photoURL ?? undefined,
      role: 'user',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const now = Date.now();
  const created: UserProfile = {
    uid: user.uid,
    email: (user.email ?? '').toLowerCase(),
    displayName:
      user.displayName ||
      (user.isAnonymous ? 'Guest Spectator' : user.email?.split('@')[0] ?? 'Player'),
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    role: 'user',
    createdAt: now,
    updatedAt: now,
  };

  if (!user.isAnonymous) {
    await setDoc(ref, created);
  }
  return created;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  const loadProfile = async (user: User | null) => {
    if (!user) {
      setProfile(null);
      return;
    }
    try {
      const p = await ensureUserProfile(user);
      setProfile(p);
    } catch {
      setProfile({
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? 'Player',
        role: 'user',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
  };

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await loadProfile(user);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const role: UserRole = profile?.role ?? 'user';
  const isAdmin = role === 'admin';
  const isOrganizer = role === 'admin' || role === 'organizer';
  const isBootstrapEmailPendingAdmin = Boolean(
    firebaseUser &&
      BOOTSTRAP_ADMIN_EMAIL &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL &&
      role !== 'admin'
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      role,
      loading,
      isConfigured: isFirebaseConfigured,
      isAdmin,
      isOrganizer,
      isBootstrapEmailPendingAdmin,
      signInEmail: async (email, password) => {
        await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
      },
      signUpEmail: async (email, password, displayName) => {
        const trimmedName = displayName.trim();
        const cred = await createUserWithEmailAndPassword(
          requireAuth(),
          email.trim(),
          password
        );
        await updateProfile(cred.user, { displayName: trimmedName });
        if (db && trimmedName) {
          const now = Date.now();
          await setDoc(
            doc(db, 'users', cred.user.uid),
            {
              uid: cred.user.uid,
              email: (cred.user.email ?? email.trim()).toLowerCase(),
              displayName: trimmedName,
              role: 'user',
              createdAt: now,
              updatedAt: now,
            },
            { merge: true }
          );
        }
        await sendEmailVerification(cred.user);
        await loadProfile(cred.user);
      },
      signInGoogle: async () => {
        await signInWithPopup(requireAuth(), googleProvider);
      },
      signInApple: async () => {
        await signInWithPopup(requireAuth(), appleProvider);
      },
      signInGuest: async () => {
        await signInAnonymously(requireAuth());
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(requireAuth(), email.trim());
      },
      resendVerification: async () => {
        const u = requireAuth().currentUser;
        if (u) await sendEmailVerification(u);
      },
      signOut: async () => {
        await firebaseSignOut(requireAuth());
      },
      refreshProfile: async () => {
        await loadProfile(auth?.currentUser ?? null);
      },
    }),
    [firebaseUser, profile, role, loading, isAdmin, isOrganizer, isBootstrapEmailPendingAdmin]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
