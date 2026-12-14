// Las estadísticas se cortan por el día de la tienda (igual que en functions/storeStats.js).
const STORE_TIME_ZONE = "America/Mexico_City";

/** Fecha `YYYY-MM-DD` de hace `days` días en la zona horaria de la tienda. */
export function storeDaysAgo(days: number, now: Date = new Date()): string {
  const date = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString("en-CA", { timeZone: STORE_TIME_ZONE });
}
