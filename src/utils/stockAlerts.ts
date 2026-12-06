import type { FabricOption } from "@/types";

export const LOW_STOCK_THRESHOLD = 3;

/**
 * Detecta si al menos una tela tiene stock bajo (pero no agotada — eso ya se
 * ve en rojo con el total). El total de stock de un producto puede verse
 * saludable aunque una tela específica esté casi agotada, así que esto se
 * revisa por separado (ver MRK-001).
 */
export function hasLowStockFabric(
  fabrics: FabricOption[] | undefined,
  threshold: number = LOW_STOCK_THRESHOLD,
): boolean {
  if (!fabrics) return false;
  return fabrics.some((f) => f.stock > 0 && f.stock <= threshold);
}
