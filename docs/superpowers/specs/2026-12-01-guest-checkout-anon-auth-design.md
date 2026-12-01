# MRK-016: Quitar el login obligatorio del carrito/checkout

**Fecha**: 2026-12-01
**Ticket**: [[MRK-016]] (MerakiVault) — "Checkout de invitado (guest checkout)"
**Rama**: `MRK-016`

## Problema

Acaba de arrancar una campaña de ads para Merakiaca y está llegando tráfico frío nuevo. `/carrito`, `/checkout`, `/favoritos` y `/mis-ordenes` están protegidas por `PrivateRoute`, que redirige a `/login` si no hay sesión. El único método de login disponible es "Continuar con Google" (Firebase Auth, popup OAuth). Esto es una barrera de conversión conocida para tráfico frío: en los últimos 90 días, cero invocaciones a las Cloud Functions de pago (`mpCreatePreference`, `mpWebhook`, `mpSyncPaymentStatus`) — nadie ha completado una compra todavía.

Es feedback real de un cliente, no solo intuición (ver [[MRK-016]]): "Me tuve que autenticar para hacer el pedido pero la verdad yo a veces prefiero comprar como invitado, especialmente si no tengo mi cuenta de Google en el dispositivo que estoy haciendo la compra."

## Por qué existe el login hoy

Al revisar el código: `Checkout.tsx` usa `user.uid` únicamente para llamar `createOrder(user.uid, ...)`. Nombre, WhatsApp y dirección de entrega **ya se capturan manualmente** en el formulario de checkout — no vienen del perfil de Google. La regla de Firestore solo exige `isSignedIn() && request.resource.data.userId == request.auth.uid` — no es específica de Google, acepta cualquier método de Firebase Auth, incluida auth anónima.

La preocupación de negocio detrás del login no es "necesito el perfil de Google" sino anti-fraude/anti-spam (pedidos falsos). Al revisar `functions/triggers.js`, hoy un pedido sin pagar solo dispara una notificación push al admin ("Orden nueva, sin pagar") — no descuenta stock ni contacta al cliente. El stock se descuenta solo tras confirmarse el pago vía `mpWebhook` (protegido por [[MRK-012]], ya resuelto y verificado en producción: los precios se recalculan server-side contra el catálogo real, ignorando lo que mande el cliente). Es decir, el costo real de un pedido falso hoy es spam de notificaciones, no pérdida de dinero ni de inventario.

Firebase Anonymous Auth no detiene bots mejor que exigir Google (un bot puede pedir una sesión anónima tan fácil como simular el click de Google) — la herramienta correcta contra abuso automatizado es **Firebase App Check**, que no está configurado hoy y requiere pasos de configuración en consola (reCAPTCHA v3 site key). Se deja explícitamente fuera de este ticket, como fase 2 (ver "Fuera de alcance").

## Decisión

Reemplazar el gate "¿tienes cuenta?" por una sesión anónima automática y transparente, manteniendo Google como mejora opcional (no obligatoria) para ver pedidos entre dispositivos.

### Por qué esta opción y no otras

Se evaluaron tres enfoques:

1. **Auth anónima de Firebase (elegido)** — cero fricción, cero cambios en `firestore.rules` (ya acepta cualquier `request.auth.uid`), compatible con el fix de [[MRK-012]] sin reabrir superficie de ataque. Desventaja: si el usuario borra cookies o cambia de navegador, pierde acceso a "Mis Pedidos" de esa sesión (aceptado como edge case, el negocio ya tiene el WhatsApp del cliente para contacto manual si hace falta).
2. **Guest checkout real (sin ningún auth)** — la opción que MRK-016 imaginaba originalmente (identificar la orden por email/teléfono en vez de `userId`). Requiere rediseñar `firestore.rules` para aceptar `create` sin `request.auth`, lo cual es una superficie de ataque nueva y más amplia que mantener auth anónima. Se descarta: no aporta nada que la auth anónima no resuelva ya, con más riesgo.
3. **Agregar más métodos de login (email/password, teléfono) sin quitar el requisito de login** — reduce parcialmente la fricción pero no la elimina; alguien sigue topándose con una pantalla de login antes de ver su carrito. Se descarta porque no ataca la causa raíz (el muro en sí, no la falta de opciones).

## Diseño

### Cambios en el cliente (`Merakiaca/src`)

- **`store/authStore.ts`**: en el bootstrap de auth (`onAuthStateChanged`), si no hay usuario, llamar `signInAnonymously(auth)` en vez de dejar `user = null`. Exponer `isAnonymous` derivado de `user.isAnonymous`.
- **`routes/PrivateRoute.tsx`**: deja de redirigir a `/login` cuando `!user`. Solo bloquea mientras `!initialized` (spinner de carga). Si `signInAnonymously` falla (red caída, producto de Auth deshabilitado), mostrar un estado de error explícito con botón de reintentar — nunca un spinner infinito.
- **`pages/Login.tsx`**: cambia de "pantalla de login obligatoria" a "pantalla de vinculación opcional". El botón pasa de `signIn()` (nuevo login) a `linkWithPopup(auth.currentUser, googleProvider)` (upgrade de la sesión anónima existente, preserva el `uid` y por tanto el historial de pedidos/favoritos ya creado). Si `user.isAnonymous === false` (ya vinculado), la página muestra el estado de cuenta en vez del botón.
  - Manejar `auth/credential-already-in-use`: ese Google ya tiene una cuenta propia en Firebase (compró antes desde otra sesión anónima). No se puede fusionar automáticamente — mostrar mensaje claro y ofrecer sign-in normal a esa cuenta existente (se pierde el historial de la sesión anónima actual; edge case raro, aceptado).
- **`pages/Checkout.tsx`**: quitar los checks `if (!user) { toast.error(...); navigate("/login"); }` en `onSubmitPickup` y `onSubmit` — siempre habrá `user` (anónimo o vinculado) una vez que `PrivateRoute` deja pasar.
- **`routes/AppRouter.tsx`**: `CART`, `CHECKOUT`, `MY_ORDERS` y `WISHLIST` se quedan envueltas en `PrivateRoute` (por el spinner de carga de auth), pero dejan de requerir cuenta real.
- **Punto de invitación a vincular Google**: banner discreto, no bloqueante, en `/mis-ordenes` — "¿Quieres ver tus pedidos desde otro dispositivo? Vincula tu cuenta de Google" con link a `/login`.

### Cambios en backend

Ninguno. `orders.service.ts`, `firestore.rules`, `mpCreatePreference` y demás Cloud Functions no cambian — ya aceptan cualquier `request.auth.uid` válido, incluido uno anónimo.

### Casos de error

| Caso | Manejo |
|---|---|
| `signInAnonymously()` falla | `PrivateRoute` muestra error + botón de reintentar, no spinner infinito |
| `linkWithPopup` → `auth/credential-already-in-use` | Mensaje claro + opción de sign-in normal a la cuenta Google existente (se pierde historial de la sesión anónima actual) |
| `linkWithPopup` → `auth/popup-closed-by-user` | Igual que hoy en `Login.tsx`, toast informativo, sin romper nada |
| Usuario borra cookies / cambia de navegador | Pierde acceso a `/mis-ordenes` de esa sesión anónima. No se agrega recuperación por teléfono — fuera de alcance (YAGNI), el negocio ya tiene el WhatsApp del cliente para contacto manual |

### Fuera de alcance (fase 2, ticket separado)

- **Firebase App Check** como defensa real anti-bot/anti-spam (reCAPTCHA v3, requiere configuración en consola de Firebase/Google Cloud). Se deja explícitamente fuera de este cambio para no bloquear la urgencia de conversión con la campaña ya corriendo.
- Validación de montos en `firestore.rules` para `orders` (pendiente de [[MRK-012]], no de este ticket).
- Recuperación de pedidos por teléfono/email para quien pierda su sesión anónima.

## Plan de pruebas / QA

**Unit** (vitest/node --test, el que use el proyecto — confirmar al implementar):
- `authStore`: bootstrap crea sesión anónima cuando no hay usuario.
- `linkWithPopup`: camino feliz y camino de `credential-already-in-use`.

**QA manual en producción, con browser-automation (headless) y/o claude-in-chrome** (mismo método usado para verificar el checkout hoy):

1. Navegador sin sesión previa → `/carrito` → ya no redirige a `/login`, carga directo.
2. Flujo completo de invitado: agregar producto → carrito → checkout → llenar datos → "Pagar con Mercado Pago" → llega a la pasarela de Mercado Pago sin haber tocado Google en ningún punto.
3. `/mis-ordenes` sin vincular Google → solo ve los pedidos de su propia sesión (lo garantiza la regla de Firestore por `uid`, sin cambios).
4. Vincular Google desde `/mis-ordenes` → los pedidos previos de la sesión anónima siguen apareciendo después de vincular.
5. Caso de error: vincular Google con una cuenta que ya compró antes (`credential-already-in-use`) → mensaje claro, no pantalla rota.
6. Regresión: login de admin (`AdminRoute`, por email) no se toca ni se ve afectado.
7. Regresión: un producto de prueba de bajo valor ($10) comprado de extremo a extremo sin login de Google, igual que la verificación ya hecha para [[MRK-012]] — confirma que el fix de precios server-side sigue intacto con auth anónima.

## Related pages

- [[MRK-016]]
- [[MRK-012]]
- [[merakiaca]]
