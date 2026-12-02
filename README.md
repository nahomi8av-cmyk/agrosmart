# 🌱 AgroSmart

**Sistema inteligente de monitoreo agroambiental mediante IoT e Inteligencia Artificial.**

## 📖 Descripción

AgroSmart es una plataforma web diseñada para integrar, visualizar e interpretar las mediciones obtenidas mediante una estación de monitoreo del suelo y una estación meteorológica.

El sistema permite conocer las condiciones actuales de una planta, consultar mediciones históricas, detectar condiciones potencialmente desfavorables y generar recomendaciones mediante un motor de análisis inteligente basado en reglas de conocimiento.

Además, incorpora un asistente conversacional mediante inteligencia artificial generativa, capaz de responder preguntas utilizando las mediciones reales y los resultados del análisis del sistema.

El proyecto se desarrolla como parte de la materia de Inteligencia Artificial.

## 🎯 Objetivo

Automatizar el monitoreo y análisis de las condiciones del suelo y del ambiente mediante dispositivos IoT, una plataforma web y herramientas de inteligencia artificial, facilitando la toma de decisiones relacionadas con el cuidado de una planta.

## 🌿 Alcance del prototipo

El prototipo está diseñado inicialmente para monitorear una sola planta en una maceta.

La plataforma proporciona información, alertas y recomendaciones, pero no realiza intervenciones físicas automáticas, como activar sistemas de riego o aplicar fertilizantes.

## 📡 Estaciones de monitoreo

### Estación de suelo

- Temperatura del suelo.
- Humedad del suelo.
- pH.
- Conductividad eléctrica.
- Nitrógeno (N).
- Fósforo (P).
- Potasio (K).

### Estación meteorológica

- Temperatura ambiental.
- Humedad relativa.
- Velocidad del viento.
- Dirección del viento.
- Precipitación.
- Luminosidad.

Las mediciones serán almacenadas en PostgreSQL mediante Supabase y posteriormente consultadas por la plataforma web.

## 🚀 Funcionalidades principales

| Módulo | Descripción |
|---|---|
| M01 - Dashboard | Resumen general de las condiciones monitoreadas. |
| M02 - Monitoreo del suelo | Visualización de las variables del suelo. |
| M03 - Monitoreo meteorológico | Visualización de las variables ambientales. |
| M04 - Historial y estadísticas | Gráficas, filtros temporales y estadísticas. |
| M05 - Motor inteligente | Interpretación de mediciones mediante reglas de conocimiento. |
| M06 - Alertas y recomendaciones | Identificación de condiciones que requieren atención. |
| M07 - Chatbot inteligente | Asistente conversacional integrado con las mediciones y el motor inteligente. |
| M08 - Reportes y notificaciones | Generación y envío de resúmenes por correo electrónico. |

El módulo de reportes y notificaciones se desarrollará después de completar las funcionalidades principales.

## 🛠️ Tecnologías

### Frontend

- HTML5.
- CSS3.
- JavaScript ES Modules.
- Chart.js.
- Lucide Icons.

### Backend

- Node.js.
- Express.
- Supabase JavaScript SDK.
- Google Gen AI SDK.
- Nodemailer.
- node-cron.

### Base de datos

- PostgreSQL.
- Supabase.

### Inteligencia Artificial

- Sistema experto basado en reglas de conocimiento.
- Motor de inferencia.
- Generación de recomendaciones.
- API de Google Gemini.

### Desarrollo y colaboración

- Git.
- GitHub.
- GitHub Issues.
- GitHub Projects.
- Node Test Runner.

## 🏗️ Arquitectura

El sistema utiliza una arquitectura cliente-servidor organizada mediante un monolito modular.

Las estaciones físicas recopilan las mediciones y las almacenan en Supabase. El backend consulta los registros, procesa la información y expone los resultados mediante una API REST.

El frontend consume esta API para presentar las mediciones, gráficas, alertas y recomendaciones.

El motor inteligente proporciona los resultados del análisis al dashboard, chatbot y módulo de reportes.

La API de inteligencia artificial generativa se utiliza para interpretar preguntas y comunicar la información de manera conversacional.

## 🧠 Inteligencia Artificial

AgroSmart utiliza un enfoque híbrido que combina dos mecanismos de inteligencia artificial.

### Sistema experto basado en reglas

Evalúa las mediciones utilizando rangos de referencia y reglas de conocimiento para identificar condiciones que requieren atención.

Cada recomendación debe indicar las condiciones y mediciones que originaron su generación.

### Inteligencia artificial generativa

El chatbot utiliza la API de Google Gemini para interpretar las preguntas del usuario y generar respuestas contextualizadas.

Las respuestas deben fundamentarse en las mediciones disponibles y los resultados proporcionados por el motor inteligente.

El chatbot no deberá inventar mediciones ni presentar diagnósticos concluyentes cuando no exista información suficiente.

## 🔄 Modos de funcionamiento

### Modo simulado

Utiliza mediciones de prueba para permitir el desarrollo de la plataforma sin depender de las estaciones físicas.

### Modo real

Consulta las mediciones almacenadas en Supabase por las estaciones físicas.

Los datos simulados deberán distinguirse claramente de las mediciones reales.

## 📁 Organización del proyecto

- `frontend/`: interfaz gráfica y consumo de la API.
- `backend/`: servidor, API, servicios y motor inteligente.
- `database/`: datos simulados y scripts relacionados con la base de datos.
- `docs/`: documentación técnica del proyecto.
- `.github/`: plantillas de colaboración.
- `.env.example`: referencia de variables de entorno.
- `.gitignore`: archivos excluidos del control de versiones.
- `package.json`: dependencias y scripts del proyecto.

Esta estructura se incorporará progresivamente durante el desarrollo.

## ⚙️ Instalación y ejecución

### Requisitos previos

- Node.js 24 LTS.
- npm.
- Git.
- Navegador web moderno.

### 1. Clonar el repositorio

```bash
git clone https://github.com/nahomi8av-cmyk/agrosmart.git
cd agrosmart
git switch develop
```

### 2. Instalar dependencias

```bash
npm ci
```

### 3. Configurar las variables de entorno

Crear una copia del archivo `.env.example` con el nombre `.env`.

En Windows (PowerShell):

```powershell
Copy-Item .env.example .env
```

En Linux o macOS:

```bash
cp .env.example .env
```

La configuración inicial permite ejecutar AgroSmart en modo simulado sin necesidad de contar con credenciales de servicios externos.

```env
DATA_SOURCE=mock
AI_ENABLED=false
EMAIL_ENABLED=false
DAILY_REPORT_ENABLED=false
```

Las credenciales privadas deberán configurarse exclusivamente en el archivo `.env`.

Nunca deberán incluirse archivos `.env` ni credenciales privadas en el repositorio.

### 4. Iniciar el servidor

Modo de desarrollo:

```bash
npm run dev
```

Modo de ejecución normal:

```bash
npm start
```

Abrir la aplicación en el navegador:

http://localhost:3000

### 5. Verificar la disponibilidad de la API

Consultar el endpoint:

http://localhost:3000/api/v1/health

Este endpoint permite verificar que el servidor se encuentra disponible e identificar la fuente de datos configurada.

### 6. Ejecutar las pruebas automatizadas

```bash
npm test
```

Las pruebas utilizan Node Test Runner y no requieren instalar herramientas adicionales.

### Comandos disponibles

| Comando | Descripción |
|---|---|
| `npm ci` | Instalar las dependencias registradas en package-lock.json. |
| `npm run dev` | Iniciar el servidor con reinicio automático. |
| `npm start` | Iniciar el servidor en modo normal. |
| `npm test` | Ejecutar las pruebas automatizadas. |

Las configuraciones específicas de Supabase, Gemini y correo electrónico se incorporarán conforme se desarrollen sus respectivos módulos.


## 👥 Organización del equipo

El desarrollo de la plataforma web se divide en tres áreas principales:

| Área | Responsabilidades |
|---|---|
| Coordinación e Inteligencia Artificial | Planeación, arquitectura, motor inteligente, chatbot, revisión de Pull Requests e integración. |
| Frontend | Diseño visual, navegación, dashboard, gráficas, alertas e interfaces de usuario. |
| Backend | Servidor, API REST, conexión con Supabase, consultas, servicios y reportes. |

Cada integrante será responsable de desarrollar y probar las actividades que le sean asignadas.

## 🌳 Estrategia de ramas

| Rama | Propósito |
|---|---|
| `main` | Versión estable del proyecto. |
| `develop` | Integración de funcionalidades. |
| `feature/*` | Desarrollo de nuevas funcionalidades. |
| `fix/*` | Corrección de errores. |
| `docs/*` | Actualización de documentación. |

Las nuevas ramas deberán crearse a partir de `develop`.

Todos los cambios de desarrollo deberán integrarse mediante Pull Requests revisados por otro integrante del equipo.

No se deberán realizar cambios directamente sobre `main` o `develop`, salvo configuraciones iniciales acordadas por el equipo.

## 📋 Gestión de actividades

Las actividades se administrarán mediante GitHub Issues y GitHub Projects.

Cada actividad deberá incluir:

- Identificador.
- Descripción.
- Requerimientos relacionados.
- Responsable.
- Prioridad.
- Dependencias.
- Criterios de aceptación.
- Fecha límite.

### Flujo de trabajo

1. Backlog.
2. Ready.
3. In Progress.
4. In Review.
5. Testing.
6. Done.

Una actividad se considerará completada cuando cumpla sus criterios de aceptación, haya sido revisada, integrada y verificada.

## 🔒 Consideraciones de seguridad y confiabilidad

- Proteger las credenciales mediante variables de entorno.
- Mantener las claves privadas exclusivamente en el backend.
- No modificar las mediciones originales de las estaciones.
- Validar los datos antes de realizar análisis.
- Identificar mediciones faltantes o desactualizadas.
- Distinguir los datos simulados de los reales.
- Evitar generar recomendaciones sin información suficiente.
- Limitar los envíos de correo para evitar mensajes repetidos o abusivos.

## 📚 Documentación técnica

La documentación técnica se incorporará progresivamente en la carpeta `docs/`.

- Requerimientos y alcance.
- Arquitectura del sistema.
- Contrato de datos.
- Contratos de la API REST.
- Reglas inteligentes y base de conocimiento.
- Guía de colaboración.

## 🔮 Mejoras futuras

- Monitoreo de múltiples plantas y cultivos.
- Configuración personalizada de rangos de referencia.
- Integración con servicios de pronósticos meteorológicos.
- Predicciones mediante Machine Learning.
- Activación automática de sistemas de riego.
- Notificaciones mediante WhatsApp.
- Exportación de reportes a PDF y Excel.
- Administración de usuarios.

## 📌 Estado del proyecto

Actualmente en desarrollo.

Proyecto académico de la materia de Inteligencia Artificial.
