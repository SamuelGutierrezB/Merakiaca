import { getAuth } from "firebase/auth";

export interface ProductStatsRow {
  productId: string;
  productName: string;
  views: number;
  addToCart: number;
  sales: number;
  revenue: number;
}

export interface CartConversionReport {
  from: string;
  to: string;
  productViews: number;
  addToCart: number;
  proceedToCheckout: number;
  completedOrders: number;
  uniqueBuyers: number;
  uniqueVisitors: number;
  totalRevenue: number;
  conversionRate: number;
  productBreakdown: ProductStatsRow[];
}

const GET_CART_CONVERSION_REPORT_URL =
  "https://us-central1-merakiaca-3a05a.cloudfunctions.net/getCartConversionReport";

async function getUserIdToken(): Promise<string> {
  const auth = getAuth();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Usuario no autenticado");
  }

  return user.getIdToken();
}

/**
 * Trae el reporte de conversión del carrito (vistas de producto, clicks en
 * agregar al carrito / proceder al pago vía PostHog, y órdenes con pago
 * aprobado desde Firestore) para un rango de fechas. Requiere admin.
 */
export async function getCartConversionReport(
  from: string,
  to: string,
): Promise<CartConversionReport> {
  const idToken = await getUserIdToken();

  const response = await fetch(GET_CART_CONVERSION_REPORT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ from, to }),
  });

  if (!response.ok) {
    const error = (await response
      .json()
      .catch(() => ({ error: "Unknown error" }))) as { error?: string };
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json() as Promise<CartConversionReport>;
}
