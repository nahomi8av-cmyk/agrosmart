import {
  HISTORY_PERIOD_DURATION_MS
} from "../config/history.config.js";

// ========================================
// FORMATO ISO 8601 CON ZONA HORARIA
// ========================================

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;

// ========================================
// VALIDACIÓN DEL CALENDARIO
// ========================================

function isLeapYear(year) {
  return (
    year % 4 === 0 &&
    (
      year % 100 !== 0 ||
      year % 400 === 0
    )
  );
}

function getDaysInMonth(year, month) {
  const days = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ];

  return days[month - 1];
}

// ========================================
// VALIDAR FECHA ISO 8601
// ========================================

export function isValidIsoTimestamp(value) {
  if (typeof value !== "string") {
    return false;
  }

  const match = ISO_TIMESTAMP_PATTERN.exec(
    value
  );

  if (!match) {
    return false;
  }

  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText,
    ,
    timezone
  ] = match;

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);

  // Validar año y mes.
  if (
    year < 1 ||
    month < 1 ||
    month > 12
  ) {
    return false;
  }

  // Validar los días reales del mes.
  if (
    day < 1 ||
    day > getDaysInMonth(year, month)
  ) {
    return false;
  }

  // Validar los componentes de tiempo.
  if (
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return false;
  }

  // Validar el desplazamiento horario.
  if (timezone !== "Z") {
    const offsetHours = Number(
      timezone.slice(1, 3)
    );

    const offsetMinutes = Number(
      timezone.slice(4, 6)
    );

    if (
      offsetHours > 14 ||
      offsetMinutes > 59 ||
      (
        offsetHours === 14 &&
        offsetMinutes !== 0
      )
    ) {
      return false;
    }
  }

  return Number.isFinite(
    Date.parse(value)
  );
}

// ========================================
// NORMALIZAR FECHA A UTC
// ========================================

export function normalizeIsoTimestamp(value) {
  if (!isValidIsoTimestamp(value)) {
    throw new RangeError(
      "La fecha debe ser válida y utilizar el formato ISO 8601 con zona horaria."
    );
  }

  return new Date(value).toISOString();
}

// ========================================
// VALIDAR OBJETO DATE
// ========================================

export function isValidDate(value) {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

// ========================================
// RESOLVER PERIODOS PREDEFINIDOS
// ========================================

export function resolvePredefinedDateRange(
  period,
  now = new Date()
) {
  if (
    !Object.hasOwn(
      HISTORY_PERIOD_DURATION_MS,
      period
    )
  ) {
    throw new RangeError(
      "El periodo predefinido no es válido."
    );
  }

  if (!isValidDate(now)) {
    throw new TypeError(
      "La fecha de referencia no es válida."
    );
  }

  const duration =
    HISTORY_PERIOD_DURATION_MS[period];

  const toTimestamp = now.getTime();

  const fromTimestamp =
    toTimestamp - duration;

  return {
    from: new Date(
      fromTimestamp
    ).toISOString(),

    to: new Date(
      toTimestamp
    ).toISOString()
  };
}

// ========================================
// DURACIÓN ENTRE DOS FECHAS
// ========================================

export function calculateDateRangeDurationMs(
  from,
  to
) {
  const normalizedFrom =
    normalizeIsoTimestamp(from);

  const normalizedTo =
    normalizeIsoTimestamp(to);

  const duration =
    Date.parse(normalizedTo) -
    Date.parse(normalizedFrom);

  if (duration <= 0) {
    throw new RangeError(
      "La fecha inicial debe ser anterior a la fecha final."
    );
  }

  return duration;
}