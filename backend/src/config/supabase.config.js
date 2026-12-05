function validateProjectUrl(value, variableName) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(
      `La variable ${variableName} es obligatoria en modo supabase.`
    );
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `La variable ${variableName} debe contener una URL válida.`
    );
  }

  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error(
      `La variable ${variableName} debe contener únicamente la URL base HTTPS del proyecto.`
    );
  }

  return url.origin;
}

function validateApiKey(value, variableName) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(
      `La variable ${variableName} es obligatoria en modo supabase.`
    );
  }

  const key = value.trim();

  // Claves publishable de Supabase.
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    return key;
  }

  // Las claves antiguas anon utilizan formato JWT.
  const parts = key.split(".");

  if (parts.length === 3) {
    let payload;

    try {
      payload = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      );
    } catch {
      throw new Error(
        `La variable ${variableName} no contiene una clave válida.`
      );
    }

    if (payload?.role === "anon") {
      return key;
    }
  }

  throw new Error(
    `La variable ${variableName} debe contener una clave publishable o anon.`
  );
}

function validateStationConfig(config, prefix) {
  return {
    url: validateProjectUrl(
      config?.url,
      `${prefix}_URL`
    ),

    key: validateApiKey(
      config?.key,
      `${prefix}_KEY`
    )
  };
}

export function validateSupabaseConfig({
  dataSource,
  supabase
}) {
  if (dataSource === "mock") {
    return null;
  }

  if (dataSource !== "supabase") {
    throw new Error(
      "La fuente de datos debe ser mock o supabase."
    );
  }

  const soil = validateStationConfig(
    supabase?.soil,
    "SUPABASE_SOIL"
  );

  const weather = validateStationConfig(
    supabase?.weather,
    "SUPABASE_WEATHER"
  );

  if (soil.url === weather.url) {
    throw new Error(
      "Las estaciones deben utilizar proyectos independientes de Supabase."
    );
  }

  return Object.freeze({
    soil: Object.freeze(soil),
    weather: Object.freeze(weather)
  });
}