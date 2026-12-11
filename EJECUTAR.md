# Cómo ejecutar el proyecto

Guía completa de puesta en marcha. Si solo quieres empezar, son dos comandos:

```powershell
.\instalar.ps1
.\ejecutar.ps1
```

El segundo te imprime la URL y la credencial para entrar.

## Requisitos

| | Versión | Obligatorio |
| --- | --- | --- |
| Node.js | 20 o superior | Sí |
| Python | 3.11 o superior | Sí |
| Docker | cualquiera | Recomendado para PostgreSQL |

PostgreSQL es obligatorio. Si Docker no puede arrancar en tu equipo, el instalador cae a `backendapi-backend\scripts\local-postgres.ps1`, que descarga los binarios oficiales y crea un cluster local sin permisos de administrador.

Los scripts comprueban Node y Python antes de empezar y te dicen qué falta.

## Instalar

```powershell
.\instalar.ps1
```

Hace todo lo necesario: entorno de Python y sus dependencias, paquetes de la API y del frontend, cliente Prisma, `.env` a partir de los `.env.example`, PostgreSQL levantado, migraciones aplicadas y la primera cuenta de acceso creada.

Al terminar imprime el correo y la contraseña con los que entrar.

**Es idempotente y no pisa tu configuración.** Respeta un `.env` con valores propios y no cambia la contraseña de una persona que ya entra; solo completa lo que falte.

Opciones:

| Comando | Para qué |
| --- | --- |
| `.\instalar.ps1` | Instala y deja todo listo |
| `.\instalar.ps1 -Rehacer` | Borra y recrea el entorno de Python si quedó a medias |

**Detén los servicios antes de instalar.** Con la API en marcha, Windows mantiene bloqueado el motor de Prisma; el script lo detecta y te avisa.

## Ejecutar

```powershell
.\ejecutar.ps1
```

Levanta los tres servicios en segundo plano, espera a que respondan y muestra un resumen con la URL, la credencial y el modo activo.

| Comando | Para qué |
| --- | --- |
| `.\ejecutar.ps1` | Levanta worker, API y frontend |
| `.\ejecutar.ps1 -Estado` | Dice qué está levantado y qué no |
| `.\ejecutar.ps1 -Detener` | Apaga los tres |
| `.\ejecutar.ps1 -SinFrontend` | Solo worker y API |

Si PostgreSQL no responde, el script se detiene y lo dice, en lugar de dejar que la API muera en la primera consulta.

Los registros quedan en `.local\logs\`. Para seguir uno en vivo:

```powershell
Get-Content -Wait -Tail 30 .local\logs\api.log
```

## Usar la aplicación

1. Abre **http://localhost:5173**

   Con `localhost`, **no** con `127.0.0.1`: Vite escucha solo en IPv6, y además la sesión depende de que la página y la API compartan origen.

2. **Entra con tu correo y contraseña.** El instalador imprime los de la primera cuenta; también puedes volver a crearla con `npm run prisma:seed` en `backend\api-backend`.

   Para probar el **registro abierto** (ADR-0024), pulsa *Crear cuenta*: sin `RESEND_API_KEY` en local no se envía ningún correo y el código de 6 dígitos aparece en la consola de la API («… es tu código para crear tu cuenta…»).

3. Sube un estado de cuenta en PDF.

4. Revisa las invariantes y advertencias, y descarga el XLSX o los CSV.

## Gestionar usuarios

Con sesión de **administrador**, entra en **Usuarios** (menú lateral, sección *Administración*):

- **Nuevo usuario** pide siempre **rol** y **membresía**. Un administrador recibe Atlas propuesto; a un usuario le eliges Básica, Especial o la que exista, y **hasta cuándo vale** (se propone un mes; atajos de 1, 3, 6 y 12 meses o una fecha). Para subirle el tope de páginas por encima de su plan (la recarga que antes era «Atlas»), edítalo después: no hace falta superadministrador. La contraseña se puede **generar** —se muestra **una sola vez**, entrégasela— o **escribir** tú.
- **Vigencia.** Cada usuario normal muestra «Vence el …», «Vence en N días» (desde una semana antes) o «Venció el …», y el filtro **Vencidas** los reúne. Al vencer, entra y conserva lo suyo, pero no convierte. Renuévala desde **Editar** (los atajos cuentan desde el vencimiento actual) o pon una fecha pasada para cortarle la conversión. Los administradores no vencen. Los días se cuentan en `BUSINESS_TIMEZONE` (Lima).
- **Editar** cambia nombre, correo, rol y membresía. Si la nueva guarda menos documentos de los que tiene, te lo advierte: el exceso se borra al subir el siguiente.
- **Cambiar contraseña** genera otra o fija la que escribas; cierra sus sesiones y desbloquea la cuenta.
- **Desactivar** cierra sus sesiones en el acto, no cuando caduque su cookie. Se puede reactivar.
- **Eliminar** borra la cuenta **y sus documentos**. No se puede deshacer.
- La columna **Documentos** dice cuántos conserva cada persona frente al cupo.

Solo gestionas cuentas de rango inferior al tuyo; con las de tu mismo rango, solo nombre, membresía, acceso y contraseña. Un administrador no elimina ni degrada a otro; un **superadministrador** sí. Nadie puede desactivarse ni cambiarse el rol a sí mismo, y la propia contraseña se cambia desde el menú de cuenta (arriba a la derecha).

**Superadministradores.** No se crean desde la aplicación —nadie asigna un rol por encima del suyo—, sino desde el servidor, una vez:

```powershell
cd backendpi-backend
npm run access:super-admins -- brando@hotmail.com fabio@hotmail.com
# en producción: node dist/cli/super-admins.js brando@hotmail.com fabio@hotmail.com
```

Crea las cuentas que falten con una contraseña generada (se muestra una sola vez) y promueve las que existan sin tocar su contraseña. Repetirlo no cambia nada; `--restablecer` genera contraseñas nuevas.

**Membresías.** *Gratuito*: solo conversión, 1 documento, 3 páginas de prueba (una sola vez). *Básica*: conversión y Centro Financiero, 3 documentos, 15 páginas acumuladas al mes. *Especial*: todo el producto (Historial, Centro Financiero, Calendario), 10 documentos, 15 páginas al mes. El límite de páginas es el acumulado de 30 días, no por PDF individual; ver [`ADR-0018`](docs/decisiones/ADR-0018-cobro-por-paginas-acumuladas-y-tope-tecnico.md).

**Atlas ya no se da de alta.** Sigue en el catálogo solo para administradores y superadministradores. Para un usuario normal, la «recarga Atlas» es subirle a mano el tope de páginas del mes por encima de su plan: edítalo desde *Usuarios*, lo puede hacer cualquier administrador. El catálogo de planes (crear uno, cambiar precio o páginas) se administra con `GET/POST/PATCH /v1/plans`, solo con permiso `PLANS_MANAGE` (superadministrador); la vía por migración de [`ADR-0016`](docs/decisiones/ADR-0016-roles-y-membresias-como-catalogo.md#cómo-crear-o-mejorar-un-plan-o-un-rol) sigue sirviendo igual.

**Teléfono de soporte.** Ponlo en `SUPPORT_PHONE` del `.env` de la API: los avisos de error lo muestran junto al código y la referencia que hay que dictar.

### Cobros manuales de ATLAS Personal

Con el catálogo comercial activo, da de alta la cuenta en Gratuito. Cuando confirmes el pago por
Yape, abre **Usuarios → Ver detalle → ATLAS Personal → Registrar pago de Personal**. Verifica el
importe que muestra la pantalla e ingresa el número de operación. Una renovación anticipada
empieza después del último día cubierto. Reutilizar la referencia de ese mismo pago conserva el
registro original.

La vigencia y los cobros se ven en la ficha de la persona, en **Usuarios** (ya no hay *Mi saldo*). **Cancelar renovación**
conserva los periodos ya pagados, incluidos los registrados anticipadamente. La renovación se
registra cuando se confirma el siguiente pago.

### Panel comercial

Abre **Administración → Comercial**. El informe corresponde a la organización activa. Usa los
filtros de fecha, cuenta, producto o estado del procesamiento y selecciona **Aplicar filtros**.
**Exportar CSV** descarga las cifras del informe consultado, con importes en céntimos y cuentas
identificadas por su clave interna. Las cuentas y el saldo disponible muestran un corte al momento
de consultar. Las ventas, concesiones, vencimientos y consumos usan el periodo elegido.

Para mostrar costos y margen estimados, define `COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE` en la
API con tu estimación de costo variable por página en soles. El valor se mantiene vacío hasta
contar con una base representativa. Consulta [las reglas del panel](docs/decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md#anexo--2026-11-26--panel-comercial).

No existe registro abierto: nadie entra sin que un administrador lo dé de alta.

**Solo se admiten correos `@hotmail.com`, `@empresa.pe` y `@eecc.local`.** La lista se cambia con `ALLOWED_EMAIL_DOMAINS` en el `.env` de la API (separada por comas; vacía admite cualquiera). Solo afecta a altas y cambios de correo: una cuenta que ya existía sigue pudiendo entrar.

**Si pierdes la contraseña del administrador**, fíjala desde el servidor:

```powershell
cd backend\api-backend
$env:SEED_ADMIN_EMAIL="admin@eecc.local"; $env:SEED_ADMIN_PASSWORD="<una contraseña larga>"
npm run prisma:seed      # en producción: node dist/cli/seed.js
```

Sin `SEED_ADMIN_PASSWORD` la semilla nunca toca una contraseña existente.

## Qué se guarda

**PostgreSQL es obligatorio.** Ahí viven las personas, sus sesiones, el estado de los trabajos y la auditoría.

| | Dónde |
| --- | --- |
| Usuarios, sesiones y roles | PostgreSQL |
| Estado de los trabajos y auditoría | PostgreSQL |
| PDF que subes | Disco, en `STORAGE_ROOT` (`backend\api-backend\storage`) |
| XLSX/CSV generados | Disco del worker, en su directorio de artefactos |
| Movimientos bancarios | **En ningún sitio**: el esquema no tiene tabla para ellos |

**Cada persona puede borrar sus documentos** desde el *Historial* (uno a uno o «Vaciar historial») o desde el resultado de una conversión («Borrar este documento»). Se van con su PDF, Excel y CSV; no se puede deshacer.

**Los archivos no se acumulan.** Cada persona conserva los documentos de su membresía (Gratuito 1, Básica 3, Especial 10, Atlas 20); al superarlo, la carga pregunta cuál reemplazar —viene elegido el más antiguo, basta Enter— y ese se borra entero: PDF de origen, resultados y fila del historial. Detalles y lo que se pierde a cambio, en [`ADR-0007`](docs/decisiones/ADR-0007-cupo-de-documentos-por-persona.md) y [`ADR-0016`](docs/decisiones/ADR-0016-roles-y-membresias-como-catalogo.md).

Esa última fila no es un descuido, es la minimización que fija [`ADR-0002`](docs/decisiones/ADR-0002-postgresql-prisma-y-minimizacion-financiera.md): se guardan identificadores, estados, conteos y códigos, nunca los importes ni las descripciones extraídas.

Existió un modo que no guardaba nada; se retiró al añadir el inicio de sesión. El porqué y lo que queda pendiente están en [`ADR-0006`](docs/decisiones/ADR-0006-postgresql-como-unica-persistencia.md).

### Arrancar PostgreSQL a mano

```powershell
docker compose up -d postgres
# Sin Docker:
backend\api-backend\scripts\local-postgres.ps1 -Action start
```

Después, desde `backend\api-backend`:

```powershell
npm run prisma:deploy    # aplica las migraciones
npm run prisma:seed      # crea la organización y la primera persona
```

## Levantarlo a mano

Si prefieres ver los registros en vivo, tres terminales:

```powershell
# 1. Worker de extracción. El puerto DEBE coincidir con WORKER_BASE_URL del .env de la API.
cd backend\pdf-worker
.\.venv\Scripts\python.exe -m uvicorn statement_worker.api.main:app --port 8000

# 2. API pública
cd backend\api-backend
npm run start:dev

# 3. Frontend
cd frontend
npm run dev
```

## Puertos

| Servicio | Puerto | De dónde sale |
| --- | --- | --- |
| Worker | 8000 por defecto | Del `WORKER_BASE_URL` en el `.env` de la API |
| API | 3000 | `PORT` en el `.env` de la API |
| Frontend | 5173 | Por defecto de Vite |

`ejecutar.ps1` deriva el puerto del worker de `WORKER_BASE_URL` en lugar de fijarlo, precisamente para que no puedan desincronizarse.

## Problemas comunes

**`WORKER_UNAVAILABLE` al subir un documento.** El worker no escucha donde la API lo busca. Compara el puerto del worker con `WORKER_BASE_URL` del `.env` de la API — es el fallo más fácil de cometer y el log te da la causa (`TypeError (ECONNREFUSED)`).

**El frontend no carga en `127.0.0.1:5173`.** Usa `http://localhost:5173`. Vite escucha en IPv6.

**`EADDRINUSE: address already in use`.** Quedó una ejecución anterior. Apágala con `.\ejecutar.ps1 -Detener`.

**`Can't reach database server at 127.0.0.1:5432`.** PostgreSQL no está levantado, y la aplicación no funciona sin él. Arráncalo con `docker compose up -d postgres` o con `backend\api-backend\scripts\local-postgres.ps1 -Action start`.

**`INVALID_CREDENTIALS` al entrar.** El correo o la contraseña no son correctos. A propósito no se distingue cuál de los dos: decirlo confirmaría qué correos están dados de alta.

**`ACCOUNT_LOCKED`.** Cinco intentos fallidos seguidos bloquean la cuenta 15 minutos. Un administrador puede cambiarle la contraseña desde *Usuarios* para desbloquearla al momento.

**La sesión se pierde al recargar.** Comprueba que entras por `http://localhost:5173` y no por el puerto de la API: la cookie solo viaja si la página y la API comparten origen, que es lo que resuelve el proxy de Vite.

**`.\instalar.ps1 : No se puede cargar el archivo ... firma digital`.** La directiva de ejecución de PowerShell bloquea scripts. Para esta sesión:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## Desplegar

Para Railway hay una guía propia: [`docs/despliegue/railway.md`](docs/despliegue/railway.md). Lo que sigue es el camino genérico.

Compilar y arrancar sin las herramientas de desarrollo:

```powershell
cd backend\api-backend
npm run build          # deja el JavaScript en dist/, sin pruebas
$env:NODE_ENV="production"
npm run start:prod     # node dist/main.js

cd ..\..\frontend
npm run build          # deja los estáticos en dist/
```

El worker se sirve con uvicorn igual que en desarrollo.

Tres cosas que cambian respecto a tu equipo y conviene tener presentes:

- **Hace falta HTTPS.** Con `NODE_ENV=production` la cookie de sesión se marca `Secure`, y un navegador no guarda una cookie `Secure` llegada por HTTP: nadie podría entrar. Es deliberado: son documentos financieros y la sesión no debe viajar en claro.
- **El frontend y la API tienen que compartir dominio.** En desarrollo lo resuelve el proxy de Vite. En despliegue, lo más simple es que la propia API sirva los estáticos: pon `STATIC_ROOT` apuntando al `dist/` del frontend y se encarga ella, incluidas las rutas que solo existen en el navegador. La alternativa es un proxy inverso. Si acaban en dominios distintos, la cookie `SameSite=Lax` no viaja.
- **Cada instalación necesita su `FINGERPRINT_SECRET`.** Forma parte de la clave de idempotencia; no copies el de desarrollo.

Antes de arrancar por primera vez, aplica las migraciones y crea la primera cuenta:

```powershell
cd backend\api-backend
npm run prisma:deploy
npm run prisma:seed
```

## Verificar el código

```powershell
cd backend\api-backend;  npm run check        # tipos, ESLint, Prettier, Prisma y pruebas
cd backend\pdf-worker;   .\scripts\check.ps1  # pytest con cobertura, Ruff y mypy
cd frontend;             npm run lint
```
