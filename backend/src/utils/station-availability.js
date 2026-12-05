// ========================================
// ESTADOS DE DISPONIBILIDAD
// ========================================

export const STATION_AVAILABILITY = Object.freeze({
  AVAILABLE: "available",
  STALE: "stale",
  UNAVAILABLE: "unavailable",
  ERROR: "error"
});

// ========================================
// VALIDACIÓN DE CONFIGURACIÓN
// ========================================

function validateConfiguration({
  stationId,
  checkedAt,
  maxAgeSeconds
}) {
  if (
    typeof stationId !== "string" ||
    !stationId.trim()
  ) {
    throw new TypeError(
      "El identificador de la estación no es válido."
    );
  }

  if (
    !(checkedAt instanceof Date) ||
    !Number.isFinite(checkedAt.getTime())
  ) {
    throw new TypeError(
      "La fecha de comprobación no es válida."
    );
  }

  if (
    !Number.isSafeInteger(maxAgeSeconds) ||
    maxAgeSeconds < 1
  ) {
    throw new TypeError(
      "La antigüedad máxima debe ser un entero positivo."
    );
  }
}

// ========================================
// CÁLCULO DE ANTIGÜEDAD
// ========================================

export function calculateAgeSeconds(
  measuredAt,
  checkedAt = new Date()
) {
  if (
    typeof measuredAt !== "string" ||
    !Number.isFinite(Date.parse(measuredAt))
  ) {
    throw new TypeError(
      "La fecha de medición no es válida."
    );
  }

  if (
    !(checkedAt instanceof Date) ||
    !Number.isFinite(checkedAt.getTime())
  ) {
    throw new TypeError(
      "La fecha de comprobación no es válida."
    );
  }

  const difference =
    checkedAt.getTime() -
    Date.parse(measuredAt);

  if (difference < 0) {
    throw new RangeError(
      "La fecha de medición es posterior a la fecha de comprobación."
    );
  }

  return difference / 1000;
}

// ========================================
// DISPONIBILIDAD DE LA ESTACIÓN
// ========================================

export function buildStationAvailability({
  stationId,
  reading = null,
  checkedAt = new Date(),
  maxAgeSeconds,
  hasError = false
} = {}) {
  validateConfiguration({
    stationId,
    checkedAt,
    maxAgeSeconds
  });

  const availability = {
    stationId,
    status: STATION_AVAILABILITY.UNAVAILABLE,
    lastMeasuredAt: null,
    checkedAt: checkedAt.toISOString(),
    ageSeconds: null,
    maxAgeSeconds
  };

  // Error durante la consulta.
  if (hasError) {
    availability.status =
      STATION_AVAILABILITY.ERROR;

    return availability;
  }

  // Consulta exitosa sin registros.
  if (reading === null) {
    return availability;
  }

  // Verificar que la lectura corresponda
  // a la estación solicitada.
  if (
    typeof reading !== "object" ||
    Array.isArray(reading) ||
    reading.stationId !== stationId
  ) {
    throw new TypeError(
      "La medición no corresponde a la estación solicitada."
    );
  }

  // Calcular la antigüedad.
  const ageSeconds = calculateAgeSeconds(
    reading.measuredAt,
    checkedAt
  );

  availability.lastMeasuredAt =
    new Date(reading.measuredAt).toISOString();

  availability.ageSeconds = ageSeconds;

  // Determinar el estado.
  availability.status =
    ageSeconds <= maxAgeSeconds
      ? STATION_AVAILABILITY.AVAILABLE
      : STATION_AVAILABILITY.STALE;

  return availability;
}