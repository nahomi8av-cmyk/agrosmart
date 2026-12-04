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

import {
  AGROBOT_SYSTEM_INSTRUCTION
} from "../../src/intelligence/chat/prompt.builder.js";

import {
  createGeminiProvider,
  GeminiProviderError
} from "../../src/intelligence/chat/providers/gemini.provider.js";

import {
  AGROBOT_RESPONSE_SCHEMA,
  ResponseValidationError
} from "../../src/intelligence/chat/response.validator.js";

import {
  generateChatResponse
} from "../../src/intelligence/chat/response.generator.js";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const TEST_API_KEY =
  "private-generator-test-key";

const TEST_MODEL =
  "generator-test-model";

const DEFAULT_MESSAGE =
  "Necesito regar mi planta?";

const ALERT_IDS = Object.freeze({
  soil: "RULE-SOIL-001:soil-01",

  weather: "RULE-WEATHER-001:weather-01",

  combined: "RULE-COMBINED-001:soil-01:weather-01"
});

const RECOMMENDATION_IDS = Object.freeze({
  watering: "REC-WATERING-001",

  weather: "REC-WEATHER-001"
});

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

function createContext(
  message = DEFAULT_MESSAGE,

  {
    scenarioId = "MOCK-04",

    history = []
  } = {}
) {
  const scenario = getScenario(
    scenarioId
  );

  const requirements =
    resolveContextRequirements({
      message,

      history,

      evaluatedAt: scenario.evaluatedAt
    });

  const analysis = requirements.includeAnalysis

    ? analyzeMeasurements({
        soil: scenario.soil,

        weather: scenario.weather,

        evaluatedAt: scenario.evaluatedAt,

        plantConfig: {
          ...getPlantConfig("mock"),

          referenceMode: scenario.referenceMode
        }
      })

    : null;

  return buildChatContext({
    requirements,

    source: "mock",

    analysis
  });
}

function createResponse(overrides = {}) {
  return {
    answer:
      "La humedad simulada del suelo es de 24%.",

    relatedAlertIds: [],

    relatedRecommendationIds: [],

    ...overrides
  };
}

function createTestProvider({
  response = createResponse(),

  sdkResponse,

  error = null,

  enabled = true,

  apiKey = TEST_API_KEY,

  model = TEST_MODEL
} = {}) {
  const requests = [];

  let initializations = 0;

  const provider = createGeminiProvider({
    enabled,

    apiKey,

    model,

    clientFactory() {
      initializations++;

      return {
        models: {
          async generateContent(request) {
            requests.push(request);

            if (error) {
              throw error;
            }

            if (sdkResponse !== undefined) {
              return sdkResponse;
            }

            return {
              text: JSON.stringify(response),

              candidates: [
                {
                  finishReason: "STOP"
                }
              ]
            };
          }
        }
      };
    }
  });

  return {
    provider,

    requests,

    getInitializations() {
      return initializations;
    }
  };
}

function createDirectProvider(result) {
  let calls = 0;

  return {
    provider: {
      isAvailable() {
        return true;
      },

      async generate() {
        calls++;

        return result;
      }
    },

    getCalls() {
      return calls;
    }
  };
}

function createHttpError(status) {
  const error = new Error(
    `Error externo: ${TEST_API_KEY}`
  );

  error.status = status;

  return error;
}

function assertProviderError(
  error,
  expectedCode,
  retryable
) {
  assert.ok(
    error instanceof GeminiProviderError
  );

  assert.equal(
    error.code,
    expectedCode
  );

  if (retryable !== undefined) {
    assert.equal(
      error.retryable,
      retryable
    );
  }

  assert.ok(
    !error.message.includes(TEST_API_KEY)
  );

  assert.ok(
    !JSON.stringify(error).includes(TEST_API_KEY)
  );

  return true;
}

function assertValidationError(
  error,
  expectedCode
) {
  assert.ok(
    error instanceof ResponseValidationError
  );

  assert.equal(
    error.code,
    expectedCode
  );

  assert.equal(
    error.retryable,
    false
  );

  return true;
}

// =============================================
// INTEGRACIÓN COMPLETA
// =============================================

test("Response generator: integra el prompt, proveedor y validador", async () => {
  const context = createContext();

  const response = createResponse({
    answer:
      "La humedad simulada es de 24%. Se recomienda revisar el sustrato.",

    relatedAlertIds: [
      ALERT_IDS.combined,

      ALERT_IDS.soil
    ],

    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering
    ]
  });

  const fixture = createTestProvider({
    response
  });

  const result = await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context,

    provider: fixture.provider
  });

  assert.deepEqual(result, {
    ...response,

    provider: "gemini",

    model: TEST_MODEL
  });

  assert.equal(
    fixture.requests.length,
    1
  );

  assert.equal(
    fixture.getInitializations(),
    1
  );
});

test("Response generator: envía las instrucciones permanentes", async () => {
  const fixture = createTestProvider();

  await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  assert.equal(
    fixture.requests[0].config.systemInstruction,

    AGROBOT_SYSTEM_INSTRUCTION
  );
});

test("Response generator: solicita una respuesta JSON con el esquema definido", async () => {
  const fixture = createTestProvider();

  await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  const request = fixture.requests[0];

  assert.equal(
    request.config.responseMimeType,

    "application/json"
  );

  assert.deepEqual(
    request.config.responseJsonSchema,

    AGROBOT_RESPONSE_SCHEMA
  );

  assert.equal(
    request.model,

    TEST_MODEL
  );
});

test("Response generator: envía íntegramente el contexto seleccionado", async () => {
  const context = createContext();

  const fixture = createTestProvider();

  await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context,

    provider: fixture.provider
  });

  const payload = JSON.parse(
    fixture.requests[0].contents
  );

  assert.equal(
    payload.message,

    DEFAULT_MESSAGE
  );

  assert.deepEqual(
    payload.context,

    context
  );

  assert.deepEqual(
    payload.conversationHistory,

    []
  );
});

test("Response generator: conserva el contrato interno de salida", async () => {
  const fixture = createTestProvider();

  const result = await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  assert.deepEqual(
    Object.keys(result).sort(),

    [
      "answer",
      "relatedAlertIds",
      "relatedRecommendationIds",
      "provider",
      "model"
    ].sort()
  );
});

test("Response generator: normaliza el texto mediante el validador", async () => {
  const fixture = createTestProvider({
    response: createResponse({
      answer:
        "  La humedad simulada es de 24%.  "
    })
  });

  const result = await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  assert.equal(
    result.answer,

    "La humedad simulada es de 24%."
  );
});

test("Response generator: no expone las credenciales del proveedor", async () => {
  const fixture = createTestProvider();

  const result = await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  assert.ok(
    !JSON.stringify(result).includes(
      TEST_API_KEY
    )
  );

  assert.ok(
    !fixture.requests[0].contents.includes(
      TEST_API_KEY
    )
  );

  assert.ok(
    !fixture.requests[0].config.systemInstruction.includes(
      TEST_API_KEY
    )
  );
});

// =============================================
// SELECCIÓN DE CONTEXTO
// =============================================

const selectionCases = [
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

for (const item of selectionCases) {
  test(
    `Response generator: conserva el contexto para "${item.message}"`,

    async () => {
      const context = createContext(
        item.message
      );

      const fixture = createTestProvider({
        response: createResponse({
          answer: "Respuesta local de prueba."
        })
      });

      await generateChatResponse({
        message: item.message,

        context,

        provider: fixture.provider
      });

      assert.equal(
        fixture.requests.length,
        1
      );

      const payload = JSON.parse(
        fixture.requests[0].contents
      );

      assert.equal(
        payload.context.measurements.length,

        item.measurements
      );

      assert.equal(
        payload.context.alerts.length,

        item.alerts
      );

      assert.equal(
        payload.context.recommendations.length,

        item.recommendations
      );
    }
  );
}

// =============================================
// HISTORIAL CONVERSACIONAL
// =============================================

test("Response generator: envía el historial conversacional seleccionado", async () => {
  const history = [
    {
      role: "user",

      content: "Cual es la humedad del suelo?"
    },
    {
      role: "assistant",

      content: "La humedad simulada es de 24%."
    }
  ];

  const message =
    "Y cual fue su promedio?";

  const context = createContext(
    message,

    {
      history
    }
  );

  const fixture = createTestProvider({
    response: createResponse({
      answer:
        "No hay registros históricos disponibles."
    })
  });

  await generateChatResponse({
    message,

    history,

    context,

    provider: fixture.provider
  });

  const payload = JSON.parse(
    fixture.requests[0].contents
  );

  assert.deepEqual(
    payload.conversationHistory,

    history
  );

  assert.deepEqual(
    payload.context.requirements.variables,

    ["soilMoisture"]
  );

  assert.equal(
    payload.context.requirements.usedConversationHistory,

    true
  );

  assert.equal(
    payload.context.historical.period,

    "7d"
  );

  assert.equal(
    payload.context.historical.stations.soil.status,

    "unavailable"
  );
});

test("Response generator: excluye propiedades adicionales del historial", async () => {
  const history = [
    {
      role: "user",

      content: "Cual es el PH?",

      privateField: "PRIVATE-HISTORY"
    }
  ];

  const message = "Y como ha cambiado?";

  const fixture = createTestProvider();

  await generateChatResponse({
    message,

    history,

    context: createContext(
      message,

      {
        history
      }
    ),

    provider: fixture.provider
  });

  const payload = JSON.parse(
    fixture.requests[0].contents
  );

  assert.deepEqual(
    payload.conversationHistory,

    [
      {
        role: "user",

        content: "Cual es el PH?"
      }
    ]
  );

  assert.ok(
    !fixture.requests[0].contents.includes(
      "PRIVATE-HISTORY"
    )
  );
});

// =============================================
// RESPUESTAS VÁLIDAS
// =============================================

const validResponseCases = [
  {
    name: "sin identificadores",

    response: createResponse()
  },
  {
    name: "con una alerta individual",

    response: createResponse({
      relatedAlertIds: [
        ALERT_IDS.soil
      ]
    })
  },
  {
    name: "con una alerta combinada",

    response: createResponse({
      relatedAlertIds: [
        ALERT_IDS.combined
      ],

      relatedRecommendationIds: [
        RECOMMENDATION_IDS.watering,

        RECOMMENDATION_IDS.weather
      ]
    })
  },
  {
    name: "con todos los identificadores disponibles",

    response: createResponse({
      relatedAlertIds: [
        ALERT_IDS.combined,

        ALERT_IDS.soil,

        ALERT_IDS.weather
      ],

      relatedRecommendationIds: [
        RECOMMENDATION_IDS.watering,

        RECOMMENDATION_IDS.weather
      ]
    })
  }
];

for (const item of validResponseCases) {
  test(
    `Response generator: admite una respuesta ${item.name}`,

    async () => {
      const fixture = createTestProvider({
        response: item.response
      });

      const result = await generateChatResponse({
        message: DEFAULT_MESSAGE,

        context: createContext(),

        provider: fixture.provider
      });

      assert.deepEqual(result, {
        ...item.response,

        provider: "gemini",

        model: TEST_MODEL
      });

      assert.equal(
        fixture.requests.length,
        1
      );
    }
  );
}

// =============================================
// PROPAGACIÓN DE ERRORES DEL PROVEEDOR
// =============================================

const providerErrorCases = [
  {
    name: "proveedor deshabilitado",

    options: {
      enabled: false
    },

    code: "AI_DISABLED",

    retryable: false,

    calls: 0
  },
  {
    name: "proveedor sin credenciales",

    options: {
      apiKey: ""
    },

    code: "AI_NOT_CONFIGURED",

    retryable: false,

    calls: 0
  },
  {
    name: "proveedor sin modelo",

    options: {
      model: ""
    },

    code: "AI_NOT_CONFIGURED",

    retryable: false,

    calls: 0
  },
  {
    name: "error de autenticación",

    options: {
      error: createHttpError(401)
    },

    code: "AI_AUTH_ERROR",

    retryable: false,

    calls: 1
  },
  {
    name: "modelo no encontrado",

    options: {
      error: createHttpError(404)
    },

    code: "AI_MODEL_NOT_FOUND",

    retryable: false,

    calls: 1
  },
  {
    name: "cuota agotada",

    options: {
      error: createHttpError(429)
    },

    code: "AI_RATE_LIMIT",

    retryable: true,

    calls: 1
  },
  {
    name: "proveedor no disponible",

    options: {
      error: createHttpError(503)
    },

    code: "AI_UNAVAILABLE",

    retryable: true,

    calls: 1
  },
  {
    name: "tiempo máximo excedido",

    options: {
      error: createHttpError(504)
    },

    code: "AI_TIMEOUT",

    retryable: true,

    calls: 1
  },
  {
    name: "respuesta vacía del proveedor",

    options: {
      sdkResponse: {
        text: ""
      }
    },

    code: "AI_EMPTY_RESPONSE",

    calls: 1
  },
  {
    name: "respuesta truncada",

    options: {
      sdkResponse: {
        text: '{"answer":',

        candidates: [
          {
            finishReason: "MAX_TOKENS"
          }
        ]
      }
    },

    code: "AI_RESPONSE_INCOMPLETE",

    calls: 1
  },
  {
    name: "respuesta bloqueada por seguridad",

    options: {
      sdkResponse: {
        text: "",

        candidates: [
          {
            finishReason: "SAFETY"
          }
        ]
      }
    },

    code: "AI_RESPONSE_INCOMPLETE",

    calls: 1
  }
];

for (const item of providerErrorCases) {
  test(
    `Response generator: propaga ${item.name}`,

    async () => {
      const fixture = createTestProvider(
        item.options
      );

      await assert.rejects(
        () => generateChatResponse({
          message: DEFAULT_MESSAGE,

          context: createContext(),

          provider: fixture.provider
        }),

        (error) => assertProviderError(
          error,

          item.code,

          item.retryable
        )
      );

      assert.equal(
        fixture.requests.length,

        item.calls
      );
    }
  );
}

// =============================================
// PROPAGACIÓN DE ERRORES DEL VALIDADOR
// =============================================

const validationErrorCases = [
  {
    name: "JSON incorrecto",

    text: '{"answer":',

    code: "AI_INVALID_JSON"
  },
  {
    name: "JSON dentro de Markdown",

    text:
      "```json\n" +
      JSON.stringify(createResponse()) +
      "\n```",

    code: "AI_INVALID_JSON"
  },
  {
    name: "estructura incorrecta",

    text: JSON.stringify({
      answer: "Respuesta incompleta."
    }),

    code: "AI_INVALID_RESPONSE_STRUCTURE"
  },
  {
    name: "propiedad adicional",

    text: JSON.stringify(
      createResponse({
        confidence: 0.95
      })
    ),

    code: "AI_INVALID_RESPONSE_STRUCTURE"
  },
  {
    name: "texto vacío",

    text: JSON.stringify(
      createResponse({
        answer: ""
      })
    ),

    code: "AI_INVALID_ANSWER"
  },
  {
    name: "texto demasiado largo",

    text: JSON.stringify(
      createResponse({
        answer: "a".repeat(2001)
      })
    ),

    code: "AI_INVALID_ANSWER"
  },
  {
    name: "identificadores incompatibles",

    text: JSON.stringify(
      createResponse({
        relatedAlertIds: "invalid"
      })
    ),

    code: "AI_INVALID_IDENTIFIERS"
  },
  {
    name: "alerta inexistente",

    text: JSON.stringify(
      createResponse({
        relatedAlertIds: [
          "RULE-UNKNOWN-001:soil-01"
        ]
      })
    ),

    code: "AI_UNKNOWN_ALERT_ID"
  },
  {
    name: "recomendación inexistente",

    text: JSON.stringify(
      createResponse({
        relatedRecommendationIds: [
          "REC-UNKNOWN-001"
        ]
      })
    ),

    code: "AI_UNKNOWN_RECOMMENDATION_ID"
  },
  {
    name: "alerta duplicada",

    text: JSON.stringify(
      createResponse({
        relatedAlertIds: [
          ALERT_IDS.soil,

          ALERT_IDS.soil
        ]
      })
    ),

    code: "AI_DUPLICATE_IDENTIFIER"
  },
  {
    name: "recomendación duplicada",

    text: JSON.stringify(
      createResponse({
        relatedRecommendationIds: [
          RECOMMENDATION_IDS.watering,

          RECOMMENDATION_IDS.watering
        ]
      })
    ),

    code: "AI_DUPLICATE_IDENTIFIER"
  }
];

for (const item of validationErrorCases) {
  test(
    `Response generator: propaga el rechazo de ${item.name}`,

    async () => {
      const fixture = createTestProvider({
        sdkResponse: {
          text: item.text,

          candidates: [
            {
              finishReason: "STOP"
            }
          ]
        }
      });

      await assert.rejects(
        () => generateChatResponse({
          message: DEFAULT_MESSAGE,

          context: createContext(),

          provider: fixture.provider
        }),

        (error) => assertValidationError(
          error,

          item.code
        )
      );

      assert.equal(
        fixture.requests.length,
        1
      );
    }
  );
}

// =============================================
// IDENTIFICADORES FUERA DEL CONTEXTO
// =============================================

test("Response generator: rechaza alertas excluidas de la consulta", async () => {
  const message =
    "Cual es la humedad del suelo?";

  const context = createContext(message);

  assert.equal(
    context.alerts.length,
    0
  );

  const fixture = createTestProvider({
    response: createResponse({
      relatedAlertIds: [
        ALERT_IDS.soil
      ]
    })
  });

  await assert.rejects(
    () => generateChatResponse({
      message,

      context,

      provider: fixture.provider
    }),

    (error) => assertValidationError(
      error,

      "AI_UNKNOWN_ALERT_ID"
    )
  );
});

test("Response generator: rechaza recomendaciones excluidas de la consulta", async () => {
  const message =
    "Que alertas hay?";

  const context = createContext(message);

  assert.equal(
    context.alerts.length,
    3
  );

  assert.equal(
    context.recommendations.length,
    0
  );

  const fixture = createTestProvider({
    response: createResponse({
      relatedAlertIds: [
        ALERT_IDS.soil
      ],

      relatedRecommendationIds: [
        RECOMMENDATION_IDS.watering
      ]
    })
  });

  await assert.rejects(
    () => generateChatResponse({
      message,

      context,

      provider: fixture.provider
    }),

    (error) => assertValidationError(
      error,

      "AI_UNKNOWN_RECOMMENDATION_ID"
    )
  );
});

// =============================================
// VALIDACIÓN DEL CONTRATO DEL PROVEEDOR
// =============================================

const invalidProviders = [
  {
    name: "proveedor nulo",

    provider: null
  },
  {
    name: "proveedor vacío",

    provider: {}
  },
  {
    name: "proveedor sin generate",

    provider: {
      isAvailable() {
        return true;
      }
    }
  },
  {
    name: "proveedor sin isAvailable",

    provider: {
      async generate() {
        return {};
      }
    }
  },
  {
    name: "proveedor con generate incompatible",

    provider: {
      isAvailable() {
        return true;
      },

      generate: "invalid"
    }
  }
];

for (const item of invalidProviders) {
  test(
    `Response generator: rechaza ${item.name}`,

    async () => {
      await assert.rejects(
        () => generateChatResponse({
          message: DEFAULT_MESSAGE,

          context: createContext(),

          provider: item.provider
        }),

        (error) => assertProviderError(
          error,

          "AI_INVALID_REQUEST"
        )
      );
    }
  );
}

// =============================================
// VALIDACIÓN DEL RESULTADO DEL PROVEEDOR
// =============================================

const validProviderResult = {
  provider: "gemini",

  model: TEST_MODEL,

  text: JSON.stringify(
    createResponse()
  )
};

const invalidProviderResults = [
  {
    name: "resultado nulo",

    result: null
  },
  {
    name: "resultado como arreglo",

    result: []
  },
  {
    name: "resultado vacío",

    result: {}
  },
  {
    name: "proveedor desconocido",

    result: {
      ...validProviderResult,

      provider: "unknown"
    }
  },
  {
    name: "modelo vacío",

    result: {
      ...validProviderResult,

      model: ""
    }
  },
  {
    name: "modelo numérico",

    result: {
      ...validProviderResult,

      model: 123
    }
  },
  {
    name: "contenido numérico",

    result: {
      ...validProviderResult,

      text: 123
    }
  }
];

for (const item of invalidProviderResults) {
  test(
    `Response generator: rechaza ${item.name}`,

    async () => {
      const fixture = createDirectProvider(
        item.result
      );

      await assert.rejects(
        () => generateChatResponse({
          message: DEFAULT_MESSAGE,

          context: createContext(),

          provider: fixture.provider
        }),

        (error) => assertProviderError(
          error,

          "AI_INVALID_REQUEST"
        )
      );

      assert.equal(
        fixture.getCalls(),
        1
      );
    }
  );
}

// =============================================
// VALIDACIÓN ANTES DE CONSULTAR AL PROVEEDOR
// =============================================

const invalidInputCases = [
  {
    name: "mensaje vacío",

    options: {
      message: ""
    }
  },
  {
    name: "mensaje demasiado largo",

    options: {
      message: "a".repeat(1001)
    }
  },
  {
    name: "historial incompatible",

    options: {
      history: null
    }
  },
  {
    name: "contexto nulo",

    options: {
      context: null
    }
  },
  {
    name: "contexto incompleto",

    options: {
      context: {}
    }
  }
];

for (const item of invalidInputCases) {
  test(
    `Response generator: rechaza ${item.name} sin consultar al proveedor`,

    async () => {
      const fixture = createTestProvider();

      await assert.rejects(
        () => generateChatResponse({
          message: DEFAULT_MESSAGE,

          context: createContext(),

          provider: fixture.provider,

          ...item.options
        })
      );

      assert.equal(
        fixture.requests.length,
        0
      );

      assert.equal(
        fixture.getInitializations(),
        0
      );
    }
  );
}

// =============================================
// INTEGRIDAD DE LAS ENTRADAS
// =============================================

test("Response generator: no modifica el mensaje, contexto ni historial", async () => {
  const history = [
    {
      role: "user",

      content: "Como esta mi planta?"
    },
    {
      role: "assistant",

      content: "El sistema indica atención."
    }
  ];

  const input = {
    message: DEFAULT_MESSAGE,

    history,

    context: createContext(
      DEFAULT_MESSAGE,

      {
        history
      }
    )
  };

  const snapshot = structuredClone(input);

  const fixture = createTestProvider();

  await generateChatResponse({
    ...input,

    provider: fixture.provider
  });

  assert.deepEqual(
    input,

    snapshot
  );
});

test("Response generator: devuelve identificadores independientes del contexto", async () => {
  const context = createContext();

  const snapshot = structuredClone(context);

  const response = createResponse({
    relatedAlertIds: [
      ALERT_IDS.soil
    ],

    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering
    ]
  });

  const fixture = createTestProvider({
    response
  });

  const result = await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context,

    provider: fixture.provider
  });

  result.relatedAlertIds.push(
    "TEST-ONLY"
  );

  result.relatedRecommendationIds.push(
    "TEST-ONLY"
  );

  assert.deepEqual(
    context,

    snapshot
  );

  assert.deepEqual(
    response.relatedAlertIds,

    [
      ALERT_IDS.soil
    ]
  );

  assert.deepEqual(
    response.relatedRecommendationIds,

    [
      RECOMMENDATION_IDS.watering
    ]
  );
});

test("Response generator: valida contra el contexto realmente enviado", async () => {
  const context = createContext();

  const originalContext = structuredClone(
    context
  );

  const provider = {
    isAvailable() {
      return true;
    },

    async generate(request) {
      const payload = JSON.parse(
        request.contents
      );

      assert.deepEqual(
        payload.context,

        originalContext
      );

      // Simular un cambio externo del contexto
      // mientras se procesa la solicitud.

      context.alerts.push({
        id: "RULE-EXTERNAL-001:soil-01"
      });

      return {
        provider: "gemini",

        model: TEST_MODEL,

        text: JSON.stringify(
          createResponse({
            relatedAlertIds: [
              "RULE-EXTERNAL-001:soil-01"
            ]
          })
        )
      };
    }
  };

  await assert.rejects(
    () => generateChatResponse({
      message: DEFAULT_MESSAGE,

      context,

      provider
    }),

    (error) => assertValidationError(
      error,

      "AI_UNKNOWN_ALERT_ID"
    )
  );
});

// =============================================
// INDEPENDENCIA Y PROPAGACIÓN DE ERRORES
// =============================================

test("Response generator: reutiliza el proveedor entre consultas independientes", async () => {
  const fixture = createTestProvider();

  await generateChatResponse({
    message: DEFAULT_MESSAGE,

    context: createContext(),

    provider: fixture.provider
  });

  const secondMessage =
    "Cual es la humedad del suelo?";

  await generateChatResponse({
    message: secondMessage,

    context: createContext(secondMessage),

    provider: fixture.provider
  });

  assert.equal(
    fixture.getInitializations(),
    1
  );

  assert.equal(
    fixture.requests.length,
    2
  );

  const firstPayload = JSON.parse(
    fixture.requests[0].contents
  );

  const secondPayload = JSON.parse(
    fixture.requests[1].contents
  );

  assert.equal(
    firstPayload.context.measurements.length,
    13
  );

  assert.equal(
    secondPayload.context.measurements.length,
    1
  );
});

test("Response generator: no realiza reintentos ni fallback ante un error", async () => {
  let calls = 0;

  const expectedError = new GeminiProviderError(
    "AI_UNAVAILABLE",

    "Servicio no disponible.",

    {
      retryable: true,

      status: 503
    }
  );

  const provider = {
    isAvailable() {
      return true;
    },

    async generate() {
      calls++;

      throw expectedError;
    }
  };

  await assert.rejects(
    () => generateChatResponse({
      message: DEFAULT_MESSAGE,

      context: createContext(),

      provider
    }),

    (error) => {
      assert.strictEqual(
        error,

        expectedError
      );

      return true;
    }
  );

  assert.equal(calls, 1);
});