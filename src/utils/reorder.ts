import type { CartItem } from "@/types/cart.types";
import type { Product } from "@/types/product.types";
import type { OrderItem } from "@/types/order.types";

export interface ReorderResult {
  cartItems: Array<Omit<CartItem, "quantity"> & { quantity: number }>;
  skipped: string[];
}

/**
 * Reconstruye ítems de carrito a partir de una orden anterior usando el catálogo
 * actual (no los datos históricos de la orden): precio, imagen, stock y existencia
 * de la tela pueden haber cambiado desde que se hizo la compra original.
 */
export function buildReorderCartItems(
  orderItems: OrderItem[],
  products: Map<string, Product | null>,
): ReorderResult {
  const cartItems: ReorderResult["cartItems"] = [];
  const skipped: string[] = [];

  for (const item of orderItems) {
    const product = products.get(item.productId);
    if (!product || !product.isActive) {
      skipped.push(item.productName);
      continue;
    }

    const fabric = product.fabrics.find((f) => f.id === item.fabricId);
    if (!fabric || fabric.stock <= 0) {
      skipped.push(`${item.productName} (${item.fabricName})`);
      continue;
    }

    const quantity = Math.min(item.quantity, fabric.stock);

    cartItems.push({
      productId: product.id,
      productName: product.name,
      productImage: fabric.imageUrl || product.mainImage,
      fabricId: fabric.id,
      fabricName: fabric.name,
      priceAtAdd: product.basePrice + fabric.priceModifier,
      quantity,
    });
  }

  return { cartItems, skipped };
}
