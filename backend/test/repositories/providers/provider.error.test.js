import test from "node:test";
import assert from "node:assert/strict";

import {
  ProviderError,
  PROVIDER_ERROR_CODES,
  mapSupabaseError
} from "../../../src/repositories/providers/provider.error.js";

// ========================================
// CLASE PROVIDER ERROR
// ========================================

test("ProviderError es una instancia de Error", () => {
  const error = new ProviderError(
    "QUERY_ERROR",
    "Error de consulta."
  );

  assert.ok(error instanceof Error);
  assert.ok(error instanceof ProviderError);
});

test("ProviderError conserva el nombre, código y mensaje", () => {
  const error = new ProviderError(
    "INVALID_QUERY",
    "Consulta inválida."
  );

  assert.equal(error.name, "ProviderError");
  assert.equal(error.code, "INVALID_QUERY");
  assert.equal(error.message, "Consulta inválida.");
});

test("ProviderError establece valores predeterminados", () => {
  const error = new ProviderError(
    "QUERY_ERROR",
    "Error de consulta."
  );

  assert.equal(error.source, null);
  assert.equal(error.stationType, null);
  assert.equal(error.retryable, false);
});

test("ProviderError conserva los metadatos proporcionados", () => {
  const error = new ProviderError(
    "CONNECTION_ERROR",
    "Error de conexión.",
    {
      source: "supabase",
      stationType: "soil",
      retryable: true
    }
  );

  assert.equal(error.source, "supabase");
  assert.equal(error.stationType, "soil");
  assert.equal(error.retryable, true);
});

test("Los códigos de error son inmutables", () => {
  assert.equal(
    Object.isFrozen(PROVIDER_ERROR_CODES),
    true
  );
});

test("Los códigos de error son únicos", () => {
  const codes = Object.values(PROVIDER_ERROR_CODES);

  assert.equal(
    new Set(codes).size,
    codes.length
  );
});

// ========================================
// FUNCIÓN AUXILIAR DE VERIFICACIÓN
// ========================================

function assertMappedError(
  error,
  expectedCode,
  expectedRetryable,
  stationType = "soil"
) {
  assert.ok(error instanceof ProviderError);
  assert.equal(error.code, expectedCode);
  assert.equal(error.source, "supabase");
  assert.equal(error.stationType, stationType);
  assert.equal(error.retryable, expectedRetryable);

  assert.ok(
    typeof error.message === "string" &&
    error.message.length > 0
  );
}

// ========================================
// TIEMPO DE ESPERA AGOTADO
// ========================================

const timeoutCases = [
  {
    name: "indicador explícito de timeout",
    error: null,
    options: { timedOut: true }
  },
  {
    name: "TimeoutError",
    error: { name: "TimeoutError" },
    options: {}
  },
  {
    name: "HTTP 408",
    error: {},
    options: { status: 408 }
  },
  {
    name: "HTTP 504",
    error: {},
    options: { status: 504 }
  },
  {
    name: "PostgreSQL 57014",
    error: { code: "57014" },
    options: {}
  }
];

for (const item of timeoutCases) {
  test(`Clasifica timeout mediante ${item.name}`, () => {
    const error = mapSupabaseError(
      item.error,
      {
        stationType: "soil",
        ...item.options
      }
    );

    assertMappedError(
      error,
      "TIMEOUT",
      true
    );
  });
}

// ========================================
// ERRORES DE AUTENTICACIÓN
// ========================================

const authCases = [
  {
    name: "HTTP 401",
    error: {},
    options: { status: 401 }
  },
  {
    name: "PGRST301",
    error: { code: "PGRST301" },
    options: {}
  },
  {
    name: "PGRST302",
    error: { code: "PGRST302" },
    options: {}
  }
];

for (const item of authCases) {
  test(`Clasifica autenticación mediante ${item.name}`, () => {
    const error = mapSupabaseError(
      item.error,
      {
        stationType: "soil",
        ...item.options
      }
    );

    assertMappedError(
      error,
      "AUTH_ERROR",
      false
    );
  });
}

// ========================================
// PERMISOS INSUFICIENTES
// ========================================

test("Clasifica HTTP 403 como acceso denegado", () => {
  const error = mapSupabaseError({}, {
    stationType: "soil",
    status: 403
  });

  assertMappedError(
    error,
    "ACCESS_DENIED",
    false
  );
});

test("Clasifica PostgreSQL 42501 como acceso denegado", () => {
  const error = mapSupabaseError(
    { code: "42501" },
    { stationType: "soil" }
  );

  assertMappedError(
    error,
    "ACCESS_DENIED",
    false
  );
});

// ========================================
// LÍMITE DE SOLICITUDES
// ========================================

test("Clasifica HTTP 429 como límite de solicitudes", () => {
  const error = mapSupabaseError({}, {
    stationType: "soil",
    status: 429
  });

  assertMappedError(
    error,
    "RATE_LIMIT",
    true
  );
});

// ========================================
// ERRORES DE CONEXIÓN
// ========================================

for (const status of [0, 502, 503]) {
  test(`Clasifica HTTP ${status} como error de conexión`, () => {
    const error = mapSupabaseError({}, {
      stationType: "soil",
      status
    });

    assertMappedError(
      error,
      "CONNECTION_ERROR",
      true
    );
  });
}

test("Clasifica TypeError como error de conexión", () => {
  const error = mapSupabaseError(
    new TypeError("fetch failed"),
    { stationType: "soil" }
  );

  assertMappedError(
    error,
    "CONNECTION_ERROR",
    true
  );
});

// ========================================
// ERRORES GENERALES DE CONSULTA
// ========================================

for (const status of [400, 404, 409, 422]) {
  test(`Clasifica HTTP ${status} como error no reintentable`, () => {
    const error = mapSupabaseError({}, {
      stationType: "soil",
      status
    });

    assertMappedError(
      error,
      "QUERY_ERROR",
      false
    );
  });
}

for (const status of [500, 501, 505]) {
  test(`Clasifica HTTP ${status} como error reintentable`, () => {
    const error = mapSupabaseError({}, {
      stationType: "soil",
      status
    });

    assertMappedError(
      error,
      "QUERY_ERROR",
      true
    );
  });
}

test("Controla códigos externos desconocidos", () => {
  const error = mapSupabaseError(
    { code: "UNKNOWN_EXTERNAL_ERROR" },
    { stationType: "soil" }
  );

  assertMappedError(
    error,
    "QUERY_ERROR",
    false
  );
});

test("Controla errores nulos", () => {
  const error = mapSupabaseError(
    null,
    { stationType: "soil" }
  );

  assertMappedError(
    error,
    "QUERY_ERROR",
    false
  );
});

test("Controla errores sin parámetros adicionales", () => {
  const error = mapSupabaseError(
    new Error("Unknown error")
  );

  assert.ok(error instanceof ProviderError);
  assert.equal(error.code, "QUERY_ERROR");
  assert.equal(error.source, "supabase");
  assert.equal(error.stationType, null);
});

// ========================================
// PRIORIDAD DE CLASIFICACIÓN
// ========================================

test("El timeout tiene prioridad sobre otros errores", () => {
  const error = mapSupabaseError(
    { code: "42501" },
    {
      stationType: "soil",
      status: 403,
      timedOut: true
    }
  );

  assertMappedError(
    error,
    "TIMEOUT",
    true
  );
});

test("Conserva la identificación de la estación meteorológica", () => {
  const error = mapSupabaseError({}, {
    stationType: "weather",
    status: 503
  });

  assertMappedError(
    error,
    "CONNECTION_ERROR",
    true,
    "weather"
  );
});

// ========================================
// SEGURIDAD DE LOS MENSAJES
// ========================================

test("No expone claves contenidas en errores externos", () => {
  const sensitiveValue =
    "sb_publishable_example_sensitive_value";

  const error = mapSupabaseError(
    {
      message: `Invalid API key: ${sensitiveValue}`
    },
    {
      stationType: "soil",
      status: 401
    }
  );

  assert.equal(
    error.message.includes(sensitiveValue),
    false
  );

  assert.equal(
    JSON.stringify(error).includes(sensitiveValue),
    false
  );
});

test("No conserva detalles internos del error de Supabase", () => {
  const externalError = {
    message: "Internal database information",
    details: "Private database details",
    hint: "Internal configuration hint",
    code: "UNKNOWN"
  };

  const error = mapSupabaseError(
    externalError,
    { stationType: "soil" }
  );

  assert.equal(error.details, undefined);
  assert.equal(error.hint, undefined);
  assert.equal(error.cause, undefined);

  assert.notEqual(
    error.message,
    externalError.message
  );
});

test("No expone URL privadas en errores de conexión", () => {
  const privateUrl =
    "https://example.test/private-endpoint";

  const error = mapSupabaseError(
    new TypeError(`Failed to fetch ${privateUrl}`),
    { stationType: "weather" }
  );

  assert.equal(
    error.message.includes(privateUrl),
    false
  );
});