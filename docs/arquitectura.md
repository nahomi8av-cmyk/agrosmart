# Arquitectura del sistema — AgroSmart

## 1. Introducción

Este documento describe la arquitectura técnica de AgroSmart, las tecnologías utilizadas, la organización del código y la comunicación entre los componentes del sistema.

Su propósito es establecer una estructura común de desarrollo que permita trabajar de manera simultánea, facilitar la integración de funcionalidades y mantener una separación adecuada de responsabilidades.

## 2. Objetivos de la arquitectura

- Integrar las mediciones de las estaciones físicas.
- Centralizar el acceso a la base de datos.
- Separar la interfaz gráfica de la lógica del negocio.
- Centralizar las reglas de conocimiento y recomendaciones.
- Facilitar la integración de inteligencia artificial generativa.
- Permitir el desarrollo independiente de los módulos.
- Proteger las credenciales de los servicios externos.
- Facilitar las pruebas y el mantenimiento.
- Reducir la complejidad de instalación y ejecución.

## 3. Estilo arquitectónico

AgroSmart utilizará una arquitectura cliente-servidor organizada mediante un monolito modular.

El frontend y el backend formarán parte de un mismo repositorio.

El backend estará dividido en módulos y capas con responsabilidades específicas, pero se ejecutará como una sola aplicación.

Express será responsable de servir los archivos estáticos del frontend y proporcionar los endpoints de la API REST.

Esta decisión permitirá ejecutar toda la plataforma mediante un único servidor, evitando configuraciones adicionales y reduciendo la complejidad del prototipo.

## 4. Arquitectura general

```mermaid
flowchart TD
    subgraph Hardware["Estaciones físicas"]
        SOIL["Estación de suelo"]
        GATEWAY["Microcontrolador receptor"]
        WEATHER["Estación meteorológica"]

        SOIL -->|LoRa| GATEWAY
    end

    GATEWAY --> DB
    WEATHER --> DB

    DB[("Supabase / PostgreSQL")]

    subgraph Backend["Backend - Node.js y Express"]
        REPO["Repositorios"]
        SERVICES["Servicios"]
        ENGINE["Motor inteligente"]
        CHAT["Servicio de chatbot"]
        REPORTS["Servicio de reportes"]
        EMAIL["Servicio de correo"]
        API["API REST"]

        REPO --> SERVICES
        SERVICES --> ENGINE
        SERVICES --> CHAT
        ENGINE --> CHAT
        SERVICES --> REPORTS
        ENGINE --> REPORTS
        REPORTS --> EMAIL

        SERVICES --> API
        ENGINE --> API
        CHAT --> API
        REPORTS --> API
    end

    DB --> REPO

    CHAT <-->|HTTPS| GEMINI["Google Gemini API"]
    EMAIL --> SMTP["Proveedor de correo"]

    API <-->|HTTP / JSON| FRONTEND

    subgraph Frontend["Frontend"]
        DASHBOARD["Dashboard"]
        SOILVIEW["Monitoreo del suelo"]
        WEATHERVIEW["Meteorología"]
        HISTORY["Historial"]
        ALERTS["Alertas"]
        CHATVIEW["Chatbot"]
        REPORTVIEW["Reportes"]
    end
```

La arquitectura específica de comunicación de la estación meteorológica con Supabase deberá confirmarse con el equipo de hardware.

## 5. Tecnologías del proyecto

### 5.1. Frontend

| Tecnología | Responsabilidad |
|---|---|
| HTML5 | Estructura de las interfaces. |
| CSS3 | Diseño visual y responsivo. |
| JavaScript ES Modules | Interactividad y organización de módulos. |
| Fetch API | Comunicación con el backend. |
| Chart.js | Representación gráfica de las mediciones. |
| Lucide Icons | Iconografía de la plataforma. |

No se utilizarán frameworks de frontend inicialmente, con el propósito de reducir la complejidad y el tiempo de desarrollo.

### 5.2. Backend

| Tecnología | Responsabilidad |
|---|---|
| Node.js LTS | Entorno de ejecución. |
| Express | Servidor HTTP y API REST. |
| @supabase/supabase-js | Conexión con Supabase. |
| @google/genai | Integración con Google Gemini. |
| Nodemailer | Envío de correos electrónicos. |
| node-cron | Programación de reportes automáticos. |

El equipo deberá utilizar una misma versión LTS de Node.js.

La versión seleccionada deberá documentarse en el README y en la configuración del proyecto.

### 5.3. Base de datos

| Tecnología | Responsabilidad |
|---|---|
| PostgreSQL | Almacenamiento de mediciones. |
| Supabase | Servicio de base de datos en la nube. |

### 5.4. Inteligencia artificial

| Componente | Tecnología |
|---|---|
| Base de conocimiento | JavaScript y archivos de configuración. |
| Motor de inferencia | Reglas de producción. |
| Generación de recomendaciones | Funciones y servicios JavaScript. |
| Asistente conversacional | Google Gemini API. |
| Respuesta alternativa | Lógica determinista basada en los resultados del sistema. |

### 5.5. Desarrollo y pruebas

- Git.
- GitHub.
- GitHub Issues.
- GitHub Projects.
- Visual Studio Code.
- npm.
- Node Test Runner.

## 6. Estructura del repositorio

La siguiente estructura representa la organización objetivo del proyecto.

Los archivos se incorporarán progresivamente conforme se desarrollen las actividades asignadas.

```text
agrosmart/
│
├── frontend/
│   ├── index.html
│   ├── suelo.html
│   ├── meteorologia.html
│   ├── historial.html
│   ├── alertas.html
│   ├── reportes.html
│   │
│   ├── css/
│   │   ├── variables.css
│   │   ├── styles.css
│   │   ├── components.css
│   │   ├── dashboard.css
│   │   ├── monitoring.css
│   │   ├── history.css
│   │   ├── alerts.css
│   │   ├── chatbot.css
│   │   └── reports.css
│   │
│   ├── js/
│   │   ├── core/
│   │   │   ├── api.js
│   │   │   ├── config.js
│   │   │   └── formatters.js
│   │   │
│   │   ├── components/
│   │   │   ├── navigation.js
│   │   │   ├── sensor-card.js
│   │   │   ├── status-badge.js
│   │   │   └── chatbot.js
│   │   │
│   │   └── pages/
│   │       ├── dashboard.js
│   │       ├── soil.js
│   │       ├── weather.js
│   │       ├── history.js
│   │       ├── alerts.js
│   │       └── reports.js
│   │
│   └── assets/
│       ├── images/
│       └── icons/
│
├── backend/
│   ├── src/
│   │   ├── server.js
│   │   ├── app.js
│   │   │
│   │   ├── config/
│   │   │   ├── env.js
│   │   │   ├── supabase.js
│   │   │   ├── gemini.js
│   │   │   └── plant.config.js
│   │   │
│   │   ├── routes/
│   │   │   ├── health.routes.js
│   │   │   ├── dashboard.routes.js
│   │   │   ├── soil.routes.js
│   │   │   ├── weather.routes.js
│   │   │   ├── analysis.routes.js
│   │   │   ├── alerts.routes.js
│   │   │   ├── chat.routes.js
│   │   │   └── reports.routes.js
│   │   │
│   │   ├── controllers/
│   │   │   ├── dashboard.controller.js
│   │   │   ├── soil.controller.js
│   │   │   ├── weather.controller.js
│   │   │   ├── analysis.controller.js
│   │   │   ├── alerts.controller.js
│   │   │   ├── chat.controller.js
│   │   │   └── reports.controller.js
│   │   │
│   │   ├── repositories/
│   │   │   ├── soil.repository.js
│   │   │   ├── weather.repository.js
│   │   │   └── providers/
│   │   │       ├── mock.provider.js
│   │   │       └── supabase.provider.js
│   │   │
│   │   ├── services/
│   │   │   ├── dashboard.service.js
│   │   │   ├── soil.service.js
│   │   │   ├── weather.service.js
│   │   │   ├── statistics.service.js
│   │   │   ├── analysis.service.js
│   │   │   ├── alerts.service.js
│   │   │   ├── chat.service.js
│   │   │   ├── report.service.js
│   │   │   └── email.service.js
│   │   │
│   │   ├── intelligence/
│   │   │   ├── knowledge/
│   │   │   │   └── thresholds.js
│   │   │   │
│   │   │   ├── rules/
│   │   │   │   ├── soil.rules.js
│   │   │   │   ├── weather.rules.js
│   │   │   │   └── combined.rules.js
│   │   │   │
│   │   │   ├── engine.js
│   │   │   ├── recommendations.js
│   │   │   └── chatbot/
│   │   │       ├── prompt.js
│   │   │       ├── context-builder.js
│   │   │       ├── gemini.provider.js
│   │   │       └── fallback.js
│   │   │
│   │   ├── jobs/
│   │   │   └── daily-report.job.js
│   │   │
│   │   ├── templates/
│   │   │   └── daily-report.template.js
│   │   │
│   │   ├── middlewares/
│   │   │   ├── error-handler.js
│   │   │   └── not-found.js
│   │   │
│   │   └── utils/
│   │       ├── dates.js
│   │       ├── validators.js
│   │       └── responses.js
│   │
│   └── test/
│       ├── repositories/
│       ├── services/
│       ├── intelligence/
│       └── api/
│
├── database/
│   ├── mock/
│   │   ├── soil.json
│   │   └── weather.json
│   └── scripts/
│
├── docs/
│   ├── requerimientos.md
│   ├── arquitectura.md
│   ├── contrato-datos.md
│   ├── contratos-api.md
│   ├── reglas-inteligentes.md
│   └── colaboracion.md
│
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
│
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

La estructura podrá ajustarse cuando exista una justificación técnica y el cambio sea acordado por el equipo.

No es necesario crear archivos vacíos ni implementar componentes que todavía no correspondan a una actividad asignada.

## 7. Arquitectura del frontend

El frontend será responsable de presentar la información del sistema y permitir la interacción del usuario.

Se organizará mediante páginas HTML, estilos CSS, componentes reutilizables y módulos JavaScript.

### 7.1. Páginas

| Archivo | Responsabilidad |
|---|---|
| index.html | Dashboard general. |
| suelo.html | Monitoreo de las variables del suelo. |
| meteorologia.html | Monitoreo de las variables ambientales. |
| historial.html | Consulta histórica, gráficas y estadísticas. |
| alertas.html | Alertas y recomendaciones. |
| reportes.html | Visualización y envío de resúmenes. |

El chatbot será un componente reutilizable que podrá estar disponible en todas las páginas.

### 7.2. Componentes reutilizables

Los componentes compartidos deberán desarrollarse una sola vez y reutilizarse en las páginas correspondientes.

Entre ellos:

- Barra de navegación.
- Encabezados.
- Tarjetas de mediciones.
- Indicadores de estado.
- Mensajes de carga.
- Mensajes de error.
- Indicadores de datos simulados.
- Indicadores de datos desactualizados.
- Asistente conversacional.

### 7.3. Comunicación con el backend

Todas las solicitudes deberán realizarse mediante la API REST.

El archivo `frontend/js/core/api.js` centralizará las funciones de comunicación con el backend.

Las páginas deberán utilizar este módulo para evitar duplicar la lógica de solicitudes HTTP y manejo de errores.

El frontend no deberá:

- Consultar directamente Supabase.
- Almacenar credenciales privadas.
- Ejecutar reglas agronómicas independientes.
- Generar recomendaciones diferentes a las del backend.
- Comunicarse directamente con Gemini.
- Enviar correos electrónicos directamente.

## 8. Arquitectura del backend

El backend se organizará mediante una arquitectura por capas.

```mermaid
flowchart TD
    A["Frontend"] --> B["Routes"]
    B --> C["Controllers"]
    C --> D["Services"]
    D --> E["Repositories"]
    E --> F["Proveedor de datos"]

    F --> G[("Supabase")]
    F --> H["Archivos JSON simulados"]

    D --> I["Motor inteligente"]
    D --> J["Gemini API"]
    D --> K["Servicio de correo"]
```

### 8.1. Routes

Responsables de definir los endpoints y asociarlos con sus controladores.

No deberán contener consultas a la base de datos ni reglas de negocio.

### 8.2. Controllers

Responsables de:

- Recibir solicitudes HTTP.
- Validar los parámetros y el cuerpo de la solicitud.
- Invocar los servicios correspondientes.
- Construir las respuestas HTTP.
- Delegar los errores al middleware correspondiente.

### 8.3. Services

Responsables de ejecutar la lógica del negocio.

Podrán combinar datos de diferentes repositorios, solicitar análisis al motor inteligente, calcular estadísticas y construir resultados para los controladores.

### 8.4. Repositories

Responsables de acceder a las fuentes de información.

Deberán proporcionar formatos de datos consistentes, independientemente de si la información proviene de Supabase o de archivos simulados.

### 8.5. Providers

Responsables de implementar la comunicación específica con cada fuente de datos.

- `mock.provider.js`: acceso a mediciones simuladas.
- `supabase.provider.js`: acceso a mediciones reales.

### 8.6. Middlewares

Responsables de gestionar funcionalidades transversales, como:

- Manejo centralizado de errores.
- Solicitudes a rutas inexistentes.
- Validaciones compartidas.
- Controles de solicitudes cuando corresponda.

### 8.7. Utils

Contendrá funciones auxiliares reutilizables que no representen por sí mismas reglas del negocio.

Por ejemplo:

- Formateo de fechas.
- Validaciones numéricas.
- Construcción de respuestas.
- Conversión de unidades, cuando corresponda.

### 8.8. Config

Contendrá la configuración de la aplicación y de los servicios externos.

Las variables de entorno deberán centralizarse para evitar configuraciones duplicadas.

## 9. Acceso a los datos

La plataforma contará con dos modos de funcionamiento.

### 9.1. Modo simulado

Se utilizará durante el desarrollo y las pruebas.

Las mediciones serán obtenidas de archivos JSON almacenados en `database/mock/`.

Los registros deberán respetar el contrato de datos de la aplicación.

### 9.2. Modo real

Se utilizará para consultar las mediciones almacenadas en Supabase.

Los repositorios deberán transformar los registros originales al formato interno establecido por el contrato de datos.

### 9.3. Selección de la fuente

La fuente de datos se determinará mediante la variable:

```env
DATA_SOURCE=mock
```

O bien:

```env
DATA_SOURCE=supabase
```

La selección de la fuente deberá realizarse en el backend.

Los servicios no deberán depender directamente de los nombres de las tablas originales ni del formato específico de Supabase.

### 9.4. Restricciones

- La plataforma web tendrá acceso de lectura a las mediciones originales.
- No se modificarán ni eliminarán registros de sensores desde la aplicación.
- Los datos faltantes no se sustituirán automáticamente por cero.
- Los errores de conexión deberán notificarse.
- No se utilizarán datos simulados como sustitución silenciosa de datos reales.
- El origen de la información deberá identificarse en las respuestas de la API.

## 10. Arquitectura del motor inteligente

El motor inteligente utilizará un sistema experto basado en reglas de producción.

Estará compuesto por:

### 10.1. Base de hechos

Representa las mediciones disponibles de ambas estaciones.

Incluye:

- Valores registrados.
- Unidades.
- Fechas y horas.
- Estado de disponibilidad.
- Estado de validación.
- Antigüedad de las mediciones.

### 10.2. Base de conocimiento

Contiene los rangos de referencia y las reglas utilizadas para interpretar las mediciones.

Los rangos deberán considerar el tipo de planta, las unidades y las características de los sensores.

Los valores provisionales utilizados durante el desarrollo deberán identificarse como tales.

### 10.3. Motor de inferencia

Responsable de evaluar las reglas utilizando los hechos disponibles.

Deberá:

1. Validar las mediciones.
2. Identificar datos faltantes o desactualizados.
3. Evaluar las reglas individuales.
4. Evaluar las reglas que combinan variables.
5. Identificar condiciones que requieren atención.
6. Generar alertas y recomendaciones justificadas.
7. Consolidar los resultados.

### 10.4. Reglas individuales

Evaluarán una sola variable.

Ejemplos conceptuales:

- Humedad del suelo fuera del rango.
- pH fuera del rango.
- Temperatura ambiental elevada.
- Conductividad eléctrica elevada.

### 10.5. Reglas combinadas

Evaluarán dos o más variables para identificar condiciones que requieren un análisis adicional.

Ejemplos conceptuales:

- Humedad baja del suelo y temperatura ambiental elevada.
- Humedad elevada del suelo y precipitación registrada.
- Humedad baja y velocidad del viento elevada.

Las reglas deberán utilizar mediciones suficientemente recientes y temporalmente compatibles.

### 10.6. Sistema de explicación

Cada alerta o recomendación deberá incluir información suficiente para identificar:

- La regla activada.
- Las variables evaluadas.
- Los valores registrados.
- Los rangos de referencia aplicados.
- La condición detectada.
- El motivo de la recomendación.
- La acción sugerida.

### 10.7. Independencia del motor inteligente

El motor inteligente no deberá depender directamente de:

- Express.
- Objetos HTTP.
- Supabase.
- Gemini.
- Elementos HTML.

Deberá recibir datos mediante parámetros y devolver resultados estructurados.

Esto permitirá reutilizarlo en diferentes servicios y realizar pruebas automatizadas.

## 11. Arquitectura del chatbot

El chatbot utilizará un enfoque híbrido que combine el motor inteligente de AgroSmart con la API de Google Gemini.

### 11.1. Flujo de funcionamiento

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as Frontend
    participant B as Backend
    participant D as Repositorios
    participant I as Motor inteligente
    participant G as Gemini API

    U->>F: Escribe una pregunta
    F->>B: POST /api/v1/chat
    B->>D: Solicita mediciones
    D-->>B: Devuelve datos disponibles
    B->>I: Solicita análisis
    I-->>B: Alertas y recomendaciones
    B->>B: Construye el contexto
    B->>G: Pregunta y contexto
    G-->>B: Respuesta generada
    B-->>F: Respuesta del chatbot
    F-->>U: Presenta la respuesta
```

### 11.2. Construcción del contexto

El backend deberá proporcionar a Gemini únicamente la información necesaria para responder la pregunta.

El contexto podrá incluir:

- Mediciones actuales.
- Unidades.
- Fecha y hora de las mediciones.
- Estado de disponibilidad.
- Estadísticas históricas disponibles.
- Alertas activas.
- Recomendaciones del motor inteligente.
- Información de referencia de la planta.

### 11.3. Restricciones del chatbot

La IA generativa deberá recibir instrucciones para:

- Responder en español.
- Utilizar los datos proporcionados por el sistema.
- No inventar mediciones.
- No modificar clasificaciones del motor inteligente.
- Informar cuando no exista información suficiente.
- Distinguir datos simulados y reales.
- Evitar diagnósticos concluyentes.
- No recomendar cantidades de fertilizante o riego sin información suficiente.
- Limitar sus respuestas al contexto del proyecto.

### 11.4. Manejo de fallos

Si Gemini no está disponible, se alcanza el límite de solicitudes o se produce un error de conexión, el backend deberá proporcionar una respuesta alternativa basada en los datos y resultados disponibles.

La respuesta deberá informar que el servicio generativo no está disponible.

El resto de la plataforma deberá continuar funcionando normalmente.

### 11.5. Seguridad

- La API key de Gemini permanecerá exclusivamente en el backend.
- No se enviarán contraseñas ni credenciales en el contexto.
- Las preguntas del usuario deberán validarse.
- Se limitará la longitud de las preguntas y el tamaño del contexto.
- Se aplicarán controles para evitar solicitudes excesivas.
- Gemini no tendrá acceso directo a la base de datos ni permisos para ejecutar acciones.
- Las respuestas generadas deberán presentarse como texto seguro en el frontend.

## 12. Arquitectura de reportes y notificaciones

El módulo de reportes reutilizará los repositorios, servicios y resultados del motor inteligente.

### 12.1. Generación de reportes

El servicio de reportes será responsable de obtener:

- Mediciones correspondientes al periodo solicitado.
- Últimas mediciones disponibles.
- Estadísticas de las variables aplicables.
- Alertas detectadas.
- Recomendaciones generadas.
- Fecha de generación del reporte.

### 12.2. Envío de correos

El servicio de correo utilizará Nodemailer.

Las credenciales del proveedor y el destinatario deberán configurarse mediante variables de entorno.

Inicialmente se utilizará un solo destinatario autorizado.

### 12.3. Reportes programados

Se utilizará node-cron para programar el envío diario cuando la funcionalidad se encuentre habilitada.

El envío programado dependerá de que el backend permanezca ejecutándose.

### 12.4. Restricciones

- El destinatario no deberá recibirse libremente desde el frontend.
- El envío manual deberá contar con un intervalo mínimo entre solicitudes.
- Los errores de correo no deberán detener el servidor.
- Los reportes deberán indicar cuando contienen datos simulados.
- El envío automático deberá poder habilitarse o deshabilitarse mediante configuración.
- El endpoint de envío deberá restringirse a un entorno local o protegido si la aplicación se publica.

## 13. API REST

El backend expondrá una API REST utilizando JSON.

La versión inicial utilizará el prefijo:

```text
/api/v1
```

### 13.1. Endpoints principales

| Método | Endpoint | Responsabilidad |
|---|---|---|
| GET | /api/v1/health | Verificar la disponibilidad del servidor. |
| GET | /api/v1/dashboard | Obtener el resumen general. |
| GET | /api/v1/soil/latest | Consultar la última medición del suelo. |
| GET | /api/v1/soil/history | Consultar mediciones históricas del suelo. |
| GET | /api/v1/weather/latest | Consultar la última medición ambiental. |
| GET | /api/v1/weather/history | Consultar mediciones históricas ambientales. |
| GET | /api/v1/analysis | Obtener los resultados del motor inteligente. |
| GET | /api/v1/alerts | Consultar las alertas actuales. |
| POST | /api/v1/chat | Procesar una pregunta del usuario. |
| GET | /api/v1/reports/daily | Obtener el resumen diario. |
| POST | /api/v1/reports/send | Enviar el resumen por correo electrónico. |

Los parámetros, estructuras de respuesta y códigos de error se establecerán en `docs/contratos-api.md`.

### 13.2. Formato general de respuesta

Respuesta exitosa:

```json
{
  "success": true,
  "data": {}
}
```

Respuesta de error:

```json
{
  "success": false,
  "error": {
    "code": "DATA_UNAVAILABLE",
    "message": "No hay mediciones disponibles."
  }
}
```

Los endpoints que proporcionen mediciones deberán incluir metadatos que permitan identificar el origen y la actualidad de la información.

## 14. Actualización automática de datos

La plataforma utilizará polling para consultar periódicamente las mediciones.

El frontend realizará solicitudes HTTP al backend para obtener información actualizada.

El intervalo inicial propuesto será de 30 segundos.

Este valor podrá ajustarse de acuerdo con la frecuencia real de transmisión de las estaciones físicas.

La aplicación deberá:

- Realizar una consulta inicial al cargar la página.
- Actualizar las mediciones periódicamente.
- Evitar solicitudes simultáneas innecesarias.
- Manejar errores de conexión.
- Mostrar la última medición disponible.
- Indicar cuando una medición se encuentre desactualizada.
- Evitar crear múltiples temporizadores para la misma página.

La hora de consulta y la hora de medición deberán tratarse como conceptos diferentes.

## 15. Manejo de fechas y horas

Las fechas de las mediciones deberán utilizar un formato consistente.

Se recomienda utilizar fechas ISO 8601 con información de zona horaria.

El backend deberá trabajar internamente con fechas que representen instantes de tiempo inequívocos.

La interfaz deberá presentar las fechas utilizando la zona horaria correspondiente al proyecto:

```text
America/Mexico_City
```

Los contratos de datos deberán establecer cómo se interpretarán las fechas originales proporcionadas por las estaciones.

## 16. Variables de entorno

El repositorio incluirá un archivo `.env.example` como referencia.

Configuración inicial propuesta:

```env
# Server
PORT=3000
NODE_ENV=development
TZ=America/Mexico_City

# Data source
DATA_SOURCE=mock
DATA_REFRESH_SECONDS=30

# Supabase
SUPABASE_URL=
SUPABASE_KEY=

# Generative AI
AI_ENABLED=false
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=

# Email
EMAIL_ENABLED=false
EMAIL_USER=
EMAIL_APP_PASSWORD=
EMAIL_RECIPIENT=

# Scheduled reports
DAILY_REPORT_ENABLED=false
DAILY_REPORT_CRON=0 8 * * *
```

Cada integrante deberá crear un archivo `.env` local.

Las credenciales reales no deberán incluirse en `.env.example`.

La configuración deberá validarse según los módulos habilitados.

Por ejemplo:

- El modo simulado no requerirá credenciales de Supabase.
- Gemini no será obligatorio cuando AI_ENABLED sea false.
- El servicio de correo no será obligatorio cuando EMAIL_ENABLED sea false.
- Los reportes programados solamente se iniciarán cuando las condiciones necesarias estén habilitadas.

## 17. Instalación y ejecución

El proyecto utilizará un único archivo `package.json` en la raíz del repositorio.

Se establecerá JavaScript ES Modules como formato de módulos.

Scripts previstos:

| Comando | Responsabilidad |
|---|---|
| npm install | Instalar dependencias. |
| npm run dev | Ejecutar el servidor en desarrollo. |
| npm start | Ejecutar la aplicación. |
| npm test | Ejecutar pruebas automatizadas. |

El servidor utilizará inicialmente el puerto 3000.

La aplicación será accesible desde:

```text
http://localhost:3000
```

El archivo `app.js` configurará la aplicación Express.

El archivo `server.js` iniciará el servidor y las tareas programadas correspondientes.

Esta separación facilitará realizar pruebas sin iniciar innecesariamente procesos adicionales.

## 18. Seguridad

El sistema deberá considerar las siguientes medidas:

- Proteger las credenciales mediante variables de entorno.
- Excluir archivos `.env` del control de versiones.
- Utilizar permisos mínimos de acceso a Supabase.
- Mantener las claves privadas exclusivamente en el backend.
- Validar parámetros y cuerpos de solicitudes.
- Limitar consultas históricas excesivamente grandes.
- Limitar solicitudes al chatbot.
- Limitar el envío de correos electrónicos.
- Evitar exponer errores internos o credenciales en las respuestas HTTP.
- Renderizar de forma segura el contenido generado por Gemini.
- No permitir modificaciones de las mediciones originales.
- Evitar publicar endpoints sensibles sin controles de acceso.

El prototipo no incluirá inicialmente un sistema de autenticación de usuarios.

Por lo tanto, los endpoints sensibles deberán mantenerse en un entorno local o con acceso restringido.

## 19. Manejo de errores

El backend deberá contar con un middleware centralizado de manejo de errores.

Entre las situaciones que deberán contemplarse:

- Solicitudes inválidas.
- Rutas inexistentes.
- Errores de conexión con Supabase.
- Ausencia de mediciones.
- Mediciones inválidas.
- Errores de comunicación con Gemini.
- Límites de solicitudes de servicios externos.
- Errores de envío de correo.
- Configuración incompleta.
- Errores internos del servidor.

El frontend deberá mostrar mensajes comprensibles y evitar que un error interrumpa innecesariamente toda la interfaz.

## 20. Estrategia de pruebas

### 20.1. Pruebas unitarias

Evaluarán funciones y componentes independientes.

Principalmente:

- Validación de mediciones.
- Manejo de fechas.
- Cálculo de estadísticas.
- Evaluación de reglas.
- Clasificación de mediciones.
- Generación de recomendaciones.
- Construcción del contexto del chatbot.

### 20.2. Pruebas de integración

Evaluarán la comunicación entre componentes.

Principalmente:

- Repositorios y servicios.
- Servicios y motor inteligente.
- Endpoints y respuestas de la API.
- Integración con Supabase.
- Integración con Gemini.
- Generación y envío de reportes.

### 20.3. Pruebas funcionales

Evaluarán las funcionalidades desde la perspectiva del usuario.

Principalmente:

- Visualización de mediciones.
- Navegación.
- Actualización automática.
- Gráficas históricas.
- Presentación de alertas.
- Interacción con el chatbot.
- Generación de reportes.
- Manejo de datos faltantes.

Las pruebas automatizadas no deberán depender obligatoriamente de credenciales reales.

Las integraciones externas deberán poder probarse mediante datos simulados o sustitutos controlados.

## 21. Convenciones técnicas

- Utilizar inglés para variables, funciones y nombres de archivos de código.
- Utilizar español para los textos de la interfaz.
- Utilizar camelCase para variables y funciones.
- Utilizar kebab-case cuando corresponda en nombres de archivos.
- Utilizar nombres descriptivos.
- Mantener funciones con responsabilidades específicas.
- Evitar duplicar reglas de negocio.
- Utilizar async/await para operaciones asíncronas.
- Centralizar la configuración de servicios externos.
- Mantener consistencia con los contratos establecidos.
- Documentar los cambios que afecten a otros integrantes.

## 22. Responsabilidades del equipo

### 22.1. Coordinación e Inteligencia Artificial

- Definición de arquitectura.
- Elaboración de contratos técnicos.
- Organización de GitHub Issues.
- Base de conocimiento.
- Motor de inferencia.
- Reglas inteligentes.
- Generación de recomendaciones.
- Integración de Gemini.
- Lógica del chatbot.
- Revisión de Pull Requests.
- Integración y pruebas finales.

### 22.2. Frontend

- Diseño visual.
- Navegación.
- Componentes reutilizables.
- Dashboard.
- Monitoreo del suelo.
- Monitoreo meteorológico.
- Historial y gráficas.
- Alertas.
- Interfaz del chatbot.
- Interfaz de reportes.
- Consumo de API.
- Diseño responsivo.
- Pruebas funcionales del frontend.

### 22.3. Backend

- Configuración del servidor.
- Configuración de Supabase.
- Repositorios.
- Proveedores de datos.
- API REST.
- Servicios de mediciones.
- Servicios de estadísticas.
- Integración de los servicios inteligentes.
- Generación de reportes.
- Envío de correos.
- Tareas programadas.
- Pruebas del backend.

### 22.4. Responsabilidades compartidas

- Respetar los contratos técnicos.
- Documentar los cambios relevantes.
- Realizar pruebas.
- Mantener actualizadas las actividades.
- Participar en la revisión de código.
- Apoyar la integración final.

## 23. Justificación de las decisiones arquitectónicas

| Decisión | Justificación |
|---|---|
| Monolito modular | Reduce la complejidad de ejecución e integración. |
| JavaScript en frontend y backend | Permite utilizar un mismo lenguaje durante el desarrollo. |
| API REST | Facilita la comunicación entre componentes. |
| Express para servir el frontend | Permite ejecutar toda la aplicación mediante un servidor. |
| Supabase | Integra las mediciones con la infraestructura utilizada por las estaciones. |
| Modo simulado | Permite desarrollar sin depender de los prototipos físicos. |
| Polling | Simplifica la actualización periódica de mediciones. |
| Motor basado en reglas | Permite explicar y verificar las recomendaciones. |
| Gemini API | Facilita la interacción mediante lenguaje natural. |
| Respuesta alternativa del chatbot | Reduce la dependencia del servicio generativo. |
| Correo electrónico | Permite automatizar reportes con una integración relativamente sencilla. |
| GitHub Issues y Projects | Centraliza la organización del desarrollo. |


