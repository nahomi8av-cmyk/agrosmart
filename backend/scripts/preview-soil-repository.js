import { env } from "../src/config/env.js";

import {
  createDataProvider
} from "../src/repositories/providers/provider.factory.js";

import {
  createSoilRepository
} from "../src/repositories/soil.repository.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

// ========================================
// ÚLTIMA MEDICIÓN
// ========================================

async function previewLatest(repository) {
  console.log("\n=== ÚLTIMA MEDICIÓN ===");

  const reading = await repository.getLatest();

  if (reading === null) {
    console.log("No existen mediciones disponibles.");

    return null;
  }

  console.dir(reading, {
    depth: null
  });

  console.log("\nResumen de mediciones:");

  console.table(
    Object.keys(reading.measurements)
      .map((variable) => ({
        variable,
        valor: reading.measurements[variable],
        unidad: reading.units[variable],
        calidad: reading.quality[variable]
      }))
  );

  return reading;
}

// ========================================
// HISTORIAL
// ========================================

async function previewHistory(
  repository,
  latest
) {
  console.log("\n=== HISTORIAL DE SUELO ===");

  if (latest === null) {
    console.log(
      "No existe una medición de referencia."
    );

    return;
  }

  const timestamp = Date.parse(
    latest.measuredAt
  );

  // Consultar las 24 horas anteriores
  // a la última medición disponible.
  const query = {
    from: new Date(
      timestamp - 86400000
    ).toISOString(),

    to: new Date(
      timestamp + 1
    ).toISOString(),

    limit: 5
  };

  console.log("Desde:", query.from);
  console.log("Hasta:", query.to);
  console.log("Límite:", query.limit);

  const records = await repository.getHistory(
    query
  );

  console.log(
    "\nRegistros recuperados:",
    records.length
  );

  console.table(
    records.map((record) => ({
      id: record.id,
      fecha: record.measuredAt,
      humedad: record.measurements.soilMoisture,
      temperatura: record.measurements.soilTemperature,
      ph: record.measurements.ph,
      ec: record.measurements.electricalConductivity,
      nitrogeno: record.measurements.nitrogen,
      fosforo: record.measurements.phosphorus,
      potasio: record.measurements.potassium
    }))
  );

  const ordered = records.every(
    (record, index) =>
      index === 0 ||
      Date.parse(record.measuredAt) >=
      Date.parse(records[index - 1].measuredAt)
  );

  console.log(
    "Orden cronológico correcto:",
    ordered
  );

  console.log(
    "Todos los registros normalizados:",
    records.every((record) =>
      record.stationType === "soil" &&
      record.source === repository.source &&
      Object.keys(record.measurements).length === 7
    )
  );
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  console.log("========================================");
  console.log("AGROSMART - REPOSITORIO DE SUELO");
  console.log("========================================");

  const provider = await createDataProvider({
    config: env
  });

  const repository = createSoilRepository({
    provider
  });

  console.log("Fuente configurada:", env.dataSource);
  console.log("Fuente del repositorio:", repository.source);

  const latest = await previewLatest(
    repository
  );

  await previewHistory(
    repository,
    latest
  );

  console.log("\nVerificación finalizada.");
}

main().catch((error) => {
  if (error instanceof ProviderError) {
    console.error("Código:", error.code);
    console.error("Fuente:", error.source);
    console.error("Estación:", error.stationType);
    console.error("Mensaje:", error.message);
  } else {
    console.error(
      "Ocurrió un error inesperado al verificar el repositorio."
    );
  }

  process.exitCode = 1;
});