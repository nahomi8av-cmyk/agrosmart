// ========================================
// UNIDADES DE TIEMPO
// ========================================

export const DAY_MS = 24 * 60 * 60 * 1000;

// ========================================
// PERIODOS HISTÓRICOS
// ========================================

export const HISTORY_PERIODS = Object.freeze([
  "24h",
  "7d",
  "30d",
  "custom"
]);

export const HISTORY_PERIOD_DURATION_MS = Object.freeze({
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS
});

// ========================================
// CONFIGURACIÓN DE CONSULTAS HISTÓRICAS
// ========================================

export const HISTORY_CONFIG = Object.freeze({
  defaultPeriod: "24h",

  defaultLimit: 500,

  minLimit: 1,

  maxLimit: 1000,

  maxCustomPeriodDays: 30,

  maxCustomPeriodMs: 30 * DAY_MS,

  statisticsScope: "returned_records",

  // Tamaño máximo de cada solicitud paginada.
queryPageSize: 1000,

// Registros adicionales para detectar truncamiento.
lookaheadRecords: 1,
});

