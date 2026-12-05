import test from "node:test";
import assert from "node:assert/strict";

import {
  validateHistoryParameters,
  ValidationError,
  VALIDATION_ERROR_CODES
} from "../../src/utils/validators.js";

// ========================================
// CONFIGURACIÓN Y AUXILIARES
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const FROM = "2026-12-04T12:00:00Z";
const TO = "2026-12-05T12:00:00Z";

function validate(query) {
  return validateHistoryParameters(
    query,
    { now: NOW }
  );
}

function assertValidationError(
  code,
  details = null
) {
  return (error) => {
    assert.ok(
      error instanceof ValidationError
    );

    assert.equal(
      error.name,
      "ValidationError"
    );

    assert.equal(
      error.code,
      code
    );

    assert.equal(
      typeof error.message,
      "string"
    );

    assert.ok(error.message.length > 0);

    if (details !== null) {
      assert.deepEqual(
        error.details,
        details
      );
    }

    return true;
  };
}

// ========================================
// CLASE Y CÓDIGOS DE ERROR
// ========================================

test("ValidationError extiende Error", () => {
  const error = new ValidationError(
    "INVALID_PARAMETER",
    "Parámetro incorrecto."
  );

  assert.ok(error instanceof Error);
  assert.ok(error instanceof ValidationError);

  assert.equal(error.name, "ValidationError");
  assert.equal(error.code, "INVALID_PARAMETER");
  assert.equal(error.message, "Parámetro incorrecto.");
  assert.equal(error.details, null);
});

test("ValidationError conserva los detalles", () => {
  const details = {
    parameter: "limit"
  };

  const error = new ValidationError(
    "INVALID_PARAMETER",
    "Límite incorrecto.",
    details
  );

  assert.deepEqual(error.details, details);
});

test("Los códigos de validación son inmutables", () => {
  assert.equal(
    Object.isFrozen(VALIDATION_ERROR_CODES),
    true
  );

  assert.deepEqual(
    VALIDATION_ERROR_CODES,
    {
      INVALID_PARAMETER: "INVALID_PARAMETER",
      INVALID_DATE_RANGE: "INVALID_DATE_RANGE"
    }
  );
});

// ========================================
// PARÁMETROS PREDETERMINADOS
// ========================================

for (const [name, query] of [
  ["consulta vacía", {}],
  ["consulta omitida", undefined],
  ["objeto sin prototipo", Object.create(null)]
]) {
  test(`Aplica valores predeterminados: ${name}`, () => {
    assert.deepEqual(
      validate(query),
      {
        period: "24h",
        from: "2026-12-04T12:00:00.000Z",
        to: NOW.toISOString(),
        limit: 500
      }
    );
  });
}

// ========================================
// PERIODOS Y LÍMITES VÁLIDOS
// ========================================

const predefinedCases = [
  ["24h", "2026-12-04T12:00:00.000Z"],
  ["7d", "2026-11-28T12:00:00.000Z"],
  ["30d", "2026-11-05T12:00:00.000Z"]
];

const validLimits = [
  1,
  5,
  100,
  288,
  500,
  999,
  1000
];

for (const [
  period,
  expectedFrom
] of predefinedCases) {
  test(`Acepta periodo ${period} con límite predeterminado`, () => {
    assert.deepEqual(
      validate({ period }),
      {
        period,
        from: expectedFrom,
        to: NOW.toISOString(),
        limit: 500
      }
    );
  });

  for (const limit of validLimits) {
    for (const value of [
      limit,
      String(limit)
    ]) {
      test(`Acepta ${period}, límite ${value} (${typeof value})`, () => {
        assert.deepEqual(
          validate({
            period,
            limit: value
          }),
          {
            period,
            from: expectedFrom,
            to: NOW.toISOString(),
            limit
          }
        );
      });
    }
  }
}

// ========================================
// PERIODOS INVÁLIDOS
// ========================================

const invalidPeriods = [
  ["vacío", ""],
  ["espacios", " "],
  ["mayúsculas", "24H"],
  ["espacio inicial", " 24h"],
  ["espacio final", "24h "],
  ["un día", "1d"],
  ["un año", "year"],
  ["31 días", "31d"],
  ["48 horas", "48h"],
  ["null", null],
  ["número", 24],
  ["booleano", true],
  ["arreglo", ["24h"]],
  ["repetido", ["24h", "7d"]],
  ["objeto", {}],
  ["constructor", "constructor"],
  ["toString", "toString"]
];

for (const [name, period] of invalidPeriods) {
  test(`Rechaza periodo inválido: ${name}`, () => {
    assert.throws(
      () => validate({ period }),

      assertValidationError(
        "INVALID_PARAMETER"
      )
    );
  });
}

// ========================================
// LÍMITES INVÁLIDOS
// ========================================

const invalidLimits = [
  ["cero numérico", 0],
  ["cero textual", "0"],
  ["negativo numérico", -1],
  ["negativo textual", "-1"],
  ["superior numérico", 1001],
  ["superior textual", "1001"],
  ["decimal numérico", 2.5],
  ["decimal textual", "2.5"],
  ["decimal terminado en cero", "10.0"],
  ["notación científica", "1e2"],
  ["hexadecimal", "0x10"],
  ["signo positivo", "+10"],
  ["ceros iniciales", "001"],
  ["espacio inicial", " 10"],
  ["espacio final", "10 "],
  ["cadena vacía", ""],
  ["espacios", " "],
  ["texto", "abc"],
  ["null", null],
  ["booleano verdadero", true],
  ["booleano falso", false],
  ["NaN", NaN],
  ["Infinity", Infinity],
  ["Infinity negativo", -Infinity],
  ["entero inseguro", Number.MAX_SAFE_INTEGER + 1],
  ["entero demasiado grande", "999999999999999999999"],
  ["arreglo vacío", []],
  ["arreglo de un valor", ["10"]],
  ["parámetro repetido", ["10", "20"]],
  ["objeto", {}]
];

for (const [name, limit] of invalidLimits) {
  test(`Rechaza límite inválido: ${name}`, () => {
    assert.throws(
      () => validate({ limit }),

      assertValidationError(
        "INVALID_PARAMETER"
      )
    );
  });
}

// ========================================
// ESTRUCTURA DE CONSULTA INCORRECTA
// ========================================

for (const [name, query] of [
  ["null", null],
  ["cadena", "period=24h"],
  ["número", 123],
  ["booleano", true],
  ["arreglo vacío", []],
  ["arreglo de parámetros", [{ period: "24h" }]]
]) {
  test(`Rechaza estructura incorrecta: ${name}`, () => {
    assert.throws(
      () => validate(query),

      assertValidationError(
        "INVALID_PARAMETER"
      )
    );
  });
}

for (const parameter of [
  "offset",
  "page",
  "sort",
  "station",
  "source",
  "timezone",
  "unknown"
]) {
  test(`Rechaza parámetro desconocido: ${parameter}`, () => {
    assert.throws(
      () => validate({
        [parameter]: "test"
      }),

      assertValidationError(
        "INVALID_PARAMETER",
        { parameter }
      )
    );
  });
}

// ========================================
// PARÁMETROS REPETIDOS Y COMPLEJOS
// ========================================

for (const parameter of [
  "period",
  "limit",
  "from",
  "to"
]) {
  for (const [name, value] of [
    ["arreglo", ["value"]],
    ["repetido", ["first", "second"]],
    ["objeto", { value: "test" }]
  ]) {
    test(`Rechaza ${parameter} como ${name}`, () => {
      assert.throws(
        () => validate({
          period: "custom",
          from: FROM,
          to: TO,

          [parameter]: value
        }),

        assertValidationError(
          "INVALID_PARAMETER",
          { parameter }
        )
      );
    });
  }
}

// ========================================
// PERIODOS PREDEFINIDOS INCOMPATIBLES
// ========================================

for (const period of [
  "24h",
  "7d",
  "30d"
]) {
  for (const [name, dates] of [
    ["solo from", { from: FROM }],
    ["solo to", { to: TO }],
    ["ambas fechas", { from: FROM, to: TO }],
    ["from vacío", { from: "" }],
    ["to vacío", { to: "" }]
  ]) {
    test(`Rechaza ${period} con ${name}`, () => {
      assert.throws(
        () => validate({
          period,
          ...dates
        }),

        assertValidationError(
          "INVALID_PARAMETER",
          {
            parameters: ["from", "to"]
          }
        )
      );
    });
  }
}

for (const [name, query] of [
  ["solo from", { from: FROM }],
  ["solo to", { to: TO }],
  ["ambas fechas", { from: FROM, to: TO }]
]) {
  test(`Rechaza fechas sin periodo custom: ${name}`, () => {
    assert.throws(
      () => validate(query),

      assertValidationError(
        "INVALID_PARAMETER"
      )
    );
  });
}

// ========================================
// PERIODOS PERSONALIZADOS VÁLIDOS
// ========================================

const customCases = [
  {
    name: "un día",
    from: FROM,
    to: TO,
    expectedFrom: "2026-12-04T12:00:00.000Z",
    expectedTo: "2026-12-05T12:00:00.000Z"
  },
  {
    name: "un milisegundo",
    from: "2026-12-05T12:00:00.000Z",
    to: "2026-12-05T12:00:00.001Z",
    expectedFrom: "2026-12-05T12:00:00.000Z",
    expectedTo: "2026-12-05T12:00:00.001Z"
  },
  {
    name: "exactamente 30 días",
    from: "2026-11-05T12:00:00Z",
    to: TO,
    expectedFrom: "2026-11-05T12:00:00.000Z",
    expectedTo: "2026-12-05T12:00:00.000Z"
  },
  {
    name: "zona horaria de México",
    from: "2026-12-04T06:00:00-06:00",
    to: "2026-12-05T06:00:00-06:00",
    expectedFrom: "2026-12-04T12:00:00.000Z",
    expectedTo: "2026-12-05T12:00:00.000Z"
  },
  {
    name: "zonas horarias diferentes",
    from: "2026-12-04T06:00:00-06:00",
    to: "2026-12-05T13:00:00+01:00",
    expectedFrom: "2026-12-04T12:00:00.000Z",
    expectedTo: "2026-12-05T12:00:00.000Z"
  },
  {
    name: "intervalo futuro",
    from: "2027-01-01T00:00:00Z",
    to: "2027-01-02T00:00:00Z",
    expectedFrom: "2027-01-01T00:00:00.000Z",
    expectedTo: "2027-01-02T00:00:00.000Z"
  },
  {
    name: "intervalo antiguo",
    from: "2000-01-01T00:00:00Z",
    to: "2000-01-02T00:00:00Z",
    expectedFrom: "2000-01-01T00:00:00.000Z",
    expectedTo: "2000-01-02T00:00:00.000Z"
  }
];

for (const scenario of customCases) {
  for (const limit of [
    undefined,
    1,
    "100",
    500,
    "1000"
  ]) {
    test(`Custom válido: ${scenario.name}, límite ${limit ?? "default"}`, () => {
      assert.deepEqual(
        validate({
          period: "custom",
          from: scenario.from,
          to: scenario.to,
          limit
        }),
        {
          period: "custom",
          from: scenario.expectedFrom,
          to: scenario.expectedTo,
          limit: limit === undefined
            ? 500
            : Number(limit)
        }
      );
    });
  }
}

// ========================================
// PERIODOS PERSONALIZADOS SIN FECHAS
// ========================================

for (const [name, dates] of [
  ["sin fechas", {}],
  ["sin from", { to: TO }],
  ["sin to", { from: FROM }]
]) {
  test(`Rechaza custom ${name}`, () => {
    assert.throws(
      () => validate({
        period: "custom",
        ...dates
      }),

      assertValidationError(
        "INVALID_PARAMETER",
        {
          parameters: ["from", "to"]
        }
      )
    );
  });
}

// ========================================
// FECHAS PERSONALIZADAS INVÁLIDAS
// ========================================

const invalidDates = [
  ["null", null],
  ["vacía", ""],
  ["espacios", " "],
  ["texto", "invalid-date"],
  ["número", 123],
  ["booleano", true],
  ["sin zona horaria", "2026-12-05T12:00:00"],
  ["solo fecha", "2026-12-05"],
  ["fecha inexistente", "2026-02-30T12:00:00Z"],
  ["año no bisiesto", "2026-02-29T12:00:00Z"],
  ["hora incorrecta", "2026-12-05T25:00:00Z"],
  ["zona incorrecta", "2026-12-05T12:00:00+15:00"],
  ["precisión excesiva", "2026-12-05T12:00:00.123456Z"]
];

for (const parameter of [
  "from",
  "to"
]) {
  for (const [name, value] of invalidDates) {
    test(`Rechaza fecha ${parameter}: ${name}`, () => {
      assert.throws(
        () => validate({
          period: "custom",
          from: FROM,
          to: TO,

          [parameter]: value
        }),

        assertValidationError(
          "INVALID_DATE_RANGE",
          { parameter }
        )
      );
    });
  }
}

// ========================================
// INTERVALOS PERSONALIZADOS INVÁLIDOS
// ========================================

const invalidRanges = [
  [
    "fechas iguales",
    FROM,
    FROM
  ],
  [
    "fechas invertidas",
    TO,
    FROM
  ],
  [
    "mismo instante con zonas distintas",
    "2026-12-05T06:00:00-06:00",
    "2026-12-05T12:00:00Z"
  ]
];

for (const [
  name,
  from,
  to
] of invalidRanges) {
  test(`Rechaza intervalo: ${name}`, () => {
    assert.throws(
      () => validate({
        period: "custom",
        from,
        to
      }),

      assertValidationError(
        "INVALID_DATE_RANGE",
        {
          parameters: ["from", "to"]
        }
      )
    );
  });
}

for (const [name, from, to] of [
  [
    "31 días",
    "2026-11-04T12:00:00Z",
    TO
  ],
  [
    "30 días y un milisegundo",
    "2026-11-05T12:00:00.000Z",
    "2026-12-05T12:00:00.001Z"
  ],
  [
    "duración excedida tras normalizar UTC",
    "2026-11-05T12:00:00+01:00",
    "2026-12-05T12:00:00Z"
  ]
]) {
  test(`Rechaza duración personalizada: ${name}`, () => {
    assert.throws(
      () => validate({
        period: "custom",
        from,
        to
      }),

      assertValidationError(
        "INVALID_DATE_RANGE",
        { maxDays: 30 }
      )
    );
  });
}

// ========================================
// DETALLES DE LOS ERRORES
// ========================================

test("Informa los periodos permitidos", () => {
  assert.throws(
    () => validate({
      period: "unknown"
    }),

    assertValidationError(
      "INVALID_PARAMETER",
      {
        parameter: "period",
        allowedValues: [
          "24h",
          "7d",
          "30d",
          "custom"
        ]
      }
    )
  );
});

test("Informa el rango permitido de límites", () => {
  assert.throws(
    () => validate({
      limit: 1001
    }),

    assertValidationError(
      "INVALID_PARAMETER",
      {
        parameter: "limit",
        min: 1,
        max: 1000
      }
    )
  );
});

// ========================================
// REFERENCIAS TEMPORALES INCORRECTAS
// ========================================

for (const [name, now] of [
  ["Date inválido", new Date("invalid")],
  ["null", null],
  ["cadena", TO],
  ["número", 123],
  ["objeto", {}]
]) {
  test(`Rechaza reloj interno incorrecto: ${name}`, () => {
    assert.throws(
      () => validateHistoryParameters(
        {},
        { now }
      ),

      TypeError
    );
  });
}

// ========================================
// INTEGRIDAD DE LOS PARÁMETROS
// ========================================

test("No modifica la consulta original", () => {
  const query = {
    period: "custom",
    from: "2026-12-04T06:00:00-06:00",
    to: "2026-12-05T06:00:00-06:00",
    limit: "100"
  };

  const original = structuredClone(query);

  validate(query);

  assert.deepEqual(
    query,
    original
  );
});

test("No modifica la fecha de referencia", () => {
  const original = NOW.getTime();

  validate({
    period: "30d"
  });

  assert.equal(
    NOW.getTime(),
    original
  );
});

test("Devuelve resultados independientes", () => {
  const first = validate({});
  const second = validate({});

  first.limit = 1;
  first.period = "7d";

  assert.equal(second.limit, 500);
  assert.equal(second.period, "24h");
});