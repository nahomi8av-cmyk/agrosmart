import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spawnSync
} from "node:child_process";

import {
  fileURLToPath
} from "node:url";

// =============================================
// CONFIGURACIÓN
// =============================================

const scriptPath = fileURLToPath(
  new URL(
    "../../scripts/preview-engine.js",
    import.meta.url
  )
);

function runPreview(...args) {
  const result = spawnSync(
    process.execPath,
    [scriptPath, ...args],
    {
      encoding: "utf8",
      timeout: 10000
    }
  );

  assert.ifError(result.error);

  return result;
}

function runJson(...args) {
  const result = runPreview(
    ...args,
    "--json"
  );

  assert.equal(
    result.status,
    0,
    result.stderr
  );

  assert.equal(result.stderr, "");

  return JSON.parse(result.stdout);
}

// =============================================
// MODOS DE EJECUCIÓN
// =============================================

// PREVIEW-TEST-01
test("El resumen general presenta los resultados de los doce escenarios", () => {
  const result = runPreview();

  assert.equal(result.status, 0, result.stderr);

  for (const expected of [
    "Escenarios evaluados: 12",
    "Total assessments: 156",
    "Total alerts: 20",
    "Total combinedAlerts: 2",
    "Total recommendations: 15"
  ]) {
    assert.ok(
      result.stdout.includes(expected),
      expected
    );
  }
});

// PREVIEW-TEST-02
test("Los escenarios originales pueden consultarse en formato JSON", () => {
  const result = runJson("MOCK-04");

  assert.equal(result.overallStatus, "attention");
  assert.equal(result.assessments.length, 13);
  assert.equal(result.alerts.length, 3);
  assert.equal(result.recommendations.length, 2);

  assert.ok(
    result.alerts.some(
      (alert) => alert.ruleId === "RULE-COMBINED-001"
    )
  );
});

// PREVIEW-TEST-03
test("El escenario crítico individual conserva su comportamiento", () => {
  const result = runJson("--critical");

  assert.equal(result.overallStatus, "critical");
  assert.equal(result.alerts.length, 1);
  assert.equal(result.recommendations.length, 1);

  assert.equal(result.alerts[0].severity, "critical");

  assert.equal(
    result.recommendations[0].priority,
    "high"
  );
});

// PREVIEW-TEST-04
test("El escenario complejo genera inferencias y recomendaciones contextualizadas", () => {
  const result = runJson("--complex");

  assert.equal(result.overallStatus, "critical");
  assert.equal(result.dataStatus, "complete");

  assert.equal(result.assessments.length, 13);
  assert.equal(result.alerts.length, 12);
  assert.equal(result.recommendations.length, 7);

  assert.equal(
    result.alerts.filter(
      (alert) => alert.category === "combined"
    ).length,
    5
  );

  const nitrogen = result.recommendations.find(
    (item) => item.id === "REC-NUTRIENTS-001"
  );

  assert.ok(nitrogen);

  assert.ok(
    nitrogen.description.includes("Precaución:")
  );
});

// PREVIEW-TEST-05
test("El argumento max-skew modifica la compatibilidad temporal", () => {
  const blocked = runJson(
    "MOCK-11",
    "--max-skew=300"
  );

  const allowed = runJson(
    "MOCK-11",
    "--max-skew=480"
  );

  assert.equal(blocked.recommendations.length, 3);
  assert.equal(allowed.recommendations.length, 2);

  assert.ok(
    blocked.alerts.some(
      (alert) => alert.ruleId === "RULE-STATION-005"
    )
  );

  assert.ok(
    allowed.alerts.some(
      (alert) => alert.ruleId === "RULE-COMBINED-001"
    )
  );

  assert.ok(
    !allowed.alerts.some(
      (alert) => alert.ruleId === "RULE-STATION-005"
    )
  );
});

// PREVIEW-TEST-06
test("La salida detallada explica compatibilidad y precauciones", () => {
  const result = runPreview("--complex");

  assert.equal(result.status, 0, result.stderr);

  for (const expected of [
    "COMPATIBILIDAD ENTRE ESTACIONES",
    "Inferencias entre estaciones: Permitidas",
    "Incluye una precaución contextual.",
    "Alertas combinadas: 5"
  ]) {
    assert.ok(
      result.stdout.includes(expected),
      expected
    );
  }
});

// =============================================
// ARGUMENTOS INVÁLIDOS
// =============================================

// PREVIEW-TEST-07
test("El script rechaza argumentos inválidos e incompatibles", () => {
  const cases = [
    ["--max-skew=-1"],
    ["--max-skew=2.5"],
    ["--max-skew=abc"],
    ["--max-skew="],
    ["--max-skew=9007199254740992"],
    ["MOCK-99"],
    ["--unknown"],
    ["--json"],
    ["--critical", "--complex"],
    ["MOCK-04", "--complex"],
    ["MOCK-01", "MOCK-02"],
    [
      "MOCK-11",
      "--max-skew=300",
      "--max-skew=480"
    ]
  ];

  for (const args of cases) {
    const result = runPreview(...args);

    assert.equal(
      result.status,
      1,
      args.join(" ")
    );

    assert.ok(
      result.stderr.includes(
        "No fue posible ejecutar la demostración:"
      )
    );
  }
});

// PREVIEW-TEST-08
test("La ayuda describe las modalidades de demostración", () => {
  const result = runPreview("--help");

  assert.equal(result.status, 0, result.stderr);

  for (const option of [
    "--critical",
    "--complex",
    "--max-skew",
    "--json",
    "--help"
  ]) {
    assert.ok(
      result.stdout.includes(option)
    );
  }
});