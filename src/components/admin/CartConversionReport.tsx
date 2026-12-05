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
import { Loader2, TrendingDown } from "lucide-react";
import toast from "react-hot-toast";
import { useThemeStore } from "@/store/themeStore";
import {
  getCartConversionReport,
  type CartConversionReport as ReportData,
} from "@/services/cartConversionReport.service";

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
      setReport(data);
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
        { stage: "Vieron un producto", count: report.productViews },
        { stage: "Agregaron al carrito", count: report.addToCart },
        { stage: "Fueron a pagar", count: report.proceedToCheckout },
        { stage: "Compra completada", count: report.completedOrders },
      ]
    : [];

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-md dark:shadow-gray-900 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-[#2391C3]" />
          Conversión del Carrito
        </h3>
        <div className="flex items-center gap-2 text-sm">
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
      ) : (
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
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
        "Vieron un producto" y "Agregaron al carrito"/"Fueron a pagar" vienen
        de PostHog; "Compra completada" viene directo de las órdenes con pago
        aprobado en Firestore.
      </p>
    </div>
  );
}
