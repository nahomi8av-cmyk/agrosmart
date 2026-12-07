import {
  FORMAT_CONFIG
} from "./config.js";

// ========================================
// FORMATEAR NÚMEROS
// ========================================

export function formatNumber(
  value,
  {
    maximumFractionDigits =
      FORMAT_CONFIG.maximumFractionDigits,

    minimumFractionDigits = 0
  } = {}
) {
  if (!Number.isFinite(value)) {
    return FORMAT_CONFIG.emptyValue;
  }

  return new Intl.NumberFormat(
    FORMAT_CONFIG.locale,

    {
      maximumFractionDigits,
      minimumFractionDigits
    }
  ).format(value);
}

// ========================================
// FORMATEAR MEDICIONES
// ========================================

export function formatMeasurement(
  value,
  unit = null,
  options = {}
) {
  if (!Number.isFinite(value)) {
    return FORMAT_CONFIG.emptyValue;
  }

  const formatted = formatNumber(
    value,
    options
  );

  return unit
    ? `${formatted} ${unit}`
    : formatted;
}

// ========================================
// FORMATEAR FECHAS
// ========================================

export function formatDateTime(
  value,
  {
    dateStyle = "medium",
    timeStyle = "short",
    estimated = false
  } = {}
) {
  if (value == null) {
    return FORMAT_CONFIG.emptyValue;
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return FORMAT_CONFIG.emptyValue;
  }

  const formatted =
    new Intl.DateTimeFormat(
      FORMAT_CONFIG.locale,

      {
        dateStyle,
        timeStyle,

        timeZone:
          FORMAT_CONFIG.timezone
      }
    ).format(date);

  return estimated
    ? `${formatted} (estimada)`
    : formatted;
}

// ========================================
// FECHA DE MEDICIÓN
// ========================================

export function formatMeasurementDate(
  reading
) {
  if (!reading) {
    return FORMAT_CONFIG.emptyValue;
  }

  const estimated =
    reading.metadata?.measuredAtEstimated === true ||
    reading.metadata?.timestampApproximation === true;

  return formatDateTime(
    reading.measuredAt,

    {
      estimated
    }
  );
}

// ========================================
// ANTIGÜEDAD DE MEDICIONES
// ========================================

export function formatAge(ageSeconds) {
  if (
    !Number.isFinite(ageSeconds) ||
    ageSeconds < 0
  ) {
    return FORMAT_CONFIG.emptyValue;
  }

  if (ageSeconds < 60) {
    return "Hace menos de un minuto";
  }

  const minutes =
    Math.floor(ageSeconds / 60);

  if (minutes < 60) {
    return minutes === 1
      ? "Hace 1 minuto"
      : `Hace ${minutes} minutos`;
  }

  const hours =
    Math.floor(ageSeconds / 3600);

  if (hours < 24) {
    return hours === 1
      ? "Hace 1 hora"
      : `Hace ${hours} horas`;
  }

  const days =
    Math.floor(ageSeconds / 86400);

  return days === 1
    ? "Hace 1 día"
    : `Hace ${days} días`;
}

// ========================================
// DIRECCIÓN DEL VIENTO
// ========================================

const CARDINAL_DIRECTIONS = Object.freeze([
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SO",
  "O",
  "NO"
]);

export function formatWindDirection(
  degrees
) {
  if (
    !Number.isFinite(degrees) ||
    degrees < 0 ||
    degrees >= 360
  ) {
    return FORMAT_CONFIG.emptyValue;
  }

  const index =
    Math.round(degrees / 45) % 8;

  return CARDINAL_DIRECTIONS[index];
}

export function formatWindDirectionLabel(
  degrees
) {
  const direction =
    formatWindDirection(degrees);

  if (
    direction === FORMAT_CONFIG.emptyValue
  ) {
    return direction;
  }

  return `${formatNumber(degrees)}° (${direction})`;
}