import {
  signInWithPopup,
  signInAnonymously,
  linkWithPopup,
  signInWithCredential,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from "firebase/auth";
import type { User as FirebaseUser } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import type { FirebaseError } from "firebase/app";
import { auth, db } from "./firebase";
import { buildAnonymousUser } from "./anonymousUser";
import type { User, UserRole } from "@/types";
import { FIREBASE_COLLECTIONS, ADMIN_EMAILS } from "@/utils/constants";

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account",
});

/**
 * Crea o actualiza el documento de perfil en Firestore para un usuario real
 * (Google), asignando el rol de admin si su correo está en ADMIN_EMAILS.
 * Compartido entre signInWithGoogle (login directo) y linkGoogleAccount
 * (vinculación de una sesión anónima existente) para no duplicar la lógica.
 */
const upsertUserDoc = async (firebaseUser: FirebaseUser): Promise<User> => {
  const userRef = doc(db, FIREBASE_COLLECTIONS.USERS, firebaseUser.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists()) {
    await setDoc(
      userRef,
      { lastLogin: serverTimestamp() },
      { merge: true },
    );
    return userSnap.data() as User;
  }

  const role: UserRole = ADMIN_EMAILS.includes(firebaseUser.email || "")
    ? "admin"
    : "customer";

  const newUserDoc: Omit<User, "createdAt" | "lastLogin"> & {
    createdAt: ReturnType<typeof serverTimestamp>;
    lastLogin: ReturnType<typeof serverTimestamp>;
  } = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || "",
    displayName: firebaseUser.displayName || "",
    photoURL: firebaseUser.photoURL || "",
    role,
    createdAt: serverTimestamp(),
    lastLogin: serverTimestamp(),
  };

  await setDoc(userRef, newUserDoc);

  return {
    ...newUserDoc,
    createdAt: Timestamp.now(),
    lastLogin: Timestamp.now(),
  };
};

/**
 * Inicia sesión con Google directamente (sin pasar por anónimo primero).
 * Lo sigue usando el acceso de administrador.
 */
export const signInWithGoogle = async (): Promise<User> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return await upsertUserDoc(result.user);
  } catch (error) {
    console.error("Error al iniciar sesión:", error);
    throw error;
  }
};

/**
 * Inicia una sesión anónima transparente (sin popup, sin UI). Es la sesión
 * por defecto de cualquier visitante que no haya vinculado Google.
 */
export const signInAnonymous = async (): Promise<User> => {
  const result = await signInAnonymously(auth);
  return buildAnonymousUser(result.user.uid);
};

/**
 * Vincula la sesión anónima actual con una cuenta de Google, preservando el
 * uid y por lo tanto el historial de pedidos/favoritos ya creado.
 *
 * Si ese Google ya tiene una cuenta propia en Firebase (compró antes desde
 * otra sesión anónima), `linkWithPopup` falla con
 * `auth/credential-already-in-use` — en ese caso no se puede fusionar
 * automáticamente, así que se inicia sesión directo en esa cuenta existente
 * (se pierde el historial de la sesión anónima actual; edge case aceptado,
 * ver spec).
 */
export const linkGoogleAccount = async (): Promise<User> => {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("No hay sesión activa para vincular con Google");
  }

  try {
    const result = await linkWithPopup(currentUser, googleProvider);
    return await upsertUserDoc(result.user);
  } catch (error) {
    const err = error as FirebaseError;
    if (err?.code === "auth/credential-already-in-use") {
      const credential = GoogleAuthProvider.credentialFromError(err);
      if (!credential) {
        throw error;
      }
      const result = await signInWithCredential(auth, credential);
      return await upsertUserDoc(result.user);
    }
    throw error;
  }
};

/**
 * Cierra la sesión del usuario
 */
export const signOut = async (): Promise<void> => {
  try {
    await firebaseSignOut(auth);
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
    throw error;
  }
};

/**
 * Obtiene los datos del usuario desde Firestore
 */
export const getUserData = async (uid: string): Promise<User | null> => {
  try {
    const userRef = doc(db, FIREBASE_COLLECTIONS.USERS, uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      return userSnap.data() as User;
    }

    return null;
  } catch (error) {
    console.error("getUserData: Error al obtener datos del usuario:", error);
    return null;
  }
};

/**
 * Escucha los cambios de autenticación
 */
export const onAuthChange = (
  callback: (user: FirebaseUser | null) => void,
): (() => void) => {
  return onAuthStateChanged(auth, callback);
};
