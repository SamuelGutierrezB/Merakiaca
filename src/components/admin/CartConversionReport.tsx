import { useState, useEffect, useCallback } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Loader2, TrendingDown, Users, DollarSign, Percent, Download } from "lucide-react";
import toast from "react-hot-toast";
import { useThemeStore } from "@/store/themeStore";
import {
  getCartConversionReport,
  type CartConversionReport as ReportData,
} from "@/services/cartConversionReport.service";
import { formatPrice } from "@/utils/formatters";
import {
  buildStoreStatsSummaryCsv,
  buildProductStatsCsv,
} from "@/utils/storeStatsCsv";

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIsoDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export default function CartConversionReport() {
  const isDark = useThemeStore((state) => state.isDark);
  const [from, setFrom] = useState(daysAgoIsoDate(7));
  const [to, setTo] = useState(todayIsoDate());
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getCartConversionReport(from, to);
      // Defensivo: la función ya desplegada puede no traer estos campos
      // todavía justo después de este cambio (deploy de hosting y de
      // functions no son atómicos).
      setReport({
        ...data,
        uniqueVisitors: data.uniqueVisitors ?? 0,
        totalRevenue: data.totalRevenue ?? 0,
        conversionRate: data.conversionRate ?? 0,
        productBreakdown: data.productBreakdown ?? [],
      });
    } catch (err) {
      console.error("Error loading cart conversion report:", err);
      setError("No se pudo cargar el reporte de conversión");
      toast.error("No se pudo cargar el reporte de conversión");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const chartData = report
    ? [
        { stage: "Visitaron la tienda", count: report.uniqueVisitors },
        { stage: "Vieron un producto", count: report.productViews },
        { stage: "Agregaron al carrito", count: report.addToCart },
        { stage: "Fueron a pagar", count: report.proceedToCheckout },
        { stage: "Compra completada", count: report.completedOrders },
      ]
    : [];

  const handleDownloadSummaryCsv = () => {
    if (!report) return;
    downloadCsv(
      buildStoreStatsSummaryCsv(report),
      `estadisticas-resumen-${from}-a-${to}.csv`,
    );
  };

  const handleDownloadProductCsv = () => {
    if (!report) return;
    downloadCsv(
      buildProductStatsCsv(report.productBreakdown),
      `estadisticas-por-producto-${from}-a-${to}.csv`,
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-md dark:shadow-gray-900 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-[#2391C3]" />
          Estadísticas de la Tienda
        </h3>
        <div className="flex items-center gap-2 text-sm flex-wrap">
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="px-2 py-1 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded-lg"
          />
          <span className="text-gray-500 dark:text-gray-400">a</span>
          <input
            type="date"
            value={to}
            min={from}
            max={todayIsoDate()}
            onChange={(e) => setTo(e.target.value)}
            className="px-2 py-1 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded-lg"
          />
          <button
            onClick={handleDownloadSummaryCsv}
            disabled={!report}
            className="flex items-center gap-1 px-3 py-1.5 bg-[#2391C3] hover:bg-[#1A6B8E] text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-4 w-4" />
            Resumen CSV
          </button>
          <button
            onClick={handleDownloadProductCsv}
            disabled={!report || report.productBreakdown.length === 0}
            className="flex items-center gap-1 px-3 py-1.5 bg-[#8A4A86] hover:bg-[#6d3a69] text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-4 w-4" />
            Por producto CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-[300px]">
          <Loader2 className="h-8 w-8 text-[#2391C3] animate-spin" />
        </div>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400 text-center py-12">
          {error}
        </p>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg flex items-center gap-3">
              <Users className="h-8 w-8 text-[#2391C3]" />
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Visitantes únicos
                </p>
                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
                  {report.uniqueVisitors}
                </p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg flex items-center gap-3">
              <DollarSign className="h-8 w-8 text-green-500" />
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Ingresos en el rango
                </p>
                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
                  {formatPrice(report.totalRevenue)}
                </p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg flex items-center gap-3">
              <Percent className="h-8 w-8 text-[#8A4A86]" />
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  % de visitantes que compran
                </p>
                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
                  {(report.conversionRate * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          </div>

          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} layout="vertical">
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? "#374151" : "#d1d5db"}
              />
              <XAxis
                type="number"
                stroke={isDark ? "#d1d5db" : "#4b5563"}
                tick={{ fill: isDark ? "#d1d5db" : "#4b5563" }}
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="stage"
                width={160}
                stroke={isDark ? "#d1d5db" : "#4b5563"}
                tick={{ fill: isDark ? "#d1d5db" : "#4b5563" }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? "#111827" : "#ffffff",
                  border: `1px solid ${isDark ? "#374151" : "#e5e7eb"}`,
                  color: isDark ? "#f3f4f6" : "#111827",
                }}
                labelStyle={{ color: isDark ? "#f3f4f6" : "#000" }}
              />
              <Bar dataKey="count" fill="#2391C3" name="Personas" />
            </BarChart>
          </ResponsiveContainer>

          {report.productBreakdown.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">
                Por producto
              </h4>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-gray-500 dark:text-gray-400">
                    <th className="py-2 pr-4">Producto</th>
                    <th className="py-2 pr-4 text-right">Vistas</th>
                    <th className="py-2 pr-4 text-right">Al carrito</th>
                    <th className="py-2 pr-4 text-right">Vendidos</th>
                    <th className="py-2 text-right">Ingresos</th>
                  </tr>
                </thead>
                <tbody>
                  {report.productBreakdown.map((row) => (
                    <tr
                      key={row.productId}
                      className="border-b border-gray-100 dark:border-gray-800"
                    >
                      <td className="py-2 pr-4 text-gray-800 dark:text-gray-100">
                        {row.productName}
                      </td>
                      <td className="py-2 pr-4 text-right text-gray-600 dark:text-gray-300">
                        {row.views}
                      </td>
                      <td className="py-2 pr-4 text-right text-gray-600 dark:text-gray-300">
                        {row.addToCart}
                      </td>
                      <td className="py-2 pr-4 text-right text-gray-600 dark:text-gray-300">
                        {row.sales}
                      </td>
                      <td className="py-2 text-right font-semibold text-gray-900 dark:text-gray-100">
                        {formatPrice(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
        "Visitantes", "Vieron un producto" y "Agregaron al carrito"/"Fueron a
        pagar" vienen de PostHog; "Compra completada" e ingresos vienen
        directo de las órdenes con pago aprobado en Firestore.
      </p>
    </div>
  );
}
