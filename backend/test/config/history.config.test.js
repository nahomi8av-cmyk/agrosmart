import test from "node:test";
import assert from "node:assert/strict";

import {
  DAY_MS,
  HISTORY_PERIODS,
  HISTORY_PERIOD_DURATION_MS,
  HISTORY_CONFIG
} from "../../src/config/history.config.js";

import {
  MAX_HISTORY_LIMIT
} from "../../src/repositories/providers/provider.helpers.js";

// ========================================
// CONFIGURACIÓN TEMPORAL
// ========================================

test("Un día equivale a 86400000 milisegundos", () => {
  assert.equal(DAY_MS, 86400000);
});

test("Contiene los cuatro periodos permitidos", () => {
  assert.deepEqual(HISTORY_PERIODS, [
    "24h",
    "7d",
    "30d",
    "custom"
  ]);
});

const durationCases = [
  ["24h", 86400000],
  ["7d", 604800000],
  ["30d", 2592000000]
];

for (const [period, expected] of durationCases) {
  test(`Duración correcta del periodo ${period}`, () => {
    assert.equal(
      HISTORY_PERIOD_DURATION_MS[period],
      expected
    );
  });
}

test("El periodo custom no tiene duración predefinida", () => {
  assert.equal(
    Object.hasOwn(HISTORY_PERIOD_DURATION_MS, "custom"),
    false
  );
});

// ========================================
// CONFIGURACIÓN HISTÓRICA
// ========================================

const configCases = [
  ["defaultPeriod", "24h"],
  ["defaultLimit", 500],
  ["minLimit", 1],
  ["maxLimit", 1000],
  ["maxCustomPeriodDays", 30],
  ["maxCustomPeriodMs", 2592000000],
  ["queryPageSize", 1000],
  ["lookaheadRecords", 1],
  ["statisticsScope", "returned_records"]
];

for (const [property, expected] of configCases) {
  test(`Configuración correcta de ${property}`, () => {
    assert.equal(
      HISTORY_CONFIG[property],
      expected
    );
  });
}

// ========================================
// CONSISTENCIA DE LA CONFIGURACIÓN
// ========================================

test("El periodo predeterminado está permitido", () => {
  assert.ok(
    HISTORY_PERIODS.includes(
      HISTORY_CONFIG.defaultPeriod
    )
  );
});

test("El límite predeterminado está dentro del rango", () => {
  assert.ok(
    HISTORY_CONFIG.defaultLimit >=
      HISTORY_CONFIG.minLimit
  );

  assert.ok(
    HISTORY_CONFIG.defaultLimit <=
      HISTORY_CONFIG.maxLimit
  );
});

test("El límite máximo coincide con el del proveedor", () => {
  assert.equal(
    HISTORY_CONFIG.maxLimit,
    MAX_HISTORY_LIMIT
  );
});

test("La duración máxima personalizada es consistente", () => {
  assert.equal(
    HISTORY_CONFIG.maxCustomPeriodMs,
    HISTORY_CONFIG.maxCustomPeriodDays * DAY_MS
  );
});

test("El tamaño de página no supera el máximo establecido", () => {
  assert.ok(
    HISTORY_CONFIG.queryPageSize <=
      HISTORY_CONFIG.maxLimit
  );

  assert.ok(
    HISTORY_CONFIG.queryPageSize > 0
  );
});

// ========================================
// INMUTABILIDAD
// ========================================

for (const [name, value] of [
  ["HISTORY_CONFIG", HISTORY_CONFIG],
  ["HISTORY_PERIODS", HISTORY_PERIODS],
  [
    "HISTORY_PERIOD_DURATION_MS",
    HISTORY_PERIOD_DURATION_MS
  ]
]) {
  test(`${name} es inmutable`, () => {
    assert.equal(
      Object.isFrozen(value),
      true
    );
  });
}