import { escapeHtml } from "../core/utils.js";

const STATUS_CONFIG = Object.freeze({
  normal: {
    label: "Normal",
    tone: "success"
  },
  attention: {
    label: "Requiere atención",
    tone: "warning"
  },
  warning: {
    label: "Advertencia",
    tone: "warning"
  },
  critical: {
    label: "Crítico",
    tone: "critical"
  },
  insufficient_data: {
    label: "Datos insuficientes",
    tone: "neutral"
  },
  available: {
    label: "Disponible",
    tone: "success"
  },
  unavailable: {
    label: "No disponible",
    tone: "neutral"
  },
  stale: {
    label: "Desactualizado",
    tone: "warning"
  },
  error: {
    label: "Error",
    tone: "critical"
  },
  no_data: {
    label: "Sin datos",
    tone: "neutral"
  },
  no_reference: {
    label: "Sin referencia",
    tone: "neutral"
  },
  invalid: {
    label: "Dato inválido",
    tone: "neutral"
  },
  complete: {
    label: "Datos completos",
    tone: "success"
  },
  partial: {
    label: "Datos parciales",
    tone: "warning"
  },
  high: {
    label: "Prioridad alta",
    tone: "critical"
  },
  medium: {
    label: "Prioridad media",
    tone: "warning"
  },
  low: {
    label: "Prioridad baja",
    tone: "neutral"
  },
  info: {
    label: "Información",
    tone: "info"
  },
  loading: {
    label: "Consultando",
    tone: "neutral"
  }
});

export function renderStatusBadge(status, customLabel) {
  const config = Object.hasOwn(STATUS_CONFIG, status)
    ? STATUS_CONFIG[status]
    : {
        label: "Sin evaluar",
        tone: "neutral"
      };

  return `
    <span class="status-badge status-badge--${config.tone}">
      <span
        class="status-badge-dot"
        aria-hidden="true"
      ></span>

      ${escapeHtml(customLabel ?? config.label)}
    </span>
  `;
}