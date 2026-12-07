# Arquitectura objetivo

## Decisión principal

Se usará un monorepo con tres aplicaciones desplegables. La arquitectura inicial evita compartir una cola entre ecosistemas incompatibles:

```text
React
  │ HTTPS
  ▼
NestJS API ───── PostgreSQL
  │  │
  │  └───────── S3 compatible
  │ HTTP interno autenticado
  ▼
FastAPI ─────── Celery ─────── Redis
                    │
                    ├─ descarga PDF desde S3
                    ├─ detecta, extrae y valida
                    └─ sube resultado y reporta estado
```

NestJS es dueño del estado público del trabajo. FastAPI/Celery es dueño de la ejecución técnica. Redis no es la fuente de verdad del producto.

El modelo de persistencia, la separación PostgreSQL/S3/Redis y las reglas multi-tenant se detallan en [`../_base_de_datos.md`](../_base_de_datos.md).

## Estado implementado del frontend

Existente hoy en `frontend`:

- carga del PDF con validación previa de extensión, tamaño y contenido vacío;
- resumen del trabajo con estado, conteos, advertencias e invariantes evaluadas;
- consulta de un trabajo por identificador con polling que se detiene en estados terminales;
- historial de los documentos que ha procesado quien ha entrado, con estado, fecha y conteos ([`ADR-0009`](../decisiones/ADR-0009-cada-persona-ve-solo-sus-documentos.md));
- validación Zod de toda respuesta y mensajes accionables por código de error;
- descarga de los archivos publicados, acotada a los documentos de quien ha entrado;
- inicio de sesión con correo y contraseña, menú de cuenta con cambio de la propia contraseña, y gestión de usuarios para el administrador ([`ADR-0008`](../decisiones/ADR-0008-administrador-y-usuario.md));
- aviso del cupo de documentos antes de subir y en el historial, para que el borrado no sorprenda.
- *Mi saldo* muestra páginas disponibles, lotes vigentes, cotizaciones y los historiales paginados
  de compras y consumo. Está disponible para cualquier sesión con permiso de conversión.

## Estado implementado de la API pública

Existente hoy en `backend/api-backend`:

- `POST /v1/statements` autoriza por sesión o credencial de servicio, valida la carga, llama al worker y persiste trabajo, intento, advertencias, artefactos, auditoría y evento de outbox en una sola transacción.
- `GET /v1/jobs` lista los trabajos propios con paginación por cursor. Para una sesión exige
  `HISTORY` por defecto. `feature=FINANCIAL_CENTER` o `feature=FINANCIAL_CALENDAR` exige la
  función indicada para alimentar esa vista. Una función ausente devuelve `PLAN_FEATURE_REQUIRED`.
- `GET /v1/jobs/{jobId}` devuelve el estado del trabajo si pertenece a la organización y lo subió quien lo pide; si no, `404`.
- `GET /v1/jobs/{jobId}/artifacts/{artifactId}/content` entrega el archivo con la misma regla de dueño: el PDF de origen desde el almacenamiento propio y los resultados desde el worker, que solo sirve lo declarado en su manifiesto.
- La idempotencia usa `Idempotency-Key` o, en su ausencia, una huella HMAC del contenido con alcance por organización más la versión del perfil; en ambos casos repartida por dueño, para no reutilizar el trabajo de otra persona.
- Los errores públicos son códigos estables y llevan `x-request-id`; nunca trazas ni contenido del documento.
- `GET /v1/statements/usage/history/{purchases|consumption}` lista compras o consumos propios,
  con 20 entradas por página y cursor. Filtra por usuario y organización de la sesión. El consumo
  se lee del registro comercial y cada entrada devuelve fecha y cantidad de páginas. Las compras
  incluyen producto, precio y vencimiento comercial, sin notas internas ni referencias de pago.
- `GET /v1/personal` y `POST /v1/personal/cancel-renewal` consultan y cancelan la renovación
  propia. El administrador consulta y registra pagos ya confirmados en `/v1/personal/users/{id}`
  y `/v1/personal/users/{id}/payments`. Se verifica la organización, el rango del administrador
  y el importe del catálogo. El pago, la vigencia y la auditoría se escriben juntos.
- `GET /v1/commercial-report` agrega cuentas, pagos, créditos y operaciones para la organización
  activa de una sesión con `USERS_MANAGE`. Acepta `from`, `to`, `userId`, `product` y `status`.
  La UI descarga el mismo informe como CSV, con claves internas en lugar de nombres de cuentas.

La carga, el detalle y el historial incluyen `sourceFileName` cuando se conoce el
nombre del PDF. Es una etiqueta privada para su dueño, independiente de las
claves opacas. Persistencia y compatibilidad con documentos antiguos:
[ADR-0011](../decisiones/ADR-0011-nombre-privado-del-documento.md). La API sigue
sirviendo nombres derivados del trabajo; es el navegador el que guarda cada
descarga con el nombre del PDF, y el worker lo recibe solo para la columna
`Archivo` del `Resumen` ([ADR-0012](../decisiones/ADR-0012-excel-bbva-con-encabezado-y-nombre-del-archivo.md),
[ADR-0013](../decisiones/ADR-0013-formato-comun-del-excel.md)).

La carga y el detalle incluyen `createdAt`, la fecha de la subida y su conversión.
La carga acepta `replaceStatementId` con la función `HISTORY`. Identifica el documento propio
que se borra al superar el cupo. Un identificador ajeno se ignora. Las sesiones sin historial
reciben solo `replacedStatementCount` cuando el cupo sustituye documentos automáticamente.
Vaciar el historial exige `HISTORY`. El resultado propio conserva la opción de borrar ese
documento. [ADR-0014](../decisiones/ADR-0014-elegir-que-documento-reemplazar.md)
Desde el 2026-12-07 la interfaz no usa `replaceStatementId` ni el borrado: no los muestra
([ADR-0022](../decisiones/ADR-0022-el-historial-no-ofrece-borrar-ni-reemplazar.md)).

`GET /v1/auth/me` devuelve `plan.accessEndsAt` para Personal con fecha de vigencia. El servidor
evalúa la membresía en cada solicitud. El navegador usa ese instante para actualizar una sesión
abierta y consultar la vigencia actual cuando termina el periodo.
[ADR-0019](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md)

Diferencias intencionales con el objetivo, todavía pendientes:

- la carga llega al servidor y no por URL firmada, y el PDF se guarda en disco tras la interfaz de objetos;
- la descarga pasa por la API en vez de una URL firmada; los resultados se leen del worker;
- el procesamiento es síncrono, por lo que aún no hay `202`, cola pública ni callback firmado.

## Estado implementado del worker

Existente hoy en `backend/pdf-worker`:

- `POST /internal/statements` recibe el PDF por multipart, aplica el límite de tamaño mientras lo lee, ejecuta el pipeline completo y responde `200` con un resumen sin contenido financiero.
- `GET /health` y `GET /internal/extractors` describen el servicio y las estrategias registradas.
- `GET /internal/statements/{job_id}/artifacts/{name}` entrega un archivo publicado usando el manifiesto como lista blanca.
- La tarea Celery `statement_worker.process_statement` ejecuta el mismo trabajo desde la cola interna.
- La idempotencia se deriva del contenido del documento, la estrategia y las opciones; repetir la misma entrada devuelve el trabajo publicado.
- Los artefactos se publican en un directorio por trabajo del sistema de archivos configurado.

Diferencias intencionales con el objetivo, todavía pendientes:

- el endpoint interno procesa de forma síncrona y responde `200`; el `202` con encolado llegará cuando NestJS sea quien crea el trabajo;
- el worker aún no descarga ni sube a S3-compatible, por lo que no existe el callback firmado;
- no hay estado público persistido: `result.json` junto a los artefactos es la única constancia.

## Flujo de procesamiento

1. El frontend solicita una carga y la API valida extensión, tamaño, tipo MIME y permisos.
2. La API crea un registro `statement` y un `job` idempotente, y entrega una URL firmada o recibe la carga en streaming.
3. El archivo se almacena cifrado en un bucket privado.
4. NestJS solicita a FastAPI crear el trabajo interno; FastAPI lo encola en Celery y responde `202`.
5. Celery procesa desde almacenamiento temporal aislado, selecciona una estrategia y genera resultado, métricas y advertencias.
6. El worker sube el artefacto y notifica a NestJS mediante un callback autenticado e idempotente.
7. El frontend consulta el estado con TanStack Query. WebSockets quedan fuera del MVP hasta demostrar necesidad.
8. La descarga usa una URL firmada de corta duración y verifica pertenencia del recurso.

## Estados del trabajo

```text
PENDING → UPLOADED → QUEUED → PROCESSING → SUCCEEDED
                                      ├──→ NEEDS_REVIEW
                                      └──→ FAILED
```

`SUCCEEDED` significa que el pipeline terminó y pasó invariantes definidas. `NEEDS_REVIEW` significa que existe salida utilizable con advertencias. Los estados terminales no deben retroceder. Los reintentos crean intentos auditables y no duplican resultados.

## Contrato público mínimo

- `POST /v1/statements`: registra la carga y devuelve identificadores/URL firmada.
- `POST /v1/statements/{id}/process`: crea o reutiliza un trabajo idempotente; responde `202`.
- `GET /v1/jobs/{id}`: estado, progreso seguro, advertencias resumidas y error sanitizado.
- `GET /v1/statements/{id}/download`: autoriza y entrega una URL firmada del resultado.

El contrato exacto se definirá primero en OpenAPI. Los IDs serán opacos; ningún nombre de objeto deberá incluir cuentas, empresas o periodos sensibles.

El contrato interno del worker ya publica su propio OpenAPI en `/openapi.json` cuando la aplicación está levantada.

## Modelo de extracción

El registro de estrategias contiene únicamente extractores de estados de cuenta bancarios. Un fallback “genérico” puede cubrir layouts de estados de cuenta no especializados, pero nunca convierte PDFs arbitrarios ni omite el umbral de detección.

Cada estrategia implementará conceptualmente:

```text
can_handle(document) -> Detection(score, evidence)
extract(document, context) -> ExtractionResult
validate(result) -> ValidationReport
```

`ExtractionResult` contendrá metadata, movimientos, resumen, control por página, advertencias y versión del extractor. La detección por puntaje debe usar señales del documento, no solo el nombre del archivo.

## Requisitos transversales

- aislamiento por usuario/organización en cada consulta;
- cifrado en tránsito y almacenamiento;
- retención y borrado configurables;
- límites de tamaño, páginas, tiempo y reintentos;
- callbacks internos firmados e idempotentes;
- logs estructurados sin PII financiera;
- trazabilidad por `request_id`, `job_id` y versión del extractor;
- almacenamiento temporal eliminado incluso cuando el proceso falla.

## Evolución

Para el MVP se prioriza claridad operacional. Separar más servicios, añadir WebSockets o adoptar un broker distinto requiere evidencia de carga y un ADR.
