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
