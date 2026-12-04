import { formatPrice } from "@/utils/formatters";
import { SHIPPING_COSTS, type DeliveryType } from "@/config/shipping";

interface DeliveryTypeSelectorProps {
  value: DeliveryType;
  onChange: (deliveryType: DeliveryType) => void;
}

const OPTIONS: {
  type: DeliveryType;
  icon: string;
  title: string;
  description: string;
}[] = [
  {
    type: "pickup",
    icon: "📦",
    title: "Recolección en Sucursal",
    description: "Entregas locales (Guadalajara) - Sin costo",
  },
  {
    type: "shippingLocal",
    icon: "🚚",
    title: "Envío Local a Domicilio",
    description: `Zona metropolitana - ${formatPrice(SHIPPING_COSTS.shippingLocal)}`,
  },
  {
    type: "shippingForeign",
    icon: "📮",
    title: "Envío Foráneo a Domicilio",
    description: `Paquetería nacional - ${formatPrice(SHIPPING_COSTS.shippingForeign)}`,
  },
];

export default function DeliveryTypeSelector({
  value,
  onChange,
}: DeliveryTypeSelectorProps) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {OPTIONS.map((option) => (
        <button
          key={option.type}
          type="button"
          onClick={() => onChange(option.type)}
          className={`p-4 rounded-lg border-2 transition-all text-left ${
            value === option.type
              ? "border-[#2391C3] bg-[#2391C3]/5"
              : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
          }`}
        >
          <div className="text-4xl mb-2">{option.icon}</div>
          <h3 className="font-bold text-gray-800 dark:text-gray-100">
            {option.title}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            {option.description}
          </p>
        </button>
      ))}
    </div>
  );
}
