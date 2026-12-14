import type {
  CartConversionReport,
  ProductStatsRow,
} from "@/services/cartConversionReport.service";
import { escapeCsvField } from "./clickZonesCsv";

/**
 * Arma un CSV (con BOM para que Excel reconozca acentos) con el resumen de
 * estadísticas de la tienda para un rango de fechas (MRK-027).
 */
export function buildStoreStatsSummaryCsv(
  report: CartConversionReport,
): string {
  const header = ["Métrica", "Valor"];
  const rows: [string, string][] = [
    ["Rango de fechas", `${report.from} a ${report.to}`],
    ["Visitantes únicos", String(report.uniqueVisitors)],
    ["Personas que vieron un producto", String(report.productViews)],
    ["Personas que agregaron al carrito", String(report.addToCart)],
    ["Personas que fueron a pagar", String(report.proceedToCheckout)],
    ["Personas que compraron", String(report.uniqueBuyers)],
    ["Pedidos pagados", String(report.completedOrders)],
    ["Importe total de ventas", report.totalRevenue.toFixed(2)],
    [
      "% de visitantes que compran",
      (report.conversionRate * 100).toFixed(2),
    ],
  ];

  const lines = rows.map(([label, value]) =>
    [escapeCsvField(label), escapeCsvField(value)].join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\n");
}

/**
 * Arma un CSV (con BOM) con el desglose por producto (vistas, agregados al
 * carrito, unidades vendidas e ingresos) para un rango de fechas (MRK-027).
 */
export function buildProductStatsCsv(rows: ProductStatsRow[]): string {
  const header = [
    "Producto",
    "Vistas",
    "Agregados al carrito",
    "Unidades vendidas",
    "Ingresos",
  ];
  const lines = rows.map((row) =>
    [
      escapeCsvField(row.productName),
      String(row.views),
      String(row.addToCart),
      String(row.sales),
      row.revenue.toFixed(2),
    ].join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\n");
}
