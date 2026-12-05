import {
  MEASUREMENT_QUALITY
} from "../config/measurements.config.js";

// ========================================
// VALIDACIÓN DE OBJETOS
// ========================================

export function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

// ========================================
// VALIDACIÓN DE VALORES NUMÉRICOS
// ========================================

export function isValidMeasurement(
  value,
  config
) {
  if (!Number.isFinite(value)) {
    return false;
  }

  if (
    config.min !== null &&
    config.min !== undefined &&
    value < config.min
  ) {
    return false;
  }

  if (
    config.max !== null &&
    config.max !== undefined
  ) {
    if (
      config.maxExclusive &&
      value >= config.max
    ) {
      return false;
    }

    if (
      !config.maxExclusive &&
      value > config.max
    ) {
      return false;
    }
  }

  return true;
}

// ========================================
// NORMALIZACIÓN DE UNA MEDICIÓN
// ========================================

export function normalizeMeasurement(
  value,
  config,
  {
    originalQuality,
    originalUnit = config.unit
  } = {}
) {
  const {
    VALID,
    MISSING,
    INVALID
  } = MEASUREMENT_QUALITY;

  // Conservar mediciones previamente descartadas.
  if (originalQuality === INVALID) {
    return {
      value: null,
      quality: INVALID
    };
  }

  if (originalQuality === MISSING) {
    return {
      value: null,
      quality: MISSING
    };
  }

  // Rechazar estados de calidad desconocidos.
  if (
    originalQuality !== undefined &&
    originalQuality !== VALID
  ) {
    return {
      value: null,
      quality: INVALID
    };
  }

  // Identificar mediciones no disponibles.
  if (
    value === null ||
    value === undefined
  ) {
    return {
      value: null,
      quality: MISSING
    };
  }

  // Verificar compatibilidad de unidades.
  if (originalUnit !== config.unit) {
    return {
      value: null,
      quality: INVALID
    };
  }

  // Comprobar valor y límites técnicos.
  if (!isValidMeasurement(value, config)) {
    return {
      value: null,
      quality: INVALID
    };
  }

  return {
    value,
    quality: VALID
  };
}