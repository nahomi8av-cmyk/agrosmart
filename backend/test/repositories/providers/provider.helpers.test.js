import test from "node:test";
import assert from "node:assert/strict";

import {
  STATION_TYPES,
  MAX_HISTORY_LIMIT,
  validateStationType,
  validateHistoryQuery
} from "../../../src/repositories/providers/provider.helpers.js";

import {
  ProviderError
} from "../../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createValidQuery() {
  return {
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-02T00:00:00.000Z",
    limit: 100
  };
}

function assertInvalidQuery(query) {
  assert.throws(
    () => validateHistoryQuery(query, {
      source: "mock",
      stationType: "soil"
    }),
    (error) => {
      assert.ok(error instanceof ProviderError);
      assert.equal(error.code, "INVALID_QUERY");
      assert.equal(error.source, "mock");
      assert.equal(error.stationType, "soil");
      assert.equal(error.retryable, false);

      return true;
    }
  );
}

// ========================================
// CONSTANTES
// ========================================

test("Define únicamente las estaciones soil y weather", () => {
  assert.deepEqual(
    STATION_TYPES,
    ["soil", "weather"]
  );
});

test("La lista de estaciones es inmutable", () => {
  assert.equal(
    Object.isFrozen(STATION_TYPES),
    true
  );
});

test("El límite máximo de historial es de 1000 registros", () => {
  assert.equal(MAX_HISTORY_LIMIT, 1000);
});

// ========================================
// ESTACIONES VÁLIDAS
// ========================================

for (const source of ["mock", "supabase"]) {
  for (const stationType of ["soil", "weather"]) {
    test(`Acepta la estación ${stationType} en modo ${source}`, () => {
      assert.equal(
        validateStationType(stationType, source),
        stationType
      );
    });
  }
}

// ========================================
// ESTACIONES INVÁLIDAS
// ========================================

const invalidStations = [
  { name: "desconocida", value: "unknown" },
  { name: "vacía", value: "" },
  { name: "con espacios", value: " soil " },
  { name: "en mayúsculas", value: "SOIL" },
  { name: "nula", value: null },
  { name: "indefinida", value: undefined },
  { name: "numérica", value: 123 },
  { name: "objeto", value: {} },
  { name: "arreglo", value: ["soil"] },
  { name: "propiedad heredada", value: "__proto__" }
];

for (const item of invalidStations) {
  test(`Rechaza estación ${item.name}`, () => {
    assert.throws(
      () => validateStationType(
        item.value,
        "supabase"
      ),
      (error) => {
        assert.ok(error instanceof ProviderError);
        assert.equal(error.code, "INVALID_STATION");
        assert.equal(error.source, "supabase");
        assert.equal(error.retryable, false);

        return true;
      }
    );
  });
}

// ========================================
// CONSULTAS VÁLIDAS
// ========================================

test("Acepta una consulta histórica válida", () => {
  const query = createValidQuery();

  assert.deepEqual(
    validateHistoryQuery(query),
    query
  );
});

test("Acepta el límite mínimo de un registro", () => {
  const query = createValidQuery();

  query.limit = 1;

  const result = validateHistoryQuery(query);

  assert.equal(result.limit, 1);
});

test("Acepta el límite máximo de 1000 registros", () => {
  const query = createValidQuery();

  query.limit = MAX_HISTORY_LIMIT;

  const result = validateHistoryQuery(query);

  assert.equal(result.limit, 1000);
});

test("Normaliza fechas con desplazamiento horario a UTC", () => {
  const result = validateHistoryQuery({
    from: "2026-12-01T08:00:00-06:00",
    to: "2026-12-01T09:00:00-06:00",
    limit: 20
  });

  assert.equal(
    result.from,
    "2026-12-01T14:00:00.000Z"
  );

  assert.equal(
    result.to,
    "2026-12-01T15:00:00.000Z"
  );
});

test("Acepta un intervalo de un milisegundo", () => {
  const result = validateHistoryQuery({
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-01T00:00:00.001Z",
    limit: 1
  });

  assert.equal(result.limit, 1);

  assert.equal(
    Date.parse(result.to) - Date.parse(result.from),
    1
  );
});

test("No modifica la consulta original", () => {
  const query = {
    from: "2026-12-01T08:00:00-06:00",
    to: "2026-12-01T09:00:00-06:00",
    limit: 100
  };

  const original = structuredClone(query);

  validateHistoryQuery(query);

  assert.deepEqual(query, original);
});

test("Devuelve únicamente los parámetros reconocidos", () => {
  const query = {
    ...createValidQuery(),
    unknownParameter: "ignored"
  };

  const result = validateHistoryQuery(query);

  assert.deepEqual(
    Object.keys(result).sort(),
    ["from", "limit", "to"]
  );
});

// ========================================
// CONSULTAS INCOMPLETAS
// ========================================

test("Rechaza una consulta indefinida", () => {
  assertInvalidQuery(undefined);
});

test("Rechaza una consulta nula", () => {
  assertInvalidQuery(null);
});

test("Rechaza una consulta vacía", () => {
  assertInvalidQuery({});
});

for (const property of ["from", "to", "limit"]) {
  test(`Rechaza una consulta sin ${property}`, () => {
    const query = createValidQuery();

    delete query[property];

    assertInvalidQuery(query);
  });
}

// ========================================
// FECHAS INCORRECTAS
// ========================================

const invalidDates = [
  { name: "inválida", value: "invalid-date" },
  { name: "vacía", value: "" },
  { name: "con espacios", value: " " },
  { name: "nula", value: null },
  { name: "numérica", value: 1764547200000 },
  { name: "objeto Date", value: new Date() },
  { name: "objeto", value: {} }
];

for (const property of ["from", "to"]) {
  for (const item of invalidDates) {
    test(`Rechaza fecha ${property} ${item.name}`, () => {
      const query = createValidQuery();

      query[property] = item.value;

      assertInvalidQuery(query);
    });
  }
}

test("Rechaza fechas inicial y final iguales", () => {
  const query = createValidQuery();

  query.to = query.from;

  assertInvalidQuery(query);
});

test("Rechaza fecha inicial posterior a la final", () => {
  const query = createValidQuery();

  [query.from, query.to] = [
    query.to,
    query.from
  ];

  assertInvalidQuery(query);
});

test("Rechaza fechas equivalentes con diferentes zonas horarias", () => {
  assertInvalidQuery({
    from: "2026-12-01T08:00:00-06:00",
    to: "2026-12-01T14:00:00Z",
    limit: 10
  });
});

// ========================================
// LÍMITES INCORRECTOS
// ========================================

const invalidLimits = [
  { name: "cero", value: 0 },
  { name: "negativo", value: -1 },
  { name: "decimal", value: 1.5 },
  { name: "superior al máximo", value: 1001 },
  { name: "cadena numérica", value: "100" },
  { name: "nulo", value: null },
  { name: "indefinido", value: undefined },
  { name: "NaN", value: NaN },
  { name: "Infinity", value: Infinity },
  { name: "booleano", value: true },
  {
    name: "entero fuera del rango seguro",
    value: Number.MAX_SAFE_INTEGER + 1
  }
];

for (const item of invalidLimits) {
  test(`Rechaza límite ${item.name}`, () => {
    const query = createValidQuery();

    query.limit = item.value;

    assertInvalidQuery(query);
  });
}

// ========================================
// CONTEXTO DEL ERROR
// ========================================

test("Conserva el contexto de una consulta de Supabase", () => {
  assert.throws(
    () => validateHistoryQuery(
      {
        ...createValidQuery(),
        limit: 0
      },
      {
        source: "supabase",
        stationType: "weather"
      }
    ),
    (error) => {
      assert.ok(error instanceof ProviderError);
      assert.equal(error.code, "INVALID_QUERY");
      assert.equal(error.source, "supabase");
      assert.equal(error.stationType, "weather");

      return true;
    }
  );
});

test("Controla consultas inválidas sin contexto adicional", () => {
  assert.throws(
    () => validateHistoryQuery({}),
    (error) => {
      assert.ok(error instanceof ProviderError);
      assert.equal(error.code, "INVALID_QUERY");
      assert.equal(error.source, null);
      assert.equal(error.stationType, null);

      return true;
    }
  );
});