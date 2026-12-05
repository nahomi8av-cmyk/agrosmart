import test from "node:test";
import assert from "node:assert/strict";

import {
  createSupabaseClients
} from "../../src/config/supabase.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createValidConfig() {
  return {
    dataSource: "supabase",

    supabase: {
      soil: {
        url: "https://soil-test.supabase.co",
        key: "sb_publishable_soil_test"
      },

      weather: {
        url: "https://weather-test.supabase.co",
        key: "sb_publishable_weather_test"
      }
    }
  };
}

function createClientFactorySpy() {
  const calls = [];

  function clientFactory(url, key, options) {
    const client = {
      id: calls.length + 1,
      from() {}
    };

    calls.push({
      url,
      key,
      options,
      client
    });

    return client;
  }

  return {
    calls,
    clientFactory
  };
}

// ========================================
// MODO MOCK
// ========================================

test("No crea clientes externos en modo mock", () => {
  const spy = createClientFactorySpy();

  const result = createSupabaseClients({
    dataSource: "mock",
    clientFactory: spy.clientFactory
  });

  assert.equal(result, null);
  assert.equal(spy.calls.length, 0);
});

test("El modo mock no inicializa clientes aunque existan credenciales", () => {
  const spy = createClientFactorySpy();

  const config = createValidConfig();

  config.dataSource = "mock";

  const result = createSupabaseClients({
    ...config,
    clientFactory: spy.clientFactory
  });

  assert.equal(result, null);
  assert.equal(spy.calls.length, 0);
});

// ========================================
// CREACIÓN DE CLIENTES
// ========================================

test("Crea exactamente dos clientes en modo supabase", () => {
  const spy = createClientFactorySpy();

  const clients = createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  assert.equal(spy.calls.length, 2);
  assert.ok(clients.soilClient);
  assert.ok(clients.weatherClient);
});

test("Utiliza las credenciales correspondientes a la estación de suelo", () => {
  const spy = createClientFactorySpy();
  const config = createValidConfig();

  createSupabaseClients({
    ...config,
    clientFactory: spy.clientFactory
  });

  assert.equal(
    spy.calls[0].url,
    config.supabase.soil.url
  );

  assert.equal(
    spy.calls[0].key,
    config.supabase.soil.key
  );
});

test("Utiliza las credenciales correspondientes a la estación meteorológica", () => {
  const spy = createClientFactorySpy();
  const config = createValidConfig();

  createSupabaseClients({
    ...config,
    clientFactory: spy.clientFactory
  });

  assert.equal(
    spy.calls[1].url,
    config.supabase.weather.url
  );

  assert.equal(
    spy.calls[1].key,
    config.supabase.weather.key
  );
});

test("Devuelve las instancias correspondientes a cada estación", () => {
  const spy = createClientFactorySpy();

  const clients = createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  assert.strictEqual(
    clients.soilClient,
    spy.calls[0].client
  );

  assert.strictEqual(
    clients.weatherClient,
    spy.calls[1].client
  );
});

test("Los clientes son instancias independientes", () => {
  const spy = createClientFactorySpy();

  const clients = createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  assert.notStrictEqual(
    clients.soilClient,
    clients.weatherClient
  );
});

// ========================================
// OPCIONES DE CONEXIÓN
// ========================================

test("Deshabilita la persistencia de sesiones en ambos clientes", () => {
  const spy = createClientFactorySpy();

  createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  for (const call of spy.calls) {
    assert.equal(
      call.options.auth.persistSession,
      false
    );
  }
});

test("Deshabilita la renovación automática de sesiones", () => {
  const spy = createClientFactorySpy();

  createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  for (const call of spy.calls) {
    assert.equal(
      call.options.auth.autoRefreshToken,
      false
    );
  }
});

test("Deshabilita la detección de sesiones en la URL", () => {
  const spy = createClientFactorySpy();

  createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  for (const call of spy.calls) {
    assert.equal(
      call.options.auth.detectSessionInUrl,
      false
    );
  }
});

test("Configura el esquema public para ambas estaciones", () => {
  const spy = createClientFactorySpy();

  createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  for (const call of spy.calls) {
    assert.equal(
      call.options.db.schema,
      "public"
    );
  }
});

test("El contenedor de clientes es inmutable", () => {
  const spy = createClientFactorySpy();

  const clients = createSupabaseClients({
    ...createValidConfig(),
    clientFactory: spy.clientFactory
  });

  assert.equal(
    Object.isFrozen(clients),
    true
  );
});

// ========================================
// CONFIGURACIÓN INVÁLIDA
// ========================================

test("No crea clientes si faltan las credenciales de suelo", () => {
  const spy = createClientFactorySpy();

  const config = createValidConfig();

  delete config.supabase.soil.key;

  assert.throws(
    () => createSupabaseClients({
      ...config,
      clientFactory: spy.clientFactory
    }),
    /SUPABASE_SOIL_KEY/
  );

  assert.equal(spy.calls.length, 0);
});

test("No crea clientes si faltan las credenciales meteorológicas", () => {
  const spy = createClientFactorySpy();

  const config = createValidConfig();

  delete config.supabase.weather.key;

  assert.throws(
    () => createSupabaseClients({
      ...config,
      clientFactory: spy.clientFactory
    }),
    /SUPABASE_WEATHER_KEY/
  );

  assert.equal(spy.calls.length, 0);
});

test("No crea clientes cuando ambas estaciones usan el mismo proyecto", () => {
  const spy = createClientFactorySpy();

  const config = createValidConfig();

  config.supabase.weather.url =
    config.supabase.soil.url;

  assert.throws(
    () => createSupabaseClients({
      ...config,
      clientFactory: spy.clientFactory
    }),
    /proyectos independientes/
  );

  assert.equal(spy.calls.length, 0);
});

// ========================================
// ERRORES DE INICIALIZACIÓN
// ========================================

test("Controla errores al inicializar el cliente de suelo", () => {
  const config = createValidConfig();

  assert.throws(
    () => createSupabaseClients({
      ...config,

      clientFactory() {
        throw new Error("Internal SDK error");
      }
    }),
    /No fue posible inicializar el cliente Supabase de la estación de suelo/
  );
});

test("Controla errores al inicializar el cliente meteorológico", () => {
  const config = createValidConfig();

  assert.throws(
    () => createSupabaseClients({
      ...config,

      clientFactory(url) {
        if (url === config.supabase.weather.url) {
          throw new Error("Internal SDK error");
        }

        return { from() {} };
      }
    }),
    /No fue posible inicializar el cliente Supabase de la estación meteorológica/
  );
});

test("No expone credenciales en errores internos del SDK", () => {
  const config = createValidConfig();

  assert.throws(
    () => createSupabaseClients({
      ...config,

      clientFactory(url, key) {
        throw new Error(`Invalid credentials: ${key}`);
      }
    }),
    (error) => {
      assert.equal(
        error.message.includes(
          config.supabase.soil.key
        ),
        false
      );

      assert.equal(
        error.message.includes("Invalid credentials"),
        false
      );

      return true;
    }
  );
});