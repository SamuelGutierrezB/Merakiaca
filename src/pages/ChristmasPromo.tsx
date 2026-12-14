import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ShoppingCartIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import posthog from "@/services/posthog";
import { trackAddToCart } from "@/services/metaPixel";
import Layout from "@/components/layout/Layout";
import { Skeleton } from "@/components/common/Skeleton";
import type { Product, FabricOption } from "@/types";
import { getProductById } from "@/services/products.service";
import { useCartStore } from "@/store/cartStore";
import { formatPrice } from "@/utils/formatters";
import {
  PROMO_PRODUCT_ID,
  PROMO_FABRIC_IDS,
  PROMO_BUNDLE_SIZE,
  PROMO_BUNDLE_PRICE,
  PROMO_UNIT_PRICE,
  PROMO_END_DATE,
  isPromoActive,
} from "@/config/christmasPromo";
import promoBanner from "@/assets/promo-navidad-2026.jpeg";

export default function ChristmasPromo() {
  const navigate = useNavigate();
  const addItem = useCartStore((state) => state.addItem);
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    getProductById(PROMO_PRODUCT_ID)
      .then((data) => setProduct(data))
      .catch(() => toast.error("Error al cargar la promoción"))
      .finally(() => setIsLoading(false));
  }, []);

  const designs: FabricOption[] = useMemo(() => {
    if (!product) return [];
    return PROMO_FABRIC_IDS.map((id) =>
      product.fabrics.find((f) => f.id === id),
    ).filter((f): f is FabricOption => Boolean(f));
  }, [product]);

  const totalSelected = Object.values(quantities).reduce(
    (sum, qty) => sum + qty,
    0,
  );
  const remaining = PROMO_BUNDLE_SIZE - totalSelected;
  const isComplete = totalSelected === PROMO_BUNDLE_SIZE;

  const handleChange = (fabricId: string, delta: number, stock: number) => {
    setQuantities((prev) => {
      const current = prev[fabricId] || 0;
      const next = current + delta;
      if (next < 0) return prev;
      if (next > stock) return prev;
      if (delta > 0 && totalSelected >= PROMO_BUNDLE_SIZE) return prev;
      return { ...prev, [fabricId]: next };
    });
  };

  const handleAddToCart = () => {
    if (!product || !isComplete) return;

    const batchId = crypto.randomUUID();

    designs.forEach((design) => {
      const quantity = quantities[design.id] || 0;
      if (quantity === 0) return;

      addItem({
        productId: product.id,
        productName: `${product.name} - Promo Navideña 5x${formatPrice(PROMO_BUNDLE_PRICE)}`,
        productImage: design.imageUrl,
        fabricId: design.id,
        fabricName: design.name,
        quantity,
        priceAtAdd: PROMO_UNIT_PRICE,
        batchId,
      });
    });

    posthog.capture("agregar_al_carrito", {
      productId: product.id,
      productName: product.name,
      quantity: PROMO_BUNDLE_SIZE,
    });
    trackAddToCart({ productId: product.id, value: PROMO_BUNDLE_PRICE });

    toast.success("¡Paquete de 5 antifaces agregado al carrito!");
    setQuantities({});
    navigate("/carrito");
  };

  if (!isPromoActive()) {
    return (
      <Layout>
        <div className="max-w-2xl mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-4">
            Esta promoción ya no está disponible
          </h1>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            La promoción de 5 antifaces por {formatPrice(PROMO_BUNDLE_PRICE)}{" "}
            estuvo vigente hasta el{" "}
            {PROMO_END_DATE.toLocaleDateString("es-MX", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            .
          </p>
          <Link
            to="/productos"
            className="inline-block bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-3 rounded-lg font-semibold transition-colors"
          >
            Ver catálogo
          </Link>
        </div>
      </Layout>
    );
  }

  if (isLoading) {
    return (
      <Layout>
        <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-8 w-2/3" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-40 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </Layout>
    );
  }

  if (!product || designs.length === 0) {
    return (
      <Layout>
        <div className="text-center py-20 text-gray-500 dark:text-gray-400">
          Promoción no disponible en este momento.
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10">
        <div className="max-w-sm mx-auto mb-8">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border-4 border-[#F5E63C] overflow-hidden">
            <img
              src={promoBanner}
              alt="Promoción navideña: 5 antifaces por $450"
              className="w-full h-auto"
            />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-md p-4 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">
            Arma tu paquete de 5 antifaces
          </h1>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Elige 5 piezas combinando los diseños que quieras. Precio fijo:{" "}
            <span className="font-bold text-gray-900 dark:text-gray-100">
              {formatPrice(PROMO_BUNDLE_PRICE)}
            </span>
            .
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
            {designs.map((design) => {
              const qty = quantities[design.id] || 0;
              const atStockLimit = qty >= design.stock;
              const atBundleLimit = totalSelected >= PROMO_BUNDLE_SIZE;
              const isOutOfStock = design.stock === 0;

              return (
                <div
                  key={design.id}
                  className={`border-2 rounded-xl p-3 flex flex-col items-center gap-2 transition-colors ${
                    qty > 0
                      ? "border-[#2391C3] bg-[#2391C3]/5"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="w-full aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800">
                    <img
                      src={design.imageUrl}
                      alt={design.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 text-center">
                    {design.name}
                  </p>
                  {isOutOfStock ? (
                    <p className="text-xs text-red-600 font-semibold">
                      Agotado
                    </p>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleChange(design.id, -1, design.stock)}
                        disabled={qty === 0}
                        className="w-8 h-8 rounded-full border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-[#2391C3]"
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-semibold text-gray-800 dark:text-gray-100">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleChange(design.id, 1, design.stock)}
                        disabled={atStockLimit || atBundleLimit}
                        className="w-8 h-8 rounded-full border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-[#2391C3]"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <p className="text-lg font-semibold text-gray-800 dark:text-gray-100">
              {isComplete
                ? `¡Listo! ${PROMO_BUNDLE_SIZE} de ${PROMO_BUNDLE_SIZE} seleccionados`
                : `Seleccionados: ${totalSelected} / ${PROMO_BUNDLE_SIZE} (faltan ${remaining})`}
            </p>
            <div className="text-right">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Precio del paquete
              </p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                {isComplete ? formatPrice(PROMO_BUNDLE_PRICE) : "—"}
              </p>
            </div>
          </div>

          <button
            onClick={handleAddToCart}
            disabled={!isComplete}
            className="w-full mt-6 flex items-center justify-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-4 rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingCartIcon className="h-6 w-6" />
            Agregar paquete al carrito
          </button>

          <p className="text-xs text-gray-500 dark:text-gray-400 mt-4 text-center">
            El costo de envío (si aplica) se calcula por separado al finalizar
            tu pedido. Promoción válida hasta el{" "}
            {PROMO_END_DATE.toLocaleDateString("es-MX", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            .
          </p>
        </div>
      </div>
    </Layout>
  );
}
