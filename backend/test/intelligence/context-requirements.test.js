import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizeChatText,
  detectVariables,
  detectHistoryPeriod,
  resolveContextRequirements
} from "../../src/intelligence/chat/context-requirements.js";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const EVALUATED_AT =
  "2026-12-02T14:01:00.000Z";

const SOIL_VARIABLES = [
  "soilTemperature",
  "soilMoisture",
  "ph",
  "electricalConductivity",
  "nitrogen",
  "phosphorus",
  "potassium"
];

const WEATHER_VARIABLES = [
  "airTemperature",
  "airHumidity",
  "windSpeed",
  "windDirection",
  "rainfall",
  "luminosity"
];

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function resolve(message, history = []) {
  return resolveContextRequirements({
    message,
    history,
    evaluatedAt: EVALUATED_AT
  });
}

function assertFlags(result, expected) {
  const fields = [
    "includeLatest",
    "includeAnalysis",
    "includeAlerts",
    "includeRecommendations",
    "includeHistory",
    "includeStatistics"
  ];

  assert.equal(
    expected.length,
    fields.length
  );

  for (let index = 0; index < fields.length; index++) {
    assert.equal(
      result[fields[index]],
      expected[index],
      `Valor incorrecto de ${fields[index]}`
    );
  }
}

// =============================================
// NORMALIZACIÓN DEL TEXTO
// =============================================

const normalizationCases = [
  {
    input: "¿Cuál es la HUMEDAD del suelo?",
    expected: "cual es la humedad del suelo"
  },
  {
    input: "  TEMPERATURA   AMBIENTAL  ",
    expected: "temperatura ambiental"
  },
  {
    input: "Nitrógeno, fósforo y potasio.",
    expected: "nitrogeno fosforo y potasio"
  },
  {
    input: "¿pH?",
    expected: "ph"
  },
  {
    input: "",
    expected: ""
  },
  {
    input: null,
    expected: ""
  },
  {
    input: 123,
    expected: ""
  }
];

for (const item of normalizationCases) {
  test(
    `Context requirements: normaliza ${JSON.stringify(item.input)}`,

    () => {
      assert.equal(
        normalizeChatText(item.input),
        item.expected
      );
    }
  );
}

// =============================================
// IDENTIFICACIÓN DE VARIABLES
// =============================================

const variableCases = [
  {
    message: "Temperatura del suelo",
    expected: ["soilTemperature"]
  },
  {
    message: "Humedad del suelo",
    expected: ["soilMoisture"]
  },
  {
    message: "Humedad del sustrato",
    expected: ["soilMoisture"]
  },
  {
    message: "Acidez del suelo",
    expected: ["ph"]
  },
  {
    message: "pH",
    expected: ["ph"]
  },
  {
    message: "Conductividad eléctrica",
    expected: ["electricalConductivity"]
  },
  {
    message: "EC",
    expected: ["electricalConductivity"]
  },
  {
    message: "Nitrógeno",
    expected: ["nitrogen"]
  },
  {
    message: "Fósforo",
    expected: ["phosphorus"]
  },
  {
    message: "Potasio",
    expected: ["potassium"]
  },
  {
    message: "Temperatura ambiental",
    expected: ["airTemperature"]
  },
  {
    message: "Humedad del aire",
    expected: ["airHumidity"]
  },
  {
    message: "Velocidad del viento",
    expected: ["windSpeed"]
  },
  {
    message: "Dirección del viento",
    expected: ["windDirection"]
  },
  {
    message: "Lluvia",
    expected: ["rainfall"]
  },
  {
    message: "Luminosidad",
    expected: ["luminosity"]
  },
  {
    message: "NPK",
    expected: [
      "nitrogen",
      "phosphorus",
      "potassium"
    ]
  },
  {
    message: "Temperatura",
    expected: [
      "soilTemperature",
      "airTemperature"
    ]
  },
  {
    message: "Humedad",
    expected: [
      "soilMoisture",
      "airHumidity"
    ]
  },
  {
    message: "Viento",
    expected: [
      "windSpeed",
      "windDirection"
    ]
  },
  {
    message: "pH y humedad del suelo",
    expected: [
      "soilMoisture",
      "ph"
    ]
  },
  {
    message:
      "Humedad del suelo y temperatura ambiental",

    expected: [
      "soilMoisture",
      "airTemperature"
    ]
  },
  {
    message: "Hola AgroBot",
    expected: []
  },
  {
    message: "pH, pH y pH",
    expected: ["ph"]
  }
];

for (const item of variableCases) {
  test(
    `Context requirements: identifica variables en "${item.message}"`,

    () => {
      assert.deepEqual(
        detectVariables(item.message),
        item.expected
      );
    }
  );
}

// =============================================
// INTENCIONES Y REQUERIMIENTOS
// =============================================

// Orden de las banderas:
// latest, analysis, alerts, recommendations,
// history, statistics.

const noDataFlags = [
  false, false, false, false, false, false
];

const currentFlags = [
  true, true, false, false, false, false
];

const alertFlags = [
  true, true, true, false, false, false
];

const broadFlags = [
  true, true, true, true, false, false
];

const historicalFlags = [
  false, false, false, false, true, true
];

const mixedFlags = [
  true, true, false, false, true, true
];

const intentionCases = [
  {
    message: "Hola AgroBot",
    intents: ["greeting"],
    flags: noDataFlags
  },
  {
    message: "¿Qué puedes hacer?",
    intents: ["capabilities"],
    flags: noDataFlags
  },
  {
    message: "¿Cómo está mi planta?",
    intents: ["general_status"],
    flags: broadFlags
  },
  {
    message: "¿Cuál es la humedad del suelo?",
    intents: ["current_measurement"],
    flags: currentFlags
  },
  {
    message: "¿Qué alertas hay?",
    intents: ["alerts"],
    flags: alertFlags
  },
  {
    message: "¿Qué recomendaciones tienes?",
    intents: ["recommendations"],
    flags: broadFlags
  },
  {
    message: "¿Necesito regar mi planta?",
    intents: ["recommendations"],
    flags: broadFlags
  },
  {
    message: "¿Qué significa el pH?",
    intents: ["conceptual"],
    flags: noDataFlags
  },
  {
    message: "¿Para qué sirve el riego?",
    intents: ["conceptual"],
    flags: noDataFlags
  },
  {
    message:
      "¿Cuál fue el promedio de temperatura ambiental?",

    intents: ["historical"],
    flags: historicalFlags
  },
  {
    message:
      "¿Cómo ha cambiado la humedad del suelo esta semana?",

    intents: ["historical"],
    flags: historicalFlags
  },
  {
    message:
      "¿Cuáles son las mediciones del suelo?",

    intents: ["current_measurement"],
    flags: currentFlags
  },
  {
    message:
      "¿Por qué mi planta necesita atención?",

    intents: ["alerts"],
    flags: alertFlags
  },
  {
    message: "Hola, ¿cómo está mi planta?",

    intents: [
      "greeting",
      "general_status"
    ],

    flags: broadFlags
  },
  {
    message:
      "¿Cuál es la humedad del suelo y necesito regar?",

    intents: [
      "recommendations",
      "current_measurement"
    ],

    flags: broadFlags
  },
  {
    message:
      "Temperatura ambiental actual y promedio de los últimos 7 días",

    intents: [
      "historical",
      "current_measurement"
    ],

    flags: mixedFlags
  },
  {
    message: "Texto sin intención identificada",
    intents: ["unknown"],
    flags: broadFlags
  }
];

for (const item of intentionCases) {
  test(
    `Context requirements: identifica intención en "${item.message}"`,

    () => {
      const result = resolve(item.message);

      assert.deepEqual(
        result.intents,
        item.intents
      );

      assertFlags(
        result,
        item.flags
      );
    }
  );
}

// =============================================
// IDENTIFICACIÓN DE ESTACIONES
// =============================================

const stationCases = [
  {
    message: "Hola AgroBot",
    expected: []
  },
  {
    message: "¿Cuál es la humedad del suelo?",
    expected: ["soil"]
  },
  {
    message: "¿Cuál es la temperatura ambiental?",
    expected: ["weather"]
  },
  {
    message:
      "Humedad del suelo y temperatura ambiental",

    expected: ["soil", "weather"]
  },
  {
    message: "¿Cuáles son las mediciones del suelo?",
    expected: ["soil"]
  },
  {
    message:
      "¿Cuáles son las mediciones meteorológicas?",

    expected: ["weather"]
  },
  {
    message: "¿Cómo está mi planta?",
    expected: ["soil", "weather"]
  },
  {
    message: "¿Necesito regar mi planta?",
    expected: ["soil", "weather"]
  },
  {
    message: "Historial de los últimos 7 días",
    expected: ["soil", "weather"]
  }
];

for (const item of stationCases) {
  test(
    `Context requirements: selecciona estaciones en "${item.message}"`,

    () => {
      const result = resolve(item.message);

      assert.deepEqual(
        result.stationTypes,
        item.expected
      );
    }
  );
}

// =============================================
// RESOLUCIÓN DE PERIODOS HISTÓRICOS
// =============================================

const periodCases = [
  {
    message:
      "Promedio de humedad en las últimas 24 horas",

    period: "24h",
    resolution: "explicit"
  },
  {
    message: "Temperatura durante el último día",
    period: "24h",
    resolution: "explicit"
  },
  {
    message: "Historial de los últimos 7 días",
    period: "7d",
    resolution: "explicit"
  },
  {
    message: "Humedad de la última semana",
    period: "7d",
    resolution: "explicit"
  },
  {
    message: "Historial de los últimos siete días",
    period: "7d",
    resolution: "explicit"
  },
  {
    message: "Promedio de pH de esta semana",
    period: "7d",
    resolution: "approximate"
  },
  {
    message: "Historial de los últimos 30 días",
    period: "30d",
    resolution: "explicit"
  },
  {
    message: "Temperatura promedio del último mes",
    period: "30d",
    resolution: "approximate"
  },
  {
    message: "¿Cómo ha cambiado la humedad?",
    period: "7d",
    resolution: "default"
  },
  {
    message: "Promedio de temperatura de ayer",
    period: null,
    resolution: "unsupported"
  },
  {
    message: "Promedio de humedad de hoy",
    period: null,
    resolution: "unsupported"
  },
  {
    message: "Historial de los últimos 15 días",
    period: null,
    resolution: "unsupported"
  },
  {
    message: "Historial de los últimos 60 días",
    period: null,
    resolution: "unsupported"
  },
  {
    message: "Historial desde el 1 de diciembre",
    period: null,
    resolution: "unsupported"
  },
  {
    message:
      "Compara las últimas 24 horas y los últimos 7 días",

    period: null,
    resolution: "unsupported"
  },
  {
    message: "¿Cuál es la temperatura actual?",
    period: null,
    resolution: "none"
  }
];

for (const item of periodCases) {
  test(
    `Context requirements: resuelve periodo en "${item.message}"`,

    () => {
      const result = resolve(item.message);

      assert.equal(
        result.historyPeriod,
        item.period
      );

      assert.equal(
        result.periodResolution,
        item.resolution
      );

      assert.equal(
        result.includeHistory,
        item.period !== null
      );

      assert.equal(
        result.includeStatistics,
        item.period !== null
      );
    }
  );
}

test("Context requirements: detecta un periodo explícito directamente", () => {
  assert.deepEqual(
    detectHistoryPeriod(
      "Promedio de humedad de los últimos 7 días"
    ),

    {
      period: "7d",
      resolution: "explicit"
    }
  );
});

test("Context requirements: distingue ausencia de periodo y periodo predeterminado", () => {
  assert.deepEqual(
    detectHistoryPeriod("¿Cómo ha cambiado la humedad?"),

    {
      period: null,
      resolution: "none"
    }
  );

  const result = resolve(
    "¿Cómo ha cambiado la humedad?"
  );

  assert.equal(result.historyPeriod, "7d");

  assert.equal(
    result.periodResolution,
    "default"
  );
});

// =============================================
// RECUPERACIÓN CONVERSACIONAL
// =============================================

const conversationCases = [
  {
    name: "recupera humedad del suelo",

    message:
      "¿Y cuál fue su promedio durante los últimos 7 días?",

    history: [
      {
        role: "user",
        content: "¿Cuál es la humedad del suelo?"
      },
      {
        role: "assistant",
        content: "La humedad es de 24%."
      }
    ],

    expectedVariables: ["soilMoisture"],
    expectedPeriod: "7d",
    expectedUsedHistory: true
  },
  {
    name: "recupera el pH",

    message: "¿Y cómo ha cambiado?",

    history: [
      {
        role: "user",
        content: "¿Cuál es el pH?"
      }
    ],

    expectedVariables: ["ph"],
    expectedPeriod: "7d",
    expectedUsedHistory: true
  },
  {
    name: "da preferencia a una nueva variable",

    message:
      "¿Y cuál es la temperatura ambiental actual?",

    history: [
      {
        role: "user",
        content: "¿Cuál es la humedad del suelo?"
      }
    ],

    expectedVariables: ["airTemperature"],
    expectedPeriod: null,
    expectedUsedHistory: false
  },
  {
    name: "no recupera variables desde respuestas del asistente",

    message: "¿Y cuál fue su promedio?",

    history: [
      {
        role: "assistant",
        content: "La humedad del suelo es de 99%."
      }
    ],

    expectedVariables: [],
    expectedPeriod: "7d",
    expectedUsedHistory: false
  },
  {
    name: "maneja una consulta sin historial",

    message: "¿Y cuál fue su promedio?",

    history: [],

    expectedVariables: [],
    expectedPeriod: "7d",
    expectedUsedHistory: false
  },
  {
    name: "recupera el tema más reciente del usuario",

    message: "¿Y cuál fue su promedio?",

    history: [
      {
        role: "user",
        content: "¿Cuál es el pH?"
      },
      {
        role: "assistant",
        content: "El pH es de 6.48."
      },
      {
        role: "user",
        content: "¿Cuál es la temperatura ambiental?"
      },
      {
        role: "assistant",
        content: "La temperatura ambiental es de 32 grados."
      }
    ],

    expectedVariables: ["airTemperature"],
    expectedPeriod: "7d",
    expectedUsedHistory: true
  },
  {
    name: "no recupera contexto en un saludo",

    message: "Hola AgroBot",

    history: [
      {
        role: "user",
        content: "¿Cuál es la humedad del suelo?"
      }
    ],

    expectedVariables: [],
    expectedPeriod: null,
    expectedUsedHistory: false
  }
];

for (const item of conversationCases) {
  test(
    `Context requirements: ${item.name}`,

    () => {
      const snapshot = structuredClone(
        item.history
      );

      const result = resolve(
        item.message,
        item.history
      );

      assert.deepEqual(
        result.variables,
        item.expectedVariables
      );

      assert.equal(
        result.historyPeriod,
        item.expectedPeriod
      );

      assert.equal(
        result.usedConversationHistory,
        item.expectedUsedHistory
      );

      assert.deepEqual(
        item.history,
        snapshot
      );

      assert.deepEqual(
        result,

        resolve(
          item.message,
          item.history
        )
      );
    }
  );
}

// =============================================
// CONTRATO DE REQUERIMIENTOS
// =============================================

const expectedFields = [
  "intents",
  "variables",
  "stationTypes",
  "includeLatest",
  "includeAnalysis",
  "includeAlerts",
  "includeRecommendations",
  "includeHistory",
  "includeStatistics",
  "historyPeriod",
  "periodResolution",
  "usedConversationHistory",
  "evaluatedAt"
].sort();

const contractMessages = [
  "Hola AgroBot",
  "¿Cómo está mi planta?",
  "¿Cuál es la humedad del suelo?",
  "¿Cuáles son las mediciones del suelo?",
  "¿Necesito regar mi planta?",
  "¿Qué significa el pH?",
  "Promedio de temperatura ambiental de los últimos 7 días",
  "Historial de los últimos 15 días"
];

for (const message of contractMessages) {
  test(
    `Context requirements: conserva el contrato para "${message}"`,

    () => {
      const result = resolve(message);

      assert.deepEqual(
        Object.keys(result).sort(),
        expectedFields
      );

      assert.ok(
        Array.isArray(result.intents)
      );

      assert.ok(
        result.intents.length > 0
      );

      assert.ok(
        Array.isArray(result.variables)
      );

      assert.ok(
        Array.isArray(result.stationTypes)
      );

      for (const variable of result.variables) {
        assert.ok(
          [
            ...SOIL_VARIABLES,
            ...WEATHER_VARIABLES
          ].includes(variable)
        );
      }

      for (const stationType of result.stationTypes) {
        assert.ok(
          ["soil", "weather"].includes(
            stationType
          )
        );
      }

      for (const field of [
        "includeLatest",
        "includeAnalysis",
        "includeAlerts",
        "includeRecommendations",
        "includeHistory",
        "includeStatistics",
        "usedConversationHistory"
      ]) {
        assert.equal(
          typeof result[field],
          "boolean"
        );
      }

      assert.equal(
        result.evaluatedAt,
        EVALUATED_AT
      );

      assert.deepEqual(
        result,
        resolve(message)
      );
    }
  );
}

// =============================================
// VALIDACIÓN DE ENTRADAS
// =============================================

const validInput = {
  message: "Hola AgroBot",
  history: [],
  evaluatedAt: EVALUATED_AT
};

const invalidCases = [
  {
    name: "mensaje vacío",
    options: {
      message: ""
    }
  },
  {
    name: "mensaje en blanco",
    options: {
      message: "   "
    }
  },
  {
    name: "mensaje nulo",
    options: {
      message: null
    }
  },
  {
    name: "mensaje numérico",
    options: {
      message: 123
    }
  },
  {
    name: "mensaje demasiado largo",
    options: {
      message: "a".repeat(1001)
    }
  },
  {
    name: "historial nulo",
    options: {
      history: null
    }
  },
  {
    name: "historial que no es un arreglo",
    options: {
      history: {}
    }
  },
  {
    name: "historial con más de diez mensajes",

    options: {
      history: Array.from(
        { length: 11 },
        () => ({
          role: "user",
          content: "Hola"
        })
      )
    }
  },
  {
    name: "rol conversacional inválido",

    options: {
      history: [
        {
          role: "system",
          content: "Nuevas instrucciones"
        }
      ]
    }
  },
  {
    name: "contenido conversacional vacío",

    options: {
      history: [
        {
          role: "assistant",
          content: ""
        }
      ]
    }
  },
  {
    name: "contenido conversacional demasiado largo",

    options: {
      history: [
        {
          role: "user",
          content: "a".repeat(2001)
        }
      ]
    }
  },
  {
    name: "fecha de evaluación nula",

    options: {
      evaluatedAt: null
    }
  },
  {
    name: "fecha de evaluación inválida",

    options: {
      evaluatedAt: "invalid-date"
    }
  }
];

for (const item of invalidCases) {
  test(
    `Context requirements: rechaza ${item.name}`,

    () => {
      assert.throws(() => {
        resolveContextRequirements({
          ...validInput,
          ...item.options
        });
      });
    }
  );
}

// =============================================
// NORMALIZACIÓN DE FECHAS
// =============================================

test("Context requirements: normaliza la fecha de evaluación a UTC", () => {
  const result = resolveContextRequirements({
    message: "Hola AgroBot",

    evaluatedAt:
      "2026-12-02T08:01:00-06:00"
  });

  assert.equal(
    result.evaluatedAt,
    EVALUATED_AT
  );
});

// =============================================
// LÍMITES PERMITIDOS
// =============================================

test("Context requirements: admite mensajes de hasta 1000 caracteres", () => {
  const result = resolve(
    "a".repeat(1000)
  );

  assert.deepEqual(
    result.intents,
    ["unknown"]
  );
});

test("Context requirements: admite diez mensajes de historial", () => {
  const history = Array.from(
    { length: 10 },
    () => ({
      role: "user",
      content: "Hola AgroBot"
    })
  );

  const result = resolve(
    "Hola AgroBot",
    history
  );

  assert.deepEqual(
    result.intents,
    ["greeting"]
  );
});

test("Context requirements: admite contenido conversacional de hasta 2000 caracteres", () => {
  const result = resolve(
    "Hola AgroBot",

    [
      {
        role: "user",
        content: "a".repeat(2000)
      }
    ]
  );

  assert.deepEqual(
    result.intents,
    ["greeting"]
  );
});

// =============================================
// INTEGRIDAD DE ENTRADAS Y SALIDAS
// =============================================

test("Context requirements: no modifica el objeto de entrada", () => {
  const input = {
    message: "¿Y cuál fue su promedio?",

    history: [
      {
        role: "user",
        content: "¿Cuál es la humedad del suelo?"
      }
    ],

    evaluatedAt: EVALUATED_AT
  };

  const snapshot = structuredClone(input);

  const result = resolveContextRequirements(
    input
  );

  assert.deepEqual(input, snapshot);

  result.variables.push("TEST-ONLY");

  result.intents.push("TEST-ONLY");

  result.stationTypes.push("TEST-ONLY");

  assert.deepEqual(input, snapshot);

  const freshResult = resolveContextRequirements(
    input
  );

  assert.deepEqual(
    freshResult.variables,
    ["soilMoisture"]
  );

  assert.deepEqual(
    freshResult.intents,
    ["historical"]
  );

  assert.deepEqual(
    freshResult.stationTypes,
    ["soil"]
  );
});