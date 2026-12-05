import { createClient } from "@supabase/supabase-js";

import {
  validateSupabaseConfig
} from "./supabase.config.js";

function createStationClient(
  config,
  stationName,
  clientFactory
) {
  try {
    return clientFactory(
      config.url,
      config.key,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        },
        db: {
          schema: "public"
        }
      }
    );
  } catch {
    throw new Error(
      `No fue posible inicializar el cliente Supabase de la estación ${stationName}.`
    );
  }
}

export function createSupabaseClients({
  dataSource,
  supabase,
  clientFactory = createClient
}) {
  const config = validateSupabaseConfig({
    dataSource,
    supabase
  });

  // En modo mock no se crean clientes externos.
  if (dataSource === "mock") {
    return null;
  }

  const soilClient = createStationClient(
    config.soil,
    "de suelo",
    clientFactory
  );

  const weatherClient = createStationClient(
    config.weather,
    "meteorológica",
    clientFactory
  );

  return Object.freeze({
    soilClient,
    weatherClient
  });
}