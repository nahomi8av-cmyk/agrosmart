import test from "node:test";
import assert from "node:assert/strict";

import {
  spawnSync
} from "node:child_process";

import {
  fileURLToPath
} from "node:url";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const SCRIPT_PATH = fileURLToPath(
  new URL(
    "../../scripts/preview-gemini.js",
    import.meta.url
  )
);

const PROJECT_ROOT = fileURLToPath(
  new URL(
    "../../../",
    import.meta.url
  )
);

const PROCESS_TIMEOUT = 10000;

const MAX_BUFFER = 5 * 1024 * 1024;

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function runPreview(
  args = [],

  {
    input = ""
  } = {}
) {
  const childEnv = {
    ...process.env,

    AI_ENABLED: "false",

    AI_PROVIDER: "gemini",

    GEMINI_API_KEY: "",

    AI_API_KEY: "",

    NO_COLOR: "1"
  };

  // Eliminar FORCE_COLOR heredado para evitar
  // conflictos con NO_COLOR en el proceso hijo.

  delete childEnv.FORCE_COLOR;

  const result = spawnSync(
    process.execPath,

    [
      SCRIPT_PATH,

      ...args
    ],

    {
      cwd: PROJECT_ROOT,

      encoding: "utf8",

      input,

      timeout: PROCESS_TIMEOUT,

      maxBuffer: MAX_BUFFER,

      windowsHide: true,

      env: childEnv
    }
  );

  if (result.error) {
    throw result.error;
  }

  return {
    status: result.status,

    signal: result.signal,

    stdout: result.stdout ?? "",

    stderr: result.stderr ?? ""
  };
}

function assertSuccessful(result) {
  assert.equal(
    result.status,

    0,

    result.stderr || result.stdout
  );

  assert.equal(
    result.signal,

    null
  );

  assert.equal(
    result.stderr.trim(),

    ""
  );
}

function assertFailed(result) {
  assert.equal(
    result.status,

    1
  );

  assert.equal(
    result.signal,

    null
  );

  assert.ok(
    result.stderr.trim().length > 0
  );
}

function runJson(args) {
  const result = runPreview([
    ...args,

    "--json"
  ]);

  assertSuccessful(result);

  return JSON.parse(
    result.stdout
  );
}

function inspectContext(
  message,

  args = []
) {
  return runJson([
    "--context",

    `--message=${message}`,

    ...args
  ]);
}

function simulateResponse(
  message,

  args = []
) {
  return runJson([
    "--simulate",

    `--message=${message}`,

    ...args
  ]);
}

function hasLimitation(result, code) {
  return result.summary.limitations.includes(
    code
  );
}

function assertRelatedIdentifiers(result) {
  assert.deepEqual(
    result.relatedAlerts.map(
      (item) => item.id
    ).sort(),

    [...result.response.relatedAlertIds].sort()
  );

  assert.deepEqual(
    result.relatedRecommendations.map(
      (item) => item.id
    ).sort(),

    [...result.response.relatedRecommendationIds].sort()
  );
}

// =============================================
// AYUDA Y LISTADO DE ESCENARIOS
// =============================================

test("Preview Gemini: muestra las instrucciones de uso", () => {
  const result = runPreview([
    "--help"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /AGROSMART - DEMOSTRACION DE AGROBOT/
  );

  for (const option of [
    "--help",
    "--list",
    "--scenario",
    "--message",
    "--interactive",
    "--simulate",
    "--context",
    "--json",
    "--complex",
    "--history-demo"
  ]) {
    assert.ok(
      result.stdout.includes(option),

      `No se encontro la opcion ${option}`
    );
  }
});

test("Preview Gemini: muestra los doce escenarios originales", () => {
  const result = runPreview([
    "--list"
  ]);

  assertSuccessful(result);

  for (let index = 1; index <= 12; index++) {
    const id =
      `MOCK-${String(index).padStart(2, "0")}`;

    assert.ok(
      result.stdout.includes(id),

      `No se encontro el escenario ${id}`
    );
  }

  const matches = result.stdout.match(
    /MOCK-\d{2}/g
  );

  assert.equal(
    new Set(matches).size,

    12
  );
});

test("Preview Gemini: incluye el escenario complejo en el listado", () => {
  const result = runPreview([
    "--list"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /DEMO-COMPLEX/
  );
});

// =============================================
// INSPECCIÓN DEL CONTEXTO
// =============================================

const contextCases = [
  {
    message: "Hola AgroBot",

    measurements: 0,

    alerts: 0,

    recommendations: 0
  },
  {
    message: "Que significa el PH?",

    measurements: 0,

    alerts: 0,

    recommendations: 0
  },
  {
    message: "Cual es la humedad del suelo?",

    measurements: 1,

    alerts: 0,

    recommendations: 0
  },
  {
    message: "Como esta mi planta?",

    measurements: 13,

    alerts: 3,

    recommendations: 2
  },
  {
    message: "Que alertas hay?",

    measurements: 13,

    alerts: 3,

    recommendations: 0
  },
  {
    message: "Necesito regar mi planta?",

    measurements: 13,

    alerts: 3,

    recommendations: 2
  }
];

for (const item of contextCases) {
  test(
    `Preview Gemini: inspecciona el contexto para "${item.message}"`,

    () => {
      const result = inspectContext(
        item.message
      );

      assert.equal(
        result.message,

        item.message
      );

      assert.equal(
        result.summary.mode,

        "context"
      );

      assert.equal(
        result.summary.source,

        "mock"
      );

      assert.equal(
        result.summary.scenario,

        "MOCK-04"
      );

      assert.equal(
        result.summary.measurements,

        item.measurements
      );

      assert.equal(
        result.summary.alerts,

        item.alerts
      );

      assert.equal(
        result.summary.recommendations,

        item.recommendations
      );

      assert.equal(
        result.context.measurements.length,

        item.measurements
      );

      assert.equal(
        result.context.alerts.length,

        item.alerts
      );

      assert.equal(
        result.context.recommendations.length,

        item.recommendations
      );

      assert.ok(
        result.promptSize.systemInstruction > 0
      );

      assert.ok(
        result.promptSize.contents > 0
      );

      assert.equal(
        Object.hasOwn(result, "response"),

        false
      );
    }
  );
}

test("Preview Gemini: muestra la inspección en formato legible", () => {
  const result = runPreview([
    "--context",

    "--message=Cual es la humedad del suelo?"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /CONTEXTO INTELIGENTE/
  );

  assert.match(
    result.stdout,

    /TAMANO DEL PROMPT/
  );

  assert.match(
    result.stdout,

    /Inspeccion completada sin consultar Gemini/
  );
});

test("Preview Gemini: conserva el contrato de salida de la inspección", () => {
  const result = inspectContext(
    "Como esta mi planta?"
  );

  assert.deepEqual(
    Object.keys(result).sort(),

    [
      "message",
      "summary",
      "requirements",
      "context",
      "promptSize"
    ].sort()
  );
});

test("Preview Gemini: admite identificadores de escenario en minúsculas", () => {
  const result = inspectContext(
    "Como esta mi planta?",

    [
      "--scenario=mock-04"
    ]
  );

  assert.equal(
    result.summary.scenario,

    "MOCK-04"
  );
});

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
  scenario,
  overallStatus,
  dataStatus,
  alerts,
  recommendations
] of scenarioCases) {
  test(
    `Preview Gemini: conserva los resultados de ${scenario}`,

    () => {
      const result = inspectContext(
        "Como esta mi planta?",

        [
          `--scenario=${scenario}`
        ]
      );

      assert.equal(
        result.summary.scenario,

        scenario
      );

      assert.equal(
        result.summary.overallStatus,

        overallStatus
      );

      assert.equal(
        result.summary.dataStatus,

        dataStatus
      );

      assert.equal(
        result.summary.measurements,

        13
      );

      assert.equal(
        result.summary.alerts,

        alerts
      );

      assert.equal(
        result.summary.recommendations,

        recommendations
      );

      assert.equal(
        result.summary.referenceMode,

        scenario === "MOCK-12"
          ? "unavailable"
          : "demo"
      );

      assert.ok(
        hasLimitation(
          result,

          "SIMULATED_DATA"
        )
      );
    }
  );
}

// =============================================
// PROVEEDOR SIMULADO
// =============================================

test("Preview Gemini: genera una respuesta utilizando el proveedor simulado", () => {
  const result = simulateResponse(
    "Necesito regar mi planta?"
  );

  assert.equal(
    result.summary.mode,

    "simulated"
  );

  assert.equal(
    result.response.provider,

    "gemini"
  );

  assert.equal(
    result.response.model,

    "simulated-test-model"
  );

  assert.match(
    result.response.answer,

    /Respuesta de prueba local/
  );

  assert.equal(
    result.response.relatedAlertIds.length,

    3
  );

  assert.equal(
    result.response.relatedRecommendationIds.length,

    2
  );

  assertRelatedIdentifiers(result);
});

test("Preview Gemini: conserva el contrato JSON de una respuesta", () => {
  const result = simulateResponse(
    "Necesito regar mi planta?"
  );

  assert.deepEqual(
    Object.keys(result).sort(),

    [
      "message",
      "summary",
      "response",
      "relatedAlerts",
      "relatedRecommendations",
      "durationMs"
    ].sort()
  );

  assert.deepEqual(
    Object.keys(result.response).sort(),

    [
      "answer",
      "relatedAlertIds",
      "relatedRecommendationIds",
      "provider",
      "model"
    ].sort()
  );

  assert.ok(
    Number.isInteger(result.durationMs)
  );

  assert.ok(
    result.durationMs >= 0
  );
});

test("Preview Gemini: conserva una medición específica en el modo simulado", () => {
  const result = simulateResponse(
    "Cual es la humedad del suelo?"
  );

  assert.equal(
    result.summary.measurements,

    1
  );

  assert.match(
    result.response.answer,

    /Humedad del suelo: 24\s*%/
  );

  assert.deepEqual(
    result.response.relatedAlertIds,

    []
  );

  assert.deepEqual(
    result.response.relatedRecommendationIds,

    []
  );
});

test("Preview Gemini: admite consultas sin datos de las estaciones", () => {
  const result = simulateResponse(
    "Que significa el PH?"
  );

  assert.equal(
    result.summary.measurements,

    0
  );

  assert.equal(
    result.summary.overallStatus,

    null
  );

  assert.deepEqual(
    result.relatedAlerts,

    []
  );

  assert.deepEqual(
    result.relatedRecommendations,

    []
  );

  assert.match(
    result.response.answer,

    /Respuesta de prueba local/
  );
});

test("Preview Gemini: muestra una respuesta simulada en formato legible", () => {
  const result = runPreview([
    "--simulate",

    "--message=Necesito regar mi planta?"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /RESPUESTA:/
  );

  assert.match(
    result.stdout,

    /ALERTAS RELACIONADAS/
  );

  assert.match(
    result.stdout,

    /RECOMENDACIONES RELACIONADAS/
  );

  assert.match(
    result.stdout,

    /Modelo: simulated-test-model/
  );

  assert.match(
    result.stdout,

    /Resultado: OK/
  );
});

test("Preview Gemini: no expone la credencial ficticia del cliente simulado", () => {
  const result = runPreview([
    "--simulate",

    "--json",

    "--message=Como esta mi planta?"
  ]);

  assertSuccessful(result);

  assert.ok(
    !result.stdout.includes("local-test-key")
  );

  assert.ok(
    !result.stderr.includes("local-test-key")
  );
});

// =============================================
// ESCENARIO COMPLEJO
// =============================================

test("Preview Gemini: inspecciona el escenario complejo", () => {
  const result = inspectContext(
    "Que recomendaciones tienes?",

    [
      "--complex"
    ]
  );

  assert.equal(
    result.summary.scenario,

    "DEMO-COMPLEX"
  );

  assert.equal(
    result.summary.overallStatus,

    "critical"
  );

  assert.equal(
    result.summary.measurements,

    13
  );

  assert.equal(
    result.summary.alerts,

    12
  );

  assert.equal(
    result.summary.recommendations,

    7
  );

  assert.equal(
    result.context.alerts.filter(
      (item) => item.category === "combined"
    ).length,

    5
  );
});

test("Preview Gemini: conserva las recomendaciones del escenario complejo", () => {
  const result = simulateResponse(
    "Que recomendaciones tienes?",

    [
      "--complex"
    ]
  );

  assert.equal(
    result.summary.scenario,

    "DEMO-COMPLEX"
  );

  assert.equal(
    result.relatedAlerts.length,

    12
  );

  assert.equal(
    result.relatedRecommendations.length,

    7
  );

  assert.equal(
    result.relatedRecommendations.filter(
      (item) => item.priority === "high"
    ).length,

    5
  );

  assert.equal(
    result.relatedRecommendations.filter(
      (item) => item.priority === "medium"
    ).length,

    2
  );

  assertRelatedIdentifiers(result);
});

test("Preview Gemini: conserva la precaución nutricional en la salida JSON", () => {
  const result = simulateResponse(
    "Que recomendaciones tienes?",

    [
      "--complex"
    ]
  );

  const recommendation =
    result.relatedRecommendations.find(
      (item) =>
        item.id === "REC-NUTRIENTS-001"
    );

  assert.ok(recommendation);

  assert.match(
    recommendation.description,

    /Precauci[oó]n/i
  );

  assert.match(
    recommendation.description,

    /conductividad el[eé]ctrica/i
  );
});

// =============================================
// INFORMACIÓN HISTÓRICA
// =============================================

test("Preview Gemini: incorpora el historial sintético solicitado", () => {
  const result = inspectContext(
    "Promedio de humedad del suelo de los ultimos 7 dias",

    [
      "--history-demo"
    ]
  );

  const station =
    result.context.historical.stations.soil;

  assert.equal(
    result.summary.historyPeriod,

    "7d"
  );

  assert.deepEqual(
    result.summary.variables,

    [
      "soilMoisture"
    ]
  );

  assert.equal(
    station.status,

    "available"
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
    station.statistics[0].average,

    29.5
  );

  assert.equal(
    station.statistics[0].min,

    20
  );

  assert.equal(
    station.statistics[0].max,

    39
  );

  assert.equal(
    station.statisticsScope,

    "returned_records"
  );

  assert.ok(
    hasLimitation(
      result,

      "HISTORY_TRUNCATED"
    )
  );
});

test("Preview Gemini: reconoce cuando no se proporciona historial", () => {
  const result = inspectContext(
    "Promedio de humedad del suelo de los ultimos 7 dias"
  );

  const station =
    result.context.historical.stations.soil;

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
      result,

      "HISTORY_UNAVAILABLE"
    )
  );
});

test("Preview Gemini: no sustituye un periodo histórico incompatible", () => {
  const result = inspectContext(
    "Historial de humedad del suelo de los ultimos 15 dias",

    [
      "--history-demo"
    ]
  );

  assert.equal(
    result.summary.historyPeriod,

    null
  );

  assert.equal(
    result.requirements.periodResolution,

    "unsupported"
  );

  assert.equal(
    result.context.historical,

    null
  );

  assert.ok(
    hasLimitation(
      result,

      "HISTORY_PERIOD_UNSUPPORTED"
    )
  );
});

test("Preview Gemini: utiliza el periodo predeterminado en una consulta histórica", () => {
  const result = inspectContext(
    "Cual fue el promedio de humedad del suelo?",

    [
      "--history-demo"
    ]
  );

  assert.equal(
    result.summary.historyPeriod,

    "7d"
  );

  assert.equal(
    result.requirements.periodResolution,

    "default"
  );

  assert.ok(
    hasLimitation(
      result,

      "HISTORY_PERIOD_DEFAULT"
    )
  );

  assert.equal(
    result.context.historical.stations.soil.statistics[0].average,

    29.5
  );
});

test("Preview Gemini: no utiliza el historial sintético de humedad para otras variables", () => {
  const result = inspectContext(
    "Promedio de PH de los ultimos 7 dias",

    [
      "--history-demo"
    ]
  );

  assert.deepEqual(
    result.summary.variables,

    [
      "ph"
    ]
  );

  assert.equal(
    result.context.historical.stations.soil.status,

    "unavailable"
  );

  assert.ok(
    hasLimitation(
      result,

      "HISTORY_UNAVAILABLE"
    )
  );
});

test("Preview Gemini: no presenta historial de siete días como historial de 24 horas", () => {
  const result = inspectContext(
    "Promedio de humedad del suelo de las ultimas 24 horas",

    [
      "--history-demo"
    ]
  );

  assert.equal(
    result.summary.historyPeriod,

    "24h"
  );

  assert.equal(
    result.context.historical.stations.soil.status,

    "unavailable"
  );
});

test("Preview Gemini: conserva el promedio histórico en la respuesta simulada", () => {
  const result = simulateResponse(
    "Promedio de humedad del suelo de los ultimos 7 dias",

    [
      "--history-demo"
    ]
  );

  assert.match(
    result.response.answer,

    /Promedio de Humedad del suelo: 29\.5\s*%/
  );

  assert.match(
    result.response.answer,

    /HISTORY_TRUNCATED/
  );

  assert.deepEqual(
    result.response.relatedAlertIds,

    []
  );

  assert.deepEqual(
    result.response.relatedRecommendationIds,

    []
  );
});

// =============================================
// MODO INTERACTIVO
// =============================================

function runInteractive(lines, args = []) {
  return runPreview(
    [
      "--simulate",

      "--interactive",

      ...args
    ],

    {
      input: [...lines, ""].join("\n")
    }
  );
}

function countResponses(output) {
  return (
    output.match(/Resultado: OK/g) ?? []
  ).length;
}

function extractHistoryCounts(output) {
  return Array.from(
    output.matchAll(
      /historyMessages\s*│\s*(\d+)/g
    ),

    (match) => Number(match[1])
  );
}

test("Preview Gemini: recupera el contexto durante una conversación", () => {
  const result = runInteractive(
    [
      "Cual es la humedad del suelo?",

      "Y cual fue su promedio?",

      "/status",

      "/exit"
    ],

    [
      "--history-demo"
    ]
  );

  assertSuccessful(result);

  assert.equal(
    countResponses(result.stdout),

    2
  );

  assert.match(
    result.stdout,

    /Humedad del suelo: 24\s*%/
  );

  assert.match(
    result.stdout,

    /Promedio de Humedad del suelo: 29\.5\s*%/
  );

  assert.match(
    result.stdout,

    /Historial conversacional utilizado: Si/
  );

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      4
    ]
  );

  assert.match(
    result.stdout,

    /Sesion de AgroBot finalizada/
  );
});

test("Preview Gemini: permite limpiar el historial conversacional", () => {
  const result = runInteractive([
    "Cual es la humedad del suelo?",

    "/status",

    "/reset",

    "/status",

    "/exit"
  ]);

  assertSuccessful(result);

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      2,

      0
    ]
  );

  assert.match(
    result.stdout,

    /Historial conversacional limpiado/
  );

  assert.equal(
    countResponses(result.stdout),

    1
  );
});

test("Preview Gemini: conserva únicamente los últimos diez mensajes", () => {
  const result = runInteractive([
    "Hola AgroBot",

    "Cual es el PH?",

    "Cual es la humedad del suelo?",

    "Cual es la temperatura ambiental?",

    "Cual es la luminosidad?",

    "Cual es la velocidad del viento?",

    "/status",

    "/exit"
  ]);

  assertSuccessful(result);

  assert.equal(
    countResponses(result.stdout),

    6
  );

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      10
    ]
  );
});

test("Preview Gemini: muestra la ayuda interactiva sin generar respuestas", () => {
  const result = runInteractive([
    "/help",

    "/status",

    "/exit"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /Comandos disponibles/
  );

  assert.equal(
    countResponses(result.stdout),

    0
  );

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      0
    ]
  );
});

test("Preview Gemini: rechaza mensajes interactivos demasiado largos", () => {
  const result = runInteractive([
    "a".repeat(1001),

    "/status",

    "/exit"
  ]);

  assertSuccessful(result);

  assert.match(
    result.stdout,

    /La pregunta no debe superar 1000 caracteres/
  );

  assert.equal(
    countResponses(result.stdout),

    0
  );

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      0
    ]
  );
});

test("Preview Gemini: ignora líneas vacías en el modo interactivo", () => {
  const result = runInteractive([
    "",

    "   ",

    "/status",

    "/exit"
  ]);

  assertSuccessful(result);

  assert.equal(
    countResponses(result.stdout),

    0
  );

  assert.deepEqual(
    extractHistoryCounts(result.stdout),

    [
      0
    ]
  );
});

// =============================================
// COMANDOS DE FINALIZACIÓN
// =============================================

const exitCommands = [
  "/exit",

  "exit",

  "/salir",

  "salir",

  "EXIT",

  "SALIR"
];

for (const command of exitCommands) {
  test(
    `Preview Gemini: finaliza la sesión con "${command}"`,

    () => {
      const result = runInteractive([
        command
      ]);

      assertSuccessful(result);

      assert.match(
        result.stdout,

        /Sesion de AgroBot finalizada/
      );

      assert.equal(
        countResponses(result.stdout),

        0
      );
    }
  );
}

// =============================================
// ARGUMENTOS INVÁLIDOS
// =============================================

const invalidArgumentCases = [
  {
    name: "ausencia de argumentos",

    args: []
  },
  {
    name: "argumento desconocido",

    args: [
      "--unknown"
    ]
  },
  {
    name: "escenario inexistente",

    args: [
      "--scenario=MOCK-99",

      "--message=Hola"
    ]
  },
  {
    name: "mensaje vacío",

    args: [
      "--message="
    ]
  },
  {
    name: "mensaje demasiado largo",

    args: [
      `--message=${"a".repeat(1001)}`
    ]
  },
  {
    name: "escenario vacío",

    args: [
      "--scenario=",

      "--message=Hola"
    ]
  },
  {
    name: "escenarios duplicados",

    args: [
      "--scenario=MOCK-01",

      "--scenario=MOCK-04",

      "--message=Hola"
    ]
  },
  {
    name: "mensajes duplicados",

    args: [
      "--message=Hola",

      "--message=Otra pregunta"
    ]
  },
  {
    name: "banderas duplicadas",

    args: [
      "--simulate",

      "--simulate",

      "--message=Hola"
    ]
  },
  {
    name: "escenario complejo y escenario original",

    args: [
      "--complex",

      "--scenario=MOCK-04",

      "--message=Hola"
    ]
  },
  {
    name: "modo interactivo y mensaje individual",

    args: [
      "--interactive",

      "--message=Hola"
    ]
  },
  {
    name: "modo interactivo y salida JSON",

    args: [
      "--interactive",

      "--json"
    ]
  },
  {
    name: "modo interactivo e inspección",

    args: [
      "--interactive",

      "--context"
    ]
  },
  {
    name: "inspección y simulación simultáneas",

    args: [
      "--context",

      "--simulate",

      "--message=Hola"
    ]
  },
  {
    name: "ayuda combinada con otras operaciones",

    args: [
      "--help",

      "--list"
    ]
  },
  {
    name: "listado combinado con una consulta",

    args: [
      "--list",

      "--message=Hola"
    ]
  }
];

for (const item of invalidArgumentCases) {
  test(
    `Preview Gemini: rechaza ${item.name}`,

    () => {
      const result = runPreview(
        item.args
      );

      assertFailed(result);

      assert.equal(
        countResponses(result.stdout),

        0
      );

      assert.ok(
        !result.stderr.includes(
          "local-test-key"
        )
      );
    }
  );
}

// =============================================
// PROVEEDOR REAL DESHABILITADO
// =============================================

test("Preview Gemini: controla el error del proveedor deshabilitado", () => {
  const result = runPreview([
    "--message=Hola AgroBot"
  ]);

  assertFailed(result);

  const error = JSON.parse(
    result.stderr.trim()
  );

  assert.equal(
    error.name,

    "GeminiProviderError"
  );

  assert.equal(
    error.code,

    "AI_DISABLED"
  );

  assert.equal(
    error.retryable,

    false
  );

  assert.equal(
    countResponses(result.stdout),

    0
  );
});

test("Preview Gemini: finaliza una conversación cuando el proveedor está deshabilitado", () => {
  const result = runPreview(
    [
      "--interactive"
    ],

    {
      input:
        "Hola AgroBot\n" +
        "Cual es el PH?\n" +
        "/exit\n"
    }
  );

  assertFailed(result);

  assert.match(
    result.stderr,

    /AI_DISABLED/
  );

  assert.match(
    result.stdout,

    /La sesion finalizo por un problema del proveedor/
  );

  assert.match(
    result.stdout,

    /Sesion de AgroBot finalizada/
  );

  assert.equal(
    countResponses(result.stdout),

    0
  );
});