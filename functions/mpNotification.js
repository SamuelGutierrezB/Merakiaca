/**
 * Id del pago de un aviso de Mercado Pago, o null si el aviso no es de un pago.
 * También llegan avisos `merchant_order`, cuyo id no sirve para consultar pagos.
 */
const extractPaymentIdFromNotification = (req) => {
  const kind =
    req.query?.topic || req.query?.type || req.body?.type || req.body?.topic;

  if (kind && kind !== "payment") {
    return null;
  }

  const queryPaymentId =
    req.query?.id || req.query?.["data.id"] || req.query?.data?.id;

  if (queryPaymentId) {
    return String(queryPaymentId);
  }

  if (req.body?.data?.id) {
    return String(req.body.data.id);
  }

  if (req.body?.id) {
    return String(req.body.id);
  }

  if (typeof req.body?.resource === "string") {
    const match = req.body.resource.match(/payments\/(\d+)/i);
    if (match) {
      return match[1];
    }
  }

  return null;
};

module.exports = { extractPaymentIdFromNotification };
