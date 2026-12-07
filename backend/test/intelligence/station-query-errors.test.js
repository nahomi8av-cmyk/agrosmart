import test from "node:test";
import assert from "node:assert/strict";

import {
  readFile
} from "node:fs/promises";

import {
  analyzeMeasurements
} from "../../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

// =============================================
// CONFIGURACIÓN
// =============================================

const scenarios = JSON.parse(
  await readFile(
    new URL(
      "../../../database/mock/scenarios.json",
      import.meta.url
    ),
    "utf8"
  )
);

const normalScenario = scenarios.find(
  (scenario) =>
    scenario.id === "MOCK-01"
);

assert.ok(normalScenario);

const STATIONS = [
  "soil",
  "weather"
];

function createInput(overrides = {}) {
  return {
    soil: structuredClone(
      normalScenario.soil
    ),

    weather: structuredClone(
      normalScenario.weather
    ),

    evaluatedAt:
      normalScenario.evaluatedAt,

    plantConfig:
      getPlantConfig("mock"),

    soilMaxAgeSeconds: 600,
    weatherMaxAgeSeconds: 600,
    maxStationTimeSkewSeconds: 300,

    ...overrides
  };
}

function getAlerts(result, ruleId) {
  return result.alerts.filter(
    (alert) =>
      alert.ruleId === ruleId
  );
}

function assertErrorAlert(alert, stationType) {
  assert.equal(
    alert.ruleId,
    "RULE-STATION-007"
  );

  assert.equal(
    alert.severity,
    "warning"
  );

  assert.equal(
    alert.category,
    "station"
  );

  assert.equal(
    alert.title,
    "Error de consulta"
  );

  assert.ok(
    alert.id.includes(
      `${stationType}-01`
    )
  );

  assert.deepEqual(
    alert.evidence,
    []
  );

  assert.deepEqual(
    alert.recommendationIds,
    ["REC-MONITORING-001"]
  );
}

// =============================================
// COMPATIBILIDAD CON EL MOTOR ANTERIOR
// =============================================

test("Los estados explícitos no modifican un análisis normal", () => {
  const input = createInput();

  const previous =
    analyzeMeasurements(input);

  const current =
    analyzeMeasurements({
      ...input,

      stationStatuses: {
        soil: "available",
        weather: "available"
      }
    });

  assert.deepEqual(
    current,
    previous
  );

  assert.equal(
    getAlerts(
      current,
      "RULE-STATION-007"
    ).length,

    0
  );
});

test("Un objeto de estados vacío conserva el comportamiento anterior", () => {
  const input = createInput();

  assert.deepEqual(
    analyzeMeasurements({
      ...input,
      stationStatuses: {}
    }),

    analyzeMeasurements(input)
  );
});

// =============================================
// COMBINACIONES DE DISPONIBILIDAD
// =============================================

const cases = [
  ["available", "available", 0, 0],
  ["available", "unavailable", 1, 0],
  ["unavailable", "available", 1, 0],
  ["unavailable", "unavailable", 2, 0],
  ["error", "available", 0, 1],
  ["available", "error", 0, 1],
  ["error", "unavailable", 1, 1],
  ["unavailable", "error", 1, 1],
  ["error", "error", 0, 2]
];

for (const [
  soilStatus,
  weatherStatus,
  expectedUnavailable,
  expectedErrors
] of cases) {
  test(`Suelo ${soilStatus}, clima ${weatherStatus}`, () => {
    const input = createInput();

    const stationStatuses = {
      soil: soilStatus,
      weather: weatherStatus
    };

    for (const stationType of STATIONS) {
      if (
        stationStatuses[stationType] !==
        "available"
      ) {
        input[stationType] = null;
      }
    }

    const result =
      analyzeMeasurements({
        ...input,
        stationStatuses
      });

    const unavailableAlerts =
      getAlerts(
        result,
        "RULE-STATION-001"
      );

    const errorAlerts =
      getAlerts(
        result,
        "RULE-STATION-007"
      );

    assert.equal(
      unavailableAlerts.length,
      expectedUnavailable
    );

    assert.equal(
      errorAlerts.length,
      expectedErrors
    );

    for (const stationType of STATIONS) {
      const status =
        stationStatuses[stationType];

      const stationId =
        `${stationType}-01`;

      if (status === "error") {
        const alert = errorAlerts.find(
          (item) =>
            item.id.includes(stationId)
        );

        assert.ok(alert);

        assertErrorAlert(
          alert,
          stationType
        );

        assert.equal(
          unavailableAlerts.some(
            (item) =>
              item.id.includes(stationId)
          ),

          false
        );
      }

      if (status === "unavailable") {
        assert.ok(
          unavailableAlerts.some(
            (item) =>
              item.id.includes(stationId)
          )
        );
      }
    }

    const availableCount =
      Object.values(stationStatuses)
        .filter(
          (status) =>
            status === "available"
        ).length;

    if (availableCount === 0) {
      assert.equal(
        result.dataStatus,
        "unavailable"
      );

      assert.equal(
        result.overallStatus,
        "insufficient_data"
      );
    }

    if (availableCount === 1) {
      assert.equal(
        result.dataStatus,
        "partial"
      );
    }
  });
}

// =============================================
// CONSISTENCIA DEL RESUMEN Y ANÁLISIS
// =============================================

for (const stationType of STATIONS) {
  test(`${stationType}: distingue error de ausencia en el resumen`, () => {
    const input = createInput({
      [stationType]: null,

      stationStatuses: {
        [stationType]: "error"
      }
    });

    const result =
      analyzeMeasurements(input);

    const expected =
      stationType === "soil"
        ? "error de consulta de suelo"
        : "error de consulta meteorológica";

    const incorrect =
      stationType === "soil"
        ? "ausencia de registros de suelo"
        : "ausencia de registros meteorológicos";

    assert.ok(
      result.summary.includes(expected)
    );

    assert.equal(
      result.summary.includes(incorrect),
      false
    );
  });

  test(`${stationType}: conserva las evaluaciones de la otra estación`, () => {
    const otherStation =
      stationType === "soil"
        ? "weather"
        : "soil";

    const input = createInput();

    const normal =
      analyzeMeasurements(input);

    const partial =
      analyzeMeasurements({
        ...input,

        [stationType]: null,

        stationStatuses: {
          [stationType]: "error"
        }
      });

    assert.deepEqual(
      partial.assessments.filter(
        (item) =>
          item.stationType === otherStation
      ),

      normal.assessments.filter(
        (item) =>
          item.stationType === otherStation
      )
    );

    assert.equal(
      partial.alerts.some(
        (alert) =>
          alert.category === "combined"
      ),

      false
    );
  });

  test(`${stationType}: genera recomendación de disponibilidad`, () => {
    const result =
      analyzeMeasurements(
        createInput({
          [stationType]: null,

          stationStatuses: {
            [stationType]: "error"
          }
        })
      );

    assert.ok(
      result.recommendations.some(
        (item) =>
          item.id === "REC-MONITORING-001"
      )
    );
  });
}

// =============================================
// CONSOLIDACIÓN DE RECOMENDACIONES
// =============================================

test("Dos errores no duplican la misma recomendación", () => {
  const result =
    analyzeMeasurements(
      createInput({
        soil: null,
        weather: null,

        stationStatuses: {
          soil: "error",
          weather: "error"
        }
      })
    );

  assert.equal(
    getAlerts(
      result,
      "RULE-STATION-007"
    ).length,

    2
  );

  const recommendations =
    result.recommendations.filter(
      (item) =>
        item.id === "REC-MONITORING-001"
    );

  assert.equal(
    recommendations.length,
    1
  );
});

// =============================================
// MEDICIONES DESACTUALIZADAS
// =============================================

for (const stationType of STATIONS) {
  test(`${stationType}: diferencia datos desactualizados de errores`, () => {
    const input = createInput();

    input[stationType].measuredAt =
      new Date(
        Date.parse(input.evaluatedAt) -
        3600000
      ).toISOString();

    const result =
      analyzeMeasurements({
        ...input,

        stationStatuses: {
          [stationType]: "stale"
        }
      });

    assert.equal(
      getAlerts(
        result,
        "RULE-STATION-007"
      ).length,

      0
    );

    assert.ok(
      getAlerts(
        result,
        "RULE-STATION-002"
      ).some(
        (alert) =>
          alert.id.includes(
            `${stationType}-01`
          )
      )
    );
  });
}

// =============================================
// ESTADOS INCORRECTOS
// =============================================

for (const [name, stationStatuses] of [
  ["null", null],
  ["arreglo", []],
  ["cadena", "error"],
  ["número", 123],
  ["booleano", true],

  [
    "estación desconocida",
    { unknown: "error" }
  ],

  [
    "estado desconocido",
    { soil: "unknown" }
  ],

  [
    "estado nulo",
    { weather: null }
  ],

  [
    "estado como arreglo",
    { soil: ["available"] }
  ]
]) {
  test(`Rechaza estados incorrectos: ${name}`, () => {
    assert.throws(
      () => analyzeMeasurements(
        createInput({
          stationStatuses
        })
      ),

      TypeError
    );
  });
}

// =============================================
// CONSISTENCIA ENTRE MEDICIÓN Y ESTADO
// =============================================

for (const stationType of STATIONS) {
  for (const status of [
    "available",
    "stale"
  ]) {
    test(`${stationType}: rechaza ${status} sin medición`, () => {
      assert.throws(
        () => analyzeMeasurements(
          createInput({
            [stationType]: null,

            stationStatuses: {
              [stationType]: status
            }
          })
        ),

        TypeError
      );
    });
  }

  for (const status of [
    "unavailable",
    "error"
  ]) {
    test(`${stationType}: rechaza ${status} con medición`, () => {
      assert.throws(
        () => analyzeMeasurements(
          createInput({
            stationStatuses: {
              [stationType]: status
            }
          })
        ),

        TypeError
      );
    });
  }
}

// =============================================
// INTEGRIDAD DE LOS DATOS
// =============================================

test("No modifica las mediciones ni estados recibidos", () => {
  const input = createInput({
    soil: null,

    stationStatuses: {
      soil: "error",
      weather: "available"
    }
  });

  const original =
    structuredClone(input);

  analyzeMeasurements(input);

  assert.deepEqual(
    input,
    original
  );
});