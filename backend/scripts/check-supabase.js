import { env } from "../src/config/env.js";

import {
  createSupabaseClients
} from "../src/config/supabase.js";

import {
  STATIONS_CONFIG
} from "../src/config/stations.config.js";

import {
  createSupabaseProvider
} from "../src/repositories/providers/supabase.provider.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

async function checkStation(
  provider,
  stationType
) {
  const config = STATIONS_CONFIG[stationType];

  try {
    const latest = await provider.getLatest(
      stationType
    );

    if (latest === null) {
      return {
        station: config.name,
        success: true,
        latest: null,
        records: [],
        message: "Consulta exitosa, sin registros visibles."
      };
    }

    const latestTimestamp = Date.parse(
      latest.created_at
    );

    if (!Number.isFinite(latestTimestamp)) {
      return {
        station: config.name,
        success: false,
        message: "La fecha del último registro no es válida."
      };
    }

    const records = await provider.getHistory(
      stationType,
      {
        from: new Date(
          latestTimestamp - 86400000
        ).toISOString(),

        to: new Date(
          latestTimestamp + 1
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
        (Date.now() - latestTimestamp) / 60000,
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

function printResult(result) {
  console.log(`\n=== ${result.station} ===`);

  console.log(result.message);

  if (!result.success) {
    console.error(
      "Código:",
      result.code ?? "INVALID_DATA"
    );

    return;
  }

  if (!result.latest) {
    return;
  }

  console.log("\nÚltima medición:");

  console.table([result.latest]);

  console.log(
    "Antigüedad en minutos:",
    result.ageMinutes.toFixed(2)
  );

  console.log("\nHistorial reciente:");

  console.table(result.records);

  console.log(
    "Registros recuperados:",
    result.records.length
  );
}

async function main() {
  console.log("========================================");
  console.log("AGROSMART - VERIFICACIÓN DE SUPABASE");
  console.log("========================================");

  if (env.dataSource !== "supabase") {
    console.error(
      "Este script requiere DATA_SOURCE=supabase."
    );

    process.exitCode = 1;
    return;
  }

  const clients = createSupabaseClients(env);

  const provider = createSupabaseProvider(
    clients
  );

  const results = await Promise.all([
    checkStation(provider, "soil"),
    checkStation(provider, "weather")
  ]);

  for (const result of results) {
    printResult(result);
  }

  console.log("\n========================================");
  console.log("RESUMEN DE CONEXIONES");
  console.log("========================================");

  console.table(
    results.map((result) => ({
      estacion: result.station,

      resultado: !result.success
        ? "Revisar"
        : result.latest
          ? "Correcto"
          : "Sin registros visibles"
    }))
  );

  process.exitCode = results.every(
    (result) => result.success && result.latest
  ) ? 0 : 1;
}

main().catch(() => {
  console.error(
    "No fue posible completar la verificación."
  );

  process.exitCode = 1;
});