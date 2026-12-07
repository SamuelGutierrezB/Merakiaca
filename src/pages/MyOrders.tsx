import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Package, AlertTriangle, CreditCard, RotateCcw } from "lucide-react";
import Layout from "@/components/layout/Layout";
import OrderHistory from "@/components/common/OrderHistory";
import { OrderCardSkeleton } from "@/components/common/Skeleton";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { getUserOrders } from "@/services/orders.service";
import { getProductById } from "@/services/products.service";
import { createMercadoPagoPreference } from "@/services/mercadopago.service";
import { formatPrice } from "@/utils/formatters";
import { buildMockOrderSet } from "@/utils/mockOrders";
import { buildReorderCartItems } from "@/utils/reorder";
import { ROUTES } from "@/utils/constants";
import type { Order } from "@/types/order.types";
import type { Product } from "@/types/product.types";
import toast from "react-hot-toast";

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente de pago",
  processing: "Procesando",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pago pendiente",
  approved: "Pago aprobado",
  rejected: "Pago rechazado",
  cancelled: "Pago cancelado",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-200",
  processing: "bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200",
  shipped: "bg-purple-100 text-purple-800",
  delivered: "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200",
  cancelled: "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
};

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-400 text-amber-950 dark:bg-amber-500/90 dark:text-amber-50",
  approved: "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200",
  rejected: "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
  cancelled: "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100",
};

/** Una orden necesita acción de pago si sigue pendiente/rechazada y no se canceló. */
const orderNeedsPayment = (order: Order): boolean =>
  (order.paymentStatus === "rejected" || order.paymentStatus === "pending") &&
  order.status !== "cancelled";

export default function MyOrders() {
  const { user, isAnonymous } = useAuthStore();
  const navigate = useNavigate();
  const addItem = useCartStore((state) => state.addItem);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);

  // Pull-to-refresh state
  const [isPulling, setIsPulling] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const touchStartY = useRef(0);
  const PULL_THRESHOLD = 70;

  const loadOrders = useCallback(async () => {
    if (!user) return;

    if (
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has("mockPending")
    ) {
      setOrders(buildMockOrderSet());
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const data = await getUserOrders(user.uid);
      setOrders(data);
    } catch (error) {
      console.error("Error loading orders:", error);
      toast.error("Error al cargar tus órdenes");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadOrders();
    }
  }, [user, loadOrders]);

  // Pull-to-refresh handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) {
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current === 0) return;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0 && window.scrollY === 0) {
      setIsPulling(true);
      setPullDistance(Math.min(delta * 0.5, PULL_THRESHOLD + 20));
    }
  };

  const handleTouchEnd = async () => {
    if (pullDistance >= PULL_THRESHOLD) {
      setIsRefreshing(true);
      await loadOrders();
      toast.success("Actualizadas");
      setIsRefreshing(false);
    }
    setIsPulling(false);
    setPullDistance(0);
    touchStartY.current = 0;
  };

  const handleRetryPayment = async (orderId: string) => {
    if (retryingOrderId) return;

    try {
      setRetryingOrderId(orderId);
      const preference = await createMercadoPagoPreference(orderId);
      window.location.href = preference.initPoint;
    } catch (error) {
      console.error("Error al reintentar pago:", error);
      toast.error("No se pudo iniciar el reintento de pago");
      setRetryingOrderId(null);
    }
  };

  const handleReorder = async (order: Order) => {
    if (reorderingOrderId) return;

    try {
      setReorderingOrderId(order.id);

      const uniqueProductIds = [...new Set(order.items.map((item) => item.productId))];
      const products = new Map<string, Product | null>(
        await Promise.all(
          uniqueProductIds.map(
            async (productId) => [productId, await getProductById(productId)] as const,
          ),
        ),
      );

      const { cartItems, skipped } = buildReorderCartItems(order.items, products);

      cartItems.forEach((item) => addItem(item));

      if (cartItems.length === 0) {
        toast.error("Ninguno de los productos de esta orden está disponible ahora");
        return;
      }

      if (skipped.length > 0) {
        toast.success(
          `${cartItems.length} producto(s) agregados al carrito. No disponible: ${skipped.join(", ")}`,
        );
      } else {
        toast.success("Productos agregados al carrito");
      }

      navigate(ROUTES.CART);
    } catch (error) {
      console.error("Error al reordenar:", error);
      toast.error("No se pudo reordenar esta compra");
    } finally {
      setReorderingOrderId(null);
    }
  };

  const formatDate = (timestamp: unknown) => {
    if (!timestamp) return "N/A";
    const timestampObj = timestamp as { toDate?: () => Date } | Date | number;
    let date: Date;
    if (typeof timestampObj === "object" && "toDate" in timestampObj) {
      if (typeof timestampObj.toDate === "function") {
        date = timestampObj.toDate();
      } else {
        date = new Date(timestampObj as unknown as Date | number);
      }
    } else {
      date = new Date(timestampObj as Date | number);
    }
    return date.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!user) {
    return (
      <Layout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center">
          <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-4">Mis Órdenes</h1>
          <p className="text-gray-600 dark:text-gray-300 mb-8">
            Debes iniciar sesión para ver tus órdenes
          </p>
          <Link
            to="/login"
            className="inline-block bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-8 py-3 rounded-lg font-semibold transition-colors"
          >
            Iniciar Sesión
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div
        className="max-w-7xl mx-auto px-4 py-8 sm:py-16"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Indicador de pull-to-refresh */}
        {(isPulling || isRefreshing) && (
          <div
            className="flex justify-center items-center overflow-hidden transition-all duration-200"
            style={{ height: `${pullDistance}px` }}
          >
            <div
              className={`h-8 w-8 rounded-full border-4 border-[#2391C3] border-t-transparent ${
                isRefreshing ? "animate-spin" : ""
              }`}
              style={{
                transform: isRefreshing
                  ? "none"
                  : `rotate(${(pullDistance / PULL_THRESHOLD) * 180}deg)`,
              }}
            />
          </div>
        )}

        <h1
          className="text-3xl sm:text-4xl font-bold mb-4 dark:text-gray-100"
          style={{ color: "#2391C3" }}
        >
          Mis Órdenes
        </h1>

        {isAnonymous && (
          <Link
            to="/login"
            className="block mb-6 p-4 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
          >
            ¿Quieres ver tus pedidos desde otro dispositivo? Vincula tu
            cuenta de Google →
          </Link>
        )}

        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <OrderCardSkeleton key={i} />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md dark:shadow-gray-900 p-12 text-center">
            <Package className="h-24 w-24 mx-auto mb-4 text-gray-400 dark:text-gray-500" />
            <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
              No tienes órdenes todavía
            </h2>
            <p className="text-gray-600 dark:text-gray-300 mb-6">
              Cuando realices una compra, tus órdenes aparecerán aquí
            </p>
            <Link
              to="/productos"
              className="inline-flex items-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-3 rounded-lg font-semibold transition-colors"
            >
              Ver Productos
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const needsPayment = orderNeedsPayment(order);
              const paymentCtaColor =
                order.paymentStatus === "rejected"
                  ? "bg-red-500 hover:bg-red-600"
                  : "bg-amber-500 hover:bg-amber-600";

              return (
                <div
                  key={order.id}
                  className={`rounded-lg shadow-md dark:shadow-gray-900 p-6 transition-shadow hover:shadow-lg ${
                    needsPayment
                      ? "bg-amber-50/70 dark:bg-amber-500/5 border-l-4 border-amber-400 dark:border-amber-500"
                      : "bg-white dark:bg-gray-800"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 pb-4 border-b border-gray-200 dark:border-gray-700">
                    <div>
                      <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">
                        Orden #{order.id.slice(0, 8)}
                      </h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
                        {formatDate(order.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
                      <div className="flex flex-col gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full text-center ${
                            PAYMENT_STATUS_COLORS[order.paymentStatus] ||
                            "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                          }`}
                        >
                          {needsPayment && (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          )}
                          {PAYMENT_STATUS_LABELS[order.paymentStatus] ||
                            order.paymentStatus}
                        </span>
                        <span
                          className={`px-3 py-1 text-xs font-semibold rounded-full text-center ${
                            STATUS_COLORS[order.status] ||
                            "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                          }`}
                        >
                          {STATUS_LABELS[order.status] || order.status}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                          Total
                        </p>
                        <p className="text-xl font-bold text-gray-900 dark:text-gray-100">
                          {formatPrice(order.total)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {needsPayment && (
                    <button
                      onClick={() => handleRetryPayment(order.id)}
                      disabled={retryingOrderId === order.id}
                      className={`btn-shimmer w-full sm:w-auto flex items-center justify-center gap-2 mb-4 px-6 py-3 rounded-lg text-white font-bold text-sm sm:text-base shadow-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${paymentCtaColor}`}
                    >
                      <CreditCard className="h-5 w-5" />
                      {retryingOrderId === order.id
                        ? "Redirigiendo..."
                        : order.paymentStatus === "rejected"
                          ? "Reintentar pago"
                          : "Pagar ahora"}
                    </button>
                  )}

                  {/* Lista de productos */}
                <div className="space-y-2 mb-4">
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                    Productos:
                  </p>
                  {order.items.map((item, index) => (
                    <div
                      key={index}
                      className="flex justify-between items-center text-sm"
                    >
                      <div>
                        <span className="text-gray-800 dark:text-gray-100">
                          {item.productName}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 dark:text-gray-500 ml-2">
                          ({item.fabricName})
                        </span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-300">
                        {item.quantity} × {formatPrice(item.unitPrice)} ={" "}
                        {formatPrice(item.totalPrice)}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => handleReorder(order)}
                  disabled={reorderingOrderId === order.id}
                  className="flex items-center justify-center gap-2 mb-4 px-4 py-2 rounded-lg border border-[#2391C3] text-[#2391C3] dark:border-[#5BB4DB] dark:text-[#5BB4DB] font-semibold text-sm hover:bg-[#2391C3]/10 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="h-4 w-4" />
                  {reorderingOrderId === order.id
                    ? "Agregando al carrito..."
                    : "Reordenar"}
                </button>

                {/* Historial de cambios */}
                {order.statusHistory?.length ||
                order.paymentStatusHistory?.length ? (
                  <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-4">
                    <OrderHistory
                      statusHistory={order.statusHistory}
                      paymentStatusHistory={order.paymentStatusHistory}
                    />
                  </div>
                ) : null}

                {/* Dirección de envío o recolección */}
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">
                    {order.shippingAddress.street.startsWith(
                      "Recolección en sucursal",
                    )
                      ? "Recolección en sucursal:"
                      : "Dirección de Envío:"}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {order.shippingAddress.fullName}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {order.shippingAddress.street}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {order.shippingAddress.city}, {order.shippingAddress.state}{" "}
                    {order.shippingAddress.zipCode}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    Tel: {order.shippingAddress.phone}
                  </p>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
