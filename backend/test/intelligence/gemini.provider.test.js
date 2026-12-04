import test from "node:test";
import assert from "node:assert/strict";

import {
  createGeminiProvider,
  GeminiProviderError
} from "../../src/intelligence/chat/providers/gemini.provider.js";

// =============================================
// CONFIGURACIÓN DE PRUEBA
// =============================================

const TEST_API_KEY = "private-test-api-key";

const TEST_MODEL = "test-model";

const TEST_SYSTEM_INSTRUCTION =
  "Eres AgroBot, asistente inteligente de AgroSmart.";

const validRequest = Object.freeze({
  systemInstruction: TEST_SYSTEM_INSTRUCTION,
  contents: "Hola AgroBot"
});

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function createTestProvider(options = {}) {
  const requests = [];

  let initializations = 0;

  const provider = createGeminiProvider({
    enabled: true,

    apiKey: TEST_API_KEY,

    model: TEST_MODEL,

    clientFactory() {
      initializations++;

      return {
        models: {
          async generateContent(request) {
            requests.push(request);

            return {
              text: "Respuesta de prueba.",

              candidates: [
                {
                  finishReason: "STOP"
                }
              ]
            };
          }
        }
      };
    },

    ...options
  });

  return {
    provider,

    requests,

    getInitializations() {
      return initializations;
    }
  };
}

function createResponseProvider(response) {
  return createGeminiProvider({
    enabled: true,

    apiKey: TEST_API_KEY,

    model: TEST_MODEL,

    clientFactory() {
      return {
        models: {
          async generateContent() {
            return response;
          }
        }
      };
    }
  });
}

function createErrorProvider(status) {
  return createGeminiProvider({
    enabled: true,

    apiKey: TEST_API_KEY,

    model: TEST_MODEL,

    clientFactory() {
      return {
        models: {
          async generateContent() {
            const error = new Error(
              `Error externo: ${TEST_API_KEY}`
            );

            if (status !== null) {
              error.status = status;
            }

            throw error;
          }
        }
      };
    }
  });
}

function assertProviderError(error, code, retryable) {
  assert.ok(
    error instanceof GeminiProviderError
  );

  assert.equal(error.code, code);

  if (retryable !== undefined) {
    assert.equal(error.retryable, retryable);
  }

  assert.ok(
    !error.message.includes(TEST_API_KEY)
  );

  assert.ok(
    !JSON.stringify(error).includes(TEST_API_KEY)
  );

  return true;
}

// =============================================
// DISPONIBILIDAD DEL PROVEEDOR
// =============================================

const availabilityCases = [
  {
    name: "proveedor deshabilitado",

    options: {
      enabled: false
    },

    expected: false
  },
  {
    name: "proveedor sin credenciales",

    options: {
      apiKey: ""
    },

    expected: false
  },
  {
    name: "proveedor sin modelo",

    options: {
      model: ""
    },

    expected: false
  },
  {
    name: "proveedor con credenciales en blanco",

    options: {
      apiKey: "   "
    },

    expected: false
  },
  {
    name: "proveedor correctamente configurado",

    options: {},

    expected: true
  }
];

for (const item of availabilityCases) {
  test(`Gemini: disponibilidad de ${item.name}`, () => {
    const fixture = createTestProvider(
      item.options
    );

    assert.equal(
      fixture.provider.isAvailable(),
      item.expected
    );

    assert.equal(
      fixture.getInitializations(),
      0
    );
  });
}

// =============================================
// INICIALIZACIÓN DIFERIDA
// =============================================

test("Gemini: no inicializa el cliente antes de generar contenido", () => {
  const fixture = createTestProvider();

  assert.equal(
    fixture.getInitializations(),
    0
  );

  assert.equal(
    fixture.provider.isAvailable(),
    true
  );

  assert.equal(
    fixture.getInitializations(),
    0
  );
});

test("Gemini: reutiliza el cliente entre solicitudes", async () => {
  const fixture = createTestProvider();

  await fixture.provider.generate({
    ...validRequest,
    contents: "Primera pregunta"
  });

  await fixture.provider.generate({
    ...validRequest,
    contents: "Segunda pregunta"
  });

  assert.equal(
    fixture.getInitializations(),
    1
  );

  assert.equal(
    fixture.requests.length,
    2
  );
});

// =============================================
// GENERACIÓN DE CONTENIDO
// =============================================

test("Gemini: genera una respuesta de texto", async () => {
  const fixture = createTestProvider();

  const response = await fixture.provider.generate(
    validRequest
  );

  assert.deepEqual(response, {
    provider: "gemini",
    model: TEST_MODEL,
    text: "Respuesta de prueba."
  });

  assert.equal(
    fixture.requests[0].model,
    TEST_MODEL
  );

  assert.equal(
    fixture.requests[0].contents,
    "Hola AgroBot"
  );

  assert.equal(
    fixture.requests[0].config.systemInstruction,
    TEST_SYSTEM_INSTRUCTION
  );

  assert.equal(
    fixture.requests[0].config.responseMimeType,
    undefined
  );
});

test("Gemini: conserva las instrucciones del sistema", async () => {
  const fixture = createTestProvider();

  const systemInstruction =
    "Eres AgroBot, asistente de AgroSmart.";

  await fixture.provider.generate({
    contents: "Hola",
    systemInstruction
  });

  assert.equal(
    fixture.requests[0].config.systemInstruction,
    systemInstruction
  );
});

test("Gemini: genera una respuesta JSON estructurada", async () => {
  const requests = [];

  const expected = {
    answer: "Respuesta JSON",
    relatedAlertIds: [],
    relatedRecommendationIds: []
  };

  const schema = {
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
    ]
  };

  const provider = createGeminiProvider({
    enabled: true,

    apiKey: TEST_API_KEY,

    model: TEST_MODEL,

    clientFactory() {
      return {
        models: {
          async generateContent(request) {
            requests.push(request);

            return {
              text: JSON.stringify(expected),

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

  const response = await provider.generate({
  systemInstruction: TEST_SYSTEM_INSTRUCTION,

  contents: "Genera una respuesta JSON.",

  responseJsonSchema: schema
});

  assert.equal(requests.length, 1);

  assert.equal(
    requests[0].config.responseMimeType,
    "application/json"
  );

  assert.deepEqual(
    requests[0].config.responseJsonSchema,
    schema
  );

  assert.deepEqual(
    JSON.parse(response.text),
    expected
  );

  assert.equal(response.provider, "gemini");

  assert.equal(response.model, TEST_MODEL);
});

// =============================================
// PROVEEDOR NO DISPONIBLE
// =============================================

test("Gemini: rechaza solicitudes cuando está deshabilitado", async () => {
  const fixture = createTestProvider({
    enabled: false
  });

  await assert.rejects(
    () => fixture.provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_DISABLED"
    )
  );

  assert.equal(
    fixture.getInitializations(),
    0
  );

  assert.equal(
    fixture.requests.length,
    0
  );
});

test("Gemini: rechaza solicitudes sin credenciales", async () => {
  const fixture = createTestProvider({
    apiKey: ""
  });

  await assert.rejects(
    () => fixture.provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_NOT_CONFIGURED"
    )
  );

  assert.equal(
    fixture.getInitializations(),
    0
  );
});

test("Gemini: rechaza solicitudes sin modelo", async () => {
  const fixture = createTestProvider({
    model: ""
  });

  await assert.rejects(
    () => fixture.provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_NOT_CONFIGURED"
    )
  );

  assert.equal(
    fixture.getInitializations(),
    0
  );
});

// =============================================
// VALIDACIÓN DE SOLICITUDES
// =============================================

const invalidRequests = [
  {
    name: "contenido vacío",
    request: {
      ...validRequest,
      contents: ""
    }
  },
  {
    name: "contenido en blanco",
    request: {
      ...validRequest,
      contents: "   "
    }
  },
  {
    name: "contenido nulo",
    request: {
      ...validRequest,
      contents: null
    }
  },
  {
    name: "contenido numérico",
    request: {
      ...validRequest,
      contents: 123
    }
  },
  {
    name: "instrucciones del sistema inválidas",
    request: {
      ...validRequest,
      systemInstruction: 123
    }
  },
  {
    name: "esquema JSON inválido",
    request: {
      ...validRequest,
      responseJsonSchema: "invalid"
    }
  },
  {
    name: "instrucciones del sistema ausentes",
    request: {
      contents: "Hola"
    }
  },
  {
    name: "instrucciones del sistema vacías",
    request: {
      ...validRequest,
      systemInstruction: ""
    }
  },
  {
    name: "instrucciones del sistema en blanco",
    request: {
      ...validRequest,
      systemInstruction: "   "
    }
  },
  {
    name: "instrucciones del sistema nulas",
    request: {
      ...validRequest,
      systemInstruction: null
    }
  },
  {
    name: "esquema JSON proporcionado como arreglo",
    request: {
      ...validRequest,
      responseJsonSchema: []
    }
  }
];

for (const item of invalidRequests) {
  test(`Gemini: rechaza ${item.name}`, async () => {
    const fixture = createTestProvider();

    await assert.rejects(
      () => fixture.provider.generate(item.request),

      (error) => assertProviderError(
        error,
        "AI_INVALID_REQUEST",
        false
      )
    );

    assert.equal(
      fixture.requests.length,
      0
    );

    assert.equal(
      fixture.getInitializations(),
      0
    );
  });
}

// =============================================
// NORMALIZACIÓN DE ERRORES EXTERNOS
// =============================================

const externalErrors = [
  {
    status: 400,
    code: "AI_INVALID_REQUEST",
    retryable: false
  },
  {
    status: 401,
    code: "AI_AUTH_ERROR",
    retryable: false
  },
  {
    status: 403,
    code: "AI_AUTH_ERROR",
    retryable: false
  },
  {
    status: 404,
    code: "AI_MODEL_NOT_FOUND",
    retryable: false
  },
  {
    status: 408,
    code: "AI_TIMEOUT",
    retryable: true
  },
  {
    status: 429,
    code: "AI_RATE_LIMIT",
    retryable: true
  },
  {
    status: 500,
    code: "AI_UNAVAILABLE",
    retryable: true
  },
  {
    status: 503,
    code: "AI_UNAVAILABLE",
    retryable: true
  },
  {
    status: 504,
    code: "AI_TIMEOUT",
    retryable: true
  },
  {
    status: null,
    code: "AI_UNAVAILABLE",
    retryable: true
  }
];

for (const item of externalErrors) {
  test(
    `Gemini: normaliza error ${item.status ?? "desconocido"} como ${item.code}`,

    async () => {
      const provider = createErrorProvider(
        item.status
      );

      await assert.rejects(
        () => provider.generate(validRequest),

        (error) => assertProviderError(
          error,
          item.code,
          item.retryable
        )
      );
    }
  );
}

// =============================================
// VALIDACIÓN DE RESPUESTAS DEL PROVEEDOR
// =============================================

const emptyResponses = [
  {
    name: "respuesta vacía",

    response: {
      text: ""
    }
  },
  {
    name: "respuesta con espacios",

    response: {
      text: "   "
    }
  },
  {
    name: "respuesta sin contenido",

    response: {}
  }
];

for (const item of emptyResponses) {
  test(`Gemini: rechaza ${item.name}`, async () => {
    const provider = createResponseProvider(
      item.response
    );

    await assert.rejects(
      () => provider.generate(validRequest),

      (error) => assertProviderError(
        error,
        "AI_EMPTY_RESPONSE"
      )
    );
  });
}

test("Gemini: rechaza una respuesta incompleta por límite de tokens", async () => {
  const provider = createResponseProvider({
    text: '{"answer":',

    candidates: [
      {
        finishReason: "MAX_TOKENS"
      }
    ]
  });

  await assert.rejects(
    () => provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_RESPONSE_INCOMPLETE"
    )
  );
});

test("Gemini: rechaza una respuesta bloqueada por seguridad", async () => {
  const provider = createResponseProvider({
    text: "",

    candidates: [
      {
        finishReason: "SAFETY"
      }
    ]
  });

  await assert.rejects(
    () => provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_RESPONSE_INCOMPLETE"
    )
  );
});

test("Gemini: rechaza una solicitud bloqueada por seguridad", async () => {
  const provider = createResponseProvider({
    promptFeedback: {
      blockReason: "SAFETY"
    }
  });

  await assert.rejects(
    () => provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_RESPONSE_INCOMPLETE"
    )
  );
});

// =============================================
// TIEMPO MÁXIMO DE ESPERA
// =============================================

test("Gemini: cancela una solicitud que supera el tiempo permitido", async () => {
  let cancelled = false;

  const provider = createGeminiProvider({
    enabled: true,

    apiKey: TEST_API_KEY,

    model: TEST_MODEL,

    timeoutMs: 50,

    clientFactory() {
      return {
        models: {
          generateContent(request) {
            return new Promise((resolve, reject) => {
              const signal =
                request.config.abortSignal;

              const timer = setTimeout(() => {
                resolve({
                  text: "Respuesta tardía."
                });
              }, 1000);

              signal.addEventListener(
                "abort",

                () => {
                  cancelled = true;

                  clearTimeout(timer);

                  const error = new Error(
                    "Solicitud cancelada."
                  );

                  error.name = "AbortError";

                  reject(error);
                },

                {
                  once: true
                }
              );
            });
          }
        }
      };
    }
  });

  await assert.rejects(
    () => provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_TIMEOUT",
      true
    )
  );

  assert.equal(cancelled, true);
});

// =============================================
// PROTECCIÓN DE CREDENCIALES
// =============================================

test("Gemini: no expone credenciales en respuestas exitosas", async () => {
  const fixture = createTestProvider();

  const response = await fixture.provider.generate(
    validRequest
  );

  assert.ok(
    !JSON.stringify(response).includes(TEST_API_KEY)
  );

  assert.deepEqual(
    Object.keys(response).sort(),

    [
      "model",
      "provider",
      "text"
    ]
  );
});

test("Gemini: no expone credenciales incluidas en errores externos", async () => {
  const provider = createErrorProvider(503);

  await assert.rejects(
    () => provider.generate(validRequest),

    (error) => assertProviderError(
      error,
      "AI_UNAVAILABLE",
      true
    )
  );
});