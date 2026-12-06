import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  PlusIcon,
  PencilIcon,
  TrashIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import type { Product } from "@/types";
import {
  getAllProducts,
  deleteProduct,
  setAllProductsStockToZero,
} from "@/services/products.service";
import { formatPrice } from "@/utils/formatters";
import { hasLowStockFabric } from "@/utils/stockAlerts";
import AdminJoyride from "@/components/admin/AdminJoyride";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useAuthStore } from "@/store/authStore";
import { PRIMARY_ADMIN_EMAIL } from "@/utils/constants";

export default function AdminProducts() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const currentUserEmail = user?.email?.trim().toLowerCase() || "";
  const isPrimaryAdmin =
    Boolean(currentUserEmail) && currentUserEmail === PRIMARY_ADMIN_EMAIL;
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [settingStockToZero, setSettingStockToZero] = useState(false);
  // const [showForm, setShowForm] = useState(false);
  // const [editingProduct, setEditingProduct] = useState<Product | undefined>();
  const [deleteDialog, setDeleteDialog] = useState<{
    isOpen: boolean;
    product: Product | null;
  }>({ isOpen: false, product: null });
  const [resetStockDialogOpen, setResetStockDialogOpen] = useState(false);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      setIsLoading(true);
      const data = await getAllProducts();
      setProducts(data);
    } catch (error) {
      console.error("Error al cargar productos:", error);
      toast.error("Error al cargar los productos");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreate = () => {
    navigate("/admin/productos/editar/nuevo");
  };

  const handleEdit = (product: Product) => {
    navigate(`/admin/productos/editar/${product.id}`);
  };

  const handleDelete = (product: Product) => {
    setDeleteDialog({ isOpen: true, product });
  };

  const confirmDelete = async () => {
    if (!deleteDialog.product) return;

    try {
      await deleteProduct(deleteDialog.product.id);
      toast.success("Producto eliminado");
      loadProducts();
    } catch (error) {
      console.error("Error al eliminar producto:", error);
      toast.error("Error al eliminar el producto");
    }
  };

  const handleResetAllStock = async () => {
    if (!isPrimaryAdmin) {
      toast.error("Solo admin 1 puede poner el stock en cero");
      setResetStockDialogOpen(false);
      return;
    }

    try {
      setSettingStockToZero(true);
      const updatedCount = await setAllProductsStockToZero();
      await loadProducts();

      toast.success(
        updatedCount > 0
          ? `Stock en cero aplicado a ${updatedCount} productos`
          : "Todos los productos ya estaban en cero",
      );
    } catch (error) {
      console.error("Error al poner stock en cero:", error);
      toast.error("Error al actualizar el stock");
    } finally {
      setSettingStockToZero(false);
      setResetStockDialogOpen(false);
    }
  };

  // const handleFormSuccess = () => {
  //   setShowForm(false);
  //   setEditingProduct(undefined);
  //   loadProducts();
  // };
  //
  // const handleFormCancel = () => {
  //   setShowForm(false);
  //   setEditingProduct(undefined);
  // };
  //
  // if (showForm) {
  //   return (
  //     <>
  //       <AdminJoyride page="product-form" />
  //       <div className="max-w-3xl mx-auto py-8 px-4">
  //         <div className="flex items-center gap-4 mb-4">
  //           <button
  //             onClick={handleFormCancel}
  //             className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:text-gray-100 transition-colors"
  //             data-tour="form-back"
  //           >
  //             <ArrowLeftIcon className="h-5 w-5" />
  //             <span className="hidden sm:inline">Volver a Productos</span>
  //           </button>
  //         </div>
  //         <h1
  //           className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-8"
  //           data-tour="form-title"
  //         >
  //           {editingProduct ? "Editar Producto" : "Crear Nuevo Producto"}
  //         </h1>
  //         <div className="bg-white dark:bg-gray-900 rounded-lg shadow-md p-6">
  //           <ProductForm
  //             product={editingProduct}
  //             onSuccess={handleFormSuccess}
  //             onCancel={handleFormCancel}
  //           />
  //         </div>
  //       </div>
  //     </>
  //   );
  // }

  return (
    <>
      <AdminJoyride page="products" />
      <div className="py-8 px-4">
        <div className="max-w-7xl mx-auto">
          {/* Botón atrás */}
          <div className="flex items-center gap-4 mb-6">
            <button
              onClick={() => navigate("/admin")}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:text-gray-100 transition-colors"
              data-tour="products-back"
            >
              <ArrowLeftIcon className="h-5 w-5" />
              <span className="hidden sm:inline">
                Volver al Panel de Administración
              </span>
            </button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-center mb-8">
            <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">
              Gestión de Productos
            </h1>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              {isPrimaryAdmin && (
                <button
                  type="button"
                  onClick={() => setResetStockDialogOpen(true)}
                  disabled={
                    isLoading || settingStockToZero || products.length === 0
                  }
                  className="flex items-center justify-center gap-2 bg-red-600 dark:bg-red-700 hover:bg-red-700 dark:hover:bg-red-800 text-white px-6 py-3 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <TrashIcon className="h-5 w-5" />
                  Poner Todo el Stock en Cero
                </button>
              )}
              <button
                onClick={handleCreate}
                className="flex items-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-3 rounded-lg font-semibold transition-colors"
                data-tour="products-create"
              >
                <PlusIcon className="h-5 w-5" />
                Crear Producto
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#2391C3] border-t-transparent"></div>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white dark:bg-gray-900 rounded-lg shadow-md p-12 text-center">
              <p className="text-gray-500 dark:text-gray-400 dark:text-gray-500 text-lg mb-4">
                No hay productos aún
              </p>
              <button
                onClick={handleCreate}
                className="inline-flex items-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-6 py-3 rounded-lg font-semibold transition-colors"
              >
                <PlusIcon className="h-5 w-5" />
                Crear tu primer producto
              </button>
            </div>
          ) : (
            <>
              {/* Vista de tabla para desktop */}
              <div
                className="hidden md:block bg-white dark:bg-gray-900 rounded-lg shadow-md overflow-hidden"
                data-tour="products-table"
              >
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50 dark:bg-gray-800">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Imagen
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Producto
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Categoría
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Precio
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Stock
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Estado
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200">
                    {products.map((product) => (
                      <tr
                        key={product.id}
                        className="hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden flex-shrink-0">
                            {product.mainImage ? (
                              <img
                                src={product.mainImage}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-gray-500 text-xs">
                                Sin imagen
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                              {product.name}
                            </div>
                            <div className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500 truncate max-w-xs whitespace-pre-line">
                              {product.description !== "sin descripcion"
                                ? product.description
                                : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            {(product.categories &&
                            product.categories.length > 0
                              ? product.categories
                              : [product.category]
                            ).map((cat, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-[#E8DFCA] dark:bg-[#5C4A2D] text-gray-800 dark:text-[#F7E7C6]"
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                          {formatPrice(product.basePrice)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                (product.fabrics?.reduce(
                                  (sum, f) => sum + (f.stock || 0),
                                  0,
                                ) || 0) > 10
                                  ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200"
                                  : (product.fabrics?.reduce(
                                        (sum, f) => sum + (f.stock || 0),
                                        0,
                                      ) || 0) > 0
                                    ? "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-200"
                                    : "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200"
                              }`}
                            >
                              {product.fabrics?.reduce(
                                (sum, f) => sum + (f.stock || 0),
                                0,
                              ) || 0}
                            </span>
                            {hasLowStockFabric(product.fabrics) && (
                              <span title="Al menos una tela con stock bajo (≤3 unidades)">
                                <AlertTriangle className="h-4 w-4 text-amber-500 flex-shrink-0 animate-warn-pulse" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                              product.isActive
                                ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200"
                                : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                            }`}
                          >
                            {product.isActive ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div
                            className="flex justify-end gap-2"
                            data-tour="products-actions"
                          >
                            <button
                              onClick={() => handleEdit(product)}
                              className="text-[#2391C3] hover:text-[#1A6B8E] transition-colors"
                              title="Editar"
                            >
                              <PencilIcon className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => handleDelete(product)}
                              className="text-[#E85D5D] hover:text-[#D7322D] transition-colors"
                              title="Eliminar"
                            >
                              <TrashIcon className="h-5 w-5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Vista de tarjetas para móvil */}
              <div className="md:hidden space-y-4">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="bg-white dark:bg-gray-900 rounded-lg shadow-md p-4"
                  >
                    <div className="flex gap-4 mb-3">
                      <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden flex-shrink-0">
                        {product.mainImage ? (
                          <img
                            src={product.mainImage}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-gray-500 text-xs">
                            Sin imagen
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 truncate">
                          {product.name}
                        </h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500 line-clamp-2 whitespace-pre-line">
                          {product.description !== "sin descripcion"
                            ? product.description
                            : null}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 mb-3">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                          Precio:
                        </span>
                        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {formatPrice(product.basePrice)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                          Stock:
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                              (product.fabrics?.reduce(
                                (sum, f) => sum + (f.stock || 0),
                                0,
                              ) || 0) > 10
                                ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200"
                                : (product.fabrics?.reduce(
                                      (sum, f) => sum + (f.stock || 0),
                                      0,
                                    ) || 0) > 0
                                  ? "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-200"
                                  : "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200"
                            }`}
                          >
                            {product.fabrics?.reduce(
                              (sum, f) => sum + (f.stock || 0),
                              0,
                            ) || 0}
                          </span>
                          {hasLowStockFabric(product.fabrics) && (
                            <span title="Al menos una tela con stock bajo (≤3 unidades)">
                              <AlertTriangle className="h-4 w-4 text-amber-500 flex-shrink-0 animate-warn-pulse" />
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                          Estado:
                        </span>
                        <span
                          className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            product.isActive
                              ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200"
                              : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                          }`}
                        >
                          {product.isActive ? "Activo" : "Inactivo"}
                        </span>
                      </div>
                      <div className="flex justify-between items-start">
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                          Categorías:
                        </span>
                        <div className="flex flex-wrap gap-1 justify-end max-w-[60%]">
                          {(product.categories && product.categories.length > 0
                            ? product.categories
                            : [product.category]
                          ).map((cat, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-[#E8DFCA] dark:bg-[#5C4A2D] text-gray-800 dark:text-[#F7E7C6]"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-3 border-t border-gray-200 dark:border-gray-700">
                      <button
                        onClick={() => handleEdit(product)}
                        className="flex-1 flex items-center justify-center gap-2 bg-[#2391C3] hover:bg-[#1A6B8E] text-white px-4 py-2 rounded-lg font-semibold transition-colors"
                      >
                        <PencilIcon className="h-4 w-4" />
                        Editar
                      </button>
                      <button
                        onClick={() => handleDelete(product)}
                        className="flex-1 flex items-center justify-center gap-2 bg-red-600 dark:bg-red-700 hover:bg-red-700 dark:hover:bg-red-800 text-white px-4 py-2 rounded-lg font-semibold transition-colors"
                      >
                        <TrashIcon className="h-4 w-4" />
                        Eliminar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={deleteDialog.isOpen}
        onClose={() => setDeleteDialog({ isOpen: false, product: null })}
        onConfirm={confirmDelete}
        title="Eliminar Producto"
        message={`¿Estás seguro de eliminar "${deleteDialog.product?.name}"? Esta acción no se puede deshacer.`}
        confirmText="Eliminar"
        cancelText="Cancelar"
      />

      <ConfirmDialog
        isOpen={resetStockDialogOpen}
        onClose={() => setResetStockDialogOpen(false)}
        onConfirm={handleResetAllStock}
        title="Poner Todo el Stock en Cero"
        message="Esta acción pondrá en 0 el stock de todas las telas en todos los productos. Esta operación afecta toda la tienda."
        confirmText={settingStockToZero ? "Actualizando..." : "Confirmar"}
        cancelText="Cancelar"
      />
    </>
  );
}
