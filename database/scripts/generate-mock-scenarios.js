import { readFile, writeFile } from "node:fs/promises";

const MOCK_DIRECTORY = new URL("../mock/", import.meta.url);

// Instante fijo de evaluación.
// Las últimas mediciones tendrán una antigüedad de un minuto.
const EVALUATED_AT = "2026-12-02T14:01:00.000Z";

const evaluatedAtMs = new Date(EVALUATED_AT).getTime();

async function readMockFile(filename) {
  const content = await readFile(
    new URL(filename, MOCK_DIRECTORY),
    "utf8"
  );

  return JSON.parse(content);
}

function minutesAgo(minutes) {
  return new Date(
    evaluatedAtMs - minutes * 60 * 1000
  ).toISOString();
}

// Crear una copia independiente de una medición.
function createReading(baseReading, scenarioId, options = {}) {
  const reading = structuredClone(baseReading);

  reading.id =
    `${reading.stationType}-${scenarioId.toLowerCase()}`;

  const {
    measurements = {},
    quality = {},
    measuredAt = minutesAgo(1),
    metadata = {}
  } = options;

  reading.measurements = {
    ...reading.measurements,
    ...measurements
  };

  reading.quality = {
    ...reading.quality,
    ...quality
  };

  reading.measuredAt = measuredAt;

  const receivedDelaySeconds =
    reading.stationType === "soil" ? 5 : 3;

  reading.receivedAt = new Date(
    new Date(measuredAt).getTime() +
      receivedDelaySeconds * 1000
  ).toISOString();

  // Las mediciones faltantes o inválidas
  // no deben contener valores numéricos.
  for (const variable of Object.keys(reading.quality)) {
    if (reading.quality[variable] !== "valid") {
      reading.measurements[variable] = null;
    }
  }

  reading.metadata = {
    ...reading.metadata,
    ...metadata
  };

  return reading;
}

async function generateScenarios() {
  const soilHistory = await readMockFile("soil.json");
  const weatherHistory = await readMockFile("weather.json");

  const baseSoil = soilHistory.at(-1);
  const baseWeather = weatherHistory.at(-1);

  if (!baseSoil || !baseWeather) {
    throw new Error(
      "Los archivos históricos deben contener mediciones."
    );
  }

  function createScenario({
    id,
    name,
    description,
    soilOptions = {},
    weatherOptions = {},
    soilAvailable = true,
    weatherAvailable = true,
    referenceMode = "demo",
    expectedConditions = [],
    history = null
  }) {
    return {
      id,
      name,
      description,
      evaluatedAt: EVALUATED_AT,
      referenceMode,

      soil: soilAvailable
        ? createReading(baseSoil, id, soilOptions)
        : null,

      weather: weatherAvailable
        ? createReading(baseWeather, id, weatherOptions)
        : null,

      expectedConditions,

      ...(history !== null ? { history } : {})
    };
  }

  const scenarios = [
    // =============================================
    // MOCK-01: Mediciones completas
    // =============================================

    createScenario({
      id: "MOCK-01",
      name: "Mediciones completas",
      description:
        "Ambas estaciones contienen mediciones recientes y técnicamente válidas.",
      expectedConditions: [
        "complete_data",
        "recent_measurements"
      ]
    }),

    // =============================================
    // MOCK-02: Humedad baja del suelo
    // =============================================

    createScenario({
      id: "MOCK-02",
      name: "Humedad baja del suelo",
      description:
        "La humedad del suelo es inferior al rango de demostración.",
      soilOptions: {
        measurements: {
          soilMoisture: 24
        }
      },
      expectedConditions: [
        "low_soil_moisture"
      ]
    }),

    // =============================================
    // MOCK-03: pH elevado
    // =============================================

    createScenario({
      id: "MOCK-03",
      name: "pH fuera de referencia",
      description:
        "El pH del suelo supera el rango de referencia de demostración.",
      soilOptions: {
        measurements: {
          ph: 8.5
        }
      },
      expectedConditions: [
        "high_ph"
      ]
    }),

    // =============================================
    // MOCK-04: Humedad baja y calor
    // =============================================

    createScenario({
      id: "MOCK-04",
      name: "Humedad baja y temperatura elevada",
      description:
        "Coinciden humedad baja del suelo y temperatura ambiental elevada.",
      soilOptions: {
        measurements: {
          soilMoisture: 24
        }
      },
      weatherOptions: {
        measurements: {
          airTemperature: 32
        }
      },
      expectedConditions: [
        "low_soil_moisture",
        "high_air_temperature",
        "potential_heat_water_stress"
      ]
    }),

    // =============================================
    // MOCK-05: Humedad elevada y precipitación
    // =============================================

    createScenario({
      id: "MOCK-05",
      name: "Humedad elevada y precipitación",
      description:
        "El suelo presenta humedad elevada mientras se registra precipitación.",
      soilOptions: {
        measurements: {
          soilMoisture: 75
        },
        metadata: {
          rainEvent: true
        }
      },
      weatherOptions: {
        measurements: {
          rainfall: 2.5,
          airHumidity: 90,
          luminosity: 8500
        },
        metadata: {
          rainfallLastHour: 8.5,
          rainfallLastDay: 15,
          rainfallLastHourComplete: true,
          rainfallLastDayComplete: true
        }
      },
      expectedConditions: [
        "high_soil_moisture",
        "rainfall_detected",
        "potential_excess_moisture"
      ]
    }),

    // =============================================
    // MOCK-06: Nutrientes faltantes
    // =============================================

    createScenario({
      id: "MOCK-06",
      name: "Nutrientes sin mediciones",
      description:
        "No se dispone de mediciones de nitrógeno, fósforo y potasio.",
      soilOptions: {
        quality: {
          nitrogen: "missing",
          phosphorus: "missing",
          potassium: "missing"
        }
      },
      expectedConditions: [
        "missing_nitrogen",
        "missing_phosphorus",
        "missing_potassium",
        "partial_data"
      ]
    }),

    // =============================================
    // MOCK-07: Mediciones inválidas
    // =============================================

    createScenario({
      id: "MOCK-07",
      name: "Mediciones inválidas",
      description:
        "Algunas mediciones no pueden utilizarse debido a problemas de calidad.",
      soilOptions: {
        quality: {
          soilMoisture: "invalid",
          ph: "invalid"
        }
      },
      weatherOptions: {
        quality: {
          windDirection: "invalid"
        }
      },
      expectedConditions: [
        "invalid_soil_moisture",
        "invalid_ph",
        "invalid_wind_direction",
        "partial_data"
      ]
    }),

    // =============================================
    // MOCK-08: Mediciones desactualizadas
    // =============================================

    createScenario({
      id: "MOCK-08",
      name: "Mediciones desactualizadas",
      description:
        "Las últimas mediciones tienen una antigüedad de treinta minutos.",
      soilOptions: {
        measuredAt: minutesAgo(30)
      },
      weatherOptions: {
        measuredAt: minutesAgo(30)
      },
      expectedConditions: [
        "stale_soil",
        "stale_weather"
      ]
    }),

    // =============================================
    // MOCK-09: Estación sin registros
    // =============================================

    createScenario({
      id: "MOCK-09",
      name: "Estación de suelo sin registros",
      description:
        "No existen mediciones disponibles de la estación de suelo.",
      soilAvailable: false,
      expectedConditions: [
        "soil_unavailable",
        "weather_available",
        "partial_data"
      ]
    }),

    // =============================================
    // MOCK-10: Historial de mediciones
    // =============================================

    createScenario({
      id: "MOCK-10",
      name: "Historial de mediciones",
      description:
        "Historial de siete días para verificar consultas y estadísticas.",
      history: {
        soilFile: "soil.json",
        weatherFile: "weather.json",
        expectedSoilRecords: soilHistory.length,
        expectedWeatherRecords: weatherHistory.length,
        intervalSeconds: 300
      },
      expectedConditions: [
        "historical_data_available"
      ]
    }),

    // =============================================
    // MOCK-11: Incompatibilidad temporal
    // =============================================

    createScenario({
      id: "MOCK-11",
      name: "Mediciones temporalmente incompatibles",
      description:
        "Las mediciones son recientes, pero tienen una diferencia temporal de ocho minutos.",
      soilOptions: {
        measuredAt: minutesAgo(1),
        measurements: {
          soilMoisture: 24
        }
      },
      weatherOptions: {
        measuredAt: minutesAgo(9),
        measurements: {
          airTemperature: 32
        }
      },
      expectedConditions: [
        "station_time_skew",
        "combined_analysis_not_applicable"
      ]
    }),

    // =============================================
    // MOCK-12: Sin referencias agronómicas
    // =============================================

    createScenario({
      id: "MOCK-12",
      name: "Mediciones sin referencias aplicables",
      description:
        "Las mediciones son válidas, pero no existen rangos agronómicos compatibles para evaluarlas.",
      referenceMode: "unavailable",
      expectedConditions: [
        "reference_unavailable"
      ]
    })
  ];

  return scenarios;
}

async function main() {
  const scenarios = await generateScenarios();

  await writeFile(
    new URL("scenarios.json", MOCK_DIRECTORY),
    JSON.stringify(scenarios, null, 2) + "\n",
    "utf8"
  );

  console.log("========================================");
  console.log("AgroSmart - Escenarios generados");
  console.log("========================================");
  console.log(`Fecha de evaluación: ${EVALUATED_AT}`);
  console.log(`Total de escenarios: ${scenarios.length}`);
  console.log("----------------------------------------");

  for (const scenario of scenarios) {
    console.log(`${scenario.id} - ${scenario.name}`);
  }

  console.log("----------------------------------------");
  console.log("Archivo generado: database/mock/scenarios.json");
  console.log("========================================");
}

main().catch((error) => {
  console.error("No fue posible generar los escenarios:", error);

  process.exitCode = 1;
});