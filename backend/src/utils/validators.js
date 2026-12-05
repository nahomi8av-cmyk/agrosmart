import {
  HISTORY_CONFIG,
  HISTORY_PERIODS
} from "../config/history.config.js";

import {
  isValidDate,
  isValidIsoTimestamp,
  normalizeIsoTimestamp,
  resolvePredefinedDateRange,
  calculateDateRangeDurationMs
} from "./dates.js";

// ========================================
// CÓDIGOS DE ERROR DE VALIDACIÓN
// ========================================

export const VALIDATION_ERROR_CODES =
  Object.freeze({
    INVALID_PARAMETER: "INVALID_PARAMETER",

    INVALID_DATE_RANGE: "INVALID_DATE_RANGE"
  });

// ========================================
// ERROR DE VALIDACIÓN
// ========================================

export class ValidationError extends Error {
  constructor(
    code,
    message,
    details = null
  ) {
    super(message);

    this.name = "ValidationError";
    this.code = code;
    this.details = details;
  }
}

// ========================================
// PARÁMETROS HISTÓRICOS PERMITIDOS
// ========================================

const HISTORY_QUERY_PARAMETERS =
  Object.freeze([
    "period",
    "from",
    "to",
    "limit"
  ]);

// ========================================
// VALIDAR ESTRUCTURA DE LA CONSULTA
// ========================================

function validateQueryStructure(query) {
  if (
    query === null ||
    typeof query !== "object" ||
    Array.isArray(query)
  ) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_PARAMETER,
      "Los parámetros de consulta no son válidos."
    );
  }

  for (const parameter of Object.keys(query)) {
    // Rechazar parámetros desconocidos.
    if (
      !HISTORY_QUERY_PARAMETERS.includes(
        parameter
      )
    ) {
      throw new ValidationError(
        VALIDATION_ERROR_CODES.INVALID_PARAMETER,
        "Se recibió un parámetro de consulta no permitido.",
        { parameter }
      );
    }

    const value = query[parameter];

    // Rechazar parámetros repetidos
    // y estructuras complejas.
    if (
      Array.isArray(value) ||
      (
        value !== null &&
        typeof value === "object"
      )
    ) {
      throw new ValidationError(
        VALIDATION_ERROR_CODES.INVALID_PARAMETER,
        "El parámetro debe contener un único valor.",
        { parameter }
      );
    }
  }
}

// ========================================
// VALIDAR PERIODO
// ========================================

function validatePeriod(value) {
  if (value === undefined) {
    return HISTORY_CONFIG.defaultPeriod;
  }

  if (!HISTORY_PERIODS.includes(value)) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_PARAMETER,
      "El periodo solicitado no es válido.",
      {
        parameter: "period",
        allowedValues: [...HISTORY_PERIODS]
      }
    );
  }

  return value;
}

// ========================================
// VALIDAR LÍMITE
// ========================================

function validateLimit(value) {
  if (value === undefined) {
    return HISTORY_CONFIG.defaultLimit;
  }

  let limit = value;

  // Los parámetros HTTP normalmente
  // llegan como cadenas.
  if (typeof value === "string") {
    if (!/^[1-9]\d*$/.test(value)) {
      throw new ValidationError(
        VALIDATION_ERROR_CODES.INVALID_PARAMETER,
        "El límite debe ser un entero positivo.",
        { parameter: "limit" }
      );
    }

    limit = Number(value);
  }

  if (
    !Number.isSafeInteger(limit) ||
    limit < HISTORY_CONFIG.minLimit ||
    limit > HISTORY_CONFIG.maxLimit
  ) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_PARAMETER,
      `El límite debe estar entre ${HISTORY_CONFIG.minLimit} y ${HISTORY_CONFIG.maxLimit}.`,
      {
        parameter: "limit",
        min: HISTORY_CONFIG.minLimit,
        max: HISTORY_CONFIG.maxLimit
      }
    );
  }

  return limit;
}

// ========================================
// VALIDAR PERIODO PERSONALIZADO
// ========================================

function resolveCustomDateRange(query) {
  const { from, to } = query;

  // Ambos parámetros son obligatorios.
  if (
    from === undefined ||
    to === undefined
  ) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_PARAMETER,
      "El periodo personalizado requiere las fechas from y to.",
      {
        parameters: ["from", "to"]
      }
    );
  }

  // Validar formato y calendario.
  if (!isValidIsoTimestamp(from)) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_DATE_RANGE,
      "La fecha inicial no es válida.",
      { parameter: "from" }
    );
  }

  if (!isValidIsoTimestamp(to)) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_DATE_RANGE,
      "La fecha final no es válida.",
      { parameter: "to" }
    );
  }

  const normalizedFrom =
    normalizeIsoTimestamp(from);

  const normalizedTo =
    normalizeIsoTimestamp(to);

  // Validar el orden cronológico.
  if (
    Date.parse(normalizedFrom) >=
    Date.parse(normalizedTo)
  ) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_DATE_RANGE,
      "La fecha inicial debe ser anterior a la fecha final.",
      {
        parameters: ["from", "to"]
      }
    );
  }

  const duration =
    calculateDateRangeDurationMs(
      normalizedFrom,
      normalizedTo
    );

  // Validar la duración máxima.
  if (
    duration >
    HISTORY_CONFIG.maxCustomPeriodMs
  ) {
    throw new ValidationError(
      VALIDATION_ERROR_CODES.INVALID_DATE_RANGE,
      `El periodo personalizado no puede superar ${HISTORY_CONFIG.maxCustomPeriodDays} días.`,
      {
        maxDays:
          HISTORY_CONFIG.maxCustomPeriodDays
      }
    );
  }

  return {
    from: normalizedFrom,
    to: normalizedTo
  };
}

// ========================================
// VALIDACIÓN PRINCIPAL
// ========================================

export function validateHistoryParameters(
  query = {},
  {
    now = new Date()
  } = {}
) {
  // Un reloj incorrecto representa
  // un error interno, no del usuario.
  if (!isValidDate(now)) {
    throw new TypeError(
      "La fecha de referencia de la consulta no es válida."
    );
  }

  validateQueryStructure(query);

  const period = validatePeriod(
    query.period
  );

  const limit = validateLimit(
    query.limit
  );

  let dateRange;

  if (period === "custom") {
    dateRange = resolveCustomDateRange(
      query
    );
  } else {
    // Las fechas personalizadas no son
    // compatibles con periodos predefinidos.
    if (
      Object.hasOwn(query, "from") ||
      Object.hasOwn(query, "to")
    ) {
      throw new ValidationError(
        VALIDATION_ERROR_CODES.INVALID_PARAMETER,
        "Los parámetros from y to solamente pueden utilizarse con el periodo custom.",
        {
          parameters: ["from", "to"]
        }
      );
    }

    dateRange =
      resolvePredefinedDateRange(
        period,
        now
      );
  }

  return {
    period,

    from: dateRange.from,

    to: dateRange.to,

    limit
  };
}