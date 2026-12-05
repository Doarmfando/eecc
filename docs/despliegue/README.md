# Mapa de producción: dónde vive cada cosa

Léelo antes de desplegar o de tocar `Dockerfile.api`, `frontend/vercel.json` o la configuración de
Railway o Vercel. Estado verificado el 2026-12-04.

> **⚠️ El frontend está duplicado: hay dos copias públicas de la misma página.**
> La producción real es la de Railway. La de Vercel es una copia que solo reenvía a la misma API.
> Está decidido **quitar una sola** de las dos (ver [más abajo](#pendiente-quitar-una-sola-copia-del-frontend)),
> y quitarla requiere la autorización del usuario. **Nunca quites las dos.**

## El mapa

Todo está en la cuenta **Fortex**, tanto en Railway como en Vercel. El código está en GitHub, en
`Doarmfando/eecc` (repositorio público).

```
GitHub: Doarmfando/eecc   (aquí se hace push)
   │
   ├──► RAILWAY · cuenta Fortex · workspace "Fortex's Projects"   ← PRODUCCIÓN REAL
   │      Proyecto "eecc" · entorno "production"
   │       ├─ eecc-api     página + API (una sola imagen, Dockerfile.api)
   │       │               https://eecc-api-production-c75cc0b1.up.railway.app
   │       ├─ eecc-worker  extracción de PDF (privado, Dockerfile.worker)
   │       └─ Postgres     base de datos (plugin)
   │
   └──► VERCEL · cuenta Fortex · equipo "fortexs-projects-e2e49ad4" ← COPIA DUPLICADA
          Proyecto "eecc" · Root Directory: frontend
          https://eecc.vercel.app
          Solo sirve la página; /v1 y /health se reenvían a eecc-api en Railway
          (reglas en frontend/vercel.json)
```

| Pieza | Dónde | Dirección | Cómo se despliega hoy |
| --- | --- | --- | --- |
| Página (copia principal) | Railway, dentro de `eecc-api` | `eecc-api-production-c75cc0b1.up.railway.app` | Con la API, en la misma imagen |
| API | Railway, `eecc-api` | La misma, en `/v1` | **A mano** (ver abajo) |
| Worker | Railway, `eecc-worker` | Solo red privada (`eecc-worker.railway.internal:8000`) | **A mano** |
| Base de datos | Railway, `Postgres` | Solo red privada | Plugin; las migraciones las aplica `eecc-api` al arrancar |
| Página (copia duplicada) | Vercel, proyecto `eecc` | `eecc.vercel.app` | **Sola, con cada push a `main`** |

### Por qué la página está dentro de `eecc-api`

`Dockerfile.api` compila `frontend/` y copia el resultado a `/app/public`. Con `STATIC_ROOT=/app/public`,
la API entrega la página en toda ruta que no sea `/v1`, `/health` ni `/docs`. **No hay un servicio de
frontend aparte en Railway.** Por eso, si `eecc-api` no se despliega, los cambios del frontend tampoco
llegan a la producción real, aunque Vercel sí los muestre.

Página y API comparten origen a propósito: la cookie de sesión es `SameSite=Lax` y el navegador solo la
envía al mismo sitio. Detalle en [`railway.md`](railway.md).

## Cómo se despliega hoy

### Railway: no se despliega solo

Desde el 2026-11-26, `eecc-api` y `eecc-worker` **no tienen disparador de despliegue**: el repositorio
sigue conectado, pero sin rama. Un push a `main` **no** llega a producción. Lo desactivó Codex el
2026-11-26 a las 12:42 (hora de Lima), con autorización del usuario, para subir la reestructuración
comercial a `main` sin publicarla («modo manual hasta el lanzamiento»). No quedó registrado en el
repositorio, y una persona del equipo creyó que su push «no funcionaba». El 2026-12-04 se desplegó
a mano todo lo pendiente, con autorización del usuario.

Para comprobarlo:

```bash
railway environment config --json   # source.repo sin "branch" = sin disparador
railway api 'query($p:String!,$e:String!,$s:String!){ deploymentTriggers(projectId:$p, environmentId:$e, serviceId:$s){ edges { node { branch } } } }' \
  --raw-var p=<proyecto> --raw-var e=<entorno> --raw-var s=<servicio>   # edges vacío = sin disparador
railway deployment list -s eecc-api --json   # qué commit corre producción
```

Despliegue a mano: desde una copia limpia del commit, para que no suba nada que esté fuera de Git.

```bash
git archive <sha> | tar -x -C <carpeta-temporal>
# desde esa carpeta, en PowerShell (en git-bash, `railway up .` falla con "prefix not found"):
railway up -p <proyecto> -e production -s eecc-worker --detach   # primero el worker, si cambió
railway up -p <proyecto> -e production -s eecc-api --detach
```

Para volver a desplegar solo con cada push, conecta la rama `main` en los dos servicios: en el panel, en
*Settings → Source* de cada servicio, o con `railway service source connect --repo Doarmfando/eecc
--branch main -s <servicio>`. **Pide autorización antes**: a partir de ahí, cada push a `main` (incluidas
las migraciones) sale a producción sin revisión.

### Vercel: se despliega solo

Cada push a `main` publica la página en `eecc.vercel.app`. Los estados de despliegue se ven en GitHub
(contexto `Vercel` en cada commit). Las direcciones de cada despliegue piden sesión de Vercel; el alias
`eecc.vercel.app` es público.

Hasta el 2026-12-04, `frontend/vercel.json` reenviaba a `eecc-api-production.up.railway.app`, un dominio
que no existe (404 «Application not found»). La página cargaba, pero no se podía iniciar sesión.
Corregido en `bb941d2`. **Si cambia el dominio de `eecc-api`, hay que cambiarlo también en
`frontend/vercel.json`**, o la copia de Vercel vuelve a quedarse sin API.

## Pendiente: quitar una sola copia del frontend

Tener dos copias confunde: los cambios aparecen en una y no en la otra, y hay dos direcciones públicas
que mantener. Se quita **una**. Hace falta la autorización del usuario para hacerlo y para elegir cuál.

### Recomendado: quitar Vercel y quedarse con Railway

Es lo más simple y no cambia nada para quien usa la dirección de Railway.

1. En Vercel (cuenta Fortex, proyecto `eecc`): borrar el proyecto, o al menos desconectar el
   repositorio de Git. Requiere sesión de Vercel; el agente no la tiene.
2. En el repositorio: borrar `frontend/vercel.json` y [`vercel.md`](vercel.md), y quitarlos de
   [`../README.md`](../README.md) y de este mapa.
3. Avisar a quien usara `eecc.vercel.app` de que la dirección es la de Railway.
4. Registrar el cambio en la bitácora.

### La otra opción: quitar la página de Railway y quedarse con Vercel

Más trabajo, y con desventajas conocidas:

- Las subidas de PDF pasan por el reenvío de Vercel y quedan sujetas a su límite de tamaño de
  petición (ver [`vercel.md`](vercel.md)).
- Con el plan Hobby, Vercel **bloquea los commits de colaboradores si el repositorio es privado**. Ya
  pasó una vez (ver la bitácora), y en el equipo hay más de una persona haciendo push.
- Cada petición da un salto más (Vercel → Railway).

Si aun así se elige: quitar la etapa `frontend` y `STATIC_ROOT` de `Dockerfile.api`, dejar a Vercel como
única página y comprobar el inicio de sesión, la recarga con F5 y una subida grande en `eecc.vercel.app`.
