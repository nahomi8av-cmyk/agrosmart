import test from "node:test";
import assert from "node:assert/strict";

import {
  STATION_AVAILABILITY,
  calculateAgeSeconds,
  buildStationAvailability
} from "../../src/utils/station-availability.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const CHECKED_AT = new Date(
  "2026-12-04T18:00:00.000Z"
);

const STATION_ID = "soil-01";
const MAX_AGE_SECONDS = 600;

function createReading(
  ageSeconds,
  overrides = {}
) {
  return {
    stationId: STATION_ID,

    measuredAt: new Date(
      CHECKED_AT.getTime() -
      ageSeconds * 1000
    ).toISOString(),

    ...overrides
  };
}

function createAvailability(options = {}) {
  return buildStationAvailability({
    stationId: STATION_ID,
    checkedAt: CHECKED_AT,
    maxAgeSeconds: MAX_AGE_SECONDS,
    ...options
  });
}

// ========================================
// CONSTANTES
// ========================================

test("Define los cuatro estados de disponibilidad", () => {
  assert.deepEqual(STATION_AVAILABILITY, {
    AVAILABLE: "available",
    STALE: "stale",
    UNAVAILABLE: "unavailable",
    ERROR: "error"
  });
});

test("Los estados de disponibilidad son inmutables", () => {
  assert.equal(
    Object.isFrozen(STATION_AVAILABILITY),
    true
  );
});

// ========================================
// CÁLCULO DE ANTIGÜEDAD
// ========================================

for (const ageSeconds of [
  0,
  1,
  60,
  300,
  599.999,
  600,
  600.001,
  1800,
  86400
]) {
  test(`Calcula correctamente una antigüedad de ${ageSeconds} segundos`, () => {
    const reading = createReading(ageSeconds);

    assert.equal(
      calculateAgeSeconds(
        reading.measuredAt,
        CHECKED_AT
      ),
      ageSeconds
    );
  });
}

test("Calcula la antigüedad de fechas con desplazamiento horario", () => {
  assert.equal(
    calculateAgeSeconds(
      "2026-12-04T11:55:00-06:00",
      CHECKED_AT
    ),
    300
  );
});

test("Rechaza mediciones con fechas futuras", () => {
  const reading = createReading(-60);

  assert.throws(
    () => calculateAgeSeconds(
      reading.measuredAt,
      CHECKED_AT
    ),
    RangeError
  );
});

for (const measuredAt of [
  null,
  undefined,
  "",
  "invalid-date",
  123,
  {}
]) {
  test(`Rechaza fecha de medición inválida ${String(measuredAt)}`, () => {
    assert.throws(
      () => calculateAgeSeconds(
        measuredAt,
        CHECKED_AT
      ),
      TypeError
    );
  });
}

for (const checkedAt of [
  null,
  "",
  "2026-12-04T18:00:00Z",
  123,
  {},
  new Date("invalid")
]) {
  test(`Rechaza fecha de comprobación inválida ${String(checkedAt)}`, () => {
    assert.throws(
      () => calculateAgeSeconds(
        "2026-12-04T17:59:00Z",
        checkedAt
      ),
      TypeError
    );
  });
}

// ========================================
// ESTADO AVAILABLE
// ========================================

for (const ageSeconds of [
  0,
  60,
  300,
  599.999,
  600
]) {
  test(`Clasifica ${ageSeconds} segundos como available`, () => {
    const availability = createAvailability({
      reading: createReading(ageSeconds)
    });

    assert.equal(
      availability.status,
      "available"
    );

    assert.equal(
      availability.ageSeconds,
      ageSeconds
    );
  });
}

test("Construye correctamente una disponibilidad completa", () => {
  const reading = createReading(60);

  const availability = createAvailability({
    reading
  });

  assert.deepEqual(availability, {
    stationId: "soil-01",
    status: "available",
    lastMeasuredAt: reading.measuredAt,
    checkedAt: CHECKED_AT.toISOString(),
    ageSeconds: 60,
    maxAgeSeconds: 600
  });
});

// ========================================
// ESTADO STALE
// ========================================

for (const ageSeconds of [
  600.001,
  601,
  1800,
  86400
]) {
  test(`Clasifica ${ageSeconds} segundos como stale`, () => {
    const reading = createReading(ageSeconds);

    const availability = createAvailability({
      reading
    });

    assert.equal(
      availability.status,
      "stale"
    );

    assert.equal(
      availability.ageSeconds,
      ageSeconds
    );

    assert.equal(
      availability.lastMeasuredAt,
      reading.measuredAt
    );
  });
}

// ========================================
// ESTADO UNAVAILABLE
// ========================================

test("Devuelve unavailable cuando la lectura es null", () => {
  const availability = createAvailability({
    reading: null
  });

  assert.deepEqual(availability, {
    stationId: "soil-01",
    status: "unavailable",
    lastMeasuredAt: null,
    checkedAt: CHECKED_AT.toISOString(),
    ageSeconds: null,
    maxAgeSeconds: 600
  });
});

test("Devuelve unavailable cuando no se proporciona una lectura", () => {
  const availability = createAvailability();

  assert.equal(
    availability.status,
    "unavailable"
  );
});

// ========================================
// ESTADO ERROR
// ========================================

test("Construye correctamente una disponibilidad con error", () => {
  const availability = createAvailability({
    hasError: true
  });

  assert.deepEqual(availability, {
    stationId: "soil-01",
    status: "error",
    lastMeasuredAt: null,
    checkedAt: CHECKED_AT.toISOString(),
    ageSeconds: null,
    maxAgeSeconds: 600
  });
});

test("El estado error tiene prioridad sobre una lectura existente", () => {
  const availability = createAvailability({
    reading: createReading(60),
    hasError: true
  });

  assert.equal(availability.status, "error");
  assert.equal(availability.lastMeasuredAt, null);
  assert.equal(availability.ageSeconds, null);
});

// ========================================
// LÍMITE CONFIGURABLE
// ========================================

test("Permite configurar un límite menor", () => {
  const availability = createAvailability({
    reading: createReading(300),
    maxAgeSeconds: 120
  });

  assert.equal(availability.status, "stale");
  assert.equal(availability.maxAgeSeconds, 120);
});

test("Permite configurar un límite mayor", () => {
  const availability = createAvailability({
    reading: createReading(1800),
    maxAgeSeconds: 3600
  });

  assert.equal(availability.status, "available");
  assert.equal(availability.maxAgeSeconds, 3600);
});

test("Permite un límite mínimo de un segundo", () => {
  const availability = createAvailability({
    reading: createReading(1),
    maxAgeSeconds: 1
  });

  assert.equal(
    availability.status,
    "available"
  );
});

for (const maxAgeSeconds of [
  0,
  -1,
  1.5,
  "600",
  null,
  undefined,
  NaN,
  Infinity,
  Number.MAX_SAFE_INTEGER + 1
]) {
  test(`Rechaza límite de antigüedad inválido ${maxAgeSeconds}`, () => {
    assert.throws(
      () => createAvailability({
        maxAgeSeconds
      }),
      TypeError
    );
  });
}

// ========================================
// VALIDACIÓN DE ESTACIONES
// ========================================

for (const stationId of [
  null,
  undefined,
  "",
  " ",
  123,
  {}
]) {
  test(`Rechaza identificador de estación inválido ${String(stationId)}`, () => {
    assert.throws(
      () => createAvailability({
        stationId
      }),
      TypeError
    );
  });
}

test("Rechaza mediciones de otra estación", () => {
  assert.throws(
    () => createAvailability({
      reading: createReading(60, {
        stationId: "weather-01"
      })
    }),
    TypeError
  );
});

test("Permite construir disponibilidad meteorológica", () => {
  const availability = createAvailability({
    stationId: "weather-01",

    reading: createReading(60, {
      stationId: "weather-01"
    })
  });

  assert.equal(
    availability.stationId,
    "weather-01"
  );

  assert.equal(
    availability.status,
    "available"
  );
});

// ========================================
// VALIDACIÓN DE LECTURAS
// ========================================

for (const reading of [
  [],
  {},
  123,
  "reading",
  true
]) {
  test(`Rechaza lectura con estructura ${String(reading)}`, () => {
    assert.throws(
      () => createAvailability({
        reading
      }),
      TypeError
    );
  });
}

test("Rechaza una lectura con fecha inválida", () => {
  assert.throws(
    () => createAvailability({
      reading: createReading(60, {
        measuredAt: "invalid-date"
      })
    }),
    TypeError
  );
});

test("Rechaza una lectura con fecha futura", () => {
  assert.throws(
    () => createAvailability({
      reading: createReading(-60)
    }),
    RangeError
  );
});

test("Rechaza una fecha de comprobación inválida", () => {
  assert.throws(
    () => createAvailability({
      checkedAt: new Date("invalid")
    }),
    TypeError
  );
});

// ========================================
// INDEPENDENCIA DE LA CALIDAD
// ========================================

test("Una medición reciente con valores faltantes sigue disponible", () => {
  const availability = createAvailability({
    reading: createReading(60, {
      measurements: {
        nitrogen: null
      },

      quality: {
        nitrogen: "missing"
      }
    })
  });

  assert.equal(
    availability.status,
    "available"
  );
});

test("Una medición reciente con valores inválidos sigue disponible", () => {
  const availability = createAvailability({
    reading: createReading(60, {
      measurements: {
        soilMoisture: null
      },

      quality: {
        soilMoisture: "invalid"
      }
    })
  });

  assert.equal(
    availability.status,
    "available"
  );
});

// ========================================
// PROTECCIÓN DE LOS DATOS
// ========================================

test("No modifica la lectura original", () => {
  const reading = createReading(60);
  const original = structuredClone(reading);

  createAvailability({ reading });

  assert.deepEqual(reading, original);
});

test("No modifica la fecha original de comprobación", () => {
  const checkedAt = new Date(CHECKED_AT);
  const original = checkedAt.getTime();

  createAvailability({
    checkedAt,
    reading: createReading(60)
  });

  assert.equal(
    checkedAt.getTime(),
    original
  );
});