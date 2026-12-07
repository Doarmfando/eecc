# Matriz de pruebas del modelo comercial

Las 28 pruebas obligatorias del prompt maestro de la reestructuración comercial (§16), y qué prueba
automática cubre cada una. El modelo está en [`README.md`](README.md) y en
[ADR-0019](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md).

Cada fila nombra la prueba por su título (`it(...)`), que se busca tal cual en el archivo. Los
títulos de las pruebas añadidas para cerrar la matriz llevan el número de escenario.

## Cómo se corren

| Tipo | Archivos | Cuándo corre |
| --- | --- | --- |
| Unidad y e2e con dobles | `src/**/*.spec.ts`, `test/auth.e2e-spec.ts` | Siempre, con `npm run check` |
| Base real | `test/page-lots.e2e-spec.ts`, `test/tenant-isolation.e2e-spec.ts` | `RUN_DB_TESTS=1` |
| Base real | `test/personal-payments.e2e-spec.ts` | `RUN_PERSONAL_PAYMENT_TESTS=1`, esquema `test_personal_payments_*` |
| Base real | `test/personal-migration.e2e-spec.ts` | `RUN_PERSONAL_MIGRATION_TESTS=1`, esquema `test_personal_*` |
| Base real | `test/commercial-report.e2e-spec.ts` | `RUN_COMMERCIAL_REPORT_TESTS=1`, esquema `test_commercial_report_*` |

Las de base real necesitan PostgreSQL con las migraciones aplicadas (`npx prisma migrate deploy`)
y `DATABASE_URL` con `?schema=` propio para cada suite: comparten catálogo y se pisan si corren en
el mismo esquema. **`npm run check` no las ejecuta**: hay que correrlas a mano antes de tocar
lotes, reservas, consumo o cobros.

## Matriz

Abreviaturas de archivo: `usage.spec` = `src/modules/statements/statement-usage.service.spec.ts`,
`statements.spec` = `src/modules/statements/statements.service.spec.ts`, `lotes.spec` =
`src/modules/statements/page-lots.spec.ts`, `lotes.e2e` = `test/page-lots.e2e-spec.ts`.

| # | Escenario | Prueba | Tipo |
| --- | --- | --- | --- |
| 1 | Registro de usuario gratuito | `personal-migration.e2e`: *ensaya el corte…*: tras el corte, un alta sin plan indicado resuelve Gratuito. **Hasta el corte (etapa 6) el predeterminado sigue siendo Básica**, a propósito ([informe](../roadmap/migracion-a-personal.md)) | Base real |
| 2 | Tres páginas, una sola vez | `lotes.e2e`: *la prueba gratuita da 3 páginas en total, una sola vez; después, solo con marca (ADR-0023)*; `usage.spec`: *la prueba gratuita se entrega una vez…* y *con la prueba gastada no rechaza…*; `statements.spec`: *Gratuito con marca de agua (ADR-0023)* | Base real |
| 3 | Activación de Personal | `personal-payments.e2e`: *activa, reintenta el mismo pago, renueva sin duplicar cuota…*; `personal.service.spec`: *asienta el pago y mantiene el inicio del periodo pagado* | Base real |
| 4 | Cincuenta páginas mensuales | `lotes.e2e`: *gasta primero el periodo y después la compra…*; `usage.spec`: *crea el lote del periodo una sola vez…* | Base real |
| 5 | Compra de recargas | `usage.spec`: *registra la compra con el precio del catálogo y vence al terminar el día 90* | Unidad |
| 6 | Compra de paquetes Profesional | `lotes.e2e`: *Profesional se compra sin suscripción… (escenarios 6, 7, 20 y 25)* | Base real |
| 7 | Compra simultánea de productos distintos | La misma: registra Profesional 500 y una recarga a la vez | Base real |
| 8 | Consumo desde varios lotes | `lotes.e2e`: *gasta primero el periodo y después la compra…*; `lotes.spec`: *gasta primero el periodo y sigue con la compra que vence antes* | Base real |
| 9 | FEFO | `lotes.spec`: *primero el que vence antes…*, *a igual vencimiento, el más antiguo primero*; `lotes.e2e` del escenario 6 | Unidad y base real |
| 10 | Borrar documentos no devuelve saldo | `lotes.e2e`: *borrar, reemplazar o vaciar el historial nunca devuelve páginas (escenarios 10 a 13)* | Base real |
| 11 | Reemplazo manual | La misma, con la persona eligiendo cuál sale | Base real |
| 12 | Reemplazo automático | La misma, sin elección: sale el más antiguo | Base real |
| 13 | Vaciar el historial | La misma: vacía todo y comprueba que el consumo sigue, sin vínculo al documento | Base real |
| 14 | Procesamientos simultáneos | `lotes.e2e`: *subidas simultáneas nunca apartan más de lo disponible*; `usage.spec`: *lo apartado por otra subida en curso no se presta…* | Base real |
| 15 | Sin saldo negativo | `lotes.spec`: *lo disponible descuenta lo consumido y lo apartado, sin bajar de cero*; `lotes.e2e`: *la base rechaza un lote o una asignación que rompen las reglas*; `statements.spec`: *un PDF con más páginas que lo apartado se rechaza…* | Unidad y base real |
| 16 | Fallos liberan la reserva | `statements.spec`: *un intento fallido no consume…*, *si el worker falla, las páginas apartadas vuelven a estar libres*; `usage.spec`: *una reserva olvidada deja de apartar pasado el margen* | Unidad |
| 17 | Sin doble consumo | `lotes.e2e`: *la base no deja contar dos veces el mismo intento (escenario 17)*; `statements.spec`: *registra el consumo aparte del intento…* | Base real |
| 18 | Reutilizar un resultado | `statements.spec`: *reutilizar un resultado propio no aparta ni consume páginas (escenario 18)* | Unidad |
| 19 | Vencimiento de recargas | `usage.spec`: *suma las compras vigentes en orden FEFO y no cuenta las vencidas*; *registra la compra… vence al terminar el día 90* | Unidad |
| 20 | Vencimiento de paquetes Profesional | `lotes.e2e` del escenario 6: vencido el paquete, sus páginas dejan de contar | Base real |
| 21 | Renovación de Personal | `personal-payments.e2e`: *activa… renueva sin duplicar cuota…*, *conserva el día de renovación tras un febrero corto* | Base real |
| 22 | Cancelación de Personal | `personal-payments.e2e`: *…conserva la vigencia al cancelar*; `personal.service.spec`: *consulta el estado y cancela una sola vez…* | Base real |
| 23 | Saldo adicional al vencer Personal | `lotes.e2e`: *con la membresía vencida solo convierte con lo comprado*; `statements.spec`: *con páginas compradas vigentes convierte con ellas…* | Base real |
| 24 | Funciones según membresía | `auth.e2e`: *cierra las vistas de Personal al vencer la membresía…*, *Gratuito consulta su resultado…*, *permite ver el consumo propio sin acceso al historial documental* | E2e con dobles |
| 25 | Profesional sin suscripción | `lotes.e2e` del escenario 6: la membresía sigue en Gratuito | Base real |
| 26 | Datos de otros usuarios | `tenant-isolation.e2e`: *oculta el trabajo de otra organización*, *niega la descarga…*; `commercial-report.e2e`: *restringe organización…*; `lotes.e2e`: *pagina el historial comercial propio…*; `users.service.spec`: *no muestra el saldo de una cuenta de otra organización* | Base real y unidad |
| 27 | Migración de cuentas existentes | `personal-migration.e2e`: *ensaya el corte, conserva saldo contratado y consumo, y aplica una sola vez* | Base real |
| 28 | Auditoría comercial | `usage.spec`: *registra la compra con el precio del catálogo…* (comprueba el evento); `personal.service.spec`: *asienta el pago…*; `personal-payments.e2e` (cuenta los eventos) | Unidad y base real |

## Lo que la matriz no cubre

- **Pasarela de pagos.** No existe: todo cobro lo confirma una persona (ver
  [`../manuales/administracion.md`](../manuales/administracion.md)). Cuando se integre, sus pruebas
  van aparte.
- **El corte real a Personal** (etapa 6). La prueba 27 ensaya la migración en un esquema de prueba;
  aplicarla en producción requiere autorización aparte
  ([informe](../roadmap/migracion-a-personal.md)).
