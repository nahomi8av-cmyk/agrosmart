import test from "node:test";
import assert from "node:assert/strict";

import {
  AGROBOT_RESPONSE_SCHEMA,
  ResponseValidationError,
  validateChatResponse
} from "../../src/intelligence/chat/response.validator.js";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const ALERT_IDS = Object.freeze({
  soil: "RULE-SOIL-001:soil-01",

  weather: "RULE-WEATHER-001:weather-01",

  combined: "RULE-COMBINED-001:soil-01:weather-01"
});

const RECOMMENDATION_IDS = Object.freeze({
  watering: "REC-WATERING-001",

  weather: "REC-WEATHER-001"
});

const MAX_ANSWER_LENGTH = 2000;

const MAX_RESPONSE_LENGTH = 20000;

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function createContext() {
  return {
    alerts: [
      {
        id: ALERT_IDS.combined,

        ruleId: "RULE-COMBINED-001",

        severity: "warning"
      },
      {
        id: ALERT_IDS.soil,

        ruleId: "RULE-SOIL-001",

        severity: "warning"
      },
      {
        id: ALERT_IDS.weather,

        ruleId: "RULE-WEATHER-001",

        severity: "warning"
      }
    ],

    recommendations: [
      {
        id: RECOMMENDATION_IDS.watering,

        priority: "medium"
      },
      {
        id: RECOMMENDATION_IDS.weather,

        priority: "medium"
      }
    ]
  };
}

function createValidResponse(overrides = {}) {
  return {
    answer:
      "La humedad simulada del suelo es de 24%.",

    relatedAlertIds: [],

    relatedRecommendationIds: [],

    ...overrides
  };
}

function validate(
  response = createValidResponse(),

  context = createContext()
) {
  return validateChatResponse({
    text: JSON.stringify(response),

    context
  });
}

function assertValidationError(error, code) {
  assert.ok(
    error instanceof ResponseValidationError
  );

  assert.equal(
    error.name,
    "ResponseValidationError"
  );

  assert.equal(
    error.code,
    code
  );

  assert.equal(
    error.retryable,
    false
  );

  assert.equal(
    typeof error.message,
    "string"
  );

  assert.ok(
    error.message.length > 0
  );

  return true;
}

// =============================================
// ESQUEMA DE RESPUESTA
// =============================================

test("Response validator: conserva el esquema JSON esperado", () => {
  assert.deepEqual(
    AGROBOT_RESPONSE_SCHEMA,

    {
      type: "object",

      properties: {
        answer: {
          type: "string"
        },

        relatedAlertIds: {
          type: "array",

          items: {
            type: "string"
          }
        },

        relatedRecommendationIds: {
          type: "array",

          items: {
            type: "string"
          }
        }
      },

      required: [
        "answer",

        "relatedAlertIds",

        "relatedRecommendationIds"
      ],

      additionalProperties: false
    }
  );
});

test("Response validator: protege el esquema contra modificaciones", () => {
  const schema = AGROBOT_RESPONSE_SCHEMA;

  assert.ok(
    Object.isFrozen(schema)
  );

  assert.ok(
    Object.isFrozen(schema.properties)
  );

  assert.ok(
    Object.isFrozen(schema.required)
  );

  assert.ok(
    Object.isFrozen(schema.properties.answer)
  );

  assert.ok(
    Object.isFrozen(
      schema.properties.relatedAlertIds
    )
  );

  assert.ok(
    Object.isFrozen(
      schema.properties.relatedAlertIds.items
    )
  );

  assert.ok(
    Object.isFrozen(
      schema.properties.relatedRecommendationIds
    )
  );

  assert.ok(
    Object.isFrozen(
      schema.properties.relatedRecommendationIds.items
    )
  );
});

// =============================================
// RESPUESTAS VÁLIDAS
// =============================================

const validCases = [
  {
    name: "respuesta sin identificadores",

    response: createValidResponse()
  },
  {
    name: "respuesta con una alerta individual",

    response: createValidResponse({
      relatedAlertIds: [
        ALERT_IDS.soil
      ]
    })
  },
  {
    name: "respuesta con una recomendación",

    response: createValidResponse({
      relatedRecommendationIds: [
        RECOMMENDATION_IDS.watering
      ]
    })
  },
  {
    name: "respuesta con alerta combinada",

    response: createValidResponse({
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
    name: "respuesta con todos los identificadores disponibles",

    response: createValidResponse({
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

for (const item of validCases) {
  test(
    `Response validator: admite ${item.name}`,

    () => {
      const context = createContext();

      const snapshot = structuredClone(
        context
      );

      const result = validate(
        item.response,

        context
      );

      assert.deepEqual(
        result,

        item.response
      );

      assert.deepEqual(
        context,

        snapshot
      );
    }
  );
}

test("Response validator: admite una respuesta con contexto sin alertas ni recomendaciones", () => {
  const context = {
    alerts: [],

    recommendations: []
  };

  const response = createValidResponse({
    answer: "Hola, soy AgroBot."
  });

  assert.deepEqual(
    validate(response, context),

    response
  );
});

test("Response validator: normaliza los espacios externos del texto", () => {
  const result = validate(
    createValidResponse({
      answer:
        "  La humedad del suelo es de 24%.  "
    })
  );

  assert.equal(
    result.answer,

    "La humedad del suelo es de 24%."
  );
});

test("Response validator: conserva caracteres especiales y saltos de línea internos", () => {
  const answer =
    'El "pH" registrado es 6.48.\nLa temperatura es de 32 °C.';

  const result = validate(
    createValidResponse({
      answer
    })
  );

  assert.equal(
    result.answer,

    answer
  );
});

// =============================================
// VALIDACIÓN DEL JSON ORIGINAL
// =============================================

const invalidJsonCases = [
  {
    name: "JSON incorrecto",

    text: '{"answer":'
  },
  {
    name: "texto sin JSON",

    text: "Hola, soy AgroBot."
  },
  {
    name: "JSON dentro de Markdown",

    text:
      "```json\n" +
      JSON.stringify(createValidResponse()) +
      "\n```"
  },
  {
    name: "respuesta vacía",

    text: ""
  },
  {
    name: "respuesta en blanco",

    text: "   "
  },
  {
    name: "respuesta nula",

    text: null
  },
  {
    name: "respuesta numérica",

    text: 123
  },
  {
    name: "respuesta como objeto sin serializar",

    text: createValidResponse()
  }
];

for (const item of invalidJsonCases) {
  test(
    `Response validator: rechaza ${item.name}`,

    () => {
      assert.throws(
        () => validateChatResponse({
          text: item.text,

          context: createContext()
        }),

        (error) => assertValidationError(
          error,

          "AI_INVALID_JSON"
        )
      );
    }
  );
}

// =============================================
// VALIDACIÓN DE LA ESTRUCTURA
// =============================================

const invalidStructureCases = [
  {
    name: "objeto nulo",

    response: null
  },
  {
    name: "arreglo JSON",

    response: []
  },
  {
    name: "cadena JSON",

    response: "Hola AgroBot"
  },
  {
    name: "número JSON",

    response: 123
  },
  {
    name: "booleano JSON",

    response: true
  },
  {
    name: "objeto vacío",

    response: {}
  },
  {
    name: "respuesta sin answer",

    response: {
      relatedAlertIds: [],

      relatedRecommendationIds: []
    }
  },
  {
    name: "respuesta sin relatedAlertIds",

    response: {
      answer: "Respuesta válida.",

      relatedRecommendationIds: []
    }
  },
  {
    name: "respuesta sin relatedRecommendationIds",

    response: {
      answer: "Respuesta válida.",

      relatedAlertIds: []
    }
  },
  {
    name: "respuesta con propiedad adicional",

    response: createValidResponse({
      confidence: 0.95
    })
  }
];

for (const item of invalidStructureCases) {
  test(
    `Response validator: rechaza ${item.name}`,

    () => {
      assert.throws(
        () => validate(item.response),

        (error) => assertValidationError(
          error,

          "AI_INVALID_RESPONSE_STRUCTURE"
        )
      );
    }
  );
}

// =============================================
// VALIDACIÓN DEL TEXTO DE RESPUESTA
// =============================================

const invalidAnswerCases = [
  {
    name: "answer vacío",

    answer: ""
  },
  {
    name: "answer en blanco",

    answer: "   "
  },
  {
    name: "answer nulo",

    answer: null
  },
  {
    name: "answer numérico",

    answer: 24
  },
  {
    name: "answer booleano",

    answer: true
  },
  {
    name: "answer como objeto",

    answer: {
      text: "Respuesta"
    }
  },
  {
    name: "answer como arreglo",

    answer: [
      "Respuesta"
    ]
  },
  {
    name: "answer demasiado largo",

    answer: "a".repeat(
      MAX_ANSWER_LENGTH + 1
    )
  }
];

for (const item of invalidAnswerCases) {
  test(
    `Response validator: rechaza ${item.name}`,

    () => {
      const response = createValidResponse({
        answer: item.answer
      });

      assert.throws(
        () => validate(response),

        (error) => assertValidationError(
          error,

          "AI_INVALID_ANSWER"
        )
      );
    }
  );
}

// =============================================
// FORMATO DE IDENTIFICADORES
// =============================================

const identifierFields = [
  "relatedAlertIds",

  "relatedRecommendationIds"
];

const invalidIdentifierCases = [
  {
    name: "arreglo nulo",

    value: null
  },
  {
    name: "cadena en lugar de arreglo",

    value: "invalid"
  },
  {
    name: "objeto en lugar de arreglo",

    value: {}
  },
  {
    name: "identificador numérico",

    value: [123]
  },
  {
    name: "identificador nulo",

    value: [null]
  },
  {
    name: "identificador vacío",

    value: [""]
  },
  {
    name: "identificador en blanco",

    value: ["   "]
  },
  {
    name: "identificador con espacios adicionales",

    value: [" ID-CON-ESPACIOS "]
  }
];

for (const field of identifierFields) {
  for (const item of invalidIdentifierCases) {
    test(
      `Response validator: rechaza ${item.name} en ${field}`,

      () => {
        const response = createValidResponse({
          [field]: item.value
        });

        assert.throws(
          () => validate(response),

          (error) => assertValidationError(
            error,

            "AI_INVALID_IDENTIFIERS"
          )
        );
      }
    );
  }
}

// =============================================
// PERTENENCIA DE IDENTIFICADORES AL CONTEXTO
// =============================================

const unknownIdentifierCases = [
  {
    name: "alerta inexistente",

    response: createValidResponse({
      relatedAlertIds: [
        "RULE-UNKNOWN-001:soil-01"
      ]
    }),

    code: "AI_UNKNOWN_ALERT_ID"
  },
  {
    name: "ruleId en lugar del identificador completo",

    response: createValidResponse({
      relatedAlertIds: [
        "RULE-SOIL-001"
      ]
    }),

    code: "AI_UNKNOWN_ALERT_ID"
  },
  {
    name: "recomendación inexistente",

    response: createValidResponse({
      relatedRecommendationIds: [
        "REC-UNKNOWN-001"
      ]
    }),

    code: "AI_UNKNOWN_RECOMMENDATION_ID"
  },
  {
    name: "recomendación existente en el catálogo pero ausente del contexto",

    response: createValidResponse({
      relatedRecommendationIds: [
        "REC-WATERING-002"
      ]
    }),

    code: "AI_UNKNOWN_RECOMMENDATION_ID"
  },
  {
    name: "identificador de recomendación utilizado como alerta",

    response: createValidResponse({
      relatedAlertIds: [
        RECOMMENDATION_IDS.watering
      ]
    }),

    code: "AI_UNKNOWN_ALERT_ID"
  },
  {
    name: "identificador de alerta utilizado como recomendación",

    response: createValidResponse({
      relatedRecommendationIds: [
        ALERT_IDS.soil
      ]
    }),

    code: "AI_UNKNOWN_RECOMMENDATION_ID"
  },
  {
    name: "identificador con mayúsculas modificadas",

    response: createValidResponse({
      relatedAlertIds: [
        ALERT_IDS.soil.toLowerCase()
      ]
    }),

    code: "AI_UNKNOWN_ALERT_ID"
  },
  {
    name: "arreglo que combina alertas válidas e inexistentes",

    response: createValidResponse({
      relatedAlertIds: [
        ALERT_IDS.soil,

        "RULE-UNKNOWN-001:soil-01"
      ]
    }),

    code: "AI_UNKNOWN_ALERT_ID"
  }
];

for (const item of unknownIdentifierCases) {
  test(
    `Response validator: rechaza ${item.name}`,

    () => {
      assert.throws(
        () => validate(item.response),

        (error) => assertValidationError(
          error,

          item.code
        )
      );
    }
  );
}

// =============================================
// IDENTIFICADORES EN CONTEXTOS VACÍOS
// =============================================

test("Response validator: rechaza alertas cuando no fueron proporcionadas en el contexto", () => {
  const context = {
    alerts: [],

    recommendations: []
  };

  const response = createValidResponse({
    relatedAlertIds: [
      ALERT_IDS.soil
    ]
  });

  assert.throws(
    () => validate(response, context),

    (error) => assertValidationError(
      error,

      "AI_UNKNOWN_ALERT_ID"
    )
  );
});

test("Response validator: rechaza recomendaciones cuando no fueron proporcionadas en el contexto", () => {
  const context = {
    alerts: [],

    recommendations: []
  };

  const response = createValidResponse({
    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering
    ]
  });

  assert.throws(
    () => validate(response, context),

    (error) => assertValidationError(
      error,

      "AI_UNKNOWN_RECOMMENDATION_ID"
    )
  );
});

// =============================================
// IDENTIFICADORES DUPLICADOS
// =============================================

test("Response validator: rechaza alertas duplicadas", () => {
  const response = createValidResponse({
    relatedAlertIds: [
      ALERT_IDS.soil,

      ALERT_IDS.soil
    ]
  });

  assert.throws(
    () => validate(response),

    (error) => assertValidationError(
      error,

      "AI_DUPLICATE_IDENTIFIER"
    )
  );
});

test("Response validator: rechaza recomendaciones duplicadas", () => {
  const response = createValidResponse({
    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering,

      RECOMMENDATION_IDS.watering
    ]
  });

  assert.throws(
    () => validate(response),

    (error) => assertValidationError(
      error,

      "AI_DUPLICATE_IDENTIFIER"
    )
  );
});

// =============================================
// VALIDACIÓN DEL CONTEXTO
// =============================================

const invalidContextCases = [
  {
    name: "contexto nulo",

    context: null
  },
  {
    name: "contexto vacío",

    context: {}
  },
  {
    name: "contexto como arreglo",

    context: []
  },
  {
    name: "alertas nulas",

    context: {
      alerts: null,

      recommendations: []
    }
  },
  {
    name: "recomendaciones que no son un arreglo",

    context: {
      alerts: [],

      recommendations: {}
    }
  },
  {
    name: "alerta con identificador vacío",

    context: {
      alerts: [
        {
          id: ""
        }
      ],

      recommendations: []
    }
  },
  {
    name: "alerta con identificador duplicado",

    context: {
      alerts: [
        {
          id: ALERT_IDS.soil
        },
        {
          id: ALERT_IDS.soil
        }
      ],

      recommendations: []
    }
  },
  {
    name: "recomendación con identificador numérico",

    context: {
      alerts: [],

      recommendations: [
        {
          id: 123
        }
      ]
    }
  },
  {
    name: "alerta nula dentro del arreglo",

    context: {
      alerts: [null],

      recommendations: []
    }
  },
  {
    name: "recomendación sin identificador",

    context: {
      alerts: [],

      recommendations: [{}]
    }
  },
  {
    name: "recomendación con identificador duplicado",

    context: {
      alerts: [],

      recommendations: [
        {
          id: RECOMMENDATION_IDS.watering
        },
        {
          id: RECOMMENDATION_IDS.watering
        }
      ]
    }
  }
];

for (const item of invalidContextCases) {
  test(
    `Response validator: rechaza ${item.name}`,

    () => {
      assert.throws(
        () => validate(
          createValidResponse(),

          item.context
        ),

        (error) => assertValidationError(
          error,

          "AI_INVALID_CONTEXT"
        )
      );
    }
  );
}

// =============================================
// LÍMITES DE LONGITUD
// =============================================

test("Response validator: admite un answer de exactamente 2000 caracteres", () => {
  const answer = "a".repeat(
    MAX_ANSWER_LENGTH
  );

  const result = validate(
    createValidResponse({
      answer
    })
  );

  assert.equal(
    result.answer.length,

    MAX_ANSWER_LENGTH
  );
});

test("Response validator: aplica el límite del answer antes de normalizar espacios", () => {
  const answer =
    " " +
    "a".repeat(MAX_ANSWER_LENGTH) +
    " ";

  assert.throws(
    () => validate(
      createValidResponse({
        answer
      })
    ),

    (error) => assertValidationError(
      error,

      "AI_INVALID_ANSWER"
    )
  );
});

test("Response validator: admite una respuesta JSON de exactamente 20000 caracteres", () => {
  const response = createValidResponse();

  const originalText = JSON.stringify(
    response
  );

  const text = originalText.padEnd(
    MAX_RESPONSE_LENGTH,

    " "
  );

  assert.equal(
    text.length,

    MAX_RESPONSE_LENGTH
  );

  const result = validateChatResponse({
    text,

    context: createContext()
  });

  assert.deepEqual(
    result,

    response
  );
});

test("Response validator: rechaza respuestas superiores a 20000 caracteres", () => {
  const originalText = JSON.stringify(
    createValidResponse()
  );

  const text = originalText.padEnd(
    MAX_RESPONSE_LENGTH + 1,

    " "
  );

  assert.throws(
    () => validateChatResponse({
      text,

      context: createContext()
    }),

    (error) => assertValidationError(
      error,

      "AI_RESPONSE_TOO_LARGE"
    )
  );
});

// =============================================
// INTEGRIDAD DE ENTRADAS Y SALIDAS
// =============================================

test("Response validator: conserva el contrato de salida", () => {
  const result = validate(
    createValidResponse()
  );

  assert.deepEqual(
    Object.keys(result).sort(),

    [
      "answer",

      "relatedAlertIds",

      "relatedRecommendationIds"
    ]
  );
});

test("Response validator: conserva el orden de los identificadores seleccionados", () => {
  const response = createValidResponse({
    relatedAlertIds: [
      ALERT_IDS.weather,

      ALERT_IDS.soil,

      ALERT_IDS.combined
    ],

    relatedRecommendationIds: [
      RECOMMENDATION_IDS.weather,

      RECOMMENDATION_IDS.watering
    ]
  });

  assert.deepEqual(
    validate(response),

    response
  );
});

test("Response validator: devuelve objetos independientes", () => {
  const response = createValidResponse({
    relatedAlertIds: [
      ALERT_IDS.soil
    ],

    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering
    ]
  });

  const context = createContext();

  const contextSnapshot = structuredClone(
    context
  );

  const responseSnapshot = structuredClone(
    response
  );

  const result = validate(
    response,

    context
  );

  result.answer = "TEST-ONLY";

  result.relatedAlertIds.push(
    "TEST-ONLY"
  );

  result.relatedRecommendationIds.push(
    "TEST-ONLY"
  );

  assert.deepEqual(
    context,

    contextSnapshot
  );

  assert.deepEqual(
    response,

    responseSnapshot
  );

  assert.deepEqual(
    validate(response, context),

    responseSnapshot
  );
});

test("Response validator: genera resultados reproducibles", () => {
  const response = createValidResponse({
    relatedAlertIds: [
      ALERT_IDS.combined
    ],

    relatedRecommendationIds: [
      RECOMMENDATION_IDS.watering,

      RECOMMENDATION_IDS.weather
    ]
  });

  const context = createContext();

  assert.deepEqual(
    validate(response, context),

    validate(response, context)
  );
});

// =============================================
// PROTECCIÓN DE INFORMACIÓN EN ERRORES
// =============================================

test("Response validator: no expone el contenido original de un JSON incorrecto", () => {
  const privateMarker =
    "PRIVATE-RESPONSE-TEST";

  assert.throws(
    () => validateChatResponse({
      text: `{"answer":"${privateMarker}`,

      context: createContext()
    }),

    (error) => {
      assertValidationError(
        error,

        "AI_INVALID_JSON"
      );

      assert.ok(
        !error.message.includes(
          privateMarker
        )
      );

      assert.ok(
        !JSON.stringify(error).includes(
          privateMarker
        )
      );

      return true;
    }
  );
});

test("Response validator: no expone propiedades privadas del contexto al generar errores", () => {
  const context = {
    alerts: null,

    recommendations: [],

    privateField:
      "PRIVATE-CONTEXT-TEST"
  };

  assert.throws(
    () => validate(
      createValidResponse(),

      context
    ),

    (error) => {
      assertValidationError(
        error,

        "AI_INVALID_CONTEXT"
      );

      assert.ok(
        !error.message.includes(
          "PRIVATE-CONTEXT-TEST"
        )
      );

      assert.ok(
        !JSON.stringify(error).includes(
          "PRIVATE-CONTEXT-TEST"
        )
      );

      return true;
    }
  );
});