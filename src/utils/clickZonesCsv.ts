import type { ClickZoneRow } from "@/services/clickZonesReport.service";

const ZONE_LABELS: Record<string, string> = {
  nav_home: "Menú — Inicio",
  nav_home_mobile: "Menú móvil — Inicio",
  nav_products: "Menú — Productos",
  nav_products_mobile: "Menú móvil — Productos",
  nav_cart: "Menú — Carrito",
  nav_cart_mobile: "Menú móvil — Carrito",
  nav_cart_mobile_icon: "Ícono de carrito (móvil)",
  nav_wishlist: "Menú — Favoritos",
  nav_wishlist_mobile: "Menú móvil — Favoritos",
  nav_my_orders: "Menú — Mis Órdenes",
  nav_my_orders_mobile: "Menú móvil — Mis Órdenes",
  nav_login: "Menú — Iniciar Sesión",
  nav_login_mobile: "Menú móvil — Iniciar Sesión",
  nav_logo: "Logo (header)",
  product_card: "Tarjeta de producto",
  favorite_button: "Botón de favoritos",
  home_promo_banner: "Banner de promoción (Home)",
  home_hero_cta: "Botón \"Ver Productos\" (Home)",
};

export function zoneLabel(zone: string): string {
  return ZONE_LABELS[zone] || zone;
}

export function escapeCsvField(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Arma un CSV (con BOM para que Excel reconozca acentos) a partir de las filas
 * del reporte de clics por zona.
 */
export function buildClickZonesCsv(rows: ClickZoneRow[]): string {
  const header = ["Zona", "Producto", "Clics"];
  const lines = rows.map((row) =>
    [
      escapeCsvField(zoneLabel(row.zone)),
      escapeCsvField(row.productName || ""),
      String(row.total),
    ].join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\n");
}
