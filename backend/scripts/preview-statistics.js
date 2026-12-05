import assert from "node:assert/strict";

import {
  calculateStatistics
} from "../src/services/statistics.service.js";

import {
  MEASUREMENTS_CONFIG
} from "../src/config/measurements.config.js";

import {
  createMockProvider
} from "../src/repositories/providers/mock.provider.js";

import {
  createSoilRepository
} from "../src/repositories/soil.repository.js";

import {
  createWeatherRepository
} from "../src/repositories/weather.repository.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const SOIL_VALUES = {
  soilTemperature: 20,
  soilMoisture: 40,
  ph: 7,
  electricalConductivity: 1.5,
  nitrogen: 30,
  phosphorus: 40,
  potassium: 50
};

const WEATHER_VALUES = {
  airTemperature: 24,
  airHumidity: 60,
  windSpeed: 10,
  windDirection: 90,
  rainfall: 0,
  luminosity: 1000
};

// ========================================
// REGISTROS AUXILIARES
// ========================================

function createReading(
  stationType,
  overrides = {}
) {
  const configuration =
    MEASUREMENTS_CONFIG[stationType];

  const measurements =
    stationType === "soil"
      ? { ...SOIL_VALUES }
      : { ...WEATHER_VALUES };

  const units = Object.fromEntries(
    Object.entries(configuration)
      .map(([variable, config]) => [
        variable,
        config.unit
      ])
  );

  const quality = Object.fromEntries(
    Object.keys(configuration)
      .map((variable) => [
        variable,
        "valid"
      ])
  );

  return {
    stationType,
    measurements,
    units,
    quality,
    ...overrides
  };
}

function createVariableReading(
  stationType,
  variable,
  value,
  quality = "valid"
) {
  const reading = createReading(
    stationType
  );

  reading.measurements[variable] = value;
  reading.quality[variable] = quality;

  return reading;
}

function getStatistic(
  statistics,
  variable
) {
  const statistic = statistics.find(
    (item) => item.variable === variable
  );

  assert.ok(statistic);

  return statistic;
}

function assertAlmostEqual(
  actual,
  expected
) {
  assert.ok(
    Number.isFinite(actual)
  );

  const tolerance =
    1e-10 * Math.max(
      1,
      Math.abs(expected)
    );

  assert.ok(
    Math.abs(actual - expected) <=
    tolerance,

    `Esperado: ${expected}; recibido: ${actual}`
  );
}

function assertStatistic(
  statistic,
  {
    min,
    max,
    average,
    validCount,
    discardedCount
  }
) {
  assert.equal(
    statistic.min,
    min
  );

  assert.equal(
    statistic.max,
    max
  );

  if (average === null) {
    assert.equal(
      statistic.average,
      null
    );
  } else {
    assertAlmostEqual(
      statistic.average,
      average
    );
  }

  assert.equal(
    statistic.validCount,
    validCount
  );

  assert.equal(
    statistic.discardedCount,
    discardedCount
  );
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  const results = [];

  async function execute(name, fn) {
    try {
      await fn();

      results.push({
        escenario: name,
        resultado: "CORRECTO"
      });
    } catch (error) {
      console.error(name);
      console.error(error.message);

      results.push({
        escenario: name,
        resultado: "INCORRECTO"
      });
    }
  }

  // ========================================
  // CASO 1 - ESTADÍSTICAS DE SUELO
  // ========================================

  await execute(
    "Estadísticas de suelo con valores conocidos",

    () => {
      const records = [
        20, 22, 24, 26, 28
      ].map((value) =>
        createVariableReading(
          "soil",
          "soilTemperature",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "soil",
          records
        });

      assert.equal(
        statistics.length,
        7
      );

      assertStatistic(
        getStatistic(
          statistics,
          "soilTemperature"
        ),

        {
          min: 20,
          max: 28,
          average: 24,
          validCount: 5,
          discardedCount: 0
        }
      );

      console.log(
        "\n=== ESTADÍSTICAS DE SUELO ==="
      );

      console.table(statistics);
    }
  );

  // ========================================
  // CASO 2 - ESTADÍSTICAS METEOROLÓGICAS
  // ========================================

  await execute(
    "Estadísticas meteorológicas con valores conocidos",

    () => {
      const records = [
        10, 20, 30
      ].map((value) =>
        createVariableReading(
          "weather",
          "windSpeed",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assert.equal(
        statistics.length,
        6
      );

      assertStatistic(
        getStatistic(
          statistics,
          "windSpeed"
        ),

        {
          min: 10,
          max: 30,
          average: 20,
          validCount: 3,
          discardedCount: 0
        }
      );

      console.log(
        "\n=== ESTADÍSTICAS METEOROLÓGICAS ==="
      );

      console.table(statistics);
    }
  );

  // ========================================
  // CASO 3 - CALIDAD MIXTA
  // ========================================

  await execute(
    "Mediciones válidas, faltantes e inválidas",

    () => {
      const records = [
        [20, "valid"],
        [22, "valid"],
        [null, "missing"],
        [24, "valid"],
        [null, "invalid"],
        [26, "valid"],
        [28, "valid"]
      ].map(([value, quality]) =>
        createVariableReading(
          "weather",
          "airTemperature",
          value,
          quality
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airTemperature"
        ),

        {
          min: 20,
          max: 28,
          average: 24,
          validCount: 5,
          discardedCount: 2
        }
      );
    }
  );

  // ========================================
  // CASO 4 - CEROS VÁLIDOS
  // ========================================

  await execute(
    "Conservación de ceros válidos",

    () => {
      const records = [
        0, 0, 0
      ].map((value) =>
        createVariableReading(
          "weather",
          "rainfall",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "rainfall"
        ),

        {
          min: 0,
          max: 0,
          average: 0,
          validCount: 3,
          discardedCount: 0
        }
      );
    }
  );

  // ========================================
  // CASO 5 - CALIDAD EXPLÍCITA
  // ========================================

  await execute(
    "Descarta números con calidad no válida",

    () => {
      const records = [
        [20, "valid"],
        [100, "invalid"],
        [200, "missing"],
        [300, "unknown"]
      ].map(([value, quality]) =>
        createVariableReading(
          "soil",
          "soilTemperature",
          value,
          quality
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "soil",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "soilTemperature"
        ),

        {
          min: 20,
          max: 20,
          average: 20,
          validCount: 1,
          discardedCount: 3
        }
      );
    }
  );

  // ========================================
  // CASO 6 - VALORES INCORRECTOS
  // ========================================

  await execute(
    "Descarta valores no numéricos o no finitos",

    () => {
      const records = [
        20,
        null,
        undefined,
        "30",
        true,
        NaN,
        Infinity,
        -Infinity
      ].map((value) =>
        createVariableReading(
          "weather",
          "airTemperature",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airTemperature"
        ),

        {
          min: 20,
          max: 20,
          average: 20,
          validCount: 1,
          discardedCount: 7
        }
      );
    }
  );

  // ========================================
  // CASO 7 - UNIDADES INCOMPATIBLES
  // ========================================

  await execute(
    "Descarta unidades incompatibles y ausentes",

    () => {
      const first = createReading(
        "weather"
      );

      const second = createReading(
        "weather"
      );

      const third = createReading(
        "weather"
      );

      second.units.airTemperature = "°F";

      delete third.units.airTemperature;

      const statistics =
        calculateStatistics({
          stationType: "weather",

          records: [
            first,
            second,
            third
          ]
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airTemperature"
        ),

        {
          min: 24,
          max: 24,
          average: 24,
          validCount: 1,
          discardedCount: 2
        }
      );
    }
  );

  // ========================================
  // CASO 8 - PH SIN UNIDAD
  // ========================================

  await execute(
    "Acepta correctamente la unidad null del pH",

    () => {
      const records = [
        6, 7, 8
      ].map((value) =>
        createVariableReading(
          "soil",
          "ph",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "soil",
          records
        });

      const statistic =
        getStatistic(
          statistics,
          "ph"
        );

      assert.equal(
        statistic.unit,
        null
      );

      assertStatistic(
        statistic,

        {
          min: 6,
          max: 8,
          average: 7,
          validCount: 3,
          discardedCount: 0
        }
      );
    }
  );

  // ========================================
  // CASO 9 - LÍMITES TÉCNICOS
  // ========================================

  await execute(
    "Descarta mediciones fuera de límites técnicos",

    () => {
      const records = [
        -1, 0, 50, 100, 101
      ].map((value) =>
        createVariableReading(
          "weather",
          "airHumidity",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airHumidity"
        ),

        {
          min: 0,
          max: 100,
          average: 50,
          validCount: 3,
          discardedCount: 2
        }
      );
    }
  );

  // ========================================
  // CASO 10 - SIN MEDICIONES VÁLIDAS
  // ========================================

  await execute(
    "Estadísticas sin mediciones utilizables",

    () => {
      const records = [
        [null, "missing"],
        [null, "invalid"],
        [1000, "invalid"]
      ].map(([value, quality]) =>
        createVariableReading(
          "weather",
          "airTemperature",
          value,
          quality
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airTemperature"
        ),

        {
          min: null,
          max: null,
          average: null,
          validCount: 0,
          discardedCount: 3
        }
      );
    }
  );

  // ========================================
  // CASO 11 - HISTORIAL VACÍO
  // ========================================

  await execute(
    "Historial sin registros",

    () => {
      for (const stationType of [
        "soil",
        "weather"
      ]) {
        assert.deepEqual(
          calculateStatistics({
            stationType,
            records: []
          }),

          []
        );
      }
    }
  );

  // ========================================
  // CASO 12 - DIRECCIÓN DEL VIENTO
  // ========================================

  await execute(
    "No calcula estadísticas angulares convencionales",

    () => {
      const records = [
        [350, "valid"],
        [10, "valid"],
        [0, "valid"],
        [null, "missing"],
        [360, "valid"]
      ].map(([value, quality]) =>
        createVariableReading(
          "weather",
          "windDirection",
          value,
          quality
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      const statistic = getStatistic(
        statistics,
        "windDirection"
      );

      assertStatistic(
        statistic,

        {
          min: null,
          max: null,
          average: null,
          validCount: 3,
          discardedCount: 2
        }
      );

      console.log(
        "\n=== DIRECCIÓN DEL VIENTO ==="
      );

      console.table([statistic]);
    }
  );

  // ========================================
  // CASO 13 - PRECIPITACIÓN
  // ========================================

  await execute(
    "No genera acumulados históricos de lluvia",

    () => {
      const records = [
        2, 4, 6
      ].map((value) => {
        const reading =
          createVariableReading(
            "weather",
            "rainfall",
            value
          );

        reading.metadata = {
          rainfallMode: "unknown",
          rainfallLastHour: 20,
          rainfallLastDay: 100
        };

        return reading;
      });

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      const statistic = getStatistic(
        statistics,
        "rainfall"
      );

      assertStatistic(
        statistic,

        {
          min: 2,
          max: 6,
          average: 4,
          validCount: 3,
          discardedCount: 0
        }
      );

      assert.deepEqual(
        Object.keys(statistic).sort(),

        [
          "variable",
          "unit",
          "min",
          "max",
          "average",
          "validCount",
          "discardedCount"
        ].sort()
      );

      assert.equal(
        statistics.some((item) =>
          item.variable === "rainfallLastHour" ||
          item.variable === "rainfallLastDay"
        ),

        false
      );

      console.log(
        "\n=== PRECIPITACIÓN ==="
      );

      console.table([statistic]);
    }
  );

  // ========================================
  // CASO 14 - TEMPERATURAS NEGATIVAS
  // ========================================

  await execute(
    "Calcula estadísticas de temperaturas negativas",

    () => {
      const records = [
        -10, -5, 0, 5, 10
      ].map((value) =>
        createVariableReading(
          "weather",
          "airTemperature",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      assertStatistic(
        getStatistic(
          statistics,
          "airTemperature"
        ),

        {
          min: -10,
          max: 10,
          average: 0,
          validCount: 5,
          discardedCount: 0
        }
      );
    }
  );

  // ========================================
  // CASO 15 - ESTABILIDAD NUMÉRICA
  // ========================================

  await execute(
    "Evita desbordamientos numéricos en el promedio",

    () => {
      const records = [
        Number.MAX_VALUE,
        Number.MAX_VALUE
      ].map((value) =>
        createVariableReading(
          "weather",
          "luminosity",
          value
        )
      );

      const statistics =
        calculateStatistics({
          stationType: "weather",
          records
        });

      const statistic = getStatistic(
        statistics,
        "luminosity"
      );

      assert.equal(
        statistic.average,
        Number.MAX_VALUE
      );

      assert.ok(
        Number.isFinite(
          statistic.average
        )
      );
    }
  );

  // ========================================
  // CASO 16 - ESTACIÓN INCORRECTA
  // ========================================

  await execute(
    "Rechaza tipos de estación incorrectos",

    () => {
      assert.throws(
        () => calculateStatistics({
          stationType: "unknown",
          records: []
        }),

        TypeError
      );
    }
  );

  // ========================================
  // CASO 17 - ARREGLO INCORRECTO
  // ========================================

  await execute(
    "Rechaza historiales que no son arreglos",

    () => {
      assert.throws(
        () => calculateStatistics({
          stationType: "soil",
          records: null
        }),

        TypeError
      );
    }
  );

  // ========================================
  // CASO 18 - ESTACIONES MEZCLADAS
  // ========================================

  await execute(
    "Rechaza registros de otra estación",

    () => {
      assert.throws(
        () => calculateStatistics({
          stationType: "soil",

          records: [
            createReading("soil"),
            createReading("weather")
          ]
        }),

        TypeError
      );
    }
  );

  // ========================================
  // CASO 19 - INTEGRIDAD DE LOS REGISTROS
  // ========================================

  await execute(
    "No modifica los registros originales",

    () => {
      const records = [
        createReading("weather"),
        createReading("weather")
      ];

      const copy = structuredClone(
        records
      );

      calculateStatistics({
        stationType: "weather",
        records
      });

      assert.deepEqual(
        records,
        copy
      );
    }
  );

  // ========================================
  // INTEGRACIÓN CON MOCK REAL
  // ========================================

  const provider = await createMockProvider({
    now: NOW,
    latestAgeSeconds: 60
  });

  const stations = [
    {
      stationType: "soil",

      repository: createSoilRepository({
        provider
      })
    },

    {
      stationType: "weather",

      repository: createWeatherRepository({
        provider
      })
    }
  ];

  for (const station of stations) {
    // Casos 20 y 21.
    await execute(
      `Estadísticas del historial mock de ${station.stationType}`,

      async () => {
        const result =
          await station.repository
            .getHistoryPage({
              from:
                "2026-12-04T12:00:00.000Z",

              to:
                NOW.toISOString(),

              limit: 500
            });

        assert.equal(
          result.records.length,
          288
        );

        assert.equal(
          result.truncated,
          false
        );

        const statistics =
          calculateStatistics({
            stationType:
              station.stationType,

            records:
              result.records
          });

        for (const statistic of statistics) {
          assert.equal(
            statistic.validCount +
            statistic.discardedCount,

            result.records.length
          );
        }

        console.log(
          `\n=== MOCK: ${station.stationType.toUpperCase()} ===`
        );

        console.table(statistics);
      }
    );

    // Casos 22 y 23.
    await execute(
      `Estadísticas sobre historial truncado de ${station.stationType}`,

      async () => {
        const result =
          await station.repository
            .getHistoryPage({
              from:
                "2026-11-28T12:00:00.000Z",

              to:
                NOW.toISOString(),

              limit: 100
            });

        assert.equal(
          result.records.length,
          100
        );

        assert.equal(
          result.truncated,
          true
        );

        const statistics =
          calculateStatistics({
            stationType:
              station.stationType,

            records:
              result.records
          });

        for (const statistic of statistics) {
          assert.equal(
            statistic.validCount +
            statistic.discardedCount,

            100
          );
        }
      }
    );
  }

  // ========================================
  // RESULTADOS
  // ========================================

  const passed = results.filter(
    (item) => item.resultado === "CORRECTO"
  ).length;

  const failed =
    results.length - passed;

  console.log(
    "\n========================================"
  );

  console.log(
    "RESUMEN DEL SERVICIO DE ESTADÍSTICAS"
  );

  console.log(
    "========================================"
  );

  console.table(results);

  console.log(
    "Escenarios:",
    results.length
  );

  console.log(
    "Correctos:",
    passed
  );

  console.log(
    "Incorrectos:",
    failed
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);

  process.exitCode = 1;
});