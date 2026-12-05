import test from "node:test";
import assert from "node:assert/strict";

import {
  createReadingError,
  isValidReadingId,
  isValidDatabaseId,
  normalizeReadingTimestamp
} from "../../src/normalizers/reading.helpers.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// IDENTIFICADORES INTERNOS
// ========================================

for (const id of [
  "soil-mock-0001",
  "soil-supabase-41",
  "reading-1"
]) {
  test(`Acepta identificador interno ${id}`, () => {
    assert.equal(isValidReadingId(id), true);
  });
}

for (const id of [
  null,
  undefined,
  "",
  " ",
  41,
  {},
  []
]) {
  test(`Rechaza identificador interno ${String(id)}`, () => {
    assert.equal(isValidReadingId(id), false);
  });
}

// ========================================
// IDENTIFICADORES DE POSTGRESQL
// ========================================

for (const id of [
  1,
  41,
  Number.MAX_SAFE_INTEGER,
  "41",
  "9223372036854775807"
]) {
  test(`Acepta identificador de base de datos ${id}`, () => {
    assert.equal(isValidDatabaseId(id), true);
  });
}

for (const id of [
  0,
  -1,
  1.5,
  NaN,
  Infinity,
  Number.MAX_SAFE_INTEGER + 1,
  "",
  "0",
  "-1",
  "1.5",
  "abc",
  "041",
  " 41 ",
  null,
  undefined,
  true
]) {
  test(`Rechaza identificador de base de datos ${String(id)}`, () => {
    assert.equal(isValidDatabaseId(id), false);
  });
}

// ========================================
// NORMALIZACIÓN TEMPORAL
// ========================================

const options = {
  source: "supabase",
  stationType: "soil",
  fieldName: "created_at"
};

test("Conserva una fecha UTC válida", () => {
  assert.equal(
    normalizeReadingTimestamp(
      "2026-12-04T18:00:00.000Z",
      options
    ),
    "2026-12-04T18:00:00.000Z"
  );
});

test("Convierte una fecha con desplazamiento horario a UTC", () => {
  assert.equal(
    normalizeReadingTimestamp(
      "2026-12-04T12:00:00-06:00",
      options
    ),
    "2026-12-04T18:00:00.000Z"
  );
});

test("Normaliza fechas de PostgreSQL con microsegundos", () => {
  assert.equal(
    normalizeReadingTimestamp(
      "2026-12-02T18:56:54.701985+00:00",
      options
    ),
    "2026-12-02T18:56:54.701Z"
  );
});

test("Permite null cuando la fecha es opcional", () => {
  assert.equal(
    normalizeReadingTimestamp(
      null,
      {
        ...options,
        fieldName: "receivedAt",
        nullable: true
      }
    ),
    null
  );
});

const invalidDates = [
  null,
  undefined,
  "",
  " ",
  "invalid-date",
  "2026-12-04",
  "2026-12-04T18:00:00",
  1760000000000,
  new Date(),
  {}
];

for (const value of invalidDates) {
  test(`Rechaza fecha inválida ${String(value)}`, () => {
    assert.throws(
      () => normalizeReadingTimestamp(
        value,
        options
      ),
      (error) => {
        assert.ok(error instanceof ProviderError);

        assert.equal(
          error.code,
          "INVALID_DATA"
        );

        assert.equal(error.source, "supabase");
        assert.equal(error.stationType, "soil");

        assert.match(
          error.message,
          /created_at/
        );

        return true;
      }
    );
  });
}

// ========================================
// ERRORES ESTRUCTURALES
// ========================================

test("Construye un error estructural de lectura", () => {
  const error = createReadingError(
    "mock",
    "soil",
    "Registro incorrecto."
  );

  assert.ok(error instanceof ProviderError);
  assert.equal(error.code, "INVALID_DATA");
  assert.equal(error.source, "mock");
  assert.equal(error.stationType, "soil");
  assert.equal(error.message, "Registro incorrecto.");
  assert.equal(error.retryable, false);
});

test("Conserva el contexto de la estación meteorológica", () => {
  const error = createReadingError(
    "supabase",
    "weather",
    "Registro incorrecto."
  );

  assert.equal(error.source, "supabase");
  assert.equal(error.stationType, "weather");
});