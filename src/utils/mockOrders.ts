import { Timestamp } from "firebase/firestore";
import type { Order, OrderStatus, PaymentStatus } from "@/types/order.types";

interface MockOrderOverrides {
  id: string;
  productName: string;
  fabricName: string;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}

const buildMockOrder = ({
  id,
  productName,
  fabricName,
  total,
  status,
  paymentStatus,
}: MockOrderOverrides): Order => ({
  id,
  userId: "mock-user",
  items: [
    {
      productId: "mock-product",
      productName,
      fabricId: "mock-fabric",
      fabricName,
      quantity: 1,
      unitPrice: total,
      totalPrice: total,
    },
  ],
  subtotal: total,
  tax: 0,
  shipping: 0,
  total,
  status,
  paymentStatus,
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

/**
 * Orden ficticia con pago pendiente, usada solo en desarrollo
 * (?mockPending=1 en /mis-ordenes) para iterar el diseño de la tarjeta
 * de "pago pendiente" sin depender de crear una orden real cada vez.
 */
export const buildMockPendingOrder = (): Order =>
  buildMockOrder({
    id: "mock-pending-0001",
    productName: "Cojín para Rodilla",
    fabricName: "Azul Rey",
    total: 70,
    status: "pending",
    paymentStatus: "pending",
  });

/**
 * Juego de órdenes mock (pendiente + pagadas/entregadas) para comparar el
 * contraste visual entre la tarjeta que necesita acción y las que no.
 */
export const buildMockOrderSet = (): Order[] => [
  buildMockPendingOrder(),
  buildMockOrder({
    id: "mock-approved-0001",
    productName: "Cojín para Ojos",
    fabricName: "Negro",
    total: 110,
    status: "processing",
    paymentStatus: "approved",
  }),
  buildMockOrder({
    id: "mock-approved-0002",
    productName: "Bolsa de Manta para caballero",
    fabricName: "Negro",
    total: 100,
    status: "delivered",
    paymentStatus: "approved",
  }),
];
