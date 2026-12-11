/**
 * Meta Pixel (MRK-028): solo se activa si la clienta entrega un Pixel ID real
 * en VITE_META_PIXEL_ID. Sin esa variable, todas las funciones de este
 * servicio son no-op — nunca rompe la tienda en local/staging sin el ID.
 */

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      push?: Window["fbq"];
      loaded?: boolean;
      version?: string;
    };
    _fbq?: Window["fbq"];
  }
}

const pixelId = import.meta.env.VITE_META_PIXEL_ID;

function initMetaPixel(id: string) {
  if (window.fbq) return;

  const fbq: NonNullable<Window["fbq"]> = function (...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args);
    } else {
      fbq.queue?.push(args);
    }
  };
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  const firstScript = document.getElementsByTagName("script")[0];
  firstScript.parentNode?.insertBefore(script, firstScript);

  window.fbq("init", id);
  window.fbq("track", "PageView");
}

if (pixelId) {
  initMetaPixel(pixelId);
}

interface ProductEventParams {
  productId: string;
  value: number;
  currency?: string;
}

/**
 * Evento ViewContent cuando se abre la página de un producto.
 */
export function trackViewContent({
  productId,
  value,
  currency = "MXN",
}: ProductEventParams) {
  if (!pixelId || !window.fbq) return;
  window.fbq("track", "ViewContent", {
    content_type: "product",
    content_ids: [productId],
    value,
    currency,
  });
}

/**
 * Evento AddToCart cuando se agrega un producto al carrito.
 */
export function trackAddToCart({
  productId,
  value,
  currency = "MXN",
}: ProductEventParams) {
  if (!pixelId || !window.fbq) return;
  window.fbq("track", "AddToCart", {
    content_type: "product",
    content_ids: [productId],
    value,
    currency,
  });
}
