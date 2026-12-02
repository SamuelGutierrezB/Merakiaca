import { Timestamp } from "firebase/firestore";
import type { Order } from "@/types/order.types";

/**
 * Orden ficticia con pago pendiente, usada solo en desarrollo
 * (?mockPending=1 en /mis-ordenes) para iterar el diseño de la tarjeta
 * de "pago pendiente" sin depender de crear una orden real cada vez.
 */
export const buildMockPendingOrder = (): Order => ({
  id: "mock-pending-0001",
  userId: "mock-user",
  items: [
    {
      productId: "mock-product",
      productName: "Cojín para Rodilla",
      fabricId: "mock-fabric",
      fabricName: "Azul Rey",
      quantity: 1,
      unitPrice: 70,
      totalPrice: 70,
    },
  ],
  subtotal: 70,
  tax: 0,
  shipping: 0,
  total: 70,
  status: "pending",
  paymentStatus: "pending",
  shippingAddress: {
    fullName: "Cliente de Prueba",
    street: "Recolección en sucursal - Matriz Juárez",
    city: "Guadalajara",
    state: "Jalisco",
    zipCode: "00000",
    country: "México",
    phone: "3312345678",
  },
  paymentMethod: "mercadopago",
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
});
