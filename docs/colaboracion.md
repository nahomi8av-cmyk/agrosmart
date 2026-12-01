# Guía de colaboración — AgroSmart

## 1. Introducción

Este documento establece las convenciones y procedimientos de colaboración para el desarrollo de AgroSmart.

Su propósito es facilitar el trabajo simultáneo de los integrantes, mantener organizado el repositorio, reducir conflictos de integración y garantizar que las funcionalidades cumplan los requerimientos establecidos.

## 2. Objetivos

- Mantener un flujo de trabajo organizado.
- Distribuir claramente las responsabilidades.
- Facilitar el desarrollo simultáneo.
- Mantener la trazabilidad de las actividades.
- Garantizar la revisión de código.
- Detectar errores antes de integrar funcionalidades.
- Mantener una versión estable del sistema.
- Facilitar la comunicación entre los integrantes.
- Cumplir los tiempos establecidos para el prototipo.

## 3. Herramientas de colaboración

| Herramienta | Propósito |
|---|---|
| Git | Control de versiones. |
| GitHub | Repositorio central del proyecto. |
| GitHub Issues | Registro y seguimiento de actividades. |
| GitHub Projects | Organización visual del trabajo. |
| Pull Requests | Revisión e integración de cambios. |
| Visual Studio Code | Entorno de desarrollo. |
| Markdown | Documentación técnica. |

## 4. Metodología de trabajo

El equipo utilizará un flujo de trabajo basado en Kanban.

Las actividades se registrarán mediante GitHub Issues y se organizarán mediante un tablero de GitHub Projects.

Cada integrante será responsable de mantener actualizado el estado de sus actividades.

El desarrollo se realizará de manera incremental, integrando funcionalidades conforme se encuentren terminadas y verificadas.

No se deberá esperar hasta el último día para integrar los cambios.

## 5. Organización del equipo

### 5.1. Coordinación e Inteligencia Artificial

Responsabilidades:

- Definir los requerimientos.
- Establecer la arquitectura.
- Elaborar los contratos técnicos.
- Crear y organizar los GitHub Issues.
- Asignar prioridades y responsables.
- Desarrollar la base de conocimiento.
- Implementar el motor inteligente.
- Integrar Google Gemini.
- Desarrollar la lógica del chatbot.
- Revisar Pull Requests.
- Coordinar la integración.
- Verificar los criterios de aceptación.
- Supervisar las pruebas finales.

### 5.2. Frontend

Responsabilidades:

- Desarrollar la interfaz gráfica.
- Implementar la navegación.
- Crear componentes reutilizables.
- Desarrollar el dashboard.
- Implementar las vistas de monitoreo.
- Implementar gráficas y estadísticas.
- Presentar alertas y recomendaciones.
- Desarrollar la interfaz del chatbot.
- Desarrollar la interfaz de reportes.
- Consumir la API REST.
- Implementar el diseño responsivo.
- Realizar pruebas de interfaz.

### 5.3. Backend

Responsabilidades:

- Configurar el servidor.
- Implementar la conexión con Supabase.
- Desarrollar los repositorios de datos.
- Implementar proveedores simulados y reales.
- Desarrollar la API REST.
- Implementar servicios y estadísticas.
- Integrar el motor inteligente.
- Integrar los servicios del chatbot.
- Generar reportes.
- Implementar el envío de correos.
- Configurar tareas programadas.
- Realizar pruebas del backend.

### 5.4. Responsabilidades compartidas

Todos los integrantes deberán:

- Respetar los contratos técnicos.
- Mantener actualizadas sus actividades.
- Comunicar bloqueos oportunamente.
- Realizar pruebas antes de solicitar una revisión.
- Mantener organizado el código.
- Documentar cambios relevantes.
- Proteger las credenciales.
- Participar en la integración final.
- Apoyar la resolución de errores.

## 6. Estrategia de ramas

| Rama | Propósito |
|---|---|
| main | Versión estable del proyecto. |
| develop | Integración de funcionalidades. |
| feature/* | Desarrollo de nuevas funcionalidades. |
| fix/* | Corrección de errores. |
| docs/* | Cambios de documentación. |
| refactor/* | Mejoras internas del código. |
| test/* | Incorporación de pruebas independientes. |

Las ramas de trabajo deberán crearse a partir de develop.

Los Pull Requests de desarrollo deberán dirigirse a develop.

La integración de develop hacia main se realizará cuando exista una versión estable y verificada.

No deberán realizarse cambios directamente sobre main o develop, salvo configuraciones iniciales acordadas por el equipo.

## 7. Convenciones para nombres de ramas

Formato:

```text
tipo/AGR-XXX-descripcion-breve
```

Ejemplos:

```text
feature/AGR-001-project-setup
feature/AGR-006-soil-monitoring
feature/AGR-012-intelligence-engine
feature/AGR-015-gemini-chatbot
fix/AGR-020-history-validation
docs/AGR-002-api-contracts
test/AGR-021-integration-tests
```

Los identificadores anteriores son ejemplos y no representan necesariamente las actividades definitivas.

### Reglas

- Utilizar nombres descriptivos.
- Incluir el identificador de la actividad.
- Utilizar inglés.
- Utilizar guiones para separar palabras.
- Evitar espacios y caracteres especiales.
- Crear una rama por actividad.
- Evitar mezclar funcionalidades independientes dentro de una misma rama.

## 8. Flujo de trabajo con Git

### 8.1. Clonar el repositorio

```bash
git clone URL_DEL_REPOSITORIO
cd agrosmart
```

### 8.2. Actualizar develop

Antes de comenzar una actividad:

```bash
git switch develop
git pull --ff-only origin develop
```

### 8.3. Crear una rama

```bash
git switch -c feature/AGR-XXX-task-description
```

### 8.4. Desarrollar la actividad

Durante el desarrollo:

- Consultar la descripción del Issue.
- Revisar los requerimientos relacionados.
- Respetar los contratos técnicos.
- Implementar los cambios necesarios.
- Realizar pruebas.
- Evitar modificaciones ajenas a la actividad.

### 8.5. Revisar los cambios

```bash
git status
git diff
git diff --check
```

Antes de crear un commit deberá verificarse que no se incluyan archivos innecesarios, credenciales o cambios accidentales.

### 8.6. Crear un commit

```bash
git add RUTA_DE_LOS_ARCHIVOS
git diff --cached
git commit -m "feat: implement task description"
```

### 8.7. Subir la rama

```bash
git push -u origin feature/AGR-XXX-task-description
```

### 8.8. Crear un Pull Request

Desde GitHub:

- Seleccionar develop como rama base.
- Seleccionar la rama de trabajo como rama compare.
- Completar la descripción del Pull Request.
- Relacionar el Issue correspondiente.
- Solicitar la revisión.
- Actualizar el estado del Issue a In Review.

### 8.9. Realizar correcciones

Si se solicitan cambios durante la revisión, deberán realizarse sobre la misma rama.

```bash
git add RUTA_DE_LOS_ARCHIVOS
git commit -m "fix: address review feedback"
git push
```

El Pull Request se actualizará automáticamente.

No será necesario crear otro Pull Request para corregir observaciones de la misma actividad.

### 8.10. Actualizar después de la integración

Una vez integrado el Pull Request:

```bash
git switch develop
git pull --ff-only origin develop
```

La siguiente actividad deberá comenzar desde una nueva rama creada a partir de develop actualizado.

## 9. Convenciones para commits

Se utilizará una convención simplificada basada en Conventional Commits.

Formato:

```text
tipo: descripción breve
```

### Tipos permitidos

| Tipo | Uso |
|---|---|
| feat | Nueva funcionalidad. |
| fix | Corrección de errores. |
| docs | Cambios de documentación. |
| style | Cambios de formato sin modificar la lógica. |
| refactor | Reorganización interna del código. |
| test | Incorporación o modificación de pruebas. |
| chore | Configuración y mantenimiento. |

### Ejemplos

```text
feat: implement soil measurements endpoint
feat: add dashboard sensor cards
feat: integrate Gemini chatbot
fix: handle missing weather measurements
fix: validate history date range
docs: update API contracts
refactor: simplify recommendation generation
test: add intelligence engine tests
chore: configure project dependencies
```

### Reglas

- Utilizar inglés.
- Escribir mensajes descriptivos.
- Evitar mensajes genéricos.
- Mantener cada commit relacionado con un cambio específico.
- No incluir información sensible.

Ejemplos que deberán evitarse:

```text
changes
update
fix
final version
now it works
```

## 10. Gestión de actividades mediante GitHub Issues

Cada actividad deberá registrarse como un GitHub Issue.

Los Issues representarán entregables concretos y verificables.

No será obligatorio crear un Issue por cada archivo o función.

### 10.1. Identificación

Formato:

```text
[AGR-XXX] Nombre de la actividad
```

Ejemplo:

```text
[AGR-001] Configurar estructura inicial del proyecto
```

AGR representa el prefijo del proyecto AgroSmart.

La numeración será independiente del número automático asignado por GitHub.

### 10.2. Información requerida

Cada Issue deberá contener:

- Identificador.
- Descripción.
- Objetivo.
- Requerimientos relacionados.
- Alcance.
- Dependencias.
- Criterios de aceptación.
- Pruebas esperadas.
- Responsable.
- Prioridad.
- Fecha límite.

### 10.3. Plantilla de actividad

```markdown
## Descripción

Explicar qué debe desarrollarse y cuál es el propósito
de la actividad.

## Requerimientos relacionados

- RF-XX
- RNF-XX
- RN-XX

## Alcance

- Funcionalidad que deberá implementarse.
- Componentes involucrados.
- Restricciones que deberán respetarse.

## Dependencias

- AGR-XXX

Si no existen dependencias, indicar: Ninguna.

## Criterios de aceptación

- [ ] Primer criterio verificable.
- [ ] Segundo criterio verificable.
- [ ] Tercer criterio verificable.
- [ ] Se respetan los contratos técnicos.
- [ ] Se realizaron las pruebas correspondientes.

## Pruebas esperadas

Describir los escenarios mínimos que deberán verificarse.

## Referencias

- docs/requerimientos.md
- docs/arquitectura.md

Agregar únicamente los documentos relacionados con la actividad.
```

El responsable, prioridad y fecha límite podrán establecerse mediante las propiedades del Issue y GitHub Projects.

## 11. Etiquetas

### 11.1. Etiquetas por área

| Etiqueta | Descripción |
|---|---|
| frontend | Interfaz gráfica. |
| backend | Servidor y servicios. |
| database | Supabase y acceso a datos. |
| ai | Motor inteligente y chatbot. |
| notifications | Reportes y correos electrónicos. |
| documentation | Documentación técnica. |
| testing | Pruebas. |
| integration | Integración de componentes. |
| setup | Configuración inicial. |

### 11.2. Etiquetas por prioridad

| Etiqueta | Descripción |
|---|---|
| priority: critical | Indispensable para la entrega. |
| priority: high | Funcionalidad importante. |
| priority: medium | Funcionalidad complementaria. |
| priority: low | Actividad opcional. |

### 11.3. Etiquetas adicionales

| Etiqueta | Descripción |
|---|---|
| bug | Corrección de un error. |
| enhancement | Mejora de una funcionalidad. |
| blocked | Actividad bloqueada por una dependencia. |

Cada Issue deberá contar con al menos una etiqueta de área y una etiqueta de prioridad.

## 12. GitHub Projects

El equipo utilizará un tablero Kanban para visualizar el avance del proyecto.

### 12.1. Estados

| Estado | Descripción |
|---|---|
| Backlog | Actividad registrada, pendiente de preparación o priorización. |
| Ready | Actividad preparada para comenzar. |
| In Progress | Actividad en desarrollo. |
| In Review | Pull Request pendiente de revisión o correcciones. |
| Testing | Cambios integrados, pendientes de verificación final. |
| Done | Actividad completada y verificada. |

### 12.2. Campos propuestos

| Campo | Tipo |
|---|---|
| Status | Selección única. |
| Assignees | Campo nativo de responsables. |
| Priority | Selección única. |
| Area | Selección única. |
| Start Date | Fecha. |
| Due Date | Fecha. |

### 12.3. Prioridades del tablero

- Critical
- High
- Medium
- Low

### 12.4. Áreas

- Coordination
- Frontend
- Backend
- AI
- Notifications
- Testing
- Integration

### 12.5. Actualización de estados

El responsable deberá actualizar el estado conforme avance la actividad.

Flujo general:

```mermaid
flowchart LR
    A[Backlog] --> B[Ready]
    B --> C[In Progress]
    C --> D[In Review]
    D --> E[Testing]
    E --> F[Done]
    D -->|Cambios solicitados| C
    E -->|Correcciones| C
```

Las actividades bloqueadas deberán identificarse mediante la etiqueta blocked y un comentario que explique la causa.

No deberán permanecer bloqueadas sin informar al equipo.

## 13. Definition of Ready

Una actividad podrá pasar a Ready cuando:

- Tiene una descripción comprensible.
- Su alcance se encuentra definido.
- Cuenta con criterios de aceptación verificables.
- Tiene un responsable.
- Tiene una prioridad.
- Tiene una fecha límite.
- Sus dependencias se encuentran identificadas.
- Los contratos necesarios están disponibles.
- No existen bloqueos que impidan comenzar el trabajo.

## 14. Pull Requests

Todos los cambios de desarrollo deberán integrarse mediante Pull Requests.

### 14.1. Título

Formato:

```text
[AGR-XXX] Descripción de la actividad
```

Ejemplo:

```text
[AGR-006] Implementar monitoreo del suelo
```

### 14.2. Descripción

Cada Pull Request deberá explicar:

- Qué se implementó.
- Qué problema resuelve.
- Qué componentes fueron modificados.
- Qué pruebas se realizaron.
- Si existen cambios en contratos.
- Si existen configuraciones adicionales.
- Qué actividad está relacionada.

### 14.3. Plantilla de Pull Request

```markdown
## Descripción

Explicar brevemente los cambios realizados.

## Actividad relacionada

Refs #NUMERO_DEL_ISSUE

## Cambios realizados

- Cambio 1.
- Cambio 2.
- Cambio 3.

## Pruebas realizadas

- [ ] Pruebas automatizadas.
- [ ] Pruebas funcionales.
- [ ] Manejo de errores.
- [ ] Verificación de contratos.

Marcar únicamente las pruebas aplicables que fueron ejecutadas.

## Evidencias

Agregar capturas, resultados de pruebas o ejemplos
de solicitudes y respuestas cuando corresponda.

## Consideraciones adicionales

Indicar cambios de configuración, dependencias nuevas
o modificaciones de contratos.

## Checklist

- [ ] Se cumplen los criterios de aceptación.
- [ ] El código funciona correctamente.
- [ ] Se respetan las convenciones del proyecto.
- [ ] No se incluyen credenciales privadas.
- [ ] No se incluyen cambios ajenos a la actividad.
- [ ] Se actualizó la documentación cuando fue necesario.
- [ ] El Pull Request tiene develop como rama base.
```

La referencia deberá utilizar el número real asignado por GitHub.

Se utilizará Refs para relacionar el Issue sin depender de su cierre automático.

El Issue se cerrará manualmente después de completar la verificación final.

## 15. Proceso de revisión

La revisión deberá verificar tanto el funcionamiento como la calidad del código.

### 15.1. Responsabilidad de revisión

La persona responsable de coordinación realizará principalmente las revisiones.

Los Pull Requests desarrollados por la persona responsable de coordinación deberán ser revisados por otro integrante.

No deberá aprobarse un Pull Request propio como sustitución de una revisión independiente.

### 15.2. Criterios generales

Durante la revisión deberá comprobarse:

- Cumplimiento de los requerimientos.
- Cumplimiento de los criterios de aceptación.
- Compatibilidad con los contratos.
- Organización del código.
- Separación de responsabilidades.
- Validación de entradas.
- Manejo de errores.
- Seguridad de credenciales.
- Ausencia de cambios innecesarios.
- Existencia de pruebas aplicables.
- Compatibilidad con funcionalidades existentes.

### 15.3. Revisión de frontend

Verificar:

- Diseño responsivo.
- Navegación correcta.
- Consumo adecuado de la API.
- Estados de carga.
- Manejo de errores.
- Representación de datos faltantes.
- Visualización de unidades.
- Identificación de datos simulados.
- Consistencia visual.
- Renderizado seguro de respuestas del chatbot.

### 15.4. Revisión de backend

Verificar:

- Métodos y rutas HTTP.
- Estructuras JSON.
- Códigos de estado.
- Validación de parámetros.
- Normalización de datos.
- Manejo de errores.
- Consultas limitadas.
- Protección de credenciales.
- Compatibilidad entre datos simulados y reales.
- Ausencia de modificaciones sobre mediciones originales.

### 15.5. Revisión de inteligencia artificial

Verificar:

- Evaluación correcta de las reglas.
- Validación de referencias.
- Manejo de información faltante.
- Evaluación de antigüedad.
- Compatibilidad temporal.
- Generación de explicaciones.
- Eliminación de recomendaciones duplicadas.
- Independencia respecto de Gemini.
- Identificación de referencias ficticias.
- Manejo de fallos del chatbot.

### 15.6. Resultados de revisión

| Resultado | Descripción |
|---|---|
| Approve | Los cambios cumplen los criterios establecidos. |
| Request changes | Existen errores o incumplimientos que deben corregirse. |
| Comment | Se realizan observaciones que no necesariamente impiden la integración. |

No deberán integrarse Pull Requests con errores importantes pendientes.

## 16. Integración de Pull Requests

Se utilizará preferentemente Squash and Merge para integrar actividades individuales hacia develop.

Esto permitirá conservar un historial organizado, agrupando los commits de una actividad en un único commit de integración.

Antes de realizar el merge deberá comprobarse:

- El Pull Request fue revisado.
- Las observaciones importantes fueron resueltas.
- Las pruebas correspondientes fueron ejecutadas.
- No existen conflictos pendientes.
- La rama base es develop.
- No se afectan funcionalidades existentes.

Después del merge:

- Actualizar el Issue a Testing.
- Verificar la funcionalidad integrada.
- Eliminar la rama remota cuando ya no sea necesaria.
- Actualizar develop localmente.
- Cerrar el Issue cuando se cumpla la Definition of Done.

Para integrar develop hacia main se utilizará un Pull Request de integración mediante merge commit, conservando la relación entre las ramas.

## 17. Definition of Done

Una actividad se considerará completada cuando:

- Se implementó el alcance establecido.
- Se cumplen todos los criterios de aceptación aplicables.
- Se realizaron las pruebas correspondientes.
- Se respetan los contratos técnicos.
- No se incluyen credenciales privadas.
- El código fue revisado por otro integrante.
- Se resolvieron las observaciones importantes.
- El Pull Request fue integrado en develop.
- La funcionalidad fue verificada después del merge.
- La documentación fue actualizada cuando correspondía.
- El Issue se encuentra cerrado.
- El estado en GitHub Projects corresponde a Done.

Una actividad no se considerará terminada únicamente porque el código haya sido escrito o subido a una rama.

## 18. Resolución de conflictos

Si una rama necesita incorporar cambios recientes de develop:

```bash
git fetch origin
git switch feature/AGR-XXX-task-description
git merge origin/develop
```

Si existen conflictos:

1. Identificar los archivos afectados.
2. Revisar los cambios de ambas ramas.
3. Consultar al integrante responsable cuando sea necesario.
4. Resolver los conflictos conservando el comportamiento esperado.
5. Realizar nuevamente las pruebas.
6. Registrar y subir los cambios.

```bash
git status
git add RUTA_DE_LOS_ARCHIVOS_RESUELTOS
git commit
git push
```

El commit manual solamente será necesario si la resolución requiere finalizar un merge pendiente.

No deberán eliminarse cambios de otros integrantes sin comprender su propósito.

No deberá utilizarse git push --force sobre ramas compartidas.

## 19. Convenciones de código

### 19.1. Idioma

- Código en inglés.
- Variables en inglés.
- Funciones en inglés.
- Nombres de archivos de código en inglés.
- Interfaz gráfica en español.
- Mensajes dirigidos al usuario en español.
- Documentación técnica en español.
- Commits en inglés.

Los archivos HTML de las páginas podrán mantener los nombres en español establecidos en la arquitectura.

### 19.2. JavaScript

- Utilizar camelCase para variables y funciones.
- Utilizar PascalCase para clases, cuando corresponda.
- Utilizar UPPER_SNAKE_CASE para constantes de configuración fijas.
- Utilizar const cuando no se requiera reasignación.
- Utilizar let cuando exista reasignación.
- Utilizar async/await para operaciones asíncronas.
- Utilizar ES Modules.
- Mantener funciones con responsabilidades específicas.
- Evitar código duplicado.

### 19.3. Formato

- Utilizar dos espacios para la indentación.
- Mantener archivos con codificación UTF-8.
- Utilizar finales de línea LF.
- Evitar espacios innecesarios al final de las líneas.
- Mantener nombres de archivos descriptivos.
- Conservar un formato consistente con el código existente.

### 19.4. Comentarios

Los comentarios deberán explicar decisiones, restricciones o comportamientos que no sean evidentes.

No deberán utilizarse comentarios innecesarios que solamente repitan lo que hace una instrucción.

## 20. Dependencias

La incorporación de nuevas dependencias deberá justificarse.

Cuando una actividad requiera instalar una biblioteca:

- Verificar si ya existe una herramienta equivalente.
- Informar al equipo cuando afecte la configuración compartida.
- Actualizar package.json.
- Actualizar package-lock.json.
- Documentar la configuración necesaria.
- Verificar que el proyecto continúe funcionando.

No deberá modificarse package-lock.json manualmente.

No deberá incluirse node_modules en el repositorio.

## 21. Variables de entorno y seguridad

Las credenciales privadas deberán almacenarse en archivos .env locales.

El archivo .env.example deberá contener únicamente nombres de variables y valores de ejemplo no sensibles.

No deberán subirse al repositorio:

- API keys privadas.
- Contraseñas.
- Tokens de acceso.
- Credenciales de Supabase.
- Credenciales de Gemini.
- Contraseñas de aplicaciones de correo.
- Archivos .env reales.

Las credenciales deberán compartirse mediante un medio privado y autorizado.

No deberán incluirse en Issues, Pull Requests, comentarios o capturas públicas.

Si una credencial se publica accidentalmente, deberá revocarse o rotarse inmediatamente.

Eliminar la credencial del último commit no garantiza que desaparezca del historial de Git.

## 22. Modificaciones a contratos técnicos

Los contratos técnicos deberán respetarse durante el desarrollo.

Si una actividad requiere modificar:

- Un endpoint.
- Una propiedad JSON.
- Una unidad de medición.
- Un código de error.
- Una regla inteligente.
- Una estructura compartida.
- Una variable de entorno.

El integrante deberá comunicarlo antes de integrar los cambios.

La documentación y pruebas relacionadas deberán actualizarse en el mismo Pull Request o mediante una actividad coordinada.

No deberán realizarse cambios incompatibles sin informar a los integrantes afectados.

## 23. Pruebas

Cada integrante deberá probar sus funcionalidades antes de solicitar una revisión.

### 23.1. Pruebas automatizadas

Se utilizará Node Test Runner cuando corresponda.

```bash
npm test
```

Las pruebas automatizadas deberán poder ejecutarse sin credenciales reales de servicios externos cuando sea posible.

### 23.2. Pruebas funcionales

Deberán verificarse los flujos correspondientes a cada actividad.

### 23.3. Pruebas de integración

Se realizarán cuando una funcionalidad dependa de otros componentes.

### 23.4. Evidencias

Las evidencias podrán incluir:

- Capturas de pantalla.
- Resultados de pruebas.
- Solicitudes HTTP.
- Respuestas JSON.
- Gráficas.
- Registros de ejecución.

Las evidencias no deberán mostrar credenciales privadas.

## 24. Comunicación del equipo

El equipo deberá mantener una comunicación constante durante el desarrollo.

Cada integrante deberá informar brevemente:

- Qué actividades completó.
- Qué actividad está desarrollando.
- Qué bloqueos presenta.
- Qué cambios requieren coordinación.

No será obligatorio realizar reuniones extensas diariamente.

Los problemas que afecten a otros integrantes deberán comunicarse oportunamente.

Los acuerdos técnicos importantes deberán registrarse en GitHub mediante Issues, Pull Requests o documentación.

## 25. Gestión de bloqueos

Una actividad deberá identificarse como bloqueada cuando no pueda continuar debido a una dependencia o problema externo.

Ejemplos:

- Falta de acceso a Supabase.
- Contrato técnico pendiente.
- Dependencia de otro Pull Request.
- Error de configuración.
- Falta de credenciales.
- Información incompleta de los sensores.

El responsable deberá:

1. Agregar la etiqueta blocked.
2. Explicar la causa mediante un comentario.
3. Identificar la dependencia relacionada.
4. Informar al equipo.
5. Continuar con otra actividad disponible cuando sea posible.

Una vez resuelto el bloqueo, deberá eliminarse la etiqueta correspondiente.

## 26. Priorización

Las actividades se desarrollarán considerando:

1. Dependencias.
2. Prioridad.
3. Tiempo disponible.
4. Impacto en otros integrantes.
5. Importancia para la demostración.

Se priorizará la obtención de una versión funcional con datos simulados antes de integrar funcionalidades complementarias.

El envío de correos electrónicos y otras actividades adicionales se desarrollarán después de completar las funcionalidades principales.

## 27. Integración final

Antes de integrar develop hacia main deberá verificarse:

- El servidor inicia correctamente.
- El frontend carga correctamente.
- La navegación funciona.
- Las estaciones proporcionan información.
- Las mediciones respetan el contrato.
- Los datos simulados y reales se distinguen.
- Las gráficas funcionan.
- El motor inteligente genera resultados.
- Las alertas se presentan correctamente.
- El chatbot responde utilizando las mediciones.
- Los fallos de Gemini cuentan con una respuesta alternativa.
- Los reportes funcionan cuando se encuentran habilitados.
- Las pruebas correspondientes se ejecutan correctamente.
- Las credenciales permanecen protegidas.
- El README contiene instrucciones actualizadas.

Las funcionalidades complementarias que no se encuentren terminadas deberán deshabilitarse o identificarse como pendientes.

## 28. Entrega final

La versión destinada a la exposición deberá encontrarse en main.

El equipo deberá preparar:

- Código fuente actualizado.
- Instrucciones de instalación.
- Variables de entorno de ejemplo.
- Documentación técnica.
- Datos simulados para contingencias.
- Configuración de los servicios externos.
- Evidencias de funcionamiento.
- Guion de demostración.
- Pruebas finales.

La exposición deberá priorizar las funcionalidades verificadas.

## 29. Consideraciones finales

Las convenciones establecidas buscan facilitar el desarrollo y la integración durante el tiempo disponible.

Podrán realizarse ajustes cuando exista una justificación técnica y el cambio sea acordado por los integrantes.

El objetivo principal será entregar un prototipo funcional, organizado, verificable y consistente con los requerimientos de AgroSmart.
