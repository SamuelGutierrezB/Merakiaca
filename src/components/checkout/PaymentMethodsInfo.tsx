const PAYMENT_METHODS = [
  { icon: "💳", label: "Tarjetas de crédito y débito" },
  { icon: "🏦", label: "Transferencia bancaria SPEI" },
  { icon: "🏪", label: "Efectivo en OXXO y otros establecimientos" },
];

export default function PaymentMethodsInfo() {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
      <h3 className="font-semibold text-gray-800 dark:text-gray-100 mb-3">
        Formas de pago disponibles
      </h3>
      <ul className="space-y-2">
        {PAYMENT_METHODS.map((method) => (
          <li
            key={method.label}
            className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
          >
            <span className="text-lg">{method.icon}</span>
            {method.label}
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
        Pagos procesados de forma segura por Mercado Pago.
      </p>
    </div>
  );
}
