/**
 * Promoción navideña: 5 Cojines para Ojos (antifaces) por $450,
 * combinando cualquiera de los 6 diseños estampados disponibles.
 * Vigente hasta el 21 de diciembre de 2026.
 */
export const PROMO_PRODUCT_ID = "ehZE60LvzBWD5hfEeJEC";

export const PROMO_FABRIC_IDS = [
  "fabric_1782091035751_mzozie0hk", // Avellanas con hojas
  "fabric_1782092988558_td3ecbjll", // Flores rojo, azul, verde
  "fabric_1782093055495_ip6k639s5", // Flores con negro
  "fabric_1784251263168_5trgor78c", // Cactus negro
  "fabric_1784252092997_uauozqymn", // Flores rosa con lila
  "fabric_1784252354544_69wdyagbw", // Flores rosas, amarillas y verdes
];

export const PROMO_BUNDLE_SIZE = 5;
export const PROMO_BUNDLE_PRICE = 450;
export const PROMO_UNIT_PRICE = PROMO_BUNDLE_PRICE / PROMO_BUNDLE_SIZE;

// 21 de diciembre de 2026, fin del día en horario de México central.
export const PROMO_END_DATE = new Date("2026-12-22T05:59:59.999Z");

export const isPromoActive = (): boolean => new Date() <= PROMO_END_DATE;
