import {
  buildStationAvailability
} from "../src/utils/station-availability.js";

const STATION_ID = "soil-01";

const CHECKED_AT = new Date(
  "2026-12-04T18:00:00.000Z"
);

const MAX_AGE_SECONDS = 600;

// ========================================
// GENERAR UNA LECTURA DE PRUEBA
// ========================================

function createReading(ageSeconds) {
  return {
    stationId: STATION_ID,

    measuredAt: new Date(
      CHECKED_AT.getTime() -
      ageSeconds * 1000
    ).toISOString()
  };
}

// ========================================
// CONSTRUIR DISPONIBILIDAD
// ========================================

function createAvailability(options = {}) {
  return buildStationAvailability({
    stationId: STATION_ID,
    checkedAt: CHECKED_AT,
    maxAgeSeconds: MAX_AGE_SECONDS,

    ...options
  });
}

// ========================================
// ESCENARIOS DE PRUEBA
// ========================================

const scenarios = [
  {
    name: "Medición reciente",
    options: {
      reading: createReading(60)
    }
  },

  {
    name: "Medición en el límite",
    options: {
      reading: createReading(600)
    }
  },

  {
    name: "Medición fuera del límite",
    options: {
      reading: createReading(600.001)
    }
  },

  {
    name: "Medición desactualizada",
    options: {
      reading: createReading(1800)
    }
  },

  {
    name: "Sin registros",
    options: {
      reading: null
    }
  },

  {
    name: "Error de conexión",
    options: {
      hasError: true
    }
  }
];

// ========================================
// MOSTRAR RESULTADOS
// ========================================

console.log("========================================");
console.log("AGROSMART - DISPONIBILIDAD DE ESTACIONES");
console.log("========================================");

console.log(
  "Fecha de comprobación:",
  CHECKED_AT.toISOString()
);

console.log(
  "Antigüedad máxima:",
  MAX_AGE_SECONDS,
  "segundos"
);

const results = scenarios.map((scenario) => {
  const availability = createAvailability(
    scenario.options
  );

  console.log(`\n=== ${scenario.name} ===`);

  console.dir(availability);

  return {
    escenario: scenario.name,
    estado: availability.status,
    antiguedad: availability.ageSeconds,
    limite: availability.maxAgeSeconds
  };
});

console.log("\n=== RESUMEN ===");

console.table(results);

// ========================================
// FECHA FUTURA
// ========================================

console.log("\n=== MEDICIÓN CON FECHA FUTURA ===");

try {
  createAvailability({
    reading: createReading(-60)
  });
} catch (error) {
  console.log("Tipo:", error.name);
  console.log("Mensaje:", error.message);
}