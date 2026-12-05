import test from "node:test";
import assert from "node:assert/strict";

import {
  validateSupabaseConfig
} from "../../src/config/supabase.config.js";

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

function createFakeJwt(role) {
  const header = Buffer.from(
    JSON.stringify({
      alg: "HS256",
      typ: "JWT"
    })
  ).toString("base64url");

  const payload = Buffer.from(
    JSON.stringify({ role })
  ).toString("base64url");

  return `${header}.${payload}.fake-signature`;
}

// ========================================
// MODO MOCK
// ========================================

test("El modo mock no requiere credenciales", () => {
  const result = validateSupabaseConfig({
    dataSource: "mock"
  });

  assert.equal(result, null);
});

test("El modo mock ignora configuraciones externas incompletas", () => {
  const result = validateSupabaseConfig({
    dataSource: "mock",
    supabase: {
      soil: {
        url: "invalid-url"
      }
    }
  });

  assert.equal(result, null);
});

// ========================================
// CONFIGURACIONES VÁLIDAS
// ========================================

test("Acepta dos proyectos independientes con claves publishable", () => {
  const config = createValidConfig();

  const result = validateSupabaseConfig(config);

  assert.deepEqual(result, config.supabase);
});

test("Acepta claves anon con formato JWT", () => {
  const config = createValidConfig();

  config.supabase.soil.key = createFakeJwt("anon");
  config.supabase.weather.key = createFakeJwt("anon");

  const result = validateSupabaseConfig(config);

  assert.equal(
    result.soil.key,
    config.supabase.soil.key
  );

  assert.equal(
    result.weather.key,
    config.supabase.weather.key
  );
});

test("Normaliza las URL base con barra final", () => {
  const config = createValidConfig();

  config.supabase.soil.url += "/";
  config.supabase.weather.url += "/";

  const result = validateSupabaseConfig(config);

  assert.equal(
    result.soil.url,
    "https://soil-test.supabase.co"
  );

  assert.equal(
    result.weather.url,
    "https://weather-test.supabase.co"
  );
});

test("Elimina espacios alrededor de las claves", () => {
  const config = createValidConfig();

  config.supabase.soil.key =
    "  sb_publishable_soil_test  ";

  const result = validateSupabaseConfig(config);

  assert.equal(
    result.soil.key,
    "sb_publishable_soil_test"
  );
});

test("La configuración validada es inmutable", () => {
  const result = validateSupabaseConfig(
    createValidConfig()
  );

  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.soil), true);
  assert.equal(Object.isFrozen(result.weather), true);
});

test("La validación no modifica la configuración original", () => {
  const config = createValidConfig();

  config.supabase.soil.url += "/";

  const original = structuredClone(config);

  validateSupabaseConfig(config);

  assert.deepEqual(config, original);
});

// ========================================
// FUENTES DE DATOS INVÁLIDAS
// ========================================

test("Rechaza una fuente de datos desconocida", () => {
  assert.throws(
    () => validateSupabaseConfig({
      dataSource: "unknown"
    }),
    /La fuente de datos debe ser mock o supabase/
  );
});

// ========================================
// CONFIGURACIONES INCOMPLETAS
// ========================================

for (const stationType of ["soil", "weather"]) {
  const prefix = `SUPABASE_${stationType.toUpperCase()}`;

  for (const property of ["url", "key"]) {
    const variableName =
      `${prefix}_${property.toUpperCase()}`;

    test(`Rechaza la ausencia de ${variableName}`, () => {
      const config = createValidConfig();

      delete config.supabase[stationType][property];

      assert.throws(
        () => validateSupabaseConfig(config),
        new RegExp(variableName)
      );
    });

    test(`Rechaza ${variableName} vacía`, () => {
      const config = createValidConfig();

      config.supabase[stationType][property] = " ";

      assert.throws(
        () => validateSupabaseConfig(config),
        new RegExp(variableName)
      );
    });
  }
}

// ========================================
// URL INCORRECTAS
// ========================================

const invalidUrls = [
  {
    description: "URL sin formato válido",
    value: "invalid-url"
  },
  {
    description: "protocolo HTTP",
    value: "http://soil-test.supabase.co"
  },
  {
    description: "URL del dashboard",
    value: "https://supabase.com/dashboard/project/test"
  },
  {
    description: "ruta REST",
    value: "https://soil-test.supabase.co/rest/v1/lecturas_suelo"
  },
  {
    description: "parámetros de consulta",
    value: "https://soil-test.supabase.co?test=1"
  },
  {
    description: "fragmento",
    value: "https://soil-test.supabase.co#test"
  },
  {
    description: "credenciales incrustadas",
    value: "https://user:password@soil-test.supabase.co"
  }
];

for (const item of invalidUrls) {
  test(`Rechaza ${item.description}`, () => {
    const config = createValidConfig();

    config.supabase.soil.url = item.value;

    assert.throws(
      () => validateSupabaseConfig(config),
      /SUPABASE_SOIL_URL/
    );
  });
}

test("Rechaza el mismo proyecto para ambas estaciones", () => {
  const config = createValidConfig();

  config.supabase.weather.url =
    config.supabase.soil.url;

  assert.throws(
    () => validateSupabaseConfig(config),
    /proyectos independientes/
  );
});

test("Detecta proyectos iguales aunque una URL tenga barra final", () => {
  const config = createValidConfig();

  config.supabase.weather.url =
    config.supabase.soil.url + "/";

  assert.throws(
    () => validateSupabaseConfig(config),
    /proyectos independientes/
  );
});

// ========================================
// CLAVES NO PERMITIDAS
// ========================================

const invalidKeys = [
  {
    description: "clave administrativa secret",
    value: "sb_secret_test"
  },
  {
    description: "JWT service_role",
    value: createFakeJwt("service_role")
  },
  {
    description: "JWT authenticated",
    value: createFakeJwt("authenticated")
  },
  {
    description: "clave desconocida",
    value: "unknown-key"
  },
  {
    description: "clave publishable incompleta",
    value: "sb_publishable_"
  },
  {
    description: "JWT con contenido incorrecto",
    value: "header.invalid-payload.signature"
  }
];

for (const item of invalidKeys) {
  test(`Rechaza ${item.description}`, () => {
    const config = createValidConfig();

    config.supabase.soil.key = item.value;

    assert.throws(
      () => validateSupabaseConfig(config),
      /SUPABASE_SOIL_KEY/
    );
  });
}

// ========================================
// SEGURIDAD
// ========================================

test("Los errores no exponen el contenido de las claves", () => {
  const config = createValidConfig();

  const privateValue =
    "sb_secret_do_not_expose_this_value";

  config.supabase.soil.key = privateValue;

  assert.throws(
    () => validateSupabaseConfig(config),
    (error) => {
      assert.equal(
        error.message.includes(privateValue),
        false
      );

      return true;
    }
  );
});

test("Los errores no exponen credenciales incluidas en URL inválidas", () => {
  const config = createValidConfig();

  config.supabase.soil.url =
    "https://user:private-password@soil-test.supabase.co";

  assert.throws(
    () => validateSupabaseConfig(config),
    (error) => {
      assert.equal(
        error.message.includes("private-password"),
        false
      );

      return true;
    }
  );
});