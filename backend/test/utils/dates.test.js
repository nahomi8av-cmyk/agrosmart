import test from "node:test";
import assert from "node:assert/strict";

import {
  isValidIsoTimestamp,
  normalizeIsoTimestamp,
  isValidDate,
  resolvePredefinedDateRange,
  calculateDateRangeDurationMs
} from "../../src/utils/dates.js";

// ========================================
// FECHAS ISO 8601 VÁLIDAS
// ========================================

const validTimestamps = [
  "2026-12-05T12:00:00Z",
  "2026-12-05T12:00:00.1Z",
  "2026-12-05T12:00:00.12Z",
  "2026-12-05T12:00:00.123Z",
  "2026-12-05T06:00:00-06:00",
  "2026-12-05T13:00:00+01:00",
  "2026-12-05T12:00:00+00:00",
  "2026-12-05T12:00:00-00:00",
  "2026-12-05T12:00:00+05:30",
  "2026-12-05T12:00:00+05:45",
  "2026-12-05T12:00:00+14:00",
  "2026-12-05T12:00:00-14:00",
  "2024-02-29T12:00:00Z",
  "2000-02-29T12:00:00Z",
  "2026-02-28T12:00:00Z",
  "2026-04-30T12:00:00Z",
  "2026-01-01T00:00:00Z",
  "2026-12-31T23:59:59.999Z",
  "2026-12-05T12:59:59Z",
  "0001-01-01T00:00:00Z"
];

for (const timestamp of validTimestamps) {
  test(`Acepta fecha válida: ${timestamp}`, () => {
    assert.equal(
      isValidIsoTimestamp(timestamp),
      true
    );
  });
}

// ========================================
// FECHAS ISO 8601 INVÁLIDAS
// ========================================

const invalidTimestamps = [
  ["null", null],
  ["undefined", undefined],
  ["número", 123456789],
  ["booleano", true],
  ["objeto", {}],
  ["arreglo", []],
  ["objeto Date", new Date()],
  ["cadena vacía", ""],
  ["espacios", "   "],
  ["texto arbitrario", "invalid-date"],

  ["sin zona horaria", "2026-12-05T12:00:00"],
  ["solo fecha", "2026-12-05"],
  ["sin segundos", "2026-12-05T12:00Z"],
  ["formato local", "05/12/2026"],
  ["separador incorrecto", "2026-12-05 12:00:00Z"],
  ["espacio inicial", " 2026-12-05T12:00:00Z"],
  ["espacio final", "2026-12-05T12:00:00Z "],

  ["año cero", "0000-01-01T00:00:00Z"],
  ["mes cero", "2026-00-05T12:00:00Z"],
  ["mes trece", "2026-13-05T12:00:00Z"],
  ["día cero", "2026-12-00T12:00:00Z"],
  ["día treinta y dos", "2026-12-32T12:00:00Z"],
  ["31 de abril", "2026-04-31T12:00:00Z"],
  ["30 de febrero", "2026-02-30T12:00:00Z"],
  ["año no bisiesto", "2026-02-29T12:00:00Z"],
  ["siglo no bisiesto", "1900-02-29T12:00:00Z"],

  ["hora 24", "2026-12-05T24:00:00Z"],
  ["hora 25", "2026-12-05T25:00:00Z"],
  ["minuto 60", "2026-12-05T12:60:00Z"],
  ["segundo 60", "2026-12-05T12:00:60Z"],

  ["precisión excesiva", "2026-12-05T12:00:00.123456Z"],
  ["fracción vacía", "2026-12-05T12:00:00.Z"],

  ["zona +15", "2026-12-05T12:00:00+15:00"],
  ["zona -15", "2026-12-05T12:00:00-15:00"],
  ["zona +14:01", "2026-12-05T12:00:00+14:01"],
  ["zona -14:30", "2026-12-05T12:00:00-14:30"],
  ["minutos de zona inválidos", "2026-12-05T12:00:00+05:60"],
  ["zona sin dos puntos", "2026-12-05T12:00:00-0600"],
  ["zona incompleta", "2026-12-05T12:00:00+06"],
  ["zona textual", "2026-12-05T12:00:00UTC"]
];

for (const [name, timestamp] of invalidTimestamps) {
  test(`Rechaza fecha inválida: ${name}`, () => {
    assert.equal(
      isValidIsoTimestamp(timestamp),
      false
    );
  });

  test(`No normaliza fecha inválida: ${name}`, () => {
    assert.throws(
      () => normalizeIsoTimestamp(timestamp),
      RangeError
    );
  });
}

// ========================================
// NORMALIZACIÓN A UTC
// ========================================

const normalizationCases = [
  [
    "2026-12-05T12:00:00Z",
    "2026-12-05T12:00:00.000Z"
  ],
  [
    "2026-12-05T12:00:00.1Z",
    "2026-12-05T12:00:00.100Z"
  ],
  [
    "2026-12-05T12:00:00.12Z",
    "2026-12-05T12:00:00.120Z"
  ],
  [
    "2026-12-05T12:00:00.123Z",
    "2026-12-05T12:00:00.123Z"
  ],
  [
    "2026-12-05T06:00:00-06:00",
    "2026-12-05T12:00:00.000Z"
  ],
  [
    "2026-12-05T13:00:00+01:00",
    "2026-12-05T12:00:00.000Z"
  ],
  [
    "2026-12-05T00:00:00+06:00",
    "2026-12-04T18:00:00.000Z"
  ],
  [
    "2026-12-31T23:00:00-06:00",
    "2027-01-01T05:00:00.000Z"
  ]
];

for (const [original, expected] of normalizationCases) {
  test(`Normaliza a UTC: ${original}`, () => {
    assert.equal(
      normalizeIsoTimestamp(original),
      expected
    );
  });
}

// ========================================
// OBJETOS DATE
// ========================================

const dateCases = [
  ["Date válido", new Date("2026-12-05T12:00:00Z"), true],
  ["Date actual", new Date(), true],
  ["Date inválido", new Date("invalid"), false],
  ["cadena ISO", "2026-12-05T12:00:00Z", false],
  ["número", 0, false],
  ["null", null, false],
  ["undefined", undefined, false],
  ["objeto", {}, false],
  ["arreglo", [], false],
  ["booleano", false, false]
];

for (const [name, value, expected] of dateCases) {
  test(`Valida objeto Date: ${name}`, () => {
    assert.equal(
      isValidDate(value),
      expected
    );
  });
}

// ========================================
// PERIODOS PREDEFINIDOS
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const periodCases = [
  ["24h", "2026-12-04T12:00:00.000Z"],
  ["7d", "2026-11-28T12:00:00.000Z"],
  ["30d", "2026-11-05T12:00:00.000Z"]
];

for (const [period, expectedFrom] of periodCases) {
  test(`Resuelve el periodo ${period}`, () => {
    assert.deepEqual(
      resolvePredefinedDateRange(period, NOW),
      {
        from: expectedFrom,
        to: NOW.toISOString()
      }
    );
  });
}

for (const [period, duration] of [
  ["24h", 86400000],
  ["7d", 604800000],
  ["30d", 2592000000]
]) {
  test(`Conserva duración exacta de ${period}`, () => {
    const { from, to } =
      resolvePredefinedDateRange(period, NOW);

    assert.equal(
      Date.parse(to) - Date.parse(from),
      duration
    );
  });
}

for (const period of [
  "custom",
  "year",
  "1d",
  "24H",
  "",
  null,
  undefined,
  "constructor",
  "toString"
]) {
  test(`Rechaza periodo predefinido: ${String(period)}`, () => {
    assert.throws(
      () => resolvePredefinedDateRange(period, NOW),
      RangeError
    );
  });
}

for (const [name, value] of [
  ["Date inválido", new Date("invalid")],
  ["cadena", "2026-12-05T12:00:00Z"],
  ["null", null],
  ["número", 123],
  ["objeto", {}]
]) {
  test(`Rechaza referencia temporal incorrecta: ${name}`, () => {
    assert.throws(
      () => resolvePredefinedDateRange("24h", value),
      TypeError
    );
  });
}

test("No modifica la fecha de referencia", () => {
  const reference = new Date(NOW);
  const original = reference.getTime();

  resolvePredefinedDateRange("7d", reference);

  assert.equal(
    reference.getTime(),
    original
  );
});

test("Resuelve correctamente un cambio de año", () => {
  assert.deepEqual(
    resolvePredefinedDateRange(
      "24h",
      new Date("2027-01-01T00:00:00Z")
    ),
    {
      from: "2026-12-31T00:00:00.000Z",
      to: "2027-01-01T00:00:00.000Z"
    }
  );
});

test("Resuelve correctamente un cambio de mes bisiesto", () => {
  assert.deepEqual(
    resolvePredefinedDateRange(
      "24h",
      new Date("2024-03-01T00:00:00Z")
    ),
    {
      from: "2024-02-29T00:00:00.000Z",
      to: "2024-03-01T00:00:00.000Z"
    }
  );
});

// ========================================
// DURACIÓN ENTRE FECHAS
// ========================================

const durationCases = [
  [
    "un milisegundo",
    "2026-12-05T12:00:00.000Z",
    "2026-12-05T12:00:00.001Z",
    1
  ],
  [
    "un segundo",
    "2026-12-05T12:00:00Z",
    "2026-12-05T12:00:01Z",
    1000
  ],
  [
    "una hora",
    "2026-12-05T12:00:00Z",
    "2026-12-05T13:00:00Z",
    3600000
  ],
  [
    "un día",
    "2026-12-04T12:00:00Z",
    "2026-12-05T12:00:00Z",
    86400000
  ],
  [
    "siete días",
    "2026-11-28T12:00:00Z",
    "2026-12-05T12:00:00Z",
    604800000
  ],
  [
    "treinta días",
    "2026-11-05T12:00:00Z",
    "2026-12-05T12:00:00Z",
    2592000000
  ],
  [
    "zonas horarias diferentes",
    "2026-12-05T06:00:00-06:00",
    "2026-12-05T14:00:00+01:00",
    3600000
  ]
];

for (const [
  name,
  from,
  to,
  expected
] of durationCases) {
  test(`Calcula duración: ${name}`, () => {
    assert.equal(
      calculateDateRangeDurationMs(from, to),
      expected
    );
  });
}

const invalidRanges = [
  [
    "fechas iguales",
    "2026-12-05T12:00:00Z",
    "2026-12-05T12:00:00Z"
  ],
  [
    "fechas invertidas",
    "2026-12-05T12:00:00Z",
    "2026-12-04T12:00:00Z"
  ],
  [
    "mismo instante con zonas distintas",
    "2026-12-05T06:00:00-06:00",
    "2026-12-05T12:00:00Z"
  ],
  [
    "fecha inicial inválida",
    "invalid",
    "2026-12-05T12:00:00Z"
  ],
  [
    "fecha final inválida",
    "2026-12-05T12:00:00Z",
    "invalid"
  ],
  [
    "fecha inicial nula",
    null,
    "2026-12-05T12:00:00Z"
  ],
  [
    "fecha final nula",
    "2026-12-05T12:00:00Z",
    null
  ]
];

for (const [name, from, to] of invalidRanges) {
  test(`Rechaza duración inválida: ${name}`, () => {
    assert.throws(
      () => calculateDateRangeDurationMs(from, to),
      RangeError
    );
  });
}