import test from "node:test";
import assert from "node:assert/strict";

import {
  CHAT_CONFIG,
  SUGGESTED_QUESTIONS,
  normalizeChatMessage,
  buildConversationHistory,
  normalizeChatResponse,
  createChatState
} from "../../../frontend/js/core/chat-state.js";

import {
  renderChatbot
} from "../../../frontend/js/components/chatbot.js";

// ========================================
// DATOS DE PRUEBA
// ========================================

function createResponse({
  provider = "gemini",
  fallback = false,
  source = "mock",
  answer = "Respuesta de prueba."
} = {}) {
  return {
    success: true,

    data: {
      answer,
      provider,
      fallback,

      relatedAlertIds: [
        "ALERT-001"
      ],

      relatedRecommendationIds: [
        "REC-001"
      ],

      evaluatedAt:
        "2026-12-07T06:00:00Z"
    },

    meta: {
      source,

      generatedAt:
        "2026-12-07T06:00:01Z"
    }
  };
}

function createStorage() {
  const values = new Map();

  return {
    getItem(key) {
      return values.get(key) ?? null;
    },

    setItem(key, value) {
      values.set(key, value);
    },

    removeItem(key) {
      values.delete(key);
    }
  };
}

// ========================================
// 1. ESTRUCTURA DEL CHATBOT
// ========================================

test("El chatbot contiene los controles conversacionales", () => {
  const html = renderChatbot();

  for (const attribute of [
    "data-chat-messages",
    "data-chat-input",
    "data-chat-send",
    "data-chat-form",
    "data-chat-reset",
    "data-chat-feedback",
    "data-chat-retry"
  ]) {
    assert.ok(
      html.includes(attribute)
    );
  }

  assert.match(
    html,
    /maxlength="1000"/
  );
});

test("El panel flotante incorpora un control de cierre", () => {
  const floating = renderChatbot({
    floating: true
  });

  const page = renderChatbot();

  assert.match(
    floating,
    /data-chat-close/
  );

  assert.doesNotMatch(
    page,
    /data-chat-close/
  );
});

test("Incluye las seis preguntas sugeridas", () => {
  const html = renderChatbot();

  assert.equal(
    SUGGESTED_QUESTIONS.length,
    6
  );

  for (const question of SUGGESTED_QUESTIONS) {
    assert.ok(
      html.includes(question)
    );
  }
});

// ========================================
// 2. VALIDACIÓN DE PREGUNTAS
// ========================================

test("Elimina espacios innecesarios de la pregunta", () => {
  assert.equal(
    normalizeChatMessage(
      "  ¿Cómo está mi planta?  "
    ),

    "¿Cómo está mi planta?"
  );
});

test("Rechaza preguntas vacías o inválidas", () => {
  for (const message of [
    "",
    "   ",
    null,
    undefined,
    123
  ]) {
    assert.throws(
      () => normalizeChatMessage(message),
      TypeError
    );
  }
});

test("Respeta el máximo de 1000 caracteres", () => {
  assert.equal(
    normalizeChatMessage(
      "a".repeat(1000)
    ).length,

    1000
  );

  assert.throws(
    () => normalizeChatMessage(
      "a".repeat(1001)
    ),

    TypeError
  );
});

// ========================================
// 3. HISTORIAL CONVERSACIONAL
// ========================================

test("Envía únicamente los diez mensajes recientes", () => {
  const messages = Array.from(
    { length: 20 },

    (_, index) => ({
      role:
        index % 2 === 0
          ? "user"
          : "assistant",

      content:
        `Mensaje ${index}`
    })
  );

  const history =
    buildConversationHistory(messages);

  assert.equal(
    history.length,
    10
  );

  assert.equal(
    history[0].content,
    "Mensaje 10"
  );

  assert.equal(
    history.at(-1).content,
    "Mensaje 19"
  );
});

test("Limita el contenido de los mensajes históricos", () => {
  const history =
    buildConversationHistory([
      {
        role: "assistant",
        content: "a".repeat(3000)
      }
    ]);

  assert.equal(
    history[0].content.length,
    2000
  );
});

test("Excluye roles internos y mensajes inválidos", () => {
  const history =
    buildConversationHistory([
      {
        role: "system",
        content: "Instrucción interna."
      },
      {
        role: "user",
        content: ""
      },
      {
        role: "assistant",
        content: "   "
      },
      {
        role: "user",
        content: "Hola"
      }
    ]);

  assert.deepEqual(
    history,
    [
      {
        role: "user",
        content: "Hola"
      }
    ]
  );
});

test("No envía metadatos adicionales en el historial", () => {
  const history =
    buildConversationHistory([
      {
        role: "assistant",
        content: "Respuesta",
        provider: "gemini",
        source: "mock",
        fallback: false,
        relatedAlertIds: []
      }
    ]);

  assert.deepEqual(
    history,
    [
      {
        role: "assistant",
        content: "Respuesta"
      }
    ]
  );
});

// ========================================
// 4. RESPUESTAS DEL BACKEND
// ========================================

test("Conserva las respuestas generativas y sus metadatos", () => {
  const result =
    normalizeChatResponse(
      createResponse()
    );

  assert.equal(
    result.role,
    "assistant"
  );

  assert.equal(
    result.content,
    "Respuesta de prueba."
  );

  assert.equal(
    result.provider,
    "gemini"
  );

  assert.equal(
    result.fallback,
    false
  );

  assert.equal(
    result.source,
    "mock"
  );

  assert.deepEqual(
    result.relatedAlertIds,
    ["ALERT-001"]
  );

  assert.deepEqual(
    result.relatedRecommendationIds,
    ["REC-001"]
  );
});

test("Identifica correctamente las respuestas alternativas", () => {
  const result =
    normalizeChatResponse(
      createResponse({
        provider: "rules",
        fallback: true,
        source: "supabase"
      })
    );

  assert.equal(
    result.provider,
    "rules"
  );

  assert.equal(
    result.fallback,
    true
  );

  assert.equal(
    result.source,
    "supabase"
  );
});

test("Rechaza respuestas inesperadas del backend", () => {
  for (const result of [
    null,
    {},
    { data: {} },

    createResponse({
      answer: ""
    }),

    createResponse({
      provider: "unknown"
    }),

    createResponse({
      provider: "rules",
      fallback: false
    }),

    createResponse({
      source: "unknown"
    })
  ]) {
    assert.throws(
      () => normalizeChatResponse(result)
    );
  }
});

// ========================================
// 5. ENVÍO DE MENSAJES
// ========================================

test("Envía preguntas y conserva la conversación", async () => {
  const calls = [];

  const state = createChatState({
    storage: null,

    async request(message, history) {
      calls.push({
        message,
        history
      });

      return createResponse();
    }
  });

  assert.equal(
    await state.send(
      "¿Cómo está mi planta?"
    ),

    true
  );

  assert.equal(
    state.getState().messages.length,
    2
  );

  assert.equal(
    await state.send(
      "¿Y la humedad?"
    ),

    true
  );

  assert.equal(
    calls.length,
    2
  );

  assert.deepEqual(
    calls[0].history,
    []
  );

  assert.equal(
    calls[1].history.length,
    2
  );

  assert.equal(
    state.getState().messages.length,
    4
  );
});

test("No realiza solicitudes para preguntas inválidas", async () => {
  let calls = 0;

  const state = createChatState({
    storage: null,

    async request() {
      calls++;

      return createResponse();
    }
  });

  assert.equal(
    await state.send("   "),
    false
  );

  assert.equal(
    calls,
    0
  );

  assert.ok(
    state.getState().error
  );
});

test("Evita solicitudes simultáneas", async () => {
  let resolveRequest;
  let calls = 0;

  const pending = new Promise(
    (resolve) => {
      resolveRequest = resolve;
    }
  );

  const state = createChatState({
    storage: null,

    async request() {
      calls++;

      return pending;
    }
  });

  const first =
    state.send("Primera pregunta");

  try {
    assert.equal(
      state.getState().processing,
      true
    );

    assert.equal(
      await state.send("Segunda pregunta"),
      false
    );

    assert.equal(
      state.reset(),
      false
    );

    assert.equal(calls, 1);

  } finally {
    resolveRequest(
      createResponse()
    );
  }

  await first;

  assert.equal(
    state.getState().processing,
    false
  );
});

// ========================================
// 6. ERRORES Y REINTENTOS
// ========================================

test("Conserva las preguntas fallidas para reintentar", async () => {
  let calls = 0;

  const state = createChatState({
    storage: null,

    async request() {
      calls++;

      if (calls === 1) {
        throw new Error(
          "Error de conexión."
        );
      }

      return createResponse();
    }
  });

  assert.equal(
    await state.send("Hola"),
    false
  );

  assert.equal(
    state.getState().messages.length,
    0
  );

  assert.equal(
    state.getState().pendingMessage,
    "Hola"
  );

  assert.equal(
    state.getState().error,
    "Error de conexión."
  );

  assert.equal(
    await state.retry(),
    true
  );

  assert.equal(
    state.getState().messages.length,
    2
  );

  assert.equal(
    state.getState().pendingMessage,
    null
  );
});

test("Maneja respuestas inválidas sin agregar mensajes incorrectos", async () => {
  const state = createChatState({
    storage: null,

    async request() {
      return {
        data: {}
      };
    }
  });

  assert.equal(
    await state.send("Hola"),
    false
  );

  assert.equal(
    state.getState().messages.length,
    0
  );

  assert.equal(
    state.getState().processing,
    false
  );

  assert.ok(
    state.getState().error
  );
});

// ========================================
// 7. CONTROL DE FRECUENCIA
// ========================================

test("Respeta el tiempo de espera de HTTP 429", async () => {
  let now = 100000;
  let calls = 0;

  const state = createChatState({
    storage: null,

    nowFn: () => now,

    async request() {
      calls++;

      if (calls === 1) {
        const error = new Error(
          "Límite de solicitudes."
        );

        error.code = "CHAT_RATE_LIMIT";
        error.retryAfterSeconds = 30;

        throw error;
      }

      return createResponse();
    }
  });

  await state.send("Hola");

  assert.equal(
    state.getState().retryAfterSeconds,
    30
  );

  assert.equal(
    await state.retry(),
    false
  );

  assert.equal(calls, 1);

  now += 30000;

  assert.equal(
    state.getState().retryAfterSeconds,
    0
  );

  assert.equal(
    await state.retry(),
    true
  );

  assert.equal(calls, 2);
});

test("Iniciar una conversación no elimina el límite de frecuencia", async () => {
  const state = createChatState({
    storage: null,

    nowFn: () => 100000,

    async request() {
      const error = new Error(
        "Límite alcanzado."
      );

      error.code = "CHAT_RATE_LIMIT";
      error.retryAfterSeconds = 60;

      throw error;
    }
  });

  await state.send("Hola");

  state.reset();

  assert.equal(
    state.getState().retryAfterSeconds,
    60
  );

  assert.equal(
    await state.send("Otra pregunta"),
    false
  );
});

// ========================================
// 8. PERSISTENCIA DE SESIÓN
// ========================================

test("Conserva la conversación mediante el almacenamiento de sesión", async () => {
  const storage = createStorage();

  const first = createChatState({
    storage,

    async request() {
      return createResponse();
    }
  });

  await first.send("Hola");

  const second = createChatState({
    storage
  });

  assert.deepEqual(
    second.getState().messages,

    first.getState().messages
  );
});

test("Permite iniciar una conversación nueva", async () => {
  const storage = createStorage();

  const state = createChatState({
    storage,

    async request() {
      return createResponse();
    }
  });

  await state.send("Hola");

  assert.equal(
    state.reset(),
    true
  );

  assert.deepEqual(
    state.getState().messages,
    []
  );

  assert.deepEqual(
    JSON.parse(
      storage.getItem(
        CHAT_CONFIG.storageKey
      )
    ),
    []
  );
});

test("Tolera datos de sesión inválidos", () => {
  const storage = createStorage();

  storage.setItem(
    CHAT_CONFIG.storageKey,
    "{json inválido}"
  );

  const state = createChatState({
    storage
  });

  assert.deepEqual(
    state.getState().messages,
    []
  );
});

// ========================================
// 9. SEGURIDAD DEL CONTENIDO
// ========================================

test("Conserva las respuestas como cadenas de texto", () => {
  const answer =
    '<script>alert("test")</script>';

  const result =
    normalizeChatResponse(
      createResponse({
        answer
      })
    );

  assert.equal(
    typeof result.content,
    "string"
  );

  assert.equal(
    result.content,
    answer
  );
});

// ========================================
// 10. ESTADO COMPARTIDO
// ========================================

test("Notifica los cambios a distintas interfaces", async () => {
  const state = createChatState({
    storage: null,

    async request() {
      return createResponse();
    }
  });

  const first = [];
  const second = [];

  const unsubscribeFirst =
    state.subscribe(
      (value) => first.push(value)
    );

  const unsubscribeSecond =
    state.subscribe(
      (value) => second.push(value)
    );

  await state.send("Hola");

  assert.equal(
    first.at(-1).messages.length,
    2
  );

  assert.deepEqual(
    first,
    second
  );

  unsubscribeFirst();
  unsubscribeSecond();
});