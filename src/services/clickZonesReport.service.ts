import { getAuth } from "firebase/auth";

export interface ClickZoneRow {
  zone: string;
  productName: string | null;
  total: number;
}

export interface ClickZonesReport {
  from: string;
  to: string;
  rows: ClickZoneRow[];
}

const GET_CLICK_ZONES_REPORT_URL =
  "https://us-central1-merakiaca-3a05a.cloudfunctions.net/getClickZonesReport";

async function getUserIdToken(): Promise<string> {
  const auth = getAuth();
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Usuario no autenticado");
  }

  return user.getIdToken();
}

/**
 * Trae el reporte de clics por zona (nav, tarjetas de producto, banners, etc.)
 * para un rango de fechas. Requiere admin. Solo cuenta zonas etiquetadas a
 * propósito con data-ph-autocapture (ver src/services/posthog.ts).
 */
export async function getClickZonesReport(
  from: string,
  to: string,
): Promise<ClickZonesReport> {
  const idToken = await getUserIdToken();

  const response = await fetch(GET_CLICK_ZONES_REPORT_URL, {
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

  return (await response.json()) as ClickZonesReport;
}
