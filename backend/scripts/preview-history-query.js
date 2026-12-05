import assert from "node:assert/strict";

import {
  validateHistoryParameters,
  ValidationError
} from "../src/utils/validators.js";

import {
  isValidIsoTimestamp,
  normalizeIsoTimestamp
} from "../src/utils/dates.js";

// ========================================
// FECHA DE REFERENCIA
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const FROM =
  "2026-11-29T00:00:00Z";

const TO =
  "2026-12-05T00:00:00Z";

// ========================================
// CONSULTAS VÁLIDAS
// ========================================

const validScenarios = [
  {
    name: "Parámetros predeterminados",

    query: {},

    expected: {
      period: "24h",
      from: "2026-12-04T12:00:00.000Z",
      to: NOW.toISOString(),
      limit: 500
    }
  },

  {
    name: "Periodo de 24 horas",

    query: {
      period: "24h",
      limit: "100"
    },

    expected: {
      period: "24h",
      from: "2026-12-04T12:00:00.000Z",
      to: NOW.toISOString(),
      limit: 100
    }
  },

  {
    name: "Periodo de 7 días",

    query: {
      period: "7d"
    },

    expected: {
      period: "7d",
      from: "2026-11-28T12:00:00.000Z",
      to: NOW.toISOString(),
      limit: 500
    }
  },

  {
    name: "Periodo de 30 días",

    query: {
      period: "30d",
      limit: "1000"
    },

    expected: {
      period: "30d",
      from: "2026-11-05T12:00:00.000Z",
      to: NOW.toISOString(),
      limit: 1000
    }
  },

  {
    name: "Periodo personalizado",

    query: {
      period: "custom",
      from: FROM,
      to: TO,
      limit: "250"
    },

    expected: {
      period: "custom",
      from: "2026-11-29T00:00:00.000Z",
      to: "2026-12-05T00:00:00.000Z",
      limit: 250
    }
  },

  {
    name: "Periodo con zona horaria",

    query: {
      period: "custom",
      from: "2026-11-29T00:00:00-06:00",
      to: "2026-12-05T00:00:00-06:00"
    },

    expected: {
      period: "custom",
      from: "2026-11-29T06:00:00.000Z",
      to: "2026-12-05T06:00:00.000Z",
      limit: 500
    }
  },

  {
    name: "Periodo personalizado de exactamente 30 días",

    query: {
      period: "custom",
      from: "2026-11-05T12:00:00Z",
      to: "2026-12-05T12:00:00Z"
    },

    expected: {
      period: "custom",
      from: "2026-11-05T12:00:00.000Z",
      to: "2026-12-05T12:00:00.000Z",
      limit: 500
    }
  },

  {
    name: "Límite mínimo",

    query: {
      limit: "1"
    },

    expected: {
      period: "24h",
      from: "2026-12-04T12:00:00.000Z",
      to: NOW.toISOString(),
      limit: 1
    }
  }
];

// ========================================
// CONSULTAS INVÁLIDAS
// ========================================

const invalidScenarios = [
  {
    name: "Periodo desconocido",
    query: { period: "year" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Periodo vacío",
    query: { period: "" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite igual a cero",
    query: { limit: "0" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite negativo",
    query: { limit: "-5" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite superior al máximo",
    query: { limit: "1001" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite decimal",
    query: { limit: "2.5" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite en notación científica",
    query: { limit: "1e2" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Límite no numérico",
    query: { limit: "abc" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Parámetro repetido",
    query: { limit: ["10", "20"] },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Parámetro desconocido",
    query: { offset: "10" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Periodo personalizado sin fechas",
    query: { period: "custom" },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Periodo personalizado sin fecha final",
    query: {
      period: "custom",
      from: FROM
    },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Fechas sin indicar periodo custom",
    query: {
      from: FROM,
      to: TO
    },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Parámetros incompatibles",
    query: {
      period: "7d",
      from: FROM,
      to: TO
    },
    code: "INVALID_PARAMETER"
  },

  {
    name: "Fecha inicial incorrecta",
    query: {
      period: "custom",
      from: "invalid-date",
      to: TO
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Fecha sin zona horaria",
    query: {
      period: "custom",
      from: "2026-11-29T00:00:00",
      to: TO
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Fecha inexistente en el calendario",
    query: {
      period: "custom",
      from: "2026-11-31T00:00:00Z",
      to: TO
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Fecha inicial posterior a la final",
    query: {
      period: "custom",
      from: TO,
      to: FROM
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Fechas iguales",
    query: {
      period: "custom",
      from: FROM,
      to: FROM
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Periodo superior a 30 días",
    query: {
      period: "custom",
      from: "2026-11-01T00:00:00Z",
      to: TO
    },
    code: "INVALID_DATE_RANGE"
  },

  {
    name: "Periodo de 30 días y un milisegundo",
    query: {
      period: "custom",
      from: "2026-11-05T12:00:00Z",
      to: "2026-12-05T12:00:00.001Z"
    },
    code: "INVALID_DATE_RANGE"
  }
];

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

function main() {
  const results = [];

  let passed = 0;
  let failed = 0;

  function execute(name, fn) {
    try {
      fn();

      passed++;

      results.push({
        escenario: name,
        resultado: "CORRECTO"
      });
    } catch (error) {
      failed++;

      console.error(name);
      console.error(error.message);

      results.push({
        escenario: name,
        resultado: "INCORRECTO"
      });
    }
  }

  // ========================================
  // CONSULTAS VÁLIDAS
  // ========================================

  console.log("\n=== CONSULTAS VÁLIDAS ===");

  for (const scenario of validScenarios) {
    execute(scenario.name, () => {
      const result = validateHistoryParameters(
        scenario.query,
        { now: NOW }
      );

      assert.deepEqual(
        result,
        scenario.expected
      );

      console.log("\n" + scenario.name);

      console.dir(result);
    });
  }

  // ========================================
  // CONSULTAS INVÁLIDAS
  // ========================================

  console.log("\n=== CONSULTAS INVÁLIDAS ===");

  for (const scenario of invalidScenarios) {
    execute(scenario.name, () => {
      assert.throws(
        () => validateHistoryParameters(
          scenario.query,
          { now: NOW }
        ),

        (error) => {
          assert.ok(
            error instanceof ValidationError
          );

          assert.equal(
            error.code,
            scenario.code
          );

          console.log(
            scenario.name + ":",
            error.code
          );

          return true;
        }
      );
    });
  }

  // ========================================
  // CALENDARIO Y ZONA HORARIA
  // ========================================

  execute("Año bisiesto válido", () => {
    assert.equal(
      isValidIsoTimestamp(
        "2024-02-29T12:00:00Z"
      ),
      true
    );
  });

  execute("Año no bisiesto", () => {
    assert.equal(
      isValidIsoTimestamp(
        "2026-02-29T12:00:00Z"
      ),
      false
    );
  });

  execute("Hora incorrecta", () => {
    assert.equal(
      isValidIsoTimestamp(
        "2026-12-05T25:00:00Z"
      ),
      false
    );
  });

  execute("Zona horaria incorrecta", () => {
    assert.equal(
      isValidIsoTimestamp(
        "2026-12-05T12:00:00+15:00"
      ),
      false
    );
  });

  execute("Normalización a UTC", () => {
    assert.equal(
      normalizeIsoTimestamp(
        "2026-12-05T06:00:00-06:00"
      ),

      "2026-12-05T12:00:00.000Z"
    );
  });

  // ========================================
  // RESULTADOS
  // ========================================

  console.log("\n========================================");
  console.log("RESUMEN DE VALIDACIÓN HISTÓRICA");
  console.log("========================================");

  console.table(results);

  console.log("Escenarios:", results.length);
  console.log("Correctos:", passed);
  console.log("Incorrectos:", failed);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();