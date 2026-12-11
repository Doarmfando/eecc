# Base de datos

## Decisión

El sistema usará una base de datos **relacional OLTP PostgreSQL**, administrada exclusivamente por `backend/api-backend` mediante **Prisma ORM**. PostgreSQL será la fuente de verdad para identidad, pertenencia a organizaciones, estados de documentos y trabajos, auditoría, idempotencia y referencias a artefactos.

La versión mayor de PostgreSQL se fijará al inicializar la infraestructura y será la misma en desarrollo, pruebas y producción. Se elegirá una versión con soporte activo; no se usará la etiqueta de contenedor `latest`.

## Qué tecnología guarda cada cosa

| Tecnología | Responsabilidad | No debe guardar |
| --- | --- | --- |
| PostgreSQL | Usuarios, organizaciones, permisos, documentos, trabajos, intentos, advertencias tipadas, auditoría y claves opacas de objetos | Bytes de PDF/XLSX, payloads de Celery, texto completo extraído |
| S3-compatible | PDF original, XLSX/CSV resultante y manifiesto técnico cifrado | Usuarios, permisos o estado autoritativo del trabajo |
| Redis | Broker/backend temporal de Celery, locks con caducidad y datos efímeros | Estado público permanente, auditoría o sesiones sin TTL |

`pdf-worker` no tendrá credenciales ni conexión directa a PostgreSQL. Recibirá identificadores y claves opacas mediante la API interna y reportará resultados usando un callback autenticado e idempotente. Solo NestJS aplicará cambios a la base de datos.

## Criterio de almacenamiento de datos financieros

El MVP aplica minimización de datos:

- no persiste cada movimiento bancario en PostgreSQL;
- conserva en S3 el resultado estructurado cifrado durante el periodo de retención;
- guarda en PostgreSQL únicamente metadata necesaria: banco detectado, moneda, periodo, conteos, estado de reconciliación, versión del extractor y códigos de advertencia;
- no guarda números de cuenta completos; como máximo, un alias enmascarado y un fingerprint no reversible con alcance por organización;
- no guarda texto crudo del PDF en campos `text` o `jsonb`.

El nombre del archivo elegido por la persona se conserva como etiqueta privada
en `statements.source_file_name` (nullable, `varchar(255)`), exclusivamente para
reconocerlo en su resultado e historial. Se valida y separa de rutas, claves,
logs, auditoría y outbox. No procede de la extracción del PDF y se borra con el
documento. Ver [ADR-0011](decisiones/ADR-0011-nombre-privado-del-documento.md).

Si el producto necesita búsqueda o edición de movimientos dentro del dashboard, se diseñará un modelo separado, cifrado y con una nueva evaluación de privacidad mediante ADR. No se añadirá una tabla de movimientos “por si acaso”.

## Modelo lógico inicial

El esquema vive en [`../backend/api-backend/prisma/schema.prisma`](../backend/api-backend/prisma/schema.prisma) e implementa este modelo.

Dos adiciones respecto al diseño conceptual, decididas al escribirlo:

- `api_keys` permite autorizar servicios por organización sin inventar un token estático en configuración. Solo se guarda el hash SHA-256; el valor en claro nunca se persiste ni se registra.
- `job_attempts.checks` guarda las invariantes evaluadas por el worker como `jsonb` con `checks_version`. Son códigos y estados, nunca importes ni descripciones, y se validan al leerlos.

### Identidad y multiempresa

| Tabla | Propósito | Campos principales |
| --- | --- | --- |
| `users` | Identidad del usuario | `id`, `email_normalized`, `status`, timestamps |
| `organizations` | Tenant/empresa | `id`, `display_name`, `status`, política de retención, timestamps |
| `organization_memberships` | Relación usuario-organización: rol y membresía de cada persona | `organization_id`, `user_id`, `role_code`, `plan_code`, `plan_changed_at`, `plan_expires_on` (último día de vigencia, nulo si no vence; ADR-0017), `trial_used_at` (cuándo gastó la prueba única de un plan `trial_one_time`, nulo si no la ha usado; ADR-0018), `monthly_page_quota_override` (recarga manual heredada: reemplaza las páginas del periodo hasta el corte a Personal; ADR-0018), `period_anchor_at` (desde cuándo corren los periodos de la membresía; ADR-0019), `personal_renewal_cancelled_at` (cuándo se canceló la renovación de Personal), `status`, timestamps |
| `api_keys` | Credencial de servicio con alcance de organización | `organization_id`, `label`, `token_hash`, `status`, `last_used_at` |
| `signup_requests` | Registro abierto (ADR-0024): una solicitud por correo hasta verificar el código; la cuenta nace al verificarlo | `email_normalized` (único), `email_canonical` (sin alias), `display_name`, `password_hash` (scrypt), `code_hash` (SHA-256 con el id, nunca el código), `code_expires_at`, `failed_attempts`, `send_count`, `window_started_at`, `last_sent_at`, `client_key` (HMAC de la IP, nunca la IP), `verified_at`, timestamps |

### Roles y membresías (catálogos, ADR-0016)

| Tabla | Propósito | Campos principales |
| --- | --- | --- |
| `roles` | Rol dentro de una organización | `code`, `name`, `description`, `rank` (jerarquía), `default_plan_code`, `plan_expiry_required` (si su membresía vence), `is_system` |
| `permissions` | Acción administrable que un rol concede | `code`, `description` |
| `role_permissions` | Qué permisos tiene cada rol | `role_code`, `permission_code` |
| `membership_plans` | Tipo de membresía y sus límites | `code`, `name`, `max_retained_statements`, `max_pages_per_document` (tope técnico de seguridad por PDF, nulo: sin tope), `monthly_page_quota` (páginas acumuladas al mes que decide el cobro, nulo: sin tope fijo, se cotiza; ADR-0018), `trial_one_time` (la prueba no se renueva cada mes), `price_amount` (precio publicado en `DECIMAL(10,2)`, nulo si no se vende por catálogo) y `currency` (ADR-0019), `is_default`, `is_active`, `sort_order` |
| `features` | Vista que un plan habilita además de convertir | `code`, `description` |
| `plan_features` | Qué vistas incluye cada plan | `plan_code`, `feature_code` |

Son catálogos y no enums: crear o mejorar un plan o un rol es insertar o actualizar filas
con una migración `ON CONFLICT … DO UPDATE`, sin desplegar código. Los códigos son el
contrato con la API y la interfaz; el código pregunta por permisos, funciones y rango,
nunca por el nombre de un plan. Un plan o rol en uso no se borra (`ON DELETE RESTRICT`):
un plan se retira con `is_active = false` y quien lo tiene lo conserva.

### Procesamiento

| Tabla | Propósito | Campos principales |
| --- | --- | --- |
| `statements` | Documento lógico cargado | `id`, `organization_id`, `uploaded_by`, fingerprint, metadata segura, estado de retención, timestamps |
| `jobs` | Solicitud idempotente de procesamiento | `id`, `organization_id`, `statement_id`, `status`, `idempotency_key`, versión del perfil, timestamps |
| `job_attempts` | Cada ejecución/reintento | `id`, `job_id`, número de intento, estado, extractor/versión, error sanitizado, métricas seguras, invariantes en `jsonb` versionado, tiempos |
| `job_warnings` | Advertencias tipadas | `id`, `job_attempt_id`, código, severidad, página opcional, cantidad |
| `artifacts` | Referencias a objetos | `id`, `organization_id`, `statement_id`, `job_attempt_id`, tipo, `object_key`, tamaño, checksum, retención |

### Operación

| Tabla | Propósito | Campos principales |
| --- | --- | --- |
| `audit_events` | Registro append-only de acciones relevantes | organización, actor, acción, entidad, `request_id`, metadata permitida, fecha |
| `outbox_events` | Publicación fiable de eventos posteriores a una transacción | agregado, tipo, payload versionado, fecha/publicación |

### Comercial: saldo, consumo y ventas (ADR-0019)

Reglas de negocio en [`comercial/README.md`](comercial/README.md); decisiones en
[ADR-0019](decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md) y en los anexos del
2026-11-26 de [ADR-0018](decisiones/ADR-0018-cobro-por-paginas-acumuladas-y-tope-tecnico.md).
Todas pertenecen a una organización y se borran con ella (`ON DELETE CASCADE`). Al borrar una
persona, sus filas se conservan con `user_id` en nulo: son evidencia comercial.

| Tabla | Propósito | Campos principales |
| --- | --- | --- |
| `commercial_products` | Catálogo de productos de saldo (Recargas y Profesional). No son membresías: se apilan y no habilitan vistas | `code` (PK), `name`, `description`, `pricing` (`PER_PAGE` o `PACKAGE`), `page_quantity` (solo `PACKAGE`), `minimum_pages` (solo `PER_PAGE`), `price` `DECIMAL(10,2)` (del paquete o de una página), `currency`, `validity_days`, `is_active`, `sort_order`, timestamps. La restricción `commercial_products_pricing_shape` exige el dato de su forma de precio y no el de la otra |
| `page_lots` | Un lote de páginas con vigencia propia: la prueba, el periodo de una membresía, una compra o un ajuste | `id`, `organization_id`, `user_id`, `source` (`TRIAL`, `MEMBERSHIP_PERIOD`, `PURCHASE`, `ADJUSTMENT`), `plan_code` (prueba y periodo), `product_code` (compra), `period_key` (`TRIAL` o `PERIOD:<día>`, impide duplicar; nulo en compras), `quantity`, `carried_over_pages` (consumo previo a los lotes, solo en el primer periodo tras la migración), `starts_at`, `expires_at` (nulo: no vence), `price_paid` y `currency` (copiados del catálogo al comprar), `payment_reference` (p. ej. operación de Yape), `note`, `registered_by_id`, `created_at`. Único: (`organization_id`, `user_id`, `period_key`) |
| `page_reservations` | Techo de páginas apartado por una subida antes de llamar al worker | `id`, `organization_id`, `user_id`, `pages` (el techo enviado como `max_pages`, no las páginas reales), `status` (`PENDING`, `COMMITTED`, `RELEASED`), `created_at`, `settled_at` |
| `page_lot_allocations` | Cuánto aparta y consume cada reserva de cada lote (reparto FEFO) | `id`, `reservation_id`, `lot_id`, `reserved_pages`, `consumed_pages` (nulo hasta confirmar). Único: (`reservation_id`, `lot_id`) |
| `page_consumption_entries` | Registro inmutable de páginas consumidas, independiente del historial documental: borrar un documento no lo toca | `id`, `organization_id`, `user_id`, `job_attempt_id`, `statement_id` (ambos en nulo si se borran), `page_count` (copia inmutable), `occurred_at`, `counted_status` (`SUCCEEDED` o `NEEDS_REVIEW`), `reservation_id`, `created_at`. Único: (`organization_id`, `job_attempt_id`): un intento no se cuenta dos veces |
| `personal_payments` | Un periodo pagado de ATLAS Personal, confirmado a mano | Ver [Pagos de ATLAS Personal](#pagos-de-atlas-personal) |

```mermaid
erDiagram
  organizations ||--o{ page_lots : tiene
  organizations ||--o{ page_reservations : tiene
  organizations ||--o{ page_consumption_entries : tiene
  organizations ||--o{ personal_payments : tiene
  users |o--o{ page_lots : "dueño (SET NULL)"
  users |o--o{ page_reservations : "SET NULL"
  users |o--o{ page_consumption_entries : "SET NULL"
  membership_plans |o--o{ page_lots : "prueba y periodo (RESTRICT)"
  commercial_products |o--o{ page_lots : "compra (RESTRICT)"
  page_reservations ||--o{ page_lot_allocations : reparte
  page_lots ||--o{ page_lot_allocations : "aporta (NO ACTION)"
  page_reservations |o--o{ page_consumption_entries : "confirma (SET NULL)"
  job_attempts |o--o{ page_consumption_entries : "SET NULL"
  statements |o--o{ page_consumption_entries : "SET NULL"
  organization_memberships |o--o{ personal_payments : "SET NULL"
```

Un plan o un producto con lotes no se borra (`RESTRICT`): se retira con `is_active = false`.
`page_lot_allocations → page_lots` es `NO ACTION` y no `RESTRICT` para que, al borrar una
organización, lotes y reservas caigan en la misma sentencia y la comprobación espere al final.

## Relaciones y aislamiento

```text
organizations 1 ── N organization_memberships N ── 1 users
organizations 1 ── N statements 1 ── N jobs 1 ── N job_attempts
job_attempts  1 ── N job_warnings
statements/jobs/attempts 1 ── N artifacts
organizations 1 ── N audit_events
```

- Las tablas pertenecientes a un tenant llevan `organization_id`, incluso cuando pueda derivarse por otra relación. Esto facilita filtros, índices y validación contra cruces de tenant.
- Todo repositorio recibe un contexto de organización obligatorio. No se permite un método genérico `findById(id)` para entidades tenant; debe ser equivalente a `findById(organizationId, id)`.
- Las claves foráneas y restricciones compuestas deben impedir asociar un trabajo o artefacto con una organización distinta.
- Antes de producción multi-tenant se evaluará Row-Level Security como defensa adicional. No se declarará aislamiento RLS hasta tener pruebas con el pool de conexiones de Prisma y contexto transaccional seguro.

## Tipos de datos

- Identificadores: `uuid`, generados en la aplicación con un generador criptográficamente seguro.
- Fechas de negocio: `date`.
- Instantes: `timestamptz`, siempre en UTC.
- Moneda: código ISO 4217 de tres caracteres, nunca símbolo visual.
- Importes que deban persistirse: `numeric(20, 2)` o escala definida por moneda; nunca `float`, `double precision` ni el tipo PostgreSQL `money`.
- Contadores: `integer` o `bigint` según límite documentado.
- Estados y tipos estables: enums controlados por migraciones. Roles y membresías, que
  crecen con el producto, son catálogos (ADR-0016).
- Metadata flexible: `jsonb` solo con esquema versionado y validación previa; no funciona como cajón de sastre.
- Correos y búsquedas normalizadas: almacenar versión normalizada y aplicar unicidad según la política de identidad.

## Estados e invariantes

- `jobs.status` seguirá la máquina definida en `docs/arquitectura/README.md`.
- Los estados terminales no retroceden.
- Un trabajo posee al menos un intento cuando llega a `PROCESSING`.
- `job_attempts` tiene unicidad por `(job_id, attempt_number)`.
- La idempotencia tiene unicidad por `(organization_id, idempotency_key)`.
- `artifacts.object_key` es opaco y único; nunca incorpora nombre de empresa, cuenta o archivo original. Para los resultados del worker la clave incluye la organización, porque el identificador del worker se deriva del contenido y dos tenants con el mismo documento chocarían en la unicidad global.
- Un callback repetido con el mismo identificador de intento no duplica advertencias ni artefactos.
- Las transiciones de estado, artefactos y evento outbox se escriben en una sola transacción cuando formen una unidad lógica.

## Índices iniciales

- `organization_memberships (organization_id, user_id)` único.
- `organization_memberships (user_id, status)` para resolver sesiones.
- `statements (organization_id, created_at desc)`.
- `statements (organization_id, content_fingerprint)`.
- `jobs (organization_id, idempotency_key)` único.
- `jobs (organization_id, status, created_at)` para dashboard y operación.
- `job_attempts (job_id, attempt_number)` único.
- `artifacts (organization_id, statement_id, kind)`.
- `audit_events (organization_id, occurred_at desc)`.
- `outbox_events (published_at, created_at)` con índice parcial para pendientes.

No crear índices sin una consulta conocida. Revisar planes con `EXPLAIN (ANALYZE, BUFFERS)` usando datos sintéticos representativos.

## Fingerprints e idempotencia

El hash directo de un archivo permite correlacionar el mismo documento entre clientes. Para reducir ese riesgo se usará un fingerprint con alcance por tenant, por ejemplo HMAC-SHA-256 sobre `organization_id`, bytes del objeto y versión de perfil. La clave HMAC vive en el gestor de secretos, no en PostgreSQL ni en el repositorio.

El `idempotency_key` externo se valida por longitud/formato y se almacena con organización. No se reutiliza globalmente.

## Migraciones y despliegue

- Prisma Migrate será la única vía normal de cambios de esquema.
- Cada migración se revisa como código y se prueba en una base vacía y en una copia sintética del esquema anterior.
- Producción usa `prisma migrate deploy`; no usa `db push`.
- Cambios destructivos siguen expandir/migrar/contraer: añadir estructura compatible, migrar en segundo plano y retirar después.
- La aplicación y el worker deben tolerar temporalmente la versión anterior/siguiente del contrato durante despliegues.
- Nunca editar una migración ya aplicada; crear una migración correctiva.

### Pagos de ATLAS Personal

`personal_payments` pertenece a una organización y conserva la relación con su membresía mientras
exista. Guarda la referencia normalizada, el importe en `DECIMAL(10,2)`, moneda, páginas pagadas,
fecha de registro, inicio inclusivo, fin exclusivo y día de anclaje de la cadena de periodos. La
referencia es única por organización y el inicio es único por membresía. Al borrar la membresía,
el vínculo se pone en nulo para conservar la evidencia comercial. La cancelación de renovación
queda en `organization_memberships.personal_renewal_cancelled_at` y se audita al registrarla.

## Seguridad, respaldo y retención

- TLS en conexiones y cifrado administrado en disco/backups.
- Credencial exclusiva de la API con mínimo privilegio; migraciones usan una credencial separada.
- Backups automáticos y recuperación point-in-time en producción.
- Restauraciones probadas periódicamente; un backup no probado no cuenta como recuperación.
- Campos sensibles no aparecen en logs de consultas, trazas ni herramientas de observabilidad.
- La eliminación usa un flujo auditable: solicitud, bloqueo, purga de objetos/filas sensibles y evento final sin PII.
- No conservar soft-deletes indefinidos de datos financieros.

## Desarrollo local y pruebas

- PostgreSQL en Docker Compose, con la misma versión mayor que producción.
- Una base separada para pruebas; cada suite limpia solo su esquema asignado.
- Seeds exclusivamente sintéticos.
- Pruebas obligatorias para aislamiento entre organizaciones, restricciones, idempotencia, transición de estados, migraciones y borrado.
- MinIO y Redis se prueban como servicios distintos; no sustituyen garantías de PostgreSQL.

## Decisiones que quedan abiertas

- proveedor administrado de PostgreSQL;
- versión mayor exacta al crear Docker Compose;
- proveedor de autenticación y política de emails;
- adopción de RLS antes de producción;
- periodo comercial de retención por plan;
- persistencia de movimientos si aparece una necesidad validada de búsqueda/edición.

La decisión arquitectónica asociada está registrada en `docs/decisiones/ADR-0002-postgresql-prisma-y-minimizacion-financiera.md`.

