import { readFile } from "node:fs/promises";

import {
  alignMockHistories,
  alignMockScenario
} from "../../backend/src/utils/mock-dates.js";

async function readMockFile(filename) {
  const content = await readFile(
    new URL(`../mock/${filename}`, import.meta.url),
    "utf8"
  );

  return JSON.parse(content);
}

function ageMinutes(measuredAt, evaluatedAt) {
  return (
    new Date(evaluatedAt).getTime() -
    new Date(measuredAt).getTime()
  ) / 60000;
}

async function main() {
  const [soilRecords, weatherRecords, scenarios] =
    await Promise.all([
      readMockFile("soil.json"),
      readMockFile("weather.json"),
      readMockFile("scenarios.json")
    ]);

  const now = new Date();

  const aligned = alignMockHistories({
    soilRecords,
    weatherRecords,
    now
  });

  console.log("========================================");
  console.log("AgroSmart - Verificación de fechas");
  console.log("========================================");

  console.log(`Fecha actual: ${now.toISOString()}`);

  console.log("\nESTACIÓN DE SUELO");

  console.log(
    `Fecha original: ${soilRecords.at(-1).measuredAt}`
  );

  console.log(
    `Fecha ajustada: ${aligned.soilRecords.at(-1).measuredAt}`
  );

  console.log(
    `Antigüedad: ${ageMinutes(
      aligned.soilRecords.at(-1).measuredAt,
      now
    )} minuto(s)`
  );

  console.log("\nESTACIÓN METEOROLÓGICA");

  console.log(
    `Fecha original: ${weatherRecords.at(-1).measuredAt}`
  );

  console.log(
    `Fecha ajustada: ${aligned.weatherRecords.at(-1).measuredAt}`
  );

  console.log(
    `Antigüedad: ${ageMinutes(
      aligned.weatherRecords.at(-1).measuredAt,
      now
    )} minuto(s)`
  );

  console.log("\nESCENARIOS DE PRUEBA");
  console.log("----------------------------------------");

  const selectedIds = [
    "MOCK-01",
    "MOCK-08",
    "MOCK-09",
    "MOCK-11"
  ];

  for (const id of selectedIds) {
    const original = scenarios.find(
      (scenario) => scenario.id === id
    );

    const scenario = alignMockScenario(
      original,
      now
    );

    console.log(`\n${scenario.id} - ${scenario.name}`);

    console.log(
      `Fecha de evaluación: ${scenario.evaluatedAt}`
    );

    console.log(
      `Suelo: ${
        scenario.soil
          ? ageMinutes(
              scenario.soil.measuredAt,
              scenario.evaluatedAt
            ) + " minuto(s)"
          : "Sin registros"
      }`
    );

    console.log(
      `Meteorología: ${
        scenario.weather
          ? ageMinutes(
              scenario.weather.measuredAt,
              scenario.evaluatedAt
            ) + " minuto(s)"
          : "Sin registros"
      }`
    );

    if (scenario.soil && scenario.weather) {
      const difference = Math.abs(
        new Date(
          scenario.soil.measuredAt
        ).getTime() -
        new Date(
          scenario.weather.measuredAt
        ).getTime()
      ) / 60000;

      console.log(
        `Diferencia temporal: ${difference} minuto(s)`
      );
    }
  }

  console.log("\n========================================");
}

main().catch((error) => {
  console.error(
    "No fue posible verificar las fechas:",
    error
  );

  process.exitCode = 1;
});