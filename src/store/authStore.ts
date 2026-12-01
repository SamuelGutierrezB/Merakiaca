import { create } from "zustand";
import type { User } from "@/types";
import {
  signInWithGoogle,
  signInAnonymous,
  linkGoogleAccount,
  signOut,
  getUserData,
  onAuthChange,
} from "@/services/auth.service";
import { buildAnonymousUser } from "@/services/anonymousUser";

interface AuthStore {
  user: User | null;
  isAnonymous: boolean;
  loading: boolean;
  error: string | null;
  authError: string | null;
  initialized: boolean;
  signIn: () => Promise<void>;
  linkGoogle: () => Promise<User>;
  logout: () => Promise<void>;
  initAuth: () => void;
  retryAuth: () => Promise<void>;
  isAdmin: () => boolean;
}

const attemptAnonymousSignIn = async (
  set: (partial: Partial<AuthStore>) => void,
) => {
  try {
    const anonymousUser = await signInAnonymous();
    set({
      user: anonymousUser,
      isAnonymous: true,
      loading: false,
      initialized: true,
      authError: null,
    });
  } catch (error) {
    set({
      user: null,
      isAnonymous: false,
      loading: false,
      initialized: true,
      authError:
        error instanceof Error ? error.message : "No se pudo iniciar sesión",
    });
  }
};

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  isAnonymous: false,
  loading: false,
  error: null,
  authError: null,
  initialized: false,

  signIn: async () => {
    set({ loading: true, error: null });
    try {
      const user = await signInWithGoogle();
      set({ user, isAnonymous: false, loading: false });
    } catch (error) {
      set({
        error:
          error instanceof Error ? error.message : "Error al iniciar sesión",
        loading: false,
      });
      throw error;
    }
  },

  linkGoogle: async () => {
    const linkedUser = await linkGoogleAccount();
    set({ user: linkedUser, isAnonymous: false });
    return linkedUser;
  },

  logout: async () => {
    set({ loading: true, error: null });
    try {
      await signOut();
      set({ user: null, isAnonymous: false, loading: false });
    } catch (error) {
      set({
        error:
          error instanceof Error ? error.message : "Error al cerrar sesión",
        loading: false,
      });
      throw error;
    }
  },

  initAuth: () => {
    set({ loading: true });

    onAuthChange(async (firebaseUser) => {
      if (!firebaseUser) {
        await attemptAnonymousSignIn(set);
        return;
      }

      if (firebaseUser.isAnonymous) {
        set({
          user: buildAnonymousUser(firebaseUser.uid),
          isAnonymous: true,
          loading: false,
          initialized: true,
          authError: null,
        });
        return;
      }

      const userData = await getUserData(firebaseUser.uid);
      set({
        user: userData,
        isAnonymous: false,
        loading: false,
        initialized: true,
        authError: null,
      });
    });
  },

  retryAuth: async () => {
    set({ authError: null, loading: true });
    await attemptAnonymousSignIn(set);
  },

  isAdmin: () => {
    const { user } = get();
    return user?.role === "admin";
  },
}));
