import { useState, useEffect, useCallback } from "react";
import { Loader2, MousePointerClick, Download } from "lucide-react";
import toast from "react-hot-toast";
import {
  getClickZonesReport,
  type ClickZoneRow,
} from "@/services/clickZonesReport.service";
import { buildClickZonesCsv, zoneLabel } from "@/utils/clickZonesCsv";

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIsoDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export default function ClickZonesReport() {
  const [from, setFrom] = useState(daysAgoIsoDate(7));
  const [to, setTo] = useState(todayIsoDate());
  const [rows, setRows] = useState<ClickZoneRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getClickZonesReport(from, to);
      setRows(data.rows);
    } catch (err) {
      console.error("Error loading click zones report:", err);
      setError("No se pudo cargar el reporte de clics");
      toast.error("No se pudo cargar el reporte de clics");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownloadCsv = () => {
    const csv = buildClickZonesCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `clics-por-zona-${from}-a-${to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-md dark:shadow-gray-900 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <MousePointerClick className="h-5 w-5 text-[#2391C3]" />
          Clics por zona de la tienda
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
            onClick={handleDownloadCsv}
            disabled={rows.length === 0}
            className="flex items-center gap-1 px-3 py-1.5 bg-[#2391C3] hover:bg-[#1A6B8E] text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-4 w-4" />
            Descargar CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-[150px]">
          <Loader2 className="h-8 w-8 text-[#2391C3] animate-spin" />
        </div>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400 text-center py-8">
          {error}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
          Sin clics registrados en este rango de fechas.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-gray-500 dark:text-gray-400">
                <th className="py-2 pr-4">Zona</th>
                <th className="py-2 pr-4">Producto</th>
                <th className="py-2 text-right">Clics</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.zone}-${row.productName}-${index}`}
                  className="border-b border-gray-100 dark:border-gray-800"
                >
                  <td className="py-2 pr-4 text-gray-800 dark:text-gray-100">
                    {zoneLabel(row.zone)}
                  </td>
                  <td className="py-2 pr-4 text-gray-600 dark:text-gray-300">
                    {row.productName || "—"}
                  </td>
                  <td className="py-2 text-right font-semibold text-gray-900 dark:text-gray-100">
                    {row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
        Solo cuenta clics en zonas etiquetadas a propósito (menú, tarjetas de
        producto, favoritos, banners) — ya no se captura todo el sitio para
        evitar ruido.
      </p>
    </div>
  );
}
