# MRK-016: Quitar login obligatorio (auth anónima) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quitar el login obligatorio con Google de `/carrito`, `/checkout`, `/favoritos` y `/mis-ordenes` en Merakiaca, reemplazándolo por una sesión anónima automática de Firebase Auth, dejando "Continuar con Google" como vinculación opcional de cuenta.

**Architecture:** `signInAnonymously()` se dispara automáticamente en el bootstrap de `authStore` cuando no hay sesión — sin popup. `PrivateRoute` deja de redirigir a `/login` (siempre habrá un `user`, anónimo o vinculado). `Login.tsx` pasa de ser un muro a un flujo de `linkWithPopup` que fusiona la cuenta anónima con Google sin perder el `uid`/historial. Ningún cambio de backend ni de `firestore.rules`: ya aceptan cualquier `request.auth.uid`, incluido uno anónimo.

**Tech Stack:** React 19 + TypeScript, Zustand (`authStore`), Firebase Auth v12 (`firebase/auth`), Firestore, `node:test` + `node:assert/strict` para unit tests (convención ya usada en el repo, sin mocking framework).

## Global Constraints

- TypeScript strict mode, sin `any` nuevo salvo donde el código existente ya lo usa (los `catch (error: any)` de `Login.tsx` son el patrón establecido en este repo, se mantiene).
- No tocar `firestore.rules`, `functions/`, ni `orders.service.ts` — el spec confirma que ya aceptan `request.auth.uid` anónimo sin cambios.
- No agregar dependencias nuevas (Firebase SDK ya incluye `signInAnonymously`, `linkWithPopup`, `signInWithCredential`).
- Tests unitarios solo sobre funciones puras, sin mocking de Firebase — es la convención ya establecida en `src/utils/*.test.ts` (ver `paymentMethod.test.ts`). Cualquier cosa que dependa del SDK real de Firebase Auth se verifica por QA manual end-to-end, no por unit test con mocks.
- Commits frecuentes en la rama `MRK-016` (ya creada, dentro de `Merakiaca` — repo donde está autorizado commitear directo). **Nunca hacer `git push`** — eso lo hace el usuario.
- Mensajes de commit en inglés, modo imperativo, prefijo `MRK-016:` (regla global del usuario), sin líneas de co-autoría de IA.

---

### Task 1: Extraer `buildAnonymousUser` como módulo puro y testeable

**Por qué separado de `auth.service.ts`**: `auth.service.ts` importa `./firebase.ts`, que lee `import.meta.env.VITE_FIREBASE_*` (específico de Vite) al inicializar la app. Correrlo bajo `node --test` fuera de Vite rompería la inicialización. `buildAnonymousUser` no necesita ningún servicio de Firebase inicializado — solo la clase `Timestamp` de `firebase/firestore`, que funciona standalone. Se aísla en su propio archivo para poder testearlo igual que el resto de `src/utils/*.test.ts`.

**Files:**
- Create: `Merakiaca/src/services/anonymousUser.ts`
- Create: `Merakiaca/src/services/anonymousUser.test.ts`

**Interfaces:**
- Produces: `buildAnonymousUser(uid: string, now?: Timestamp): User` — usado por `auth.service.ts` (Task 2) y por `authStore.ts` (Task 3).

- [ ] **Step 1: Escribir el test que falla**

Crear `Merakiaca/src/services/anonymousUser.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { Timestamp } from "firebase/firestore";
import { buildAnonymousUser } from "./anonymousUser.ts";

test("builds a synthetic guest user from just a uid", () => {
  const now = Timestamp.fromMillis(0);
  const user = buildAnonymousUser("anon-uid-123", now);

  assert.equal(user.uid, "anon-uid-123");
  assert.equal(user.email, "");
  assert.equal(user.displayName, "Invitado");
  assert.equal(user.photoURL, "");
  assert.equal(user.role, "customer");
  assert.equal(user.createdAt, now);
  assert.equal(user.lastLogin, now);
});

test("defaults the timestamp to now when not provided", () => {
  const before = Timestamp.now().toMillis();
  const user = buildAnonymousUser("anon-uid-456");
  const after = Timestamp.now().toMillis();

  assert.ok(user.createdAt.toMillis() >= before);
  assert.ok(user.createdAt.toMillis() <= after);
  assert.equal(user.createdAt, user.lastLogin);
});
```

- [ ] **Step 2: Correr el test y confirmar que falla**

Run: `node --test src/services/anonymousUser.test.ts`
Expected: FAIL — `Cannot find module './anonymousUser.ts'` o similar (el archivo de implementación no existe todavía).

- [ ] **Step 3: Implementación mínima**

Crear `Merakiaca/src/services/anonymousUser.ts`:

```ts
import { Timestamp } from "firebase/firestore";
import type { User } from "@/types";

/**
 * Construye un usuario invitado sintético en memoria, sin leer ni escribir
 * ningún documento en Firestore. Se usa para sesiones de Firebase Anonymous
 * Auth, donde no hace falta persistir perfil alguno.
 */
export const buildAnonymousUser = (
  uid: string,
  now: Timestamp = Timestamp.now(),
): User => ({
  uid,
  email: "",
  displayName: "Invitado",
  photoURL: "",
  role: "customer",
  createdAt: now,
  lastLogin: now,
});
```

- [ ] **Step 4: Correr el test y confirmar que pasa**

Run: `node --test src/services/anonymousUser.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/services/anonymousUser.ts src/services/anonymousUser.test.ts
git commit -m "MRK-016: add buildAnonymousUser pure helper for guest sessions"
```

---

### Task 2: `auth.service.ts` — sign-in anónimo y vinculación opcional de Google

**Files:**
- Modify: `Merakiaca/src/services/auth.service.ts` (archivo completo, se reemplaza)

**Interfaces:**
- Consumes: `buildAnonymousUser(uid, now?)` de Task 1.
- Produces:
  - `signInWithGoogle(): Promise<User>` (sin cambios de firma, comportamiento igual — login directo con Google, lo sigue usando el acceso de admin)
  - `signInAnonymous(): Promise<User>` — nuevo, usado por `authStore.ts` (Task 3)
  - `linkGoogleAccount(): Promise<User>` — nuevo, usado por `Login.tsx` (Task 5)
  - `signOut(): Promise<void>` (sin cambios)
  - `getUserData(uid: string): Promise<User | null>` (sin cambios)
  - `onAuthChange(callback): () => void` (sin cambios)

No hay test unitario para este archivo: todas las funciones nuevas dependen del SDK real de Firebase Auth (popups, redes), que es exactamente lo que este repo no mockea (ver constraint global). Se verifica con el QA manual de Task 7.

- [ ] **Step 1: Reemplazar el contenido completo de `auth.service.ts`**

```ts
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
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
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

  const user: User = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || "",
    displayName: firebaseUser.displayName || "",
    photoURL: firebaseUser.photoURL || "",
    role,
    createdAt: serverTimestamp() as any,
    lastLogin: serverTimestamp() as any,
  };

  await setDoc(userRef, user);
  return user;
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
  } catch (error: any) {
    if (error?.code === "auth/credential-already-in-use") {
      const credential = GoogleAuthProvider.credentialFromError(error);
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
```

Nota: se quitaron los `console.log` de depuración que tenía `signInWithGoogle`/`getUserData` (ruido no relacionado con esta tarea, pero quedaban en el bloque que de todos modos había que reescribir para factorizar `upsertUserDoc`; si prefieres conservarlos avísame y los regreso).

- [ ] **Step 2: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores nuevos relacionados a `auth.service.ts`.

- [ ] **Step 3: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/services/auth.service.ts
git commit -m "MRK-016: add anonymous sign-in and optional Google account linking"
```

---

### Task 3: `authStore.ts` — bootstrap anónimo automático

**Files:**
- Modify: `Merakiaca/src/store/authStore.ts` (archivo completo, se reemplaza)

**Interfaces:**
- Consumes: `signInWithGoogle`, `signInAnonymous`, `linkGoogleAccount`, `signOut`, `getUserData`, `onAuthChange` de Task 2; `buildAnonymousUser` de Task 1.
- Produces:
  - `useAuthStore().user: User | null`
  - `useAuthStore().isAnonymous: boolean` — nuevo, usado por `PrivateRoute.tsx` (no, en realidad por `Login.tsx` y el banner de `MyOrders.tsx`, Tasks 5 y 6)
  - `useAuthStore().authError: string | null` — nuevo, usado por `PrivateRoute.tsx` (Task 4)
  - `useAuthStore().retryAuth(): Promise<void>` — nuevo, usado por `PrivateRoute.tsx` (Task 4)
  - `useAuthStore().linkGoogle(): Promise<User>` — nuevo, usado por `Login.tsx` (Task 5)
  - `useAuthStore().initialized: boolean`, `.loading: boolean`, `.signIn()`, `.logout()`, `.isAdmin()` — sin cambios de firma.

No hay test unitario: depende de `onAuthStateChanged` real. Se verifica con QA manual (Task 7).

- [ ] **Step 1: Reemplazar el contenido completo de `authStore.ts`**

```ts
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
```

**Por qué funciona sin loop infinito**: cuando no hay `firebaseUser`, `attemptAnonymousSignIn` llama `signInAnonymously(auth)`, lo cual dispara `onAuthStateChanged` de nuevo — pero esa segunda vez `firebaseUser.isAnonymous` ya es `true`, así que entra a la segunda rama (no vuelve a intentar sign-in). En recargas de página con sesión anónima ya persistida (IndexedDB, comportamiento por defecto de Firebase), `onAuthChange` dispara directo con `firebaseUser.isAnonymous === true`, sin ninguna llamada de red adicional.

- [ ] **Step 2: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores nuevos relacionados a `authStore.ts`.

- [ ] **Step 3: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/store/authStore.ts
git commit -m "MRK-016: bootstrap anonymous session automatically in authStore"
```

---

### Task 4: `PrivateRoute.tsx` — dejar de bloquear, manejar error de auth

**Files:**
- Modify: `Merakiaca/src/routes/PrivateRoute.tsx` (archivo completo, se reemplaza)

**Interfaces:**
- Consumes: `useAuthStore().initialized`, `.loading`, `.authError`, `.retryAuth()` de Task 3.

- [ ] **Step 1: Reemplazar el contenido completo de `PrivateRoute.tsx`**

```tsx
import type { ReactNode } from "react";
import { useAuthStore } from "@/store/authStore";

interface PrivateRouteProps {
  children: ReactNode;
}

export const PrivateRoute = ({ children }: PrivateRouteProps) => {
  const { initialized, loading, authError, retryAuth } = useAuthStore();

  if (authError) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-sm px-4">
          <p className="text-gray-700 dark:text-gray-200 mb-4">
            No pudimos cargar tu sesión. Revisa tu conexión e intenta de
            nuevo.
          </p>
          <button
            onClick={() => retryAuth()}
            className="bg-[#2391C3] hover:bg-[#1A6B8E] text-white font-bold px-6 py-3 rounded-lg transition-colors"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!initialized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return <>{children}</>;
};
```

**Nota de diseño**: ya no hay `if (!user) return <Navigate to="/login" />` — con el bootstrap de Task 3, siempre habrá un `user` (anónimo o vinculado) una vez `initialized === true` y sin `authError`. El componente pasa de ser un gate de autenticación a ser solo un gate de carga + manejo de error de red.

- [ ] **Step 2: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores nuevos. Si `Navigate`/`react-router-dom` quedan sin uso en algún otro archivo por este cambio, no aplica aquí (solo se usaba en este archivo).

- [ ] **Step 3: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/routes/PrivateRoute.tsx
git commit -m "MRK-016: stop PrivateRoute from gating on login, only on auth load/error"
```

---

### Task 5: `Login.tsx` — de muro de login a vinculación opcional

**Files:**
- Modify: `Merakiaca/src/pages/Login.tsx` (archivo completo, se reemplaza)

**Interfaces:**
- Consumes: `useAuthStore().linkGoogle()`, `.isAnonymous`, `.user` de Task 3.

**Por qué no basta con el `useEffect` anterior**: el código viejo redirigía a `/` apenas `user` existiera. Con el bootstrap anónimo, `user` **siempre** existe (incluso antes de que alguien toque el botón), así que ese `useEffect` dispararía el toast de bienvenida y la redirección de inmediato al cargar `/login`, sin que nadie haya vinculado nada. El rediseño dispara el toast/redirect solo dentro del handler, tras un `linkGoogle()` exitoso — nunca por la sola presencia de `user`.

- [ ] **Step 1: Reemplazar el contenido completo de `Login.tsx`**

```tsx
import { useAuthStore } from "@/store/authStore";
import { useWishlistStore } from "@/store/wishlistStore";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import toast from "react-hot-toast";

export default function Login() {
  const { linkGoogle, isAnonymous, user } = useAuthStore();
  const { loadWishlist } = useWishlistStore();
  const navigate = useNavigate();
  const [isProcessing, setIsProcessing] = useState(false);

  const handleGoogleLink = async () => {
    if (isProcessing) return;

    setIsProcessing(true);
    try {
      const linkedUser = await linkGoogle();
      await loadWishlist(linkedUser.uid);
      toast.success(`¡Listo, ${linkedUser.displayName || "bienvenido"}!`);
      navigate("/", { replace: true });
    } catch (error: any) {
      console.error("Error al vincular cuenta:", error);

      if (error.code === "auth/popup-closed-by-user") {
        toast.error("Vinculación cancelada");
      } else if (error.code === "auth/unauthorized-domain") {
        const currentDomain = window.location.hostname;
        toast.error(
          `Dominio no autorizado (${currentDomain}). Agrega este dominio en Firebase Console > Authentication > Settings > Authorized domains.`,
        );
      } else {
        toast.error(error.message || "Error al vincular tu cuenta");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isAnonymous && user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
        <div className="bg-white dark:bg-gray-900 p-8 rounded-lg shadow-xl max-w-md w-full text-center">
          <h1 className="text-3xl font-bold mb-2">Merakiaca</h1>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Ya iniciaste sesión como{" "}
            <strong>{user.displayName || user.email}</strong>.
          </p>
          <button
            onClick={() => navigate("/")}
            className="w-full bg-[#2391C3] hover:bg-[#1A6B8E] text-white font-bold px-6 py-3 rounded-lg transition-colors"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
      <div className="bg-white dark:bg-gray-900 p-8 rounded-lg shadow-xl max-w-md w-full">
        <h1 className="text-3xl font-bold text-center mb-2">Merakiaca</h1>
        <p className="text-gray-600 dark:text-gray-300 text-center mb-8">
          Vincula tu cuenta de Google para ver tus pedidos desde cualquier
          dispositivo. No es necesario para comprar.
        </p>

        <button
          onClick={handleGoogleLink}
          disabled={isProcessing}
          className="w-full bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 px-6 py-3 rounded-lg font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isProcessing ? (
            <div className="flex items-center gap-2">
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
              <span>Vinculando...</span>
            </div>
          ) : (
            <>
              <svg className="w-6 h-6" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continuar con Google
            </>
          )}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores nuevos.

- [ ] **Step 3: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/pages/Login.tsx
git commit -m "MRK-016: turn Login page into optional Google account linking"
```

---

### Task 6: `Checkout.tsx` — quitar los checks de `!user`

**Files:**
- Modify: `Merakiaca/src/pages/Checkout.tsx:124-129` y `Merakiaca/src/pages/Checkout.tsx:177-182` (en el archivo original antes de este plan; buscar por el texto exacto de abajo, no por número de línea, ya que pudo haber cambiado)

**Interfaces:**
- No cambia ninguna interfaz pública del componente.

- [ ] **Step 1: Quitar el primer check, dentro de `onSubmitPickup`**

Buscar y eliminar este bloque (es el primero de los dos idénticos, dentro de `onSubmitPickup`):

```ts
    if (!user) {
      toast.error("Debes iniciar sesión para continuar");
      navigate("/login");
      return;
    }

    setIsProcessing(true);
```

Dejar solo:

```ts
    setIsProcessing(true);
```

- [ ] **Step 2: Quitar el segundo check, dentro de `onSubmit`**

Buscar y eliminar el bloque idéntico dentro de `onSubmit` (la función de envío a domicilio), dejando igual solo `setIsProcessing(true);` como primera línea del `try`.

- [ ] **Step 3: Quitar el import de `user` si queda sin uso**

`const { user } = useAuthStore();` en la línea 85 sigue usándose más abajo en `createOrder(user.uid, ...)` dentro de ambos handlers — **no se quita esa línea**, solo los dos bloques `if (!user) {...}` de arriba. Confirmar con `npx tsc -b` que no queda ninguna variable sin usar.

- [ ] **Step 4: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores. Si `toast` o `navigate` quedan sin otro uso en el archivo, revisar — en este caso ambos se siguen usando en los bloques `catch` (`toast.error("Error al procesar el pedido...")`), así que no hace falta quitar imports.

- [ ] **Step 5: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/pages/Checkout.tsx
git commit -m "MRK-016: remove dead login guard from Checkout now that user is always set"
```

---

### Task 7: `MyOrders.tsx` — banner opcional de vinculación

**Files:**
- Modify: `Merakiaca/src/pages/MyOrders.tsx:180-185`

**Interfaces:**
- Consumes: `useAuthStore().isAnonymous` de Task 3.

- [ ] **Step 1: Agregar `isAnonymous` a la desestructuración del store**

Buscar (línea 45 del archivo original):

```ts
  const { user } = useAuthStore();
```

Reemplazar por:

```ts
  const { user, isAnonymous } = useAuthStore();
```

- [ ] **Step 2: Insertar el banner justo después del `<h1>`**

Buscar este bloque (líneas 180-185 del archivo original):

```tsx
        <h1
          className="text-3xl sm:text-4xl font-bold mb-8 dark:text-gray-100"
          style={{ color: "#2391C3" }}
        >
          Mis Órdenes
        </h1>

        {loading ? (
```

Reemplazar por:

```tsx
        <h1
          className="text-3xl sm:text-4xl font-bold mb-4 dark:text-gray-100"
          style={{ color: "#2391C3" }}
        >
          Mis Órdenes
        </h1>

        {isAnonymous && (
          <Link
            to="/login"
            className="block mb-6 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
          >
            ¿Quieres ver tus pedidos desde otro dispositivo? Vincula tu
            cuenta de Google →
          </Link>
        )}

        {loading ? (
```

(Nota: el `mb-8` del `<h1>` original baja a `mb-4` porque el banner nuevo ya aporta separación; si se omite el banner por no ser anónimo, el espaciado se ve un poco corto — aceptable, es un detalle visual menor a confirmar en el QA visual de Task 8.)

- [ ] **Step 3: Confirmar el import de `Link`**

`MyOrders.tsx` ya importa `Link` de `react-router-dom` en la línea 2 (`import { Link } from "react-router-dom";`) — no hace falta agregar nada.

- [ ] **Step 4: Typecheck**

Run: `cd Merakiaca && npx tsc -b`
Expected: sin errores.

- [ ] **Step 5: Commit**

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add src/pages/MyOrders.tsx
git commit -m "MRK-016: add optional Google-linking banner to MyOrders for anonymous sessions"
```

---

### Task 8: Lint + build de producción

**Files:**
- Ninguno nuevo — solo verificación de todo lo tocado en Tasks 1-7.

- [ ] **Step 1: Lint**

Run: `cd Merakiaca && npx eslint src/services/anonymousUser.ts src/services/auth.service.ts src/store/authStore.ts src/routes/PrivateRoute.tsx src/pages/Login.tsx src/pages/Checkout.tsx src/pages/MyOrders.tsx`
Expected: sin errores nuevos (si hay warnings preexistentes sin relación, anotarlos pero no bloquear).

- [ ] **Step 2: Build completo**

Run: `cd Merakiaca && npm run build`
Expected: build exitoso, sin errores de TypeScript ni de Vite.

- [ ] **Step 3: Unit tests completos**

Run: `cd Merakiaca && node --test src/**/*.test.ts`
Expected: todos los tests existentes siguen en verde, incluidos los 2 nuevos de `anonymousUser.test.ts`.

- [ ] **Step 4: Commit (solo si el lint/build necesitó algún ajuste)**

Si Steps 1-3 no requirieron ningún cambio de código, no hay nada que commitear en este Task — pasar directo a Task 9. Si sí hizo falta un ajuste menor (por ejemplo, un import sin usar que eslint marcó), commitear:

```bash
cd "C:\projects\MERAKI\Merakiaca"
git add -A
git commit -m "MRK-016: fix lint findings from auth refactor"
```

---

### Task 9: QA manual end-to-end en producción

Este ticket no se da por terminado solo con build/lint en verde — es exactamente el mismo tipo de verificación que se le hizo a MRK-012 (compra real de punta a punta), porque lo que se está tocando es el flujo de dinero. Usar el mismo método ya probado en esta sesión: `node <ruta-del-skill>/browser.mjs` (browser-automation, headless) para los pasos que no requieren una sesión logueada real, y la extensión `claude-in-chrome` para los pasos de admin (crear producto de prueba) — exactamente como se hizo para verificar MRK-012.

**Pre-requisito**: el código de Tasks 1-8 debe estar desplegado a un ambiente real (staging o producción) antes de este Task — no se puede probar Firebase Anonymous Auth contra `localhost` con la extensión de Chrome (solo contra hosts reales o `localhost` con Playwright, según las reglas de la sesión). Si no hay ambiente de staging, pedir confirmación antes de desplegar a producción.

- [ ] **Step 1: Invitado sin sesión previa llega a Mercado Pago sin tocar Google**

Navegador sin cookies de Merakiaca (sesión headless nueva, o perfil de Chrome en incógnito):

1. Ir a `/productos`, abrir cualquier producto, "Agregar al Carrito".
2. Ir a `/carrito` → **confirmar que NO redirige a `/login`** (antes de este cambio, sí lo hacía).
3. "Proceder al Pago" → `/checkout` carga directo, sin pasar por `/login`.
4. Llenar nombre + WhatsApp, seleccionar una sucursal, "Pagar con Mercado Pago".
5. Confirmar que redirige a `www.mercadopago.com.mx` con el producto y monto correctos (igual que se verificó para MRK-012) — **sin haber usado Google en ningún punto del flujo**.

- [ ] **Step 2: `/mis-ordenes` sin vincular Google solo ve los pedidos propios**

En la misma sesión anónima del Step 1 (no limpiar cookies):

1. Ir a `/mis-ordenes` → carga directo, sin redirigir a `/login`.
2. Confirmar que aparece el pedido creado en el Step 1 (si se completó el pago) o al menos no hay error de permisos de Firestore en consola.
3. Confirmar que aparece el banner "¿Quieres ver tus pedidos desde otro dispositivo? Vincula tu cuenta de Google →" (Task 7).

- [ ] **Step 3: Vincular Google preserva el historial**

En la misma sesión:

1. Clic en el banner de vinculación → `/login`.
2. Clic en "Continuar con Google", completar el OAuth con una cuenta de prueba.
3. Tras vincular, confirmar que redirige a `/` con el toast "¡Listo, {nombre}!".
4. Volver a `/mis-ordenes` → el pedido creado como anónimo en el Step 1 **sigue apareciendo** (mismo `uid`, ahora vinculado a Google).

- [ ] **Step 4: Caso de error — Google ya tiene cuenta propia**

Repetir el Step 1 en una sesión anónima **nueva** (otro perfil/incógnito), y en el Step 3 intentar vincular con la **misma** cuenta de Google ya usada antes:

1. Confirmar que no se rompe la página — debe iniciar sesión directo en la cuenta de Google existente (vía el fallback de `signInWithCredential` en `linkGoogleAccount`).
2. Confirmar en `/mis-ordenes` que se ven los pedidos de la cuenta de Google original (los de la sesión anónima nueva, al no poder fusionarse, se pierden — comportamiento esperado documentado en el spec).

- [ ] **Step 5: Regresión — login de admin no se rompe**

1. Ir a `/login` sin sesión anónima activa (o tras cerrar sesión) e iniciar sesión con el correo de admin.
2. Confirmar acceso normal a `/admin/productos`, `/admin/pedidos`, etc. (vía `AdminRoute`, no tocado por este plan, pero depende de `authStore` que sí se tocó).

- [ ] **Step 6: Compra real de bajo valor, igual que MRK-012**

Si no se hizo ya como parte del Step 1 con un pago real completado: crear un producto de prueba de $10 desde el admin (como se hizo para verificar MRK-012), completar la compra como invitado (sin Google) de punta a punta, confirmar en el admin que la orden llega con `Pago aprobado` y el stock se descuenta — confirma que el fix de precios server-side de MRK-012 sigue intacto con auth anónima. Borrar el producto y la orden de prueba al terminar.

- [ ] **Step 7: Actualizar el ticket en el vault**

Tras completar el QA manual, actualizar `MerakiVault/wiki/tickets/MRK-016.md`:
- `status: en-progreso` → `hecho` (si todos los Steps anteriores pasaron)
- `verified_in_prod: false` → `true`, con una entrada documentando cómo se verificó (quién, cuándo, qué se vio — igual que el patrón ya usado en MRK-012 y MRK-010)
- Actualizar `wiki/tickets/board.md` con el nuevo estado
- Appendar entrada a `wiki/log.md`
- Commit + push del vault (regla propia del vault: auto-sync permitido, a diferencia de los repos de código)

---

## Self-Review

**Cobertura del spec**: cada sección del spec (`2026-12-01-guest-checkout-anon-auth-design.md`) tiene una tarea — bootstrap anónimo (Tasks 2-3), `PrivateRoute` (Task 4), vinculación opcional de Google con manejo de `credential-already-in-use` (Task 5), quitar checks de `Checkout.tsx` (Task 6), banner en `MyOrders.tsx` (Task 7), y todo el plan de QA del spec está cubierto en Task 9 (los 6 escenarios del spec son los Steps 1-6 de Task 9).

**Placeholders**: ninguno — cada Step tiene código completo o un comando ejecutable concreto.

**Consistencia de tipos**: `buildAnonymousUser(uid: string, now?: Timestamp): User` (Task 1) se usa igual en Task 2 (`signInAnonymous`) y Task 3 (rama `firebaseUser.isAnonymous`) — misma firma en ambos lugares. `linkGoogle(): Promise<User>` (Task 3) coincide con el uso en Task 5 (`const linkedUser = await linkGoogle();`). `isAnonymous: boolean` del store se usa igual en Task 5 (`Login.tsx`) y Task 7 (`MyOrders.tsx`).

**App Check**: explícitamente fuera de este plan (fase 2, ticket separado), tal como se acordó en el spec.
