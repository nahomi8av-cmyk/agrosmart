import {
  createSupabaseClients
} from "../../config/supabase.js";

import {
  createMockProvider
} from "./mock.provider.js";

import {
  createSupabaseProvider
} from "./supabase.provider.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "./provider.error.js";

export async function createDataProvider({
  config,
  mockOptions = {},
  supabaseOptions = {},
  mockFactory = createMockProvider,
  supabaseClientsFactory = createSupabaseClients,
  supabaseProviderFactory = createSupabaseProvider
} = {}) {
  const source = config?.dataSource;

  if (source === "mock") {
    return await mockFactory(mockOptions);
  }

  if (source === "supabase") {
    let clients;

    try {
      clients = supabaseClientsFactory(config);
    } catch {
      throw new ProviderError(
        PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
        "No fue posible configurar los clientes de Supabase.",
        {
          source: "supabase"
        }
      );
    }

    return supabaseProviderFactory({
      ...supabaseOptions,
      soilClient: clients?.soilClient,
      weatherClient: clients?.weatherClient
    });
  }

  throw new ProviderError(
    PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
    "La fuente de datos debe ser mock o supabase."
  );
}