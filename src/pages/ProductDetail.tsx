import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ShoppingCartIcon,
  MinusIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { Heart, ShieldCheck, Leaf } from "lucide-react";
import toast from "react-hot-toast";
import Layout from "@/components/layout/Layout";
import { Skeleton } from "@/components/common/Skeleton";
import Breadcrumbs from "@/components/common/Breadcrumbs";
import type { Product, FabricOption } from "@/types";
import { getProductById } from "@/services/products.service";
import FabricSelector from "@/components/products/FabricSelector";
import ProductReviews from "@/components/products/ProductReviews";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";
import { useWishlistStore } from "@/store/wishlistStore";
import posthog from "@/services/posthog";
import { trackViewContent, trackAddToCart } from "@/services/metaPixel";
import { formatPrice } from "@/utils/formatters";
import {
  PROMO_PRODUCT_ID,
  PROMO_BUNDLE_PRICE,
  isPromoActive,
} from "@/config/christmasPromo";
import { ROUTES } from "@/utils/constants";

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuthStore();
  const { isInWishlist, toggleWishlist } = useWishlistStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFabric, setSelectedFabric] = useState<
    FabricOption | undefined
  >();
  const [quantity, setQuantity] = useState<number | "">(1);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const addToCart = useCartStore((state) => state.addItem);

  // Combinar mainImage con images para tener todas las imágenes
  const allImages = product
    ? [product.mainImage, ...(product.images || [])].filter(Boolean)
    : [];

  useEffect(() => {
    if (!id) {
      navigate("/products");
      return;
    }

    loadProduct();
  }, [id]);

  const loadProduct = async () => {
    if (!id) return;

    try {
      setIsLoading(true);
      const data = await getProductById(id);

      if (!data) {
        toast.error("Producto no encontrado");
        navigate("/products");
        return;
      }

      setProduct(data);

      // Seleccionar la primera tela disponible por defecto
      if (data.fabrics.length > 0) {
        const firstAvailable = data.fabrics.find((f) => f.stock > 0);
        setSelectedFabric(firstAvailable || data.fabrics[0]);
      }

      trackViewContent({ productId: data.id, value: data.basePrice });
    } catch (error) {
      console.error("Error al cargar producto:", error);
      toast.error("Error al cargar el producto");
    } finally {
      setIsLoading(false);
    }
  };

  const stock = selectedFabric?.stock || 1;

  const decrementQuantity = () => {
    setQuantity((prev) => {
      const current = prev === "" ? 0 : prev;
      return Math.max(1, current - 1);
    });
  };

  const incrementQuantity = () => {
    setQuantity((prev) => {
      const current = prev === "" ? 0 : prev;
      return Math.min(stock, current + 1);
    });
  };

  const handleAddToCart = () => {
    if (!product || !selectedFabric) {
      toast.error("Selecciona una opción de tela");
      return;
    }

    if (selectedFabric.stock === 0) {
      toast.error("Esta tela está agotada");
      return;
    }

    if (quantity === "" || quantity < 1) {
      toast.error("Ingresa una cantidad válida");
      return;
    }

    if (quantity > selectedFabric.stock) {
      toast.error(`Solo hay ${selectedFabric.stock} unidades disponibles`);
      return;
    }

    addToCart({
      productId: product.id,
      productName: product.name,
      productImage: product.mainImage || "",
      fabricId: selectedFabric.id,
      fabricName: selectedFabric.name,
      quantity,
      priceAtAdd: product.basePrice + selectedFabric.priceModifier,
    });

    posthog.capture("agregar_al_carrito", {
      productId: product.id,
      productName: product.name,
      fabricId: selectedFabric.id,
      quantity,
    });

    trackAddToCart({
      productId: product.id,
      value: (product.basePrice + selectedFabric.priceModifier) * quantity,
    });

    toast(
      (t) => (
        <Link
          to={ROUTES.CART}
          onClick={() => toast.dismiss(t.id)}
          className="flex items-center gap-3"
        >
          {product.mainImage && (
            <img
              src={product.mainImage}
              alt={product.name}
              className="w-10 h-10 rounded object-cover flex-shrink-0"
            />
          )}
          <span className="text-sm">
            <strong>{product.name}</strong> se agregó al carrito.{" "}
            <span className="text-[#2391C3] font-semibold underline">
              Ver carrito
            </span>
          </span>
        </Link>
      ),
      { icon: "✅" },
    );
  };

  const handleToggleFavorite = () => {
    if (!product || !user) {
      toast.error("Debes iniciar sesión para agregar favoritos");
      return;
    }
    toggleWishlist(user.uid, product.id);
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="max-w-6xl mx-auto px-4 py-8">
          <Skeleton className="h-4 w-48 mb-6" />
          <div className="grid md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <Skeleton className="h-96 w-full rounded-2xl" />
              <div className="flex gap-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-20 w-20 rounded-lg" />
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-5/6" />
              <Skeleton className="h-10 w-32" />
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  if (!product) {
    return (
      <Layout>
        <div className="text-center py-20">
          <p className="text-gray-500 dark:text-gray-400 dark:text-gray-500">
            Producto no encontrado
          </p>
        </div>
      </Layout>
    );
  }

  const isBaseColor = (imageUrl: string) => imageUrl.startsWith("#");
  const hasImage =
    selectedFabric?.imageUrl && selectedFabric.imageUrl.startsWith("http");

  return (
    <Layout>
      <div className="max-w-7xl mx-auto py-4 sm:py-8 px-4">
        <Breadcrumbs
          items={[
            { label: "Inicio", href: "/" },
            { label: "Productos", href: "/productos" },
            { label: product.name },
          ]}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {/* Galería de imágenes del producto */}
          <div className="space-y-4">
            {/* Imagen principal */}
            <div className="bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden aspect-[4/3] sm:aspect-square">
              {allImages.length > 0 ? (
                <img
                  src={allImages[selectedImageIndex]}
                  alt={product.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400 dark:text-gray-500 dark:text-gray-400 dark:text-gray-500">
                  Sin imagen
                </div>
              )}
            </div>

            {/* Miniaturas */}
            {allImages.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {allImages.map((image, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setSelectedImageIndex(index)}
                    className={`bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden aspect-square border-2 transition-all ${
                      selectedImageIndex === index
                        ? "border-[#2391C3] ring-2 ring-[#2391C3]"
                        : "border-transparent hover:border-gray-300 dark:hover:border-gray-600 dark:border-gray-600 dark:hover:border-gray-600"
                    }`}
                  >
                    <img
                      src={image}
                      alt={`${product.name} - Vista ${index + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Información y Opciones */}
          <div className="space-y-4 sm:space-y-6">
            <div>
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-gray-100">
                    {product.name}
                  </h1>
                  {isAdmin && isAdmin() && (
                    <Link
                      to={`/admin/productos/editar/${product.id}`}
                      className="ml-2 px-2 py-1 rounded bg-[#2391C3] text-white text-xs font-semibold hover:bg-[#1A6B8E] transition-colors"
                      title="Editar producto"
                    >
                      Editar
                    </Link>
                  )}
                </div>
                {user && (
                  <button
                    onClick={handleToggleFavorite}
                    className="flex-shrink-0 w-12 h-12 rounded-full bg-white dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-700 shadow-md flex items-center justify-center hover:scale-110 transition-transform"
                    aria-label={
                      isInWishlist(product.id)
                        ? "Quitar de favoritos"
                        : "Agregar a favoritos"
                    }
                  >
                    <Heart
                      className={`h-6 w-6 transition-colors ${
                        isInWishlist(product.id)
                          ? "fill-red-500 text-red-500"
                          : "text-gray-600 dark:text-gray-300 hover:text-red-500"
                      }`}
                    />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(product.categories && product.categories.length > 0
                  ? product.categories
                  : [product.category]
                ).map((cat, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 bg-[#E8DFCA] dark:bg-gray-800 text-gray-800 dark:text-gray-100 rounded-full text-sm font-semibold"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </div>

            <div className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
              {formatPrice(product.basePrice)}
            </div>

            {product.id === PROMO_PRODUCT_ID && isPromoActive() && (
              <Link
                to={ROUTES.PROMO_CHRISTMAS}
                className="flex items-center gap-3 rounded-xl border-2 border-[#F5E63C] bg-[#8A4A86]/5 dark:bg-[#8A4A86]/10 px-4 py-3 transition-colors hover:bg-[#8A4A86]/10"
              >
                <span className="text-2xl">🎁</span>
                <span className="text-sm sm:text-base text-gray-800 dark:text-gray-100">
                  <span className="font-bold text-[#8A4A86]">
                    Promoción navideña:
                  </span>{" "}
                  elige 5 y combina diseños por{" "}
                  <span className="font-bold">
                    {formatPrice(PROMO_BUNDLE_PRICE)}
                  </span>
                  .{" "}
                  <span className="font-semibold text-[#2391C3] underline">
                    Armar mi paquete →
                  </span>
                </span>
              </Link>
            )}

            <div className="prose max-w-none">
              {product.description !== "sin descripcion" && (
                <p className="text-gray-600 dark:text-gray-300 text-sm sm:text-base whitespace-pre-wrap">
                  {product.description}
                </p>
              )}
            </div>

            {/* Selector de tela con vista previa */}
            {product.fabrics.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-row gap-4">
                  {/* Vista previa de tela - más pequeña */}
                  <div className="w-32 sm:w-48 flex-shrink-0">
                    <h3 className="text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">
                      Vista previa
                    </h3>
                    <div className="bg-white dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden aspect-square relative">
                      <div
                        className="w-full h-full transition-all duration-300"
                        style={{
                          backgroundColor:
                            selectedFabric &&
                            isBaseColor(selectedFabric.imageUrl)
                              ? selectedFabric.imageUrl
                              : hasImage
                                ? "transparent"
                                : "#F3F4F6",
                          backgroundImage: hasImage
                            ? `url(${selectedFabric.imageUrl})`
                            : "none",
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }}
                      >
                        {!selectedFabric && (
                          <div className="flex items-center justify-center h-full text-gray-400 dark:text-gray-500 dark:text-gray-400 dark:text-gray-500 text-xs text-center px-2">
                            Selecciona una tela
                          </div>
                        )}
                        {selectedFabric &&
                          !isBaseColor(selectedFabric.imageUrl) &&
                          !hasImage && (
                            <div className="flex items-center justify-center h-full">
                              <span className="text-5xl text-gray-400 dark:text-gray-500 dark:text-gray-400 dark:text-gray-500 font-bold">
                                {selectedFabric.name.charAt(0)}
                              </span>
                            </div>
                          )}
                      </div>
                      {selectedFabric && (
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                          <p className="text-white font-semibold text-xs truncate">
                            {selectedFabric.name}
                          </p>
                          <p className="text-white/90 text-xs">
                            {formatPrice(
                              product.basePrice + selectedFabric.priceModifier,
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Selector de telas */}
                  <div className="flex-1">
                    <FabricSelector
                      fabrics={product.fabrics}
                      selectedFabricId={selectedFabric?.id}
                      onSelect={setSelectedFabric}
                      basePrice={product.basePrice}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Cantidad */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">
                Cantidad
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={decrementQuantity}
                  disabled={quantity !== "" && quantity <= 1}
                  className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  aria-label="Disminuir cantidad"
                >
                  <MinusIcon className="h-4 w-4 text-gray-600 dark:text-gray-300" />
                </button>
                <input
                  type="number"
                  min="1"
                  max={stock}
                  value={quantity}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setQuantity("");
                      return;
                    }
                    const parsed = parseInt(raw, 10);
                    if (!Number.isNaN(parsed)) {
                      setQuantity(parsed);
                    }
                  }}
                  onBlur={() => {
                    if (quantity === "" || quantity < 1) {
                      setQuantity(1);
                    }
                  }}
                  className="w-16 px-2 py-2 text-center border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-[#2391C3] focus:border-transparent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [appearance:textfield]"
                />
                <button
                  type="button"
                  onClick={incrementQuantity}
                  disabled={quantity !== "" && quantity >= stock}
                  className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  aria-label="Aumentar cantidad"
                >
                  <PlusIcon className="h-4 w-4 text-gray-600 dark:text-gray-300" />
                </button>
              </div>
            </div>

            {/* Botón agregar al carrito */}
            <button
              onClick={handleAddToCart}
              disabled={!selectedFabric || selectedFabric.stock === 0}
              className="w-full flex items-center justify-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-4 rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ShoppingCartIcon className="h-6 w-6" />
              {selectedFabric && selectedFabric.stock === 0
                ? "Agotado"
                : "Agregar al Carrito"}
            </button>

            {/* Destacado de confianza — versión móvil (pedido explícito: puntos 1-4
                solo aplican a celular, desktop se queda igual) */}
            <div className="sm:hidden pt-4 border-t border-gray-200 dark:border-gray-700 grid grid-cols-1 gap-3">
              <div className="flex items-center gap-2 rounded-lg bg-[#2391C3]/5 dark:bg-[#2391C3]/10 px-3 py-2.5">
                <ShieldCheck className="h-5 w-5 text-[#2391C3] flex-shrink-0" />
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                  Garantía de satisfacción
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-green-600/5 dark:bg-green-400/10 px-3 py-2.5">
                <Leaf className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0" />
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                  Semillas y hierbas 100% naturales
                </span>
              </div>
            </div>

            {/* Versión desktop — igual a como estaba antes de este ticket */}
            <div className="hidden sm:block pt-4 border-t border-gray-200 dark:border-gray-700 space-y-2 text-sm text-gray-600 dark:text-gray-300">
              <p>✓ Garantía de satisfacción</p>
              <p>✓ Semillas y hierbas 100% naturales</p>
            </div>
          </div>
        </div>

        {/* Sección de reseñas */}
        <div className="mt-12">
          <ProductReviews productId={product.id} />
        </div>
      </div>
    </Layout>
  );
}
