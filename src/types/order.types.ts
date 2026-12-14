import { Timestamp } from "firebase/firestore";

export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";
export type PaymentStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface StatusHistory {
  status: OrderStatus;
  changedAt: Timestamp;
  changedBy?: string; // userId del admin que hizo el cambio, undefined si fue automático
  note?: string; // nota opcional del cambio
}

export interface PaymentStatusHistory {
  paymentStatus: PaymentStatus;
  changedAt: Timestamp;
  changedBy?: string;
  note?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  fabricId: string;
  fabricName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Address {
  fullName: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone: string;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  statusHistory?: StatusHistory[]; // Historial de cambios de estado
  paymentApprovedAt?: Timestamp;
  paymentStatusHistory?: PaymentStatusHistory[]; // Historial de cambios de pago
  shippingAddress: Address;
  paymentMethod: "mercadopago";
  mercadoPagoPaymentId?: string;
  /** payment_type_id de Mercado Pago (ej. "credit_card", "ticket", "bank_transfer") */
  paymentTypeId?: string;
  /** payment_method_id de Mercado Pago (ej. "visa", "oxxo", "spei") */
  paymentMethodId?: string;
  mercadoPagoPreferenceId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CreateOrderData {
  items: OrderItem[];
  shippingAddress: Address;
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
}
