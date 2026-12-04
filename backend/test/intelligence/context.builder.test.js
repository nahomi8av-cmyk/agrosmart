import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  analyzeMeasurements
} from "../../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

import {
  resolveContextRequirements
} from "../../src/intelligence/chat/context-requirements.js";

import {
  buildChatContext
} from "../../src/intelligence/chat/context.builder.js";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const EVALUATED_AT =
  "2026-12-02T14:01:00.000Z";

const scenarios = JSON.parse(
  await readFile(
    new URL(
      "../../../database/mock/scenarios.json",
      import.meta.url
    ),
    "utf8"
  )
);

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function getScenario(id = "MOCK-04") {
  const scenario = scenarios.find(
    (item) => item.id === id
  );

  assert.ok(
    scenario,
    `No se encontro el escenario ${id}`
  );

  return structuredClone(scenario);
}

function analyzeScenario(scenario) {
  return analyzeMeasurements({
    soil: scenario.soil,

    weather: scenario.weather,

    evaluatedAt: scenario.evaluatedAt,

    plantConfig: {
      ...getPlantConfig("mock"),

      referenceMode: scenario.referenceMode
    }
  });
}

function resolve(message, history = []) {
  return resolveContextRequirements({
    message,

    history,

    evaluatedAt: EVALUATED_AT
  });
}

function createContext(
  message = "Como esta mi planta?",
  scenarioId = "MOCK-04",
  overrides = {}
) {
  const scenario = getScenario(scenarioId);

  const requirements = resolveContextRequirements({
    message,

    evaluatedAt: scenario.evaluatedAt
  });

  const analysis = analyzeScenario(scenario);

  return buildChatContext({
    requirements,

    source: "mock",

    analysis,

    ...overrides
  });
}

function hasLimitation(context, code) {
  return context.limitations.some(
    (item) => item.code === code
  );
}

function findMeasurement(context, variable) {
  return context.measurements.find(
    (item) => item.variable === variable
  );
}

// =============================================
// ESCENARIOS ORIGINALES
// =============================================

const scenarioCases = [
  ["MOCK-01", "normal", "complete", 0, 0],

  ["MOCK-02", "attention", "complete", 1, 1],

  ["MOCK-03", "attention", "complete", 1, 1],

  ["MOCK-04", "attention", "complete", 3, 2],

  ["MOCK-05", "attention", "complete", 4, 3],

  ["MOCK-06", "insufficient_data", "partial", 1, 1],

  ["MOCK-07", "insufficient_data", "partial", 2, 1],

  ["MOCK-08", "insufficient_data", "unavailable", 2, 1],

  ["MOCK-09", "insufficient_data", "partial", 1, 1],

  ["MOCK-10", "normal", "complete", 0, 0],

  ["MOCK-11", "attention", "complete", 3, 3],

  ["MOCK-12", "insufficient_data", "complete", 2, 1]
];

for (const [
  id,
  overallStatus,
  dataStatus,
  alerts,
  recommendations
] of scenarioCases) {
  test(`Context builder: conserva el escenario ${id}`, () => {
    const scenario = getScenario(id);

    const analysis = analyzeScenario(scenario);

    const requirements = resolveContextRequirements({
      message: "Como esta mi planta?",

      evaluatedAt: scenario.evaluatedAt
    });

    const input = {
      requirements,

      source: "mock",

      analysis
    };

    const snapshot = structuredClone(input);

    const context = buildChatContext(input);

    assert.equal(
      context.source,
      "mock"
    );

    assert.equal(
      context.evaluatedAt,
      scenario.evaluatedAt
    );

    assert.equal(
      context.analysis.overallStatus,
      overallStatus
    );

    assert.equal(
      context.analysis.dataStatus,
      dataStatus
    );

    assert.equal(
      context.analysis.referenceMode,
      analysis.referenceMode
    );

    assert.equal(
      context.analysis.summary,
      analysis.summary
    );

    assert.equal(
      context.measurements.length,
      13
    );

    assert.equal(
      context.alerts.length,
      alerts
    );

    assert.equal(
      context.recommendations.length,
      recommendations
    );

    assert.deepEqual(
      context.alerts.map((item) => item.id),

      analysis.alerts.map((item) => item.id)
    );

    assert.deepEqual(
      context.recommendations,

      analysis.recommendations
    );

    assert.equal(
      context.historical,
      null
    );

    assert.ok(
      hasLimitation(
        context,
        "SIMULATED_DATA"
      )
    );

    assert.deepEqual(
      input,
      snapshot
    );

    assert.deepEqual(
      context,
      buildChatContext(input)
    );
  });
}

// =============================================
// CONSERVACIÓN DE RESULTADOS ACUMULADOS
// =============================================

test("Context builder: conserva los resultados acumulados de los 12 escenarios", () => {
  const totals = {
    measurements: 0,

    alerts: 0,

    recommendations: 0
  };

  for (const scenario of scenarios) {
    const context = createContext(
      "Como esta mi planta?",
      scenario.id
    );

    totals.measurements +=
      context.measurements.length;

    totals.alerts +=
      context.alerts.length;

    totals.recommendations +=
      context.recommendations.length;
  }

  assert.deepEqual(totals, {
    measurements: 156,

    alerts: 20,

    recommendations: 15
  });
});

// =============================================
// CONFIGURACIÓN DE LA PLANTA
// =============================================

test("Context builder: conserva la identidad de la planta monitoreada", () => {
  const context = createContext();

  assert.deepEqual(context.plant, {
    id: "plant-01",

    commonName: null,

    scientificName: null,

    substrate: null,

    environment: null,

    containerType: "pot"
  });

  assert.ok(
    hasLimitation(
      context,
      "PLANT_NOT_IDENTIFIED"
    )
  );
});

// =============================================
// SELECCIÓN DE INFORMACIÓN
// =============================================

const selectionCases = [
  {
    message: "Hola AgroBot",

    measurements: 0,

    alerts: 0,

    recommendations: 0,

    analysis: false
  },
  {
    message: "Que puedes hacer?",

    measurements: 0,

    alerts: 0,

    recommendations: 0,

    analysis: false
  },
  {
    message: "Que significa el PH?",

    measurements: 0,

    alerts: 0,

    recommendations: 0,

    analysis: false
  },
  {
    message: "Como esta mi planta?",

    measurements: 13,

    alerts: 3,

    recommendations: 2,

    analysis: true
  },
  {
    message: "Cual es la humedad del suelo?",

    measurements: 1,

    alerts: 0,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Cual es la temperatura?",

    measurements: 2,

    alerts: 0,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Cuales son las mediciones del suelo?",

    measurements: 7,

    alerts: 0,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Cuales son las mediciones meteorologicas?",

    measurements: 6,

    alerts: 0,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Cuales son los nutrientes NPK?",

    measurements: 3,

    alerts: 0,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Que alertas hay?",

    measurements: 13,

    alerts: 3,

    recommendations: 0,

    analysis: true
  },
  {
    message: "Necesito regar mi planta?",

    measurements: 13,

    alerts: 3,

    recommendations: 2,

    analysis: true
  },
  {
    message:
      "Cual es la humedad del suelo y necesito regar?",

    measurements: 13,

    alerts: 3,

    recommendations: 2,

    analysis: true
  },
  {
    message: "Texto sin intencion identificada",

    measurements: 13,

    alerts: 3,

    recommendations: 2,

    analysis: true
  }
];

for (const item of selectionCases) {
  test(
    `Context builder: selecciona informacion para "${item.message}"`,

    () => {
      const context = createContext(
        item.message
      );

      assert.equal(
        context.measurements.length,
        item.measurements
      );

      assert.equal(
        context.alerts.length,
        item.alerts
      );

      assert.equal(
        context.recommendations.length,
        item.recommendations
      );

      assert.equal(
        context.analysis !== null,
        item.analysis
      );

      assert.equal(
        context.historical,
        null
      );
    }
  );
}

// =============================================
// MEDICIONES ESPECÍFICAS
// =============================================

test("Context builder: conserva la humedad del suelo con su referencia", () => {
  const context = createContext(
    "Cual es la humedad del suelo?"
  );

  assert.equal(
    context.measurements.length,
    1
  );

  const measurement = context.measurements[0];

  assert.equal(
    measurement.variable,
    "soilMoisture"
  );

  assert.equal(
    measurement.stationType,
    "soil"
  );

  assert.equal(measurement.value, 24);

  assert.equal(measurement.unit, "%");

  assert.equal(measurement.status, "warning");

  assert.equal(
    measurement.measuredAt,
    "2026-12-02T14:00:00.000Z"
  );

  assert.deepEqual(
    measurement.reference,

    {
      min: 30,

      max: 60,

      unit: "%",

      isDemo: true
    }
  );

  assert.equal(
    context.analysis.summary,
    null
  );
});

test("Context builder: distingue las temperaturas del suelo y del ambiente", () => {
  const context = createContext(
    "Cual es la temperatura?"
  );

  assert.deepEqual(
    context.measurements.map(
      (item) => item.variable
    ),

    [
      "soilTemperature",
      "airTemperature"
    ]
  );

  assert.equal(
    findMeasurement(context, "soilTemperature").value,
    20.7
  );

  assert.equal(
    findMeasurement(context, "airTemperature").value,
    32
  );
});

test("Context builder: conserva el pH sin inventar unidades", () => {
  const context = createContext(
    "Cual es el PH?"
  );

  const measurement = findMeasurement(
    context,
    "ph"
  );

  assert.equal(
    measurement.value,
    6.48
  );

  assert.equal(
    measurement.unit,
    null
  );

  assert.equal(
    measurement.reference.unit,
    null
  );
});

test("Context builder: conserva una precipitación de cero como valor válido", () => {
  const context = createContext(
    "Cual es la precipitacion?"
  );

  const measurement = findMeasurement(
    context,
    "rainfall"
  );

  assert.equal(
    measurement.value,
    0
  );

  assert.equal(
    measurement.unit,
    "mm"
  );

  assert.equal(
    measurement.status,
    "no_reference"
  );

  assert.equal(
    measurement.reference,
    null
  );
});

// =============================================
// LIMITACIONES DEL CONOCIMIENTO
// =============================================

test("Context builder: identifica referencias sintéticas de demostración", () => {
  const context = createContext(
    "Como esta mi planta?",
    "MOCK-04"
  );

  assert.ok(
    hasLimitation(
      context,
      "DEMO_REFERENCES"
    )
  );

  assert.equal(
    context.analysis.referenceMode,
    "demo"
  );
});

test("Context builder: identifica datos parciales", () => {
  const context = createContext(
    "Como esta mi planta?",
    "MOCK-06"
  );

  assert.equal(
    context.analysis.dataStatus,
    "partial"
  );

  assert.ok(
    hasLimitation(
      context,
      "PARTIAL_DATA"
    )
  );

  assert.ok(
    hasLimitation(
      context,
      "MEASUREMENT_UNAVAILABLE"
    )
  );
});

test("Context builder: conserva la antigüedad de las mediciones", () => {
  const context = createContext(
    "Cual es la humedad del suelo?",
    "MOCK-08"
  );

  const measurement = findMeasurement(
    context,
    "soilMoisture"
  );

  assert.equal(
    measurement.status,
    "stale"
  );

  assert.equal(
    measurement.measuredAt,
    "2026-12-02T13:31:00.000Z"
  );

  assert.ok(
    context.limitations.some(
      (item) =>
        item.code === "MEASUREMENT_UNAVAILABLE" &&
        item.variable === "soilMoisture" &&
        item.status === "stale"
    )
  );
});

test("Context builder: reconoce datos no disponibles", () => {
  const context = createContext(
    "Como esta mi planta?",
    "MOCK-08"
  );

  assert.equal(
    context.analysis.dataStatus,
    "unavailable"
  );

  assert.equal(
    context.analysis.overallStatus,
    "insufficient_data"
  );

  assert.ok(
    hasLimitation(
      context,
      "UNAVAILABLE_DATA"
    )
  );
});

test("Context builder: conserva mediciones sin referencias aplicables", () => {
  const context = createContext(
    "Es normal el PH de mi planta?",
    "MOCK-12"
  );

  const measurement = findMeasurement(
    context,
    "ph"
  );

  assert.equal(
    measurement.value,
    6.48
  );

  assert.equal(
    measurement.status,
    "no_reference"
  );

  assert.equal(
    measurement.reference,
    null
  );

  assert.equal(
    context.analysis.referenceMode,
    "unavailable"
  );

  assert.ok(
    hasLimitation(
      context,
      "REFERENCES_UNAVAILABLE"
    )
  );

  assert.equal(
    hasLimitation(
      context,
      "DEMO_REFERENCES"
    ),
    false
  );
});

test("Context builder: reconoce la ausencia del análisis solicitado", () => {
  const context = createContext(
    "Como esta mi planta?",
    "MOCK-04",

    {
      analysis: null
    }
  );

  assert.equal(context.analysis, null);

  assert.deepEqual(context.measurements, []);

  assert.deepEqual(context.alerts, []);

  assert.deepEqual(context.recommendations, []);

  assert.ok(
    hasLimitation(
      context,
      "ANALYSIS_UNAVAILABLE"
    )
  );
});

test("Context builder: rechaza análisis correspondientes a otro instante", () => {
  const analysis = analyzeScenario(
    getScenario()
  );

  analysis.evaluatedAt =
    "2026-12-01T14:01:00.000Z";

  const context = createContext(
    "Como esta mi planta?",
    "MOCK-04",

    {
      analysis
    }
  );

  assert.equal(
    context.analysis,
    null
  );

  assert.deepEqual(
    context.measurements,
    []
  );

  assert.ok(
    hasLimitation(
      context,
      "ANALYSIS_TIME_MISMATCH"
    )
  );
});

test("Context builder: no utiliza referencias demo con fuente Supabase", () => {
  const context = createContext(
    "Como esta mi planta?",
    "MOCK-04",

    {
      source: "supabase"
    }
  );

  assert.equal(
    context.source,
    "supabase"
  );

  assert.equal(
    context.analysis,
    null
  );

  assert.deepEqual(
    context.measurements,
    []
  );

  assert.ok(
    hasLimitation(
      context,
      "ANALYSIS_UNAVAILABLE"
    )
  );

  assert.equal(
    hasLimitation(
      context,
      "SIMULATED_DATA"
    ),
    false
  );
});

test("Context builder: reconoce periodos históricos incompatibles", () => {
  const context = createContext(
    "Historial de humedad del suelo de los ultimos 15 dias"
  );

  assert.equal(
    context.historical,
    null
  );

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_PERIOD_UNSUPPORTED"
    )
  );
});

test("Context builder: reconoce la ausencia del historial solicitado", () => {
  const context = createContext(
    "Promedio de humedad del suelo de los ultimos 7 dias"
  );

  assert.equal(
    context.historical.period,
    "7d"
  );

  assert.equal(
    context.historical.stations.soil.status,
    "unavailable"
  );

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_UNAVAILABLE"
    )
  );
});

// =============================================
// HISTORIAL SINTÉTICO
// =============================================

function createHistory() {
  const records = Array.from(
    { length: 20 },

    (_, index) => ({
      id: `history-test-${index + 1}`,

      stationId: "soil-01",

      stationType: "soil",

      source: "mock",

      measuredAt: new Date(
        Date.parse("2026-12-02T12:00:00.000Z") +
        index * 300000
      ).toISOString(),

      measurements: {
        soilMoisture: 20 + index,

        ph: 6.5
      },

      units: {
        soilMoisture: "%",

        ph: null
      },

      quality: {
        soilMoisture: "valid",

        ph: "valid"
      },

      metadata: {
        privateField: "PRIVATE-HISTORY-TEST"
      }
    })
  );

  return {
    soil: {
      data: {
        stationType: "soil",

        records,

        statistics: [
          {
            variable: "soilMoisture",

            unit: "%",

            min: 20,

            max: 39,

            average: 29.5,

            validCount: 20,

            discardedCount: 0
          },
          {
            variable: "ph",

            unit: null,

            min: 6.5,

            max: 6.5,

            average: 6.5,

            validCount: 20,

            discardedCount: 0
          }
        ]
      },

      meta: {
        source: "mock",

        period: "7d",

        from: "2026-11-25T14:01:00.000Z",

        to: EVALUATED_AT,

        returnedCount: 20,

        truncated: true,

        statisticsScope: "returned_records"
      }
    }
  };
}

function createHistoricalContext(
  historyByStation = createHistory(),

  message =
    "Promedio de humedad del suelo de los ultimos 7 dias"
) {
  return buildChatContext({
    requirements: resolve(message),

    source: "mock",

    historyByStation
  });
}

// =============================================
// CONSTRUCCIÓN DEL CONTEXTO HISTÓRICO
// =============================================

test("Context builder: conserva estadísticas históricas y selecciona una muestra", () => {
  const history = createHistory();

  const snapshot = structuredClone(history);

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    context.historical.period,
    "7d"
  );

  assert.equal(
    context.historical.periodResolution,
    "explicit"
  );

  assert.equal(
    station.status,
    "available"
  );

  assert.deepEqual(
    station.variables,
    ["soilMoisture"]
  );

  assert.equal(
    station.returnedCount,
    20
  );

  assert.equal(
    station.sampleCount,
    12
  );

  assert.equal(
    station.sample.length,
    12
  );

  assert.equal(
    station.truncated,
    true
  );

  assert.equal(
    station.statisticsScope,
    "returned_records"
  );

  assert.equal(
    station.sampleMethod,
    "uniform_by_record_index"
  );

  assert.equal(
    station.statistics.length,
    1
  );

  assert.deepEqual(
    station.statistics[0],

    {
      variable: "soilMoisture",

      label: "Humedad del suelo",

      unit: "%",

      min: 20,

      max: 39,

      average: 29.5,

      validCount: 20,

      discardedCount: 0
    }
  );

  assert.equal(
    station.sample[0].measurements[0].value,
    20
  );

  assert.equal(
    station.sample.at(-1).measurements[0].value,
    39
  );

  for (const record of station.sample) {
    assert.equal(
      record.measurements.length,
      1
    );

    assert.equal(
      record.measurements[0].variable,
      "soilMoisture"
    );
  }

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_TRUNCATED"
    )
  );

  assert.ok(
    !JSON.stringify(context).includes(
      "PRIVATE-HISTORY-TEST"
    )
  );

  assert.deepEqual(
    history,
    snapshot
  );

  assert.deepEqual(
    context,
    createHistoricalContext(history)
  );
});

test("Context builder: conserva las fechas de cobertura histórica", () => {
  const context = createHistoricalContext();

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.from,
    "2026-11-25T14:01:00.000Z"
  );

  assert.equal(
    station.to,
    EVALUATED_AT
  );

  assert.equal(
    station.firstMeasuredAt,
    "2026-12-02T12:00:00.000Z"
  );

  assert.equal(
    station.lastMeasuredAt,
    "2026-12-02T13:35:00.000Z"
  );
});

test("Context builder: ordena registros históricos sin modificar la entrada", () => {
  const history = createHistory();

  history.soil.data.records.reverse();

  const snapshot = structuredClone(history);

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.status,
    "available"
  );

  const timestamps = station.sample.map(
    (item) => item.measuredAt
  );

  assert.deepEqual(
    timestamps,
    [...timestamps].sort()
  );

  assert.deepEqual(
    history,
    snapshot
  );
});

test("Context builder: conserva todos los registros cuando hay menos de doce", () => {
  const history = createHistory();

  history.soil.data.records =
    history.soil.data.records.slice(0, 5);

  history.soil.data.statistics = [
    {
      variable: "soilMoisture",

      unit: "%",

      min: 20,

      max: 24,

      average: 22,

      validCount: 5,

      discardedCount: 0
    }
  ];

  history.soil.meta.returnedCount = 5;

  history.soil.meta.truncated = false;

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.status,
    "available"
  );

  assert.equal(
    station.sampleCount,
    5
  );

  assert.equal(
    station.statistics[0].average,
    22
  );

  assert.equal(
    hasLimitation(
      context,
      "HISTORY_TRUNCATED"
    ),
    false
  );
});

test("Context builder: comunica el periodo histórico predeterminado", () => {
  const context = createHistoricalContext(
    createHistory(),

    "Cual fue el promedio de humedad del suelo?"
  );

  assert.equal(
    context.historical.period,
    "7d"
  );

  assert.equal(
    context.historical.periodResolution,
    "default"
  );

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_PERIOD_DEFAULT"
    )
  );
});

test("Context builder: comunica el periodo histórico aproximado", () => {
  const context = createHistoricalContext(
    createHistory(),

    "Promedio de humedad del suelo de esta semana"
  );

  assert.equal(
    context.historical.period,
    "7d"
  );

  assert.equal(
    context.historical.periodResolution,
    "approximate"
  );

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_PERIOD_APPROXIMATE"
    )
  );
});

// =============================================
// COMPATIBILIDAD DEL HISTORIAL
// =============================================

const incompatibleHistoryCases = [
  {
    name: "fuente incompatible",

    modify(history) {
      history.soil.meta.source =
        "supabase";
    }
  },
  {
    name: "estación incompatible",

    modify(history) {
      history.soil.data.stationType =
        "weather";
    }
  },
  {
    name: "periodo incompatible",

    modify(history) {
      history.soil.meta.period =
        "30d";
    }
  },
  {
    name: "registro de otra fuente",

    modify(history) {
      history.soil.data.records[0].source =
        "supabase";
    }
  },
  {
    name: "registro de otra estación",

    modify(history) {
      history.soil.data.records[0].stationType =
        "weather";
    }
  },
  {
    name: "registro fuera del intervalo por fecha final",

    modify(history) {
      history.soil.data.records[0].measuredAt =
        EVALUATED_AT;
    }
  },
  {
    name: "registro anterior al intervalo",

    modify(history) {
      history.soil.data.records[0].measuredAt =
        "2026-11-01T12:00:00.000Z";
    }
  },
  {
    name: "fecha final incorrecta",

    modify(history) {
      history.soil.meta.to =
        "2026-12-02T14:02:00.000Z";
    }
  },
  {
    name: "cantidad de registros inconsistente",

    modify(history) {
      history.soil.meta.returnedCount =
        100;
    }
  },
  {
    name: "alcance estadístico desconocido",

    modify(history) {
      history.soil.meta.statisticsScope =
        "unknown";
    }
  }
];

for (const item of incompatibleHistoryCases) {
  test(
    `Context builder: rechaza historial con ${item.name}`,

    () => {
      const history = createHistory();

      item.modify(history);

      const context = createHistoricalContext(
        history
      );

      const station =
        context.historical.stations.soil;

      assert.equal(
        station.status,
        "unavailable"
      );

      assert.deepEqual(
        station.statistics,
        []
      );

      assert.deepEqual(
        station.sample,
        []
      );

      assert.ok(
        hasLimitation(
          context,
          "HISTORY_UNAVAILABLE"
        )
      );
    }
  );
}

// =============================================
// CALIDAD DE INFORMACIÓN HISTÓRICA
// =============================================

test("Context builder: reconoce un periodo sin registros", () => {
  const history = createHistory();

  history.soil.data.records = [];

  history.soil.data.statistics = [];

  history.soil.meta.returnedCount = 0;

  history.soil.meta.truncated = false;

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.status,
    "empty"
  );

  assert.deepEqual(
    station.statistics,
    []
  );

  assert.deepEqual(
    station.sample,
    []
  );

  assert.ok(
    hasLimitation(
      context,
      "HISTORY_UNAVAILABLE"
    )
  );
});

test("Context builder: no presenta mediciones históricas inválidas como valores utilizables", () => {
  const history = createHistory();

  for (const record of history.soil.data.records) {
    record.measurements.soilMoisture = null;

    record.quality.soilMoisture = "invalid";
  }

  history.soil.data.statistics = [
    {
      variable: "soilMoisture",

      unit: "%",

      min: null,

      max: null,

      average: null,

      validCount: 0,

      discardedCount: 20
    }
  ];

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.status,
    "available"
  );

  assert.equal(
    station.statistics[0].average,
    null
  );

  assert.equal(
    station.statistics[0].validCount,
    0
  );

  for (const record of station.sample) {
    assert.equal(
      record.measurements[0].value,
      null
    );

    assert.equal(
      record.measurements[0].quality,
      "invalid"
    );
  }
});

test("Context builder: no transforma mediciones históricas faltantes en cero", () => {
  const history = createHistory();

  for (const record of history.soil.data.records) {
    record.measurements.soilMoisture = null;

    record.quality.soilMoisture = "missing";
  }

  history.soil.data.statistics = [
    {
      variable: "soilMoisture",

      unit: "%",

      min: null,

      max: null,

      average: null,

      validCount: 0,

      discardedCount: 20
    }
  ];

  const context = createHistoricalContext(
    history
  );

  const station =
    context.historical.stations.soil;

  assert.equal(
    station.status,
    "available"
  );

  assert.equal(
    station.statistics[0].average,
    null
  );

  for (const record of station.sample) {
    assert.equal(
      record.measurements[0].value,
      null
    );

    assert.equal(
      record.measurements[0].quality,
      "missing"
    );
  }
});

// =============================================
// ESCENARIO COMPLEJO
// =============================================

function createComplexScenario() {
  const scenario = getScenario("MOCK-01");

  Object.assign(
    scenario.soil.measurements,

    {
      soilMoisture: 10,

      ph: 8.5,

      electricalConductivity: 3,

      nitrogen: 20
    }
  );

  Object.assign(
    scenario.weather.measurements,

    {
      airTemperature: 32,

      windSpeed: 35,

      airHumidity: 25
    }
  );

  return scenario;
}

function createComplexInput() {
  const scenario = createComplexScenario();

  const requirements = resolveContextRequirements({
    message: "Que recomendaciones tienes?",

    evaluatedAt: scenario.evaluatedAt
  });

  return {
    requirements,

    source: "mock",

    analysis: analyzeScenario(scenario)
  };
}

test("Context builder: conserva el escenario complejo", () => {
  const context = buildChatContext(
    createComplexInput()
  );

  assert.equal(
    context.analysis.overallStatus,
    "critical"
  );

  assert.equal(
    context.analysis.dataStatus,
    "complete"
  );

  assert.equal(
    context.measurements.length,
    13
  );

  assert.equal(
    context.alerts.length,
    12
  );

  assert.equal(
    context.recommendations.length,
    7
  );

  assert.equal(
    context.alerts.filter(
      (item) => item.category === "combined"
    ).length,

    5
  );

  assert.equal(
    context.alerts.filter(
      (item) => item.severity === "critical"
    ).length,

    5
  );

  assert.equal(
    context.recommendations.filter(
      (item) => item.priority === "high"
    ).length,

    5
  );

  assert.equal(
    context.recommendations.filter(
      (item) => item.priority === "medium"
    ).length,

    2
  );
});

test("Context builder: conserva las recomendaciones consolidadas de riego", () => {
  const context = buildChatContext(
    createComplexInput()
  );

  const watering = context.recommendations.find(
    (item) => item.id === "REC-WATERING-001"
  );

  assert.ok(watering);

  assert.equal(
    watering.priority,
    "high"
  );

  assert.equal(
    watering.relatedAlertIds.length,
    5
  );

  assert.equal(
    new Set(watering.relatedAlertIds).size,
    5
  );
});

test("Context builder: conserva las precauciones nutricionales", () => {
  const context = buildChatContext(
    createComplexInput()
  );

  const recommendation =
    context.recommendations.find(
      (item) =>
        item.id === "REC-NUTRIENTS-001"
    );

  assert.ok(recommendation);

  assert.equal(
    recommendation.priority,
    "medium"
  );

  assert.match(
    recommendation.description,
    /Precauci[oó]n/i
  );

  assert.match(
    recommendation.description,
    /conductividad el[eé]ctrica/i
  );
});

test("Context builder: conserva las relaciones bidireccionales del escenario complejo", () => {
  const context = buildChatContext(
    createComplexInput()
  );

  for (const recommendation of context.recommendations) {
    for (const alertId of recommendation.relatedAlertIds) {
      const alert = context.alerts.find(
        (item) => item.id === alertId
      );

      assert.ok(alert);

      assert.ok(
        alert.recommendationIds.includes(
          recommendation.id
        )
      );
    }
  }

  for (const alert of context.alerts) {
    for (const recommendationId of alert.recommendationIds) {
      const recommendation =
        context.recommendations.find(
          (item) => item.id === recommendationId
        );

      assert.ok(recommendation);

      assert.ok(
        recommendation.relatedAlertIds.includes(
          alert.id
        )
      );
    }
  }
});

// =============================================
// INTEGRIDAD Y PROYECCIÓN DEL CONTEXTO
// =============================================

test("Context builder: excluye propiedades privadas de los objetos de entrada", () => {
  const input = createComplexInput();

  input.requirements.privateField =
    "PRIVATE-REQUIREMENTS";

  input.analysis.privateField =
    "PRIVATE-ANALYSIS";

  input.analysis.assessments[0].privateField =
    "PRIVATE-ASSESSMENT";

  input.analysis.alerts[0].privateField =
    "PRIVATE-ALERT";

  input.analysis.recommendations[0].privateField =
    "PRIVATE-RECOMMENDATION";

  const context = buildChatContext(input);

  assert.ok(
    !JSON.stringify(context).includes(
      "PRIVATE-"
    )
  );
});

test("Context builder: no modifica la entrada y devuelve objetos independientes", () => {
  const input = createComplexInput();

  const snapshot = structuredClone(input);

  const context = buildChatContext(input);

  assert.deepEqual(
    input,
    snapshot
  );

  context.measurements[0].reference.min =
    -999;

  context.alerts[0].recommendationIds.push(
    "TEST-ONLY"
  );

  context.recommendations[0].relatedAlertIds.push(
    "TEST-ONLY"
  );

  context.requirements.variables.push(
    "TEST-ONLY"
  );

  assert.deepEqual(
    input,
    snapshot
  );

  assert.deepEqual(
    buildChatContext(input),

    buildChatContext(snapshot)
  );
});

test("Context builder: conserva el contrato principal del contexto", () => {
  const context = createContext();

  assert.deepEqual(
    Object.keys(context).sort(),

    [
      "source",
      "evaluatedAt",
      "plant",
      "requirements",
      "analysis",
      "measurements",
      "alerts",
      "recommendations",
      "historical",
      "limitations"
    ].sort()
  );

  assert.ok(
    !Object.hasOwn(
      context.requirements,
      "evaluatedAt"
    )
  );
});

// =============================================
// VALIDACIÓN DE ENTRADAS
// =============================================

const validRequirements = resolve(
  "Como esta mi planta?"
);

const invalidCases = [
  {
    name: "fuente desconocida",

    options: {
      source: "unknown"
    }
  },
  {
    name: "fuente nula",

    options: {
      source: null
    }
  },
  {
    name: "requerimientos nulos",

    options: {
      requirements: null
    }
  },
  {
    name: "requerimientos incompletos",

    options: {
      requirements: {}
    }
  },
  {
    name: "historial nulo",

    options: {
      historyByStation: null
    }
  },
  {
    name: "historial como arreglo",

    options: {
      historyByStation: []
    }
  },
  {
    name: "intención desconocida",

    options: {
      requirements: {
        ...validRequirements,

        intents: ["unknown-intention"]
      }
    }
  },
  {
    name: "variable desconocida",

    options: {
      requirements: {
        ...validRequirements,

        variables: ["unknown-variable"]
      }
    }
  },
  {
    name: "estación desconocida",

    options: {
      requirements: {
        ...validRequirements,

        stationTypes: ["unknown-station"]
      }
    }
  },
  {
    name: "bandera no booleana",

    options: {
      requirements: {
        ...validRequirements,

        includeLatest: "true"
      }
    }
  },
  {
    name: "fecha inválida",

    options: {
      requirements: {
        ...validRequirements,

        evaluatedAt: "invalid-date"
      }
    }
  },
  {
    name: "periodo histórico desconocido",

    options: {
      requirements: {
        ...validRequirements,

        historyPeriod: "15d"
      }
    }
  },
  {
    name: "historial solicitado sin periodo",

    options: {
      requirements: {
        ...validRequirements,

        includeHistory: true,

        historyPeriod: null
      }
    }
  }
];

for (const item of invalidCases) {
  test(
    `Context builder: rechaza ${item.name}`,

    () => {
      assert.throws(() => {
        buildChatContext({
          requirements: validRequirements,

          source: "mock",

          ...item.options
        });
      });
    }
  );
}