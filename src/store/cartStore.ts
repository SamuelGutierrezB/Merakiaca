import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CartItem } from "@/types";
import { getShippingCost, type DeliveryType } from "@/config/shipping";

interface CartStore {
  items: CartItem[];
  loading: boolean;
  deliveryType: DeliveryType;

  addItem: (item: Omit<CartItem, "quantity"> & { quantity?: number }) => void;
  removeItem: (productId: string, fabricId: string, priceAtAdd: number) => void;
  updateQuantity: (
    productId: string,
    fabricId: string,
    priceAtAdd: number,
    quantity: number,
  ) => void;
  clearCart: () => void;
  setDeliveryType: (deliveryType: DeliveryType) => void;
  getShippingCost: () => number;
  getTotal: () => number;
  getItemCount: () => number;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      loading: false,
      deliveryType: "pickup",

      addItem: (item) => {
        const quantity = item.quantity || 1;
        const newItem: CartItem = { ...item, quantity };

        set((state) => {
          // Verificar si el producto con la misma tela ya existe
          const existingItemIndex = state.items.findIndex(
            (i) =>
              i.productId === newItem.productId &&
              i.fabricId === newItem.fabricId &&
              i.priceAtAdd === newItem.priceAtAdd &&
              i.batchId === newItem.batchId,
          );

          if (existingItemIndex !== -1) {
            // Actualizar cantidad si ya existe
            const updatedItems = [...state.items];
            updatedItems[existingItemIndex].quantity += quantity;
            return { items: updatedItems };
          } else {
            // Agregar nuevo item
            return { items: [...state.items, newItem] };
          }
        });
      },

      removeItem: (productId, fabricId, priceAtAdd) => {
        set((state) => ({
          items: state.items.filter(
            (item) =>
              !(
                item.productId === productId &&
                item.fabricId === fabricId &&
                item.priceAtAdd === priceAtAdd
              ),
          ),
        }));
      },

      updateQuantity: (productId, fabricId, priceAtAdd, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId, fabricId, priceAtAdd);
          return;
        }

        set((state) => ({
          items: state.items.map((item) =>
            item.productId === productId &&
            item.fabricId === fabricId &&
            item.priceAtAdd === priceAtAdd
              ? { ...item, quantity }
              : item,
          ),
        }));
      },

      clearCart: () => {
        set({ items: [] });
      },

      setDeliveryType: (deliveryType) => {
        set({ deliveryType });
      },

      getShippingCost: () => {
        const { deliveryType } = get();
        return getShippingCost(deliveryType);
      },

      getTotal: () => {
        const { items } = get();
        return items.reduce(
          (total, item) => total + item.priceAtAdd * item.quantity,
          0,
        );
      },

      getItemCount: () => {
        const { items } = get();
        return items.reduce((count, item) => count + item.quantity, 0);
      },
    }),
    {
      name: "merakiaca-cart",
    },
  ),
);
