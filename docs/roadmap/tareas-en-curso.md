# Tareas en curso: roles, membresías y avisos

Lista viva del trabajo pedido por el responsable del producto el 2026-10-20. **Léela
al empezar cualquier sesión y marca lo que se termine** (`[x]`), con una línea de
evidencia si hace falta. Lo que se descarte se tacha y se explica; no se borra.
Cada pedido nuevo se anota primero en «Pedidos, tal como llegaron» y después se
convierte en tarea: así se puede comprobar que no se perdió ninguno.

Leyenda: `[ ]` pendiente · `[~]` en curso · `[x]` hecho y verificado · `[?]` duda abierta.

## Pedidos, tal como llegaron

Cada línea es una frase del pedido y la tarea que la cubre (§ = sección de abajo).

**Mensaje 1**

- «Diseña y prepara la BD para tipos de usuarios, roles y tipos de membresías» → §1.
- «El único admin seré yo y un par de amigos» → §1 roles, §2 CLI de superadmins.
- «Los roles serán para usuario; tipo de membresía para saber qué usuario tiene tal
  membresía; de momento 2: Básica y Atlas» → §1.
- «La Básica: límite de 3 cargas, solo hace las conversiones, no tiene las demás
  vistas y funciones; la Atlas sí tiene todo» → §1 planes, §4 vistas por plan.
- «Usa los roles porque en el futuro capaz crece» → reglas generales «Escalable».
- «En la pantalla agrega un alert cuando pasa algo y notifica el porqué, además del
  tipo de error, para mantenimiento y que nos puedan llamar por teléfono» → §2
  `SUPPORT_PHONE`, §4 avisos.
- «Al terminar realiza pruebas con las carpetas que tenemos» → §5.
- «El límite es de 3 conversiones, pero se pueden más: la 4.ª (Básica) reemplaza» → §2
  cupo, §4 diálogo.
- «Plan Atlas: lista premium de 20 conversiones totales» → §1, §2.
- «En la 4.ª o la última de Atlas siempre reemplaza la más antigua, pero siempre
  dando alerta, comunicando y dando opción a reemplazar la que guste; predeterminado
  para que baste un Enter y sea rápido» → §4 diálogo.
- «Pruebas con la carpeta C:\Users\brand\Downloads\prototipo testeo» → §5.
- «Límite de hojas: Básica 15 páginas por archivo, Atlas ilimitado; todo puede
  escalar rápido» → §1, §2, §3.
- «Arma un plan de trabajo y empieza cada uno sin detenerte hasta acabar» → forma de
  trabajo (abajo).

**Mensaje 2**

- «No olvides la regla de idempotencia y patrones de mejora donde sea necesario» →
  reglas generales «Idempotencia» y «Patrones de solución».

**Mensaje 3**

- «Hazlo escalable: los planes posiblemente se mejoren o se creen en el futuro» →
  reglas generales «Escalable», §6 guía para crear o cambiar un plan.
- «Pon tiempo al momento de crear un usuario» → `[?]` leído como «pon **tipo**» (rol y
  plan obligatorios en el alta). Si era **vigencia** del plan (fecha de vencimiento),
  falta: ver «Dudas abiertas».
- «Que siempre me pida asignarle un plan o rol: si quiero otro admin para mi empresa,
  Atlas; si es usuario, plan Básica, Atlas o los que existan» → §2 alta, §4 Usuarios.
- «Además de que se pueda…» (frase cortada) → `[?]` interpretado como «que se pueda
  cambiar después»: §2 y §4 edición de rol y plan.
- «De momento no hagas que se administren los permisos desde el panel de admin; solo
  haz bien el back escalable» → §2 permisos solo en backend.
- «El administrador puede hacerlo todo» → §1 permisos del ADMIN, plan Atlas sugerido.
- «Crea otro rol que sea Super Admin y 2 usuarios brando@hotmail.com y
  fabio@hotmail.com; ahí administraremos incluso a los admins» → §1 rol, §2 rangos y CLI.

**Mensaje 4**

- «Organízalo en una lista de tareas o agente y MD fijo para que siempre tengas
  lectura y check de tareas» → este archivo, enlazado desde `CLAUDE.md`.

**Mensaje 5**

- «¿Pusiste o anotaste todo lo que te dije? Dale prioridad para no perder el hilo» →
  sección «Pedidos, tal como llegaron» (esta).

**Mensaje 6** (respuesta a las dudas)

- «El 1 sí: pon fecha de vencimiento para que los admins vean eso en cada uno de los
  usuarios nuevos normales que no sean admins» → §8 vigencia de la membresía.
- «Lo 2.º ya está así, normal» → duda cerrada.
- «Además quería que agregues para borrar la lista del historial de archivos cuando
  alguien carga algo» → §9 borrar documentos del historial.

**Mensaje 7**

- «Lo demás te dejo a tu criterio» → decisiones de §8 y §9 tomadas aquí y en ADR-0017.

**Mensaje 8**

- «Puedes comitear y pushear» → §7: commit y push del trabajo verificado (fetch y rebase
  antes, porque otra persona sube a `main` en paralelo).

**Mensaje 11**

- «¿Qué pasó con la cuenta de Ronald?» / «¿No le quitamos ningún archivo?» → respondido:
  pasó a Básica con vigencia ficticia; ningún archivo tocado.

**Mensaje 12**

- «¿Qué pasó aquí en Juanito Alimaña? Compara, revisa y analiza la carpeta de muestras:
  qué tiene de malo ese archivo (BCP mayo, «Requiere revisión»)» → §13.

**Mensaje 13**

- «El sistema debería poder interpretar correctamente eso, pero dar un aviso para que el
  usuario pueda continuar rápidamente con un Enter, o cancelar, o volver a intentar, o
  proceder con la alerta» → §14.

**Mensaje 14** (2026-10-26, conversación con quien hizo el calendario, con captura del
calendario en diciembre de 2026)

- «Supongamos que es enero: en el estado de cuenta de enero 2026 vino un movimiento que
  recién procesa del 31 de diciembre de 2025, y lo marca como si fuese del 31 de
  diciembre de 2026» → §15.
- «Pendiente», «acumulado» «y una vista en tabla»: «eso es front, lo armo y lo arreglas,
  así como cuando hice el calendario» → §16. Lo arma la otra persona; aquí se revisa y se
  corrige después.
- «Y también útil a dos más de contabilidad» → contexto: lo usarán dos personas más de
  contabilidad (§16).

**Mensaje 15**

- «Dale, pushea y el Railway también» → §15: commit, push y despliegue.

**Mensaje 10**

- «Esta raya del sidebar que está encima de la animación, quítala» → §12.

**Mensaje 9**

- «Hazlo todo tú, pon números ficticios» → §11: desplegar en Railway, crear los
  superadmins en producción, `SUPPORT_PHONE` ficticio y fechas de vencimiento en las
  cuentas existentes.

**2026-12-04** (revisión de despliegues: el push de un compañero «no funcionaba»)

- «Revisa si hubo pusheos nuevos para hacer pull y si se desplegaron correctamente» → §24.
- «Sí, despliega lo que falta» → §24.
- «Es confuso, ¿no? Documéntalo y que el agente lo sepa y lo tenga bien claro, para en el
  futuro quitar uno solo» → §24 (mapa de producción y quitar una de las dos copias del frontend).

**2026-12-07** (llegó en la sesión de la landing, con una imagen de los planes nuevos: Gratuito S/ 0.00 con 3
páginas una sola vez; Personal S/ 19.90 al mes con 50 páginas, «Más completo»; Profesional 500/2,000/6,000
páginas por S/ 29.90/59.90/89.90, 90 días, pago único)

- «Ya estos son los planes nuevos» → §25 (textos de *Planes y precios*; precios y visibilidad en el catálogo).
- «Quita lo de Reemplazar y eliminar documentos del historial» → §25.
- «Un gran detalle en el formato del gratuito, que permita cargar un archivo pasando el límite de hojas sin
  problemas, te pasaré una marca de agua, para que siempre aparezca» → §25.
- «(Actualizar panel administrativo para marcas de agua cuando y donde agregar, obviamente modificar la bd
  para agregar y registrarlo todo, eso del paréntesis será futuro)» → §25, futuro.
- «Si puedes hazlo» → §25: hacerlo desde la sesión de la landing.
- «Comitea y pushea lo que se pueda de eecc» → §25: commit y push a `main`. El despliegue en Railway no se pidió.
- «Haz el despliegue, ok si simplemente ya no se ven está bien, la marca de agua te la pasaré, despliegue lo
  puedes hacer tú, el landing todavía no» → §25: desplegar `eecc-api`; ocultar del Historial lo de reemplazar y
  borrar. Al preguntarle qué ocultar, eligió «Ocultar todo, también reemplazar».
- «Acá está la marca de agua en landing, mándala a eecc, comitéalo, pushéalo y mándalo a Railway» → §25:
  guardar el archivo en el worker, commit, push y despliegue del worker.

**2026-12-10** (registro abierto)

- «Que el proyecto presente el inicio sin herramientas como un uso gratuito y que obligue a crear usuario antes
  de usarse, ya sea el gratuito o de pago, porque lo vamos a vender por usuarios» → §26.
- Respuestas a las preguntas: verificación con **código por correo**; sin sesión «va a ver la vista inicial para
  cargar un estado de cuenta, pero cuando lo intente le pedirá registrarse o iniciar sesión» → §26.
- «Crea un login; creo que para este caso deberías rediseñarlo y analizar si será modal, porque será encima de
  una acción que lo interrumpe» → §26, modal de acceso.
- «`/registro` ya no existiría: me mandaría de frente a `app.atlasgo.pro/`; al darle «Iniciar sesión» en el inicio
  [de la landing] te manda al inicio de la app con el modal levantado para iniciar o registrarse» → §26.
- «Haz que se cree [la cuenta], por algo usamos Resend» → §26: clave nueva puesta en `eecc-api`, registro abierto.
- «Te dije que borres esta vista y ruta, que ya no se usarán» (captura de `/entrar`); «que me mande de frente a la
  app, con el modal de iniciar sesión abierto» → §26.

**2026-12-11** (con la imagen de los planes: Gratuito S/ 0.00 con 3 páginas una vez; Personal S/ 19.90 al mes
con 50 páginas; Profesional 500/2,000/6,000 páginas por S/ 29.90/59.90/89.90, 90 días, pago único)

- «En eso [Planes y precios], quita el Mi saldo: eso no se verá ni se tiene que calcular aparte» → §27.
- «Los planes son esos, ¿por qué dice Próximamente? Si ya te pasé esa imagen antes» → §27.
- «Agrega ese número de contacto 944 532 822 para que coordinen precios de recargas y suscripciones» → §27.

## Forma de trabajo

- [x] Plan de trabajo armado y ejecutado de corrido, sin pausas para preguntar.
- [x] Antes de cada bloque, releer esta lista; al recibir un pedido nuevo, anotarlo aquí
  primero. (Regla permanente: sigue valiendo para los próximos pedidos.)

## Dudas abiertas

- [x] «Pon tiempo»: era **vigencia** del plan (mensaje 6) → §8. Además del tipo, que ya
  se pide.
- [x] «Además de que se pueda…»: confirmado que era cambiar rol y plan después; ya está.

## Reglas que aplican a todas las tareas

- [x] **Idempotencia** (`docs/calidad/fallos-y-trampas.md`): un reintento no crea filas,
  trabajos, borrados ni avisos duplicados. Migración atómica con semillas
  `ON CONFLICT`; subida reintentada reutiliza el trabajo; descartes y `PATCH` sin efecto
  si nada cambia; CLI re-ejecutable; avisos sin duplicar. Probado (unitarias y real).
- [x] **Patrones de solución**: `patrones-de-solucion.md` (idempotencia ampliada, catálogo
  en vez de enum, límite en dos capas, jerarquía por rango, avisos para soporte) y
  `fallos-y-trampas.md` (deriva de `@updatedAt`, `pg_restore --clean`, PowerShell y
  stderr, consola cp1252, proxy de Vite, prefijo `sr-only`).
- [x] **Escalable**: roles, permisos, planes y funciones son filas de catálogo. Crear o
  mejorar un plan o un rol es una migración con `INSERT … ON CONFLICT DO UPDATE`, sin
  tocar código. La interfaz lee nombres, límites y funciones de la API.
- [x] Sin datos bancarios en registros, pruebas ni documentación (AGENTS.md): las pruebas
  reales solo imprimen códigos, estados, conteos y tiempos; los usuarios de prueba se
  borraron con sus documentos.

## 1. Base de datos

- [x] Catálogos `roles`, `permissions`, `role_permissions`, `membership_plans`,
  `features`, `plan_features`; la membresía de organización apunta a rol y plan.
- [x] Migración de datos: ADMIN → Atlas, MEMBER → Básica. Sin deriva frente a Prisma.
- [x] Jerarquía de roles (`roles.rank`) y plan sugerido por rol (`roles.default_plan_code`).
- [x] Rol `SUPER_ADMIN` (rango 100, Atlas): administra incluso a los administradores.
  ADMIN (50, Atlas) y MEMBER (10, plan a elegir).
- [x] El administrador puede hacerlo todo: convertir y gestionar cuentas
  (`STATEMENTS_CONVERT`, `USERS_MANAGE`), con Atlas sugerido.
- [x] Planes iniciales: **Básica** (solo conversión, 3 documentos, 15 páginas por PDF) y
  **Atlas** (todo, 20 documentos, sin límite de páginas).

## 2. API (NestJS)

- [x] Sesión con rol, rango, permisos y plan; guard por permisos en vez de por rol.
- [x] Cupo por plan (3 / 20). Al superarlo se reemplaza: por defecto el más antiguo o el
  que elija la persona; la respuesta dice qué se reemplazó.
- [x] Límite de páginas del plan enviado al worker + verificación de respaldo en la API.
- [x] Errores con código, referencia y `meta` numérica (páginas, límite).
- [x] `GET /v1/plans`, `GET /v1/roles` (solo los asignables), `GET /v1/support`
  (teléfono `SUPPORT_PHONE`).
- [x] Alta de usuario: rol y plan; sin plan indicado se usa el sugerido por el rol. (La
  interfaz los pide siempre: §4.)
- [x] Reglas por rango (`member-rules.ts`): solo se gestionan cuentas de rango inferior;
  con el mismo rango, solo lo reversible (nombre, plan, activar/desactivar, contraseña).
  Nadie asigna un rol por encima del suyo. Acciones permitidas por cuenta en la lista.
- [x] CLI idempotente `super-admins` (`npm run access:super-admins -- <correos>`): crea o
  promueve `brando@hotmail.com` y `fabio@hotmail.com` como `SUPER_ADMIN` con Atlas
  (contraseña generada, se muestra una vez). Probado y ejecutado en local dos veces: la
  segunda no cambia nada. En producción falta ejecutarlo (`node dist/cli/super-admins.js`).
- [x] Permisos administrables **solo en backend** (sin panel).

## 3. Worker (Python)

- [x] `max_pages` → `PDF_PAGE_LIMIT_EXCEEDED` (422) antes de extraer, con páginas y límite;
  el límite no entra en la identidad del trabajo (idempotente).
- [x] Pruebas con PDF sintéticos; `scripts\check.ps1` en verde (369 pruebas, 93,6 %).

## 4. Frontend

- [x] Avisos (alertas) en pantalla cuando pasa algo: qué pasó, por qué, qué hacer, tipo de
  error, código, referencia, hora y teléfono de soporte, con botón para copiar. Los errores
  no se cierran solos; el mismo fallo no se apila dos veces.
- [x] Vistas según el plan: Básica solo conversión; Atlas Historial, Centro Financiero y
  Calendario. Ruta bloqueada explica qué plan la incluye (según el catálogo).
- [x] Plan visible para la persona: barra lateral, menú de cuenta y junto al formulario.
- [x] Al llegar al cupo (4.ª en Básica, 21.ª en Atlas): diálogo con el más antiguo elegido
  y Enter para confirmar; lista con scroll; aviso de lo reemplazado y de lo convertido.
- [x] Usuarios: alta con rol y plan **obligatorios** (plan sugerido por rol: Admin →
  Atlas; Usuario → elegir entre los que existan), columnas de rol y membresía, edición de
  rol y plan, botones según las acciones que permite la API. Sin gestión de permisos.
- [x] Frontend `npm run check` en verde (272 pruebas, cobertura 96 %).

## 5. Verificación

- [x] API `npm run check` (240 pruebas, 95,9 %) + 9 de aislamiento contra PostgreSQL local,
  worker `scripts\check.ps1` (369, 93,6 %), frontend `npm run check` (272, 96 %).
- [x] Prueba real con `C:\Users\brand\Downloads\prototipo testeo` (6 PDF, 47 comprobaciones):
  Básica rechaza BN (132 págs) y BCP (457 y 478) en ≤0,1 s y convierte los 3 BBVA;
  reemplaza en la 4.ª; Atlas procesa los 6, llega a 20 y reemplaza en la 21.ª.
- [x] Superadmin degrada a un admin; un admin no toca ni crea superadmins ni elimina a otro
  admin.
- [x] Revisión visual en navegador con Playwright a 1366 y 375 px (18 comprobaciones, sin
  errores de consola ni desbordes).

## 6. Documentación

- [x] ADR-0016 (roles y membresías como catálogo, jerarquía, límites por plan).
- [x] Guía «cómo crear o mejorar un plan o un rol» (en ADR-0016).
- [x] Bitácora, README, EJECUTAR, `_base_de_datos.md`, Railway, `.env.example`, patrones y
  trampas.

## 7. Pendiente fuera de este entorno

- [x] Commit y push a `main` del trabajo de roles y membresías (`5307cb5`).
- [ ] Despliegue: worker → API (aplica las migraciones `roles_y_membresias` y
  `vigencia_de_membresia`) → frontend. En el servicio de la API:
  `node dist/cli/super-admins.js brando@hotmail.com fabio@hotmail.com` y guardar las
  contraseñas que imprime. Definir `SUPPORT_PHONE`.
- [ ] Revisar en *Usuarios* qué cuentas existentes deben pasar a Atlas (hoy: los usuarios
  quedaron en Básica, los administradores en Atlas) y ponerles fecha de vencimiento
  (quedaron «Sin vencimiento»).
- [x] Dudas abiertas respondidas (mensaje 6).

## 8. Vigencia de la membresía (mensaje 6)

- [x] Fecha de vencimiento por persona en la BD; solo para roles que la exigen (hoy
  `MEMBER`). Administradores y superadmins no vencen.
- [x] Alta de un usuario normal: la vigencia es obligatoria (atajos 1, 3, 6 y 12 meses o
  una fecha). Edición: renovar o cambiar la fecha.
- [x] Los admins la ven en cada cuenta: «vence el …», «vence en N días», «venció el …»; y
  un filtro de vencidas.
- [x] Al vencer: no puede convertir (`MEMBERSHIP_EXPIRED`), pero entra y conserva lo
  suyo. La persona ve el aviso antes (por vencer) y después (vencida) con el teléfono.
- [x] Fecha según la zona horaria del negocio (`BUSINESS_TIMEZONE`, Lima).
- [x] Pruebas, prueba real (26 comprobaciones) y capturas (18).

## 9. Borrar documentos del historial (mensaje 6)

- [x] API: borrar un documento propio o todos los propios, con sus archivos; idempotente
  (repetir no falla) y auditado sin nombres.
- [x] Historial: botón para borrar cada documento y «Vaciar historial», con confirmación.
- [x] Resultado de una conversión: «Borrar este documento» (sirve también a la Básica,
  que no tiene Historial).
- [x] Aviso de lo borrado; las vistas que leen esos documentos se refrescan.
- [x] Pruebas, prueba real y capturas.

## 10. Cierre

- [x] Checks (API 257 + 9 de aislamiento, frontend 290; worker sin cambios), bitácora,
  ADR-0017, README, EJECUTAR, `_base_de_datos.md`, Railway, `.env.example`, patrones y
  trampas.
- [x] Commit y push.

## 11. Despliegue en producción (mensaje 9)

- [~] Respaldo de la base de producción antes de migrar: **no posible** sin SSH (exige que
  una persona vincule la clave en la web) ni acceso público a la base; PITR desactivado.
  Migraciones transaccionales y sin borrado de datos. Pendiente: activar copias.
- [x] Worker primero (`max_pages`, hojas comunes del 18-19 de octubre) y redespliegue con
  la corrección de las banderas de exportación (FastAPI 0.156).
- [x] Variables de la API: `SUPPORT_PHONE=+51 900 000 000` (ficticio),
  `BUSINESS_TIMEZONE=America/Lima`, `PROFILE_VERSION=statements-2026.10.18`.
- [x] API y frontend; migraciones `statement_source_file_name`, `roles_y_membresias` y
  `vigencia_de_membresia` aplicadas al arrancar.
- [x] Superadmins `brando@hotmail.com` y `fabio@hotmail.com` creados con
  `BOOTSTRAP_SUPER_ADMINS` (variable retirada después); contraseñas fuera del repo.
- [x] Vigencia ficticia (31-12-2026) a los 5 usuarios normales existentes.
- [x] Prueba de humo en producción con PDF sintéticos: 16 comprobaciones.
- [x] Bitácora, trampas, Railway; commit y push.
- [ ] Del responsable: cambiar las contraseñas iniciales, poner teléfono y fechas reales,
  decidir quién pasa a Atlas, retirar `BOOTSTRAP_ADMIN_PASSWORD`, activar copias.
- [ ] Corrección del 2026-12-04: `BOOTSTRAP_SUPER_ADMINS` y `BOOTSTRAP_ADMIN_PASSWORD` **siguen definidas**
  en `eecc-api` (comprobado con `railway variables`, solo los nombres). El arranque del 2026-12-04 lo
  avisa: «Retira BOOTSTRAP_SUPER_ADMINS del entorno». Retirarlas requiere autorización, porque cambiar
  variables redespliega el servicio.

## 12. Ajuste visual (mensaje 10)

- [x] Quitar la línea horizontal sobre la animación del pie de la barra lateral
  (`border-t` de `SidebarConversionArt`) y desplegarlo.

## 13. Análisis del BCP de mayo en «Requiere revisión» (mensaje 12)

- [x] Reprocesado con el código actual: cargos cuadran al céntimo; abonos impresos y saldo
  final superan a los movimientos; la pág. 424 trae 16 movimientos
  frente a 35 en todas las intermedias.
- [x] La otra herramienta (`2026_MAYO_BCP.xlsx`) lee lo mismo (16.710 movimientos, mismos
  totales, 16 en la pág. 424) pero no avisa, y su «último saldo» es el saldo anterior.
- [x] Pág. 424: dos huecos en blanco (≈19 renglones) sin ningún carácter, ni oculto ni
  fuera de página; pdfium también lee 16. Faltan en el PDF que entregó el banco.
- [x] Conclusión: **fallo del documento, no del extractor**; «Requiere revisión» es correcto.
  Acción: volver a descargar el estado de cuenta del banco. Mejora posible: un aviso que
  señale la página incompleta y un mensaje propio para `BCP_BALANCE_MISMATCH`.

## 14. Aviso de resultado con discrepancias (mensaje 13)

- [x] Worker: cuando los totales no cuadran, señalar las páginas intermedias con menos
  movimientos que las demás (`BCP_PAGE_INCOMPLETE`, con página). Versión BCP nueva.
- [x] API: guardar y devolver los avisos con su página (sin importes).
- [x] Diálogo al terminar una conversión con discrepancias: qué pasó en palabras simples,
  cuánto falta (calculado en el navegador desde el `Resumen` publicado) y tres salidas:
  **Continuar** (Enter), **Volver a intentar** (otro PDF que reemplaza a este) y
  **Cancelar** (borra esta conversión).
- [x] Mensajes claros para `BCP_BALANCE_MISMATCH` y el aviso nuevo.
- [x] Pruebas, prueba real con el BCP de mayo, despliegue, bitácora, commit y push.
- [x] Revisión independiente del cambio y sus correcciones (conteo de avisos, reutilizados,
  consejo según el aviso, límites de página). BCP `0.5.2`, `statements-2026.10.21.2`.

## 15. Año de un movimiento del mes anterior (mensaje 14)

- [x] Worker: una fecha sin año toma el año que la deja más cerca del periodo del
  documento, no el año del cierre. BCP y Banco de la Nación (BBVA ya lo resolvía con la
  fecha de emisión; Interbank imprime el año).
- [x] Pruebas con PDF sintético: periodo de enero con un movimiento del 31 de diciembre.
  Fallan con el código anterior (salía 31-12-2026) y pasan con el arreglo. Worker 393
  pruebas, API 268.
- [x] Versiones nuevas: BCP `0.5.3`, Banco de la Nación `0.4.1`,
  `statements-2026.10.26`, para que volver a subir el PDF lo convierta de nuevo en vez
  de reutilizar el resultado con el año mal.
- [x] Bitácora, trampas y nota de despliegue en Railway.
- [x] Commit y push (`887871a`).
- [x] Despliegue (mensaje 15, «dale pushea y el railway también»): worker y después la API
  con `PROFILE_VERSION=statements-2026.10.26`. Los dos en línea; `/health` 200.
- [ ] Del responsable: borrar del Historial los documentos de enero ya convertidos y
  volver a subirlos (si quedan los dos, el calendario cuenta los movimientos dos veces).

## 17. Cobro por páginas acumuladas al mes (conversación de pricing, 2026-11-17)

- Pedido, resumido: diseñar cómo cobrar por membresía pensando en cobro manual por Yape,
  con el riesgo de que un PDF «ilimitado» de Atlas tuviera un número de páginas absurdo;
  separar el tope de seguridad del tope de cobro; modelar el acumulado mensual en vez del
  tope por PDF; ajustar los planes (Gratuito, Básico, Especial, Atlas) con datos reales de
  documentos de prueba y de comportamiento financiero de dos perfiles de consumidor
  peruano; implementar el cambio en back y front. Detalle completo de las cifras y el
  razonamiento en [`ADR-0018`](../decisiones/ADR-0018-cobro-por-paginas-acumuladas-y-tope-tecnico.md).
- [x] Separar `max_pages_per_document` (tope técnico, 1000 para los cuatro planes) de
  `monthly_page_quota` (tope de cobro, acumulado de 30 días).
- [x] Planes: Gratuito (1 documento, 3 páginas, prueba única sin renovación), Básica (3
  documentos, 10 páginas/mes), Especial (10 documentos, 20 páginas/mes, suma Historial),
  Atlas (20 documentos, sin tope fijo de páginas, se cotiza).
- [x] `StatementUsageService`: acumulado móvil de 30 días sobre `job_attempts.page_count`,
  sin tarea programada; rechazo antes de llamar al worker si ya no queda cupo; el worker
  recibe lo que queda del mes como `max_pages`, sin cambios en el worker mismo.
- [x] Prueba única: `trial_used_at` por persona, verificada antes de procesar y marcada
  después de una conversión nueva (no al reutilizar un documento ya subido).
- [x] Migración de datos `cobro_por_paginas_acumuladas`, idempotente; nadie con membresía
  existente cambia de plan.
- [x] Frontend: resumen de membresía y avisos de página en términos de acumulado mensual;
  mensajes nuevos para `MONTHLY_PAGE_QUOTA_EXCEEDED` y `TRIAL_ALREADY_USED`.
- [x] Pruebas y verificación: API `npm run check` (292, con cobertura), frontend
  `npm run check` (369). Migración probada en Postgres local.
- [ ] Pendiente, fuera de este cambio: precio en soles de cada plan (sigue sin pasarela de
  pago), validar 10/20 con datos reales de uso, decidir si Especial necesita otra vista,
  desplegar en Railway (worker sin cambios; API aplica la migración; frontend), commit y
  push.

## 16. Vistas «pendiente», «acumulado» y tabla (mensaje 14)

- [ ] Las arma en el frontend la otra persona, como el calendario. Al llegar a `main`:
  revisarlas, corregirlas y pasar `npm run check`.
- [?] Qué es «pendiente» y «acumulado»: confirmar con el diseño cuando llegue. Lectura
  provisional: «pendiente», los movimientos que un documento trae de otro periodo (como
  el del 31 de diciembre en el de enero); «acumulado», el saldo que se arrastra día a
  día; la tabla, los movimientos del mes en filas.

## 18. Atlas como recarga administrada y catálogo de planes editable (pricing final, 2026-11-25)

- Pedido, resumido: con la tabla de precios definitiva (Gratuito, Básico S/20, Especial
  S/30, ambos a 15 páginas/mes con distintas vistas; Atlas deja de ser un plan elegible y
  pasa a ser una recarga de páginas que un **administrador** (rango ADMIN, no solo
  SUPER_ADMIN) le aplica a quien ya tiene Básico o Especial, tras cotizar y cobrar por
  fuera) y que el catálogo de planes se administre desde la app, como filas de tabla, sin
  que cada ajuste sea una migración. Detalle y cifras en el anexo de
  [`ADR-0018`](../decisiones/ADR-0018-cobro-por-paginas-acumuladas-y-tope-tecnico.md).
- [x] Back: `monthly_page_quota_override` por membresía, resuelto en `toMembershipAccess`
  (prioridad sobre el tope del plan); permiso `PLANS_MANAGE` (solo `SUPER_ADMIN`);
  `GET /v1/plans/admin`, `POST /v1/plans`, `PATCH /v1/plans/:code`.
- [x] Front: campo «Recarga de páginas al mes» en *Editar usuario*; pantalla *Planes*
  (`/planes`, solo `PLANS_MANAGE`) con listado, alta y edición del catálogo completo;
  enlace en el sidebar y en la navegación móvil.
- [x] Pruebas y verificación: API `npm run check` (309, con cobertura); frontend
  `npm run check` (typecheck, ESLint, Prettier; 388 pruebas, 50 archivos) — el umbral
  global de cobertura (80%) sigue sin cumplirse por un problema previo, no de esta
  tarea, del proveedor `v8` de Vitest en este entorno Windows (duplica cada archivo en
  el reporte); reproducido también en `main` sin estos cambios.
- [x] Commit y push, verificado en producción (Railway/Fortex): `/planes` carga para un
  SUPER_ADMIN, `GET /v1/plans/admin` devuelve el catálogo completo y la recarga puesta a
  Ronald sigue persistida. De paso se corrigió que Atlas se seguía pudiendo elegir a mano
  para un usuario normal (ya no aparece para un rol que vence) y que "Crear plan" no avisaba
  si faltaba código o nombre.

## 19. El cupo de documentos vuelve a ser global, y detalle de consumo por usuario (2026-11-26)

- Pedido, resumido: quitar "Documentos guardados" del formulario de planes y trabajar con un
  solo cupo global para cualquiera (la tabla de precios final ya no trae esa columna); además,
  un endpoint y una vista de detalle por usuario para ver cuánto ha consumido de páginas.
- [x] Back: migración `cupo_de_documentos_vuelve_a_ser_global` (revierte la parte de
  ADR-0016 que había hecho `max_retained_statements` una columna por plan);
  `RETAINED_STATEMENTS_PER_USER` vuelve a ser el único cupo, como en ADR-0007. Nuevo
  `GET /v1/users/:userId` con el detalle de una cuenta más `pagesUsed`.
- [x] Front: campo y columna de documentos quitados del formulario y la tabla de *Planes*;
  botón "Ver el detalle" por fila en *Usuarios* con rol, membresía, vigencia, documentos,
  último acceso y una barra de páginas acumuladas del mes.
- [x] Pruebas y verificación: API `npm run check` (299, con cobertura); frontend típecheck,
  ESLint, Prettier y 395 pruebas (el umbral de cobertura sigue con el problema ya conocido
  del proveedor `v8` en este entorno).
- [x] Commit, push y verificado en producción (Railway/Fortex): la sesión ya no trae
  `maxRetainedStatements` por plan, `retainedStatementsPerUser` es el global (3), y
  `GET /v1/users/:userId` devuelve el detalle con `pagesUsed`.

## 20. El detalle de usuario pasa a página propia, tabla sin Documentos/Último acceso (2026-11-26)

- Pedido, resumido: quitar "Documentos" y "Último acceso" de la tabla de *Usuarios* y que el
  detalle de una cuenta sea "tipo panel administrativo": una página propia por usuario, no
  una ventana emergente.
- [x] Front: ruta `/usuarios/:userId` (`MemberDetailPage`, protegida igual que `/usuarios`);
  "Ver el detalle" ahora es un enlace real a esa ruta. Se retiró el diálogo
  (`member-detail-dialog.tsx`); su contenido pasó a la página nueva con botón "Volver a
  Usuarios". Columnas Documentos y Último acceso quitadas de la tabla.
- [x] Pruebas y verificación: frontend typecheck, ESLint, Prettier; 397 pruebas (4 nuevas en
  `member-detail-page.test.tsx`).
- [x] Commit, push y verificado en producción. De paso se quitó también el indicador
  "Documentos cargados" del encabezado de *Usuarios*.

## 21. Reestructuración comercial ATLAS: Gratuito, Personal, Recargas, Profesional (2026-11-26)

- Pedido, resumido (documento completo del responsable del producto): cuatro productos sin
  restricción por profesión — Gratuito (3 páginas, una vez), Personal (S/19.90/mes, 50 páginas,
  todas las vistas; fusiona Básica y Especial), Recargas (S/0.15/página, mínimo 20, vence a los 90
  días) y Profesional (500/2000/6000 páginas a S/29.90/59.90/89.90, vence a los 90 días, no
  desbloquea vistas). Saldo en lotes independientes, consumo FEFO, precios administrables, panel
  comercial, migración de usuarios existentes, ADRs. Pidió explícitamente: diagnóstico y plan por
  etapas antes de implementar; priorizar que borrar documentos no devuelva páginas; **no
  desplegar a producción ni correr migraciones destructivas allí sin autorización**.
- Diagnóstico (verificado en código y contra Postgres real):
  - Borrar o reemplazar un documento devolvía páginas: el acumulado contaba `job_attempts`, que se
    borran en cascada con el documento. Ver anexo del 2026-11-26 en ADR-0018.
  - Carrera entre subidas concurrentes: el chequeo del acumulado es una lectura sin lock, antes de
    llamar al worker y antes de la transacción que registra el consumo.
  - No existe ningún campo de precio en el sistema; el cobro sigue siendo manual (Yape).
- Plan por etapas (ninguna antes de la 6 toca producción):
  - [x] **1. Registro de consumo inmutable.** `page_consumption_entries` (append-only, sin cascada
    hacia documento/intento/usuario), escrito en la transacción del intento; el acumulado se lee de
    ahí; `backfill:page-consumption` para lo existente. Desplegado con autorización explícita;
    backfill corrido en producción (7 registros) y acumulados verificados idénticos a los de
    antes para cada persona.
  - [x] **2. Concurrencia.** `page_reservations` con `pg_advisory_xact_lock` por persona
    (reservar → worker → confirmar o liberar en la transacción del consumo); `UPLOAD_IN_PROGRESS`
    en la interfaz. Verificado contra Postgres real con reservas simultáneas, en local y dentro
    del contenedor de producción. Desplegado con autorización explícita. **Se separó de los
    lotes**: el lote del periodo de Personal exige definir qué es un periodo, y eso cambia el
    cobro de los clientes actuales; pasa a la etapa 2b.
  - [x] **2b. Primer lote real.** `page_lots` con periodos desde la activación o renovación.
    Las reservas reparten su techo entre lotes por vencimiento (FEFO). Implementado y probado
    localmente en `feature/lotes-de-paginas` (`269163e`).
  - [x] **3. Catálogo de productos y precios.** Tabla `commercial_products` (Recargas/Profesional,
    aparte de `membership_plans` porque son compras apilables, no la identidad de la cuenta);
    precio en `membership_plans`; administración bajo `PLANS_MANAGE` (`/v1/commercial-products`,
    cotización con sugerencia del paquete que conviene); sección *Productos de saldo* y precio de
    cada plan en la pantalla *Planes y membresías*. `PERSONAL` sembrado pero retirado hasta la
    migración. [ADR-0019](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md).
    En la rama `feature/catalogo-comercial`; **sin desplegar** hasta autorización.
  - [x] **4. Lotes comprables y otorgamiento por un administrador.** Las nuevas compras se
    registran como lotes. Los ajustes antiguos quedan pendientes de la etapa 6.
  - [x] **5. UI de usuario.** Saldo agregado y por lote, cotización e historiales de compras y
    consumo. Implementada y verificada localmente en `feature/lotes-de-paginas`.
  - [x] **5b. Cobros manuales de Personal.** La cuenta Gratuito puede activar Personal con un
    pago confirmado por Yape. Se registran periodos y renovaciones, y se cancela la renovación
    desde *Mi saldo* manteniendo lo pagado. La pasarela de pago sigue pendiente.
  - [x] **5c. Acceso al vencer Personal.** El Historial, Centro Financiero y Calendario
    Financiero requieren vigencia. Se pueden usar los saldos comprados vigentes y descargar
    un resultado propio por identificador.
  - [ ] **5d. Avisos de vencimiento.** Mostrar cuándo quedan pocos días para que caduque un
    lote vigente con páginas disponibles y completar la matriz comercial de 28 escenarios.
  - [~] **6. Migración de datos existentes — requiere autorización aparte.** El migrador local
    simula y aplica el corte de los casos compatibles. Se ensayó con datos sintéticos. Queda
    acordar la transición de los ajustes pactados y los Atlas de otros roles, además de autorizar
    y coordinar el corte de producción. [Informe y reglas del corte](migracion-a-personal.md).
  - [x] **7. Panel comercial con métricas.** Ingresos confirmados, créditos, intentos y consumo
    atribuido, filtros y CSV. Los costos y márgenes se estiman solo con un costo por página
    configurado. Implementado y verificado en la rama local.
  - [x] **8. ADR del modelo de cuatro productos.** ADR-0019 suma «Saldo en lotes y consumo FEFO» y su
    estado al día; ADR-0018 queda marcado como reemplazado en parte (2026-12-04).
- Brechas frente al prompt maestro (revisión del 2026-12-04; el código de las etapas 1–5c y 7 ya está
  en producción desde ese día, pero `PERSONAL` sigue retirado hasta el corte de la etapa 6):
  - [x] §10: aviso de páginas por vencer en *Mi saldo* y en *Nuevo documento* (etapa 5d, primera mitad).
  - [x] §16: matriz de las 28 pruebas obligatorias en [`comercial/pruebas.md`](../comercial/pruebas.md)
    (2026-12-05). Se añadieron las que faltaban: borrar, reemplazar y vaciar el historial sin devolver
    páginas (10–13), doble consumo en la base (17), reutilizar sin cobrar (18), Profesional sin
    suscripción, junto a una recarga y con su vencimiento (6, 7, 20, 25) y el alta en Gratuito tras el
    corte (1).
  - [x] §12: ~~faltan conversión, productos más vendidos y margen por producto~~. Error de la revisión: ya
    estaban en `commercial-report-page.tsx` («Conversión de Gratuito», «Ventas por producto» ordenada por
    pagos y «Margen estimado»). El margen solo aparece si se define `COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE`
    en `eecc-api`, que hoy está vacía.
  - [?] ¿Definir `COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE` (p. ej. 0.00232056, el costo observado en
    `comercial/README.md`) para que el panel muestre márgenes? Redespliega `eecc-api`; necesita autorización.
  - [x] §13 y §14: pantalla *Planes y precios* (`/productos`) con los cuatro productos, su mensaje y los
    precios del catálogo; Personal aparece como «Próximamente» mientras siga retirado.
  - [x] §17, primera parte: diccionario de datos y diagrama entidad-relación de las tablas comerciales
    (`_base_de_datos.md`), catálogo, condiciones, escenarios, posicionamiento y rentabilidad preliminar
    ([`comercial/README.md`](../comercial/README.md)), y ADR-0018 marcado como reemplazado en parte.
  - [x] §17: manual de usuario y manual administrativo ([`manuales/`](../manuales/usuario.md)).
  - [x] §3.1: abuso de la prueba gratuita documentado en `comercial/README.md` (sin registro abierto,
    dominios permitidos, una prueba por persona, tope por PDF; qué añadir si se abre el registro).
  - [ ] §3.2 y §18: renovación automática con pasarela de pagos. No se considera hecha mientras no haya
    pasarela; hoy el cobro es manual por Yape.
- [x] Decisiones del responsable del producto (2026-11-26), elegidas en el chat:
  1. **Periodo de Personal: desde que se activa o renueva**, no mes calendario. Cada persona tiene
     su propio mes; encaja con "50 páginas por cada periodo pagado" y con cómo hoy se pone la
     vigencia al cobrar por Yape.
  2. **Compras de Recarga/Profesional: las registra un administrador** al confirmar el pago por
     Yape (como hoy la recarga); el saldo se activa al registrarla. No hay bandeja de aprobación.
  3. **"ATLAS" como plan interno de administradores se renombra**, para que "ATLAS" quede solo
     como marca comercial (mismo comportamiento: sin tope).
- Respondidas por el propio documento del pedido (no hizo falta preguntar):
  - Cancelar Personal no corta el periodo ya pagado; al vencer Personal se conservan las páginas
    vigentes de Recargas/Profesional.
  - La persona ve el saldo de cada compra por separado, con su vencimiento.
  - La recarga se cobra exacta por página (p. ej. 23 páginas = S/3.45), mínimo 20.
  - El saldo es por persona dentro de su organización.
  - No se inventa consumo histórico; ajustes administrativos auditados, como movimientos nuevos.
  - El registro de consumo se conserva para auditoría (sobrevive al borrado del documento y de la
    cuenta, con la referencia en nulo).

## 22. Análisis de movimientos y Wrapped (2026-12-03)

- [x] Vista «Análisis» y resumen en el Panel (pruebas y recorrido local).
- [x] Wrapped anual con privacidad y exportación PNG local.
- [?] ¿Wrapped como función comercial aparte? Hoy va dentro de Centro Financiero (ADR-0020).
- [ ] Ajustar la estética con las referencias visuales cuando se adjunten.

## 23. Exportación de movimientos del Centro Financiero (2026-12-04)

- [x] Excel y PDF desde la Tabla, con logotipo temporal y pruebas.
- [ ] Abrir el XLSX en Excel de escritorio y confirmar el aspecto.

## 24. Despliegue y frontend duplicado (2026-12-04)

Mapa completo en [`despliegue/README.md`](../despliegue/README.md).

- [x] Desplegar en Railway lo que faltaba: `eecc-api` desde `a2873b4`, con las migraciones comerciales
  aplicadas (`745a1e2a`, `SUCCESS`). El worker no había cambiado.
- [x] 2026-12-05: desplegar `eecc-api` desde `009e40c` (aviso de páginas por vencer, *Planes y precios*):
  `ae037d56`, `SUCCESS`. Sin migraciones nuevas y sin cambios en el worker. Las dos copias del frontend
  vuelven a servir la misma versión.
- [x] `frontend/vercel.json` apuntaba a un dominio inexistente; corregido en `bb941d2`
  (`eecc.vercel.app/health` 200).
- [x] Documentar dónde vive cada cosa: mapa de producción, `CLAUDE.md` y avisos en `railway.md` y `vercel.md`.
- [?] ¿Reconectar `main` en `eecc-api` y `eecc-worker` para que Railway vuelva a desplegar con cada push?
  Lo desconectó Codex el 2026-11-26, con autorización del usuario, «hasta el lanzamiento». Necesita el «sí»
  explícito del usuario.
- [x] **Quitar UNA SOLA de las dos copias del frontend** (2026-12-05, autorizado por el usuario): se quitó la
  de Vercel. `eecc.vercel.app` redirige cada ruta a Railway (307) y Vercel ya no despliega con cada push.
  La página solo está en `eecc-api`. Enlaces en el [mapa de producción](../despliegue/README.md).
- [ ] Opcional: borrar el proyecto `eecc` en el panel de Vercel (necesita sesión de Vercel de Fortex). Al
  borrarlo, `eecc.vercel.app` deja de redirigir.


## 25. Planes nuevos en *Planes y precios* (2026-12-07)

- [x] Textos de las tarjetas alineados con la imagen (`frontend/src/pages/products-page.tsx`): Gratuito
  «Convierte PDF a Excel» y «Descarga tu archivo»; Personal con la etiqueta «Más completo», «Todo lo del
  Gratuito», sus tres vistas y «Herramientas de gestión personal»; Profesional «Procesa grandes volúmenes»,
  «Vigencia de N días», «Pago único» y «Sin necesidad de suscripción». Prueba ampliada en
  `products-page.test.tsx`.
- [x] La tarjeta de Personal ya no dice «Reemplazar y eliminar documentos del historial» (ni «Futuras funciones
  de gestión personal», que la imagen tampoco trae).
- [x] `npm run check` del frontend en verde. De paso: `export-ui.test.tsx` con `timeout` propio porque llegaba a
  los 5 s con la máquina cargada.
- [x] Commit y push a `main` (pedido del usuario).
- [x] Despliegue manual de `eecc-api` desde `b61d2e1` (textos de los planes): `2c0fff55`, `SUCCESS`. Sin
  migraciones ni cambios en el worker. El paquete servido trae los textos nuevos y no el viejo.
- [?] Precios, páginas y vigencias ya salen del catálogo; si alguno no coincide con la imagen, se corrige en el
  panel «Planes y membresías», sin desplegar. La imagen no muestra ATLAS Recargas: ¿se oculta del catálogo?
  Personal sigue inactivo hasta el corte (etapa 6 de §21); su tarjeta dice «Próximamente» mientras tanto.
- [x] Ocultar del frontend borrar (por fila y en el resultado), «Vaciar historial» y el diálogo de qué reemplazar
  al llegar al cupo ([ADR-0022](../decisiones/ADR-0022-el-historial-no-ofrece-borrar-ni-reemplazar.md)). Con el
  cupo lleno la API retira el más antiguo; el aviso lo dice antes y después. La API no cambia.
- [x] Desplegar `eecc-api` desde `91233aa` (Historial): `a9914ccc`, `SUCCESS`. El paquete servido ya no trae
  «Vaciar historial», «Borrar este documento» ni el diálogo de reemplazo, y sí el aviso nuevo.
- [?] ¿Subir el cupo de 3 documentos (`RETAINED_STATEMENTS_PER_USER` en Railway) ahora que no se elige cuál sale?
- [x] Archivo de la marca de agua en el worker:
  `backend/pdf-worker/src/statement_worker/exporters/recursos/marca-de-agua-atlas.png` (logotipo repetido, fondo
  transparente, 1414 x 2000). Desde `4146998` la usa el Excel del Gratuito con marca (ADR-0023).
- [x] Gratuito: aceptar un archivo con más páginas que el saldo y entregar el resultado con esa marca de agua
  que siempre aparece. Decidido ([ADR-0023](../decisiones/ADR-0023-gratuito-con-marca-de-agua.md)): hasta
  `FREE_WATERMARK_MAX_PAGES` (5) páginas, se procesa el documento entero, no descuenta páginas, la marca va en
  mosaico encima de cada hoja del Excel y no se publica CSV.
- [x] Worker: con `watermark_above_pages` cuenta las páginas y, si el PDF trae más (o no puede contarlas),
  exporta el Excel con marca y sin CSV y responde `watermarked`. La marca entra en la identidad del trabajo.
  Pruebas en `test_xlsx_writer.py`, `test_statement_job.py` y `test_api_statements.py`; `check.ps1` en verde.
- [x] API: la reserva de un Gratuito vigente ya no rechaza con `TRIAL_ALREADY_USED`; manda al worker
  `watermark_above_pages`, no registra consumo con marca y libera la reserva, guarda `job_attempts.watermarked`
  (migración `20261207020000_resultado_con_marca_de_agua`) con clave de idempotencia propia (`:marca`) y descarta
  un resultado limpio por encima de lo apartado. La sesión publica `freeWatermarkMaxPages`. Pruebas actualizadas
  (las 2 que esperaban el rechazo) y nuevas: con marca no descuenta, repetir con marca reutiliza, después de
  comprar el mismo PDF sale limpio y un resultado limpio de más se descarta. Subido en `4146998`.
- [x] Frontend: antes de subir, avisa «Este archivo saldrá con marca de agua y sin CSV» (y, sin archivo elegido,
  que puede seguir convirtiendo hasta 5 páginas con marca); en el resultado, «Este Excel tiene marca de agua y no
  trae CSV» con enlaces a Saldo y Planes y precios; el Historial etiqueta «Con marca de agua» y esas filas no
  entran al Centro Financiero ni al Calendario. `npm run check` en verde (484 pruebas).
- [ ] Detalle menor: el diálogo de revisión dice «Se borró con su Excel y sus CSV» aunque el documento tuviera
  marca (sin CSV).
- [x] Quitar el archivo suelto `dasdasd` y corregir el formato (Prettier) de `statements.service.spec.ts`, que
  entraron con `4146998` y hacían fallar el `npm run check` de la API: `38a8d1b`.
- [x] Desplegar a mano `4146998`: primero `eecc-worker` (`9cdb0366`, `SUCCESS`), después `eecc-api` (`623bc2cc`,
  `SUCCESS`, aplicó `20261207020000_resultado_con_marca_de_agua` al arrancar).
- [x] Activar el despliegue automático de `eecc-worker` y `eecc-api` con cada push a `main` (pedido del usuario el
  2026-12-07) y actualizar el [mapa de producción](../despliegue/README.md). Al conectarlo, Railway publicó
  `38a8d1b` en los dos servicios.
- [x] El Historial (`GET /v1/jobs`) también dice `watermarked`, para que un documento con marca (sin CSV) no se
  ofrezca a las vistas consolidadas sin explicación (hallazgo de la revisión).
- [?] ¿Los resultados con marca cuentan para el cupo de 3 documentos? Hoy sí: pueden desplazar uno limpio ya
  cobrado, y el mismo PDF puede ocupar dos lugares (con marca y limpio).
- [?] La marca son imágenes sobre la hoja: en Excel se quitan con «Ir a → Especial → Objetos → Suprimir». ¿Se
  protege la hoja (sube la dificultad, no es seguridad real)?
- [ ] Probarlo en producción.
- [ ] Después (anotado por el usuario): cuando un Gratuito gaste sus 3 páginas, recomendarle registrarse / pasar a
  un plan.
- [ ] Futuro (dicho por el usuario): panel de administración para decidir cuándo y dónde va la marca de agua, con
  cambios en la base de datos para registrarlo.

## 26. Registro abierto con código por correo y acceso en modal (2026-12-10)

- [x] ADR-0024: se abre el registro (reemplaza en parte a ADR-0005), con verificación por código, límites y
  alias de correo.
- [x] API: pedir código, verificar y crear la cuenta (Gratuito, rol Usuario) con sesión iniciada; envío de correo
  por Resend; límites por correo y por conexión; un correo con alias no repite la prueba. Migración
  `20261210120000_registro_abierto`, probada en una base nueva y sin deriva.
- [x] Frontend: la vista de carga sin sesión y sin herramientas; al intentar convertir, un modal para crear la
  cuenta o entrar que no pierde el archivo elegido; login rediseñado con pestañas y `/registro`.
- [x] Pruebas: API `npm run check` (437) y frontend `npm run check` (511); recorrido real por HTTP y en navegador
  (capturas a 1366 y 375 px). Bitácora, manual de usuario, Railway, `.env.example`, `_base_de_datos.md`,
  tecnologías, EJECUTAR y abuso de la prueba en `comercial/README.md`.
- [x] Commit y push a `main` (`2a7ac8d`, `c0f3b09`), autorizado por el usuario: desplegados `eecc-api` y
  `eecc-worker` (SUCCESS), migración `20261210120000_registro_abierto` aplicada. Comprobado en
  `app.atlasgo.pro` y en la dirección de Railway: `/health` ok, `/` y `/registro` 200, página nueva,
  `GET /v1/auth/signup` → `enabled:false` (falta la clave).
- [ ] Del responsable: cuenta de Resend con el dominio verificado y `RESEND_API_KEY` y `EMAIL_FROM` en
  `eecc-api`; sin eso el registro queda apagado en producción y el modal solo ofrece iniciar sesión.
  - [x] Cuenta de Resend creada y clave (*Sending access*) recibida el 2026-12-10. Probada con el correo real del
    código: llegó al dueño de la cuenta. No está en el repositorio ni en el `.env` local.
  - [x] En producción, el remitente de prueba `onboarding@resend.dev` cuenta como «sin configurar»: solo
    entrega al dueño de la cuenta de Resend y el registro fallaría para los demás.
  - [x] Dominio `atlasgo.pro` agregado en Resend y sus registros (`resend._domainkey`, `send`, `rsend`,
    `_dmarc`) puestos en el DNS de Railway; comprobados desde fuera. La primera clave quedó publicada por
    error en el TXT del DKIM: se revocó (comprobado: Resend la rechaza) y se corrigió el registro.
  - [x] `EMAIL_FROM=ATLAS <no-responder@atlasgo.pro>` en `eecc-api`.
  - [x] `RESEND_API_KEY` (clave nueva, recibida el 2026-12-10) en `eecc-api`, por la entrada estándar del CLI.
  - [x] Correo real del código enviado desde `no-responder@atlasgo.pro` con esa clave: Resend lo aceptó, así
    que el dominio está verificado.
- [x] Sin página `/registro` (pedido del 2026-12-10): `/?acceso=entrar` o `/?acceso=registro` abre la portada con el
  modal levantado y se quita de la dirección; `/registro` redirige ahí para no romper enlaces.
- [x] Sin página `/entrar` (pedido del 2026-12-10: «borra esta vista y ruta, que me mande de frente a la app con el
  modal de iniciar sesión abierto»): redirige a `/?acceso=entrar`. Las rutas privadas sin sesión abren el modal
  sobre la portada y, al entrar, vuelven a la ruta pedida; el aviso de sesión cerrada sale en el modal. Se borraron
  la página, su CSS y sus imágenes (`public/login-assets`).
- [x] Landing (`landing-atlas`): «Iniciar sesión» lleva a `https://app.atlasgo.pro/?acceso=entrar`. Desplegado
  (aprobado en Railway el 2026-12-11) junto con la home en `/inicio`.
- [?] Al entrar desde el modal, la conversión no se reanuda sola: el archivo queda elegido y se pulsa «Procesar»
  tras ver el aviso de páginas. ¿Se prefiere que siga sola?

## 27. Planes como en la imagen, sin «Mi saldo» y con número de contacto (2026-12-11)

- [x] Ofrecer ATLAS Personal (S/ 19.90 al mes, 50 páginas): estaba retirado (`is_active = false`) desde la
  migración del catálogo, y por eso decía «Próximamente». Migración `20261211120000_ofrecer_personal`
  (solo lo activa; probada en una base nueva, idempotente y sin deriva). Nadie cambia de plan: el corte de
  Básica y Especial (`migrate-personal --apply`, etapa 6) sigue pendiente de autorización aparte.
- [x] Quitar «Mi saldo»: borrada la página `/saldo` (con su calculadora, el historial de compras y consumo y el
  aviso de páginas por vencer de esa página), el enlace del menú y los enlaces y mensajes que mandaban ahí
  (pasan a «Planes y precios»). `/saldo` redirige a `/productos`. La API conserva sus endpoints, sin uso.
  Cancelar la renovación de Personal queda en la ficha de *Usuarios* (lo hace un administrador).
- [x] Número de contacto 944 532 822: `SUPPORT_PHONE` en `eecc-api`; «Cómo comprar» dice «Para coordinar
  precios de recargas y suscripciones, escríbenos al 944 532 822 (WhatsApp)», con enlace a WhatsApp. Es el
  mismo teléfono de soporte que sale en el resto de la app.
- [x] Chequeos: frontend 516 pruebas, API 439.
- [x] Landing: ícono de ATLAS en la pestaña (pedido del mismo día: «cambia ese ícono de Next»).
