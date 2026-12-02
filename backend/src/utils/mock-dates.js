// Convertir una fecha válida a milisegundos.
function toTimestamp(value) {
  const timestamp = new Date(value).getTime();

  if (value === null || Number.isNaN(timestamp)) {
    throw new Error("La fecha proporcionada no es válida.");
  }

  return timestamp;
}

// Calcular la diferencia entre dos referencias temporales.
export function calculateTimeOffset(
  originalReference,
  targetReference
) {
  return (
    toTimestamp(targetReference) -
    toTimestamp(originalReference)
  );
}

// Desplazar una fecha conservando el formato ISO 8601 UTC.
export function shiftTimestamp(timestamp, offsetMs) {
  if (timestamp === null) {
    return null;
  }

  if (!Number.isFinite(offsetMs)) {
    throw new Error("El desplazamiento temporal no es válido.");
  }

  return new Date(
    toTimestamp(timestamp) + offsetMs
  ).toISOString();
}

// Desplazar una medición sin modificar el registro original.
export function shiftReading(reading, offsetMs) {
  if (reading === null) {
    return null;
  }

  const shiftedReading = structuredClone(reading);

  shiftedReading.measuredAt = shiftTimestamp(
    reading.measuredAt,
    offsetMs
  );

  shiftedReading.receivedAt = shiftTimestamp(
    reading.receivedAt,
    offsetMs
  );

  return shiftedReading;
}

// Desplazar un arreglo completo de mediciones.
export function shiftHistory(records, offsetMs) {
  return records.map((record) =>
    shiftReading(record, offsetMs)
  );
}

// Obtener la medición más reciente entre ambas estaciones.
export function findLatestMeasuredAt(
  soilRecords,
  weatherRecords
) {
  let latestTimestamp = null;

  for (const records of [soilRecords, weatherRecords]) {
    for (const record of records) {
      const timestamp = toTimestamp(record.measuredAt);

      if (
        latestTimestamp === null ||
        timestamp > latestTimestamp
      ) {
        latestTimestamp = timestamp;
      }
    }
  }

  return latestTimestamp === null
    ? null
    : new Date(latestTimestamp).toISOString();
}

// Ajustar los historiales para utilizar fechas recientes.
export function alignMockHistories({
  soilRecords,
  weatherRecords,
  now = new Date(),
  latestAgeSeconds = 60
}) {
  if (
    !Number.isSafeInteger(latestAgeSeconds) ||
    latestAgeSeconds < 0
  ) {
    throw new Error(
      "La antigüedad de las mediciones no es válida."
    );
  }

  const nowMs = toTimestamp(now);

  const originalReference = findLatestMeasuredAt(
    soilRecords,
    weatherRecords
  );

  if (originalReference === null) {
    return {
      soilRecords: [],
      weatherRecords: [],
      offsetMs: 0
    };
  }

  const targetReference = new Date(
    nowMs - latestAgeSeconds * 1000
  );

  const offsetMs = calculateTimeOffset(
    originalReference,
    targetReference
  );

  return {
    soilRecords: shiftHistory(
      soilRecords,
      offsetMs
    ),

    weatherRecords: shiftHistory(
      weatherRecords,
      offsetMs
    ),

    offsetMs
  };
}

// Ajustar un escenario conservando sus condiciones temporales.
export function alignMockScenario(
  scenario,
  now = new Date()
) {
  const offsetMs = calculateTimeOffset(
    scenario.evaluatedAt,
    now
  );

  return {
    ...structuredClone(scenario),

    evaluatedAt: shiftTimestamp(
      scenario.evaluatedAt,
      offsetMs
    ),

    soil: shiftReading(
      scenario.soil,
      offsetMs
    ),

    weather: shiftReading(
      scenario.weather,
      offsetMs
    )
  };
}