import {
  sortAlerts,
  buildRecommendations
} from "../intelligence/engine.js";

import {
  AlertSeverity,
  AlertCategory
} from "../intelligence/rules/rule.helpers.js";

// ========================================
// VALIDACIÓN DE FILTROS
// ========================================

export class AlertFilterError extends Error {
  constructor(message) {
    super(message);

    this.name = "AlertFilterError";
    this.code = "INVALID_PARAMETER";
  }
}

export function validateAlertFilters(query = {}) {
  if (
    query === null ||
    typeof query !== "object" ||
    Array.isArray(query)
  ) {
    throw new AlertFilterError(
      "Los filtros de alertas no son válidos."
    );
  }

  for (const key of Object.keys(query)) {
    if (!["severity", "category"].includes(key)) {
      throw new AlertFilterError(
        `El parámetro ${key} no está permitido.`
      );
    }
  }

  const severity =
    Object.hasOwn(query, "severity")
      ? query.severity
      : null;

  const category =
    Object.hasOwn(query, "category")
      ? query.category
      : null;

  if (
    Object.hasOwn(query, "severity") &&
    !Object.values(AlertSeverity).includes(severity)
  ) {
    throw new AlertFilterError(
      "severity debe ser info, warning o critical."
    );
  }

  if (
    Object.hasOwn(query, "category") &&
    !Object.values(AlertCategory).includes(category)
  ) {
    throw new AlertFilterError(
      "category debe ser soil, weather, combined o station."
    );
  }

  return {
    severity,
    category
  };
}

// ========================================
// SERVICIO DE ALERTAS
// ========================================

export function createAlertsService({
  dashboardService
} = {}) {
  if (
    !dashboardService ||
    typeof dashboardService.getDashboard !== "function" ||
    !["mock", "supabase"].includes(dashboardService.source)
  ) {
    throw new TypeError(
      "El servicio del dashboard no es válido."
    );
  }

  const source = dashboardService.source;

  async function getAlerts(query = {}) {
    // Validar antes de consultar las estaciones.
    const filters = validateAlertFilters(query);

    const result =
      await dashboardService.getDashboard();

    const analysis = result.data.analysis;

    // Aplicar ambos filtros cuando correspondan.
    const alerts = sortAlerts(
      analysis.alerts.filter((alert) => {
        const matchesSeverity =
          filters.severity === null ||
          alert.severity === filters.severity;

        const matchesCategory =
          filters.category === null ||
          alert.category === filters.category;

        return matchesSeverity && matchesCategory;
      })
    );

    // Calcular contadores posteriores al filtrado.
    const summary = {
      total: alerts.length,
      critical: 0,
      warning: 0,
      info: 0
    };

    for (const alert of alerts) {
      summary[alert.severity]++;
    }

    // Reutilizar la consolidación del motor.
    // No ejecutar nuevamente las reglas inteligentes.
    const recommendations =
      buildRecommendations(alerts);

    return {
      data: {
        evaluatedAt: analysis.evaluatedAt,
        summary,
        alerts,
        recommendations
      },

      meta: {
        ...result.meta,
        filters
      }
    };
  }

  return Object.freeze({
    source,
    getAlerts
  });
}