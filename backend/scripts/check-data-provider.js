import { env } from "../src/config/env.js";

import {
  createDataProvider
} from "../src/repositories/providers/provider.factory.js";

import {
  STATIONS_CONFIG
} from "../src/config/stations.config.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

async function checkStation(provider, stationType) {
  const config = STATIONS_CONFIG[stationType];

  try {
    const latest = await provider.getLatest(
      stationType
    );

    if (!latest) {
      return {
        station: config.name,
        success: true,
        latest: null,
        message: "Sin registros disponibles."
      };
    }

    const timestamp = provider.source === "mock"
      ? latest.measuredAt
      : latest.created_at;

    const measuredAt = Date.parse(timestamp);

    if (!Number.isFinite(measuredAt)) {
      throw new ProviderError(
        "INVALID_DATA",
        "La fecha de la medición no es válida.",
        {
          source: provider.source,
          stationType
        }
      );
    }

    const records = await provider.getHistory(
      stationType,
      {
        from: new Date(
          measuredAt - 86400000
        ).toISOString(),

        to: new Date(
          measuredAt + 1
        ).toISOString(),

        limit: 5
      }
    );

    return {
      station: config.name,
      success: true,
      latest,
      records,
      ageMinutes:
        (Date.now() - measuredAt) / 60000,

      message: "Consulta ejecutada correctamente."
    };
  } catch (error) {
    return {
      station: config.name,
      success: false,

      code: error instanceof ProviderError
        ? error.code
        : "UNKNOWN",

      message: error instanceof ProviderError
        ? error.message
        : "No fue posible consultar la estación."
    };
  }
}

async function main() {
  console.log("========================================");
  console.log("AGROSMART - VERIFICACIÓN DEL PROVEEDOR");
  console.log("========================================");

  const provider = await createDataProvider({
    config: env
  });

  console.log("Fuente configurada:", env.dataSource);
  console.log("Proveedor seleccionado:", provider.source);

  const results = await Promise.all([
    checkStation(provider, "soil"),
    checkStation(provider, "weather")
  ]);

  for (const result of results) {
    console.log(`\n=== ${result.station} ===`);
    console.log(result.message);

    if (!result.success) {
      console.error("Código:", result.code);
      continue;
    }

    if (result.latest) {
      console.log("\nÚltima medición:");
      console.dir(result.latest, { depth: null });

      console.log(
        "\nAntigüedad en minutos:",
        result.ageMinutes.toFixed(2)
      );

      console.log(
        "Registros históricos recuperados:",
        result.records.length
      );
    }
  }

  console.log("\n========================================");
  console.log("RESUMEN");
  console.log("========================================");

  console.table(
    results.map((result) => ({
      estacion: result.station,
      fuente: provider.source,

      resultado: !result.success
        ? "Error"
        : result.latest
          ? "Correcto"
          : "Sin registros"
    }))
  );

  process.exitCode = results.every(
    (result) => result.success && result.latest
  ) ? 0 : 1;
}

main().catch((error) => {
  if (error instanceof ProviderError) {
    console.error(error.code, error.message);
  } else {
    console.error(
      "No fue posible inicializar el proveedor."
    );
  }

  process.exitCode = 1;
});