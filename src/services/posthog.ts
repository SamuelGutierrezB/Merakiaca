import posthog from "posthog-js";

const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN;

if (token) {
  posthog.init(token, {
    api_host: import.meta.env.VITE_POSTHOG_HOST,
    person_profiles: "identified_only",
    // La tienda es una SPA: sin esto solo se registra la primera página cargada
    // y las vistas de producto quedan muy por debajo de lo real.
    capture_pageview: "history_change",
    // MRK-023: la autocaptura "abierta" registraba clics en cualquier elemento
    // (demasiado ruido, imposible sacar estadísticas útiles). Ahora solo captura
    // elementos marcados a propósito con el atributo `data-ph-autocapture`, que
    // además deben traer `data-ph-capture-attribute-zone` para identificar qué
    // zona de la tienda se clickeó.
    autocapture: {
      css_selector_allowlist: ["[data-ph-autocapture]"],
    },
  });
}

export default posthog;
