import { env } from "../src/config/env.js";

import {
  createDataProvider
} from "../src/repositories/providers/provider.factory.js";

import {
  createWeatherRepository
} from "../src/repositories/weather.repository.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

// ========================================
// ÚLTIMA MEDICIÓN
// ========================================

async function previewLatest(repository) {
  console.log("\n=== ÚLTIMA MEDICIÓN METEOROLÓGICA ===");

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

  console.log("\nMetadatos:");

  console.dir(reading.metadata, {
    depth: null
  });

  console.log(
    "\nVariables con cero ambiguo:",
    reading.metadata?.ambiguousZeroVariables ?? []
  );

  return reading;
}

// ========================================
// HISTORIAL METEOROLÓGICO
// ========================================

async function previewHistory(
  repository,
  latest
) {
  console.log("\n=== HISTORIAL METEOROLÓGICO ===");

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
      temperatura: record.measurements.airTemperature,
      humedad: record.measurements.airHumidity,
      viento: record.measurements.windSpeed,
      direccion: record.measurements.windDirection,
      lluvia: record.measurements.rainfall,
      luminosidad: record.measurements.luminosity
    }))
  );

  console.log("\nAcumulados de precipitación:");

  console.table(
    records.map((record) => ({
      id: record.id,

      ultimaHora:
        record.metadata?.rainfallLastHour ?? null,

      ultimoDia:
        record.metadata?.rainfallLastDay ?? null,

      unidad:
        record.metadata?.rainfallAccumulationUnit ?? null,

      modo:
        record.metadata?.rainfallMode ?? "unknown"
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

  const normalized = records.every(
    (record) =>
      record.stationType === "weather" &&
      record.source === repository.source &&
      Object.keys(record.measurements).length === 6 &&
      Object.keys(record.units).length === 6 &&
      Object.keys(record.quality).length === 6
  );

  console.log(
    "Todos los registros normalizados:",
    normalized
  );

  const validAmbiguousZeros = records.every(
    (record) => {
      const variables =
        record.metadata?.ambiguousZeroVariables ?? [];

      return variables.every((variable) => {
        if (
          Object.hasOwn(
            record.measurements,
            variable
          )
        ) {
          return (
            record.measurements[variable] === null &&
            record.quality[variable] === "invalid"
          );
        }

        return record.metadata[variable] === null;
      });
    }
  );

  console.log(
    "Ceros ambiguos correctamente tratados:",
    validAmbiguousZeros
  );
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  console.log("========================================");
  console.log("AGROSMART - REPOSITORIO METEOROLÓGICO");
  console.log("========================================");

  const provider = await createDataProvider({
    config: env
  });

  const repository = createWeatherRepository({
    provider
  });

  console.log(
    "Fuente configurada:",
    env.dataSource
  );

  console.log(
    "Fuente del repositorio:",
    repository.source
  );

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
      "Ocurrió un error inesperado al verificar el repositorio meteorológico."
    );
  }

  process.exitCode = 1;
});