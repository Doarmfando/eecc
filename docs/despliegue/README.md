# Mapa de producción: dónde vive cada cosa

Léelo antes de desplegar o de tocar `Dockerfile.api`, `frontend/vercel.json` o la configuración de
Railway o Vercel. Estado verificado el 2026-12-07.

> **La página tiene una sola copia: la de Railway.** Hasta el 2026-12-05 había una segunda en Vercel
> (`eecc.vercel.app`). Desde ese día Vercel ya no sirve la página: redirige cada ruta a Railway (ver
> [Vercel: dado de baja](#vercel-dado-de-baja-solo-redirige)). No vuelvas a publicar la página en
> otro sitio sin autorización del usuario.

## Enlaces

| Enlace | Qué es | Quién lo usa |
| --- | --- | --- |
| <https://eecc-api-production-c75cc0b1.up.railway.app> | **La aplicación**: la página y, en `/v1`, la API | Las personas usuarias. Es la dirección que se comparte |
| <https://app.atlasgo.pro> | La misma aplicación con el dominio propio: dominio personalizado de `eecc-api`. `/?acceso=entrar` (o `=registro`) abre la portada con el modal de acceso levantado | Las personas usuarias y el botón «Iniciar sesión» de la landing |
| <https://eecc-api-production-c75cc0b1.up.railway.app/health> | Comprobación de vida; responde `{"status":"ok"}` | Railway y quien diagnostica |
| <https://railway.com/workspace/domains> | DNS de `atlasgo.pro`, comprado en Railway: `@` y `www` (landing, proyecto `landing-atlas`), `app` (`eecc-api`), sus `_railway-verify*` y los de Resend (`resend._domainkey`, `send`, `rsend`, `_dmarc`). No tocar los que no son tuyos | Administración (cuenta Fortex) |
| <https://eecc.vercel.app> | Dirección vieja. Redirige a la aplicación (307), con la misma ruta | Nadie: solo sirve para no romper enlaces viejos |
| <https://github.com/Doarmfando/eecc> | El código (repositorio público). Se trabaja solo en `main` | Desarrollo |
| <https://railway.com/project/7f57796d-a4f5-4100-84c0-dfdf31f9c5a5> | Panel de Railway: servicios, variables, despliegues y registros | Administración (cuenta Fortex) |
| <https://vercel.com/fortexs-projects-e2e49ad4/eecc> | Panel del proyecto de Vercel que queda | Administración (cuenta Fortex) |

El worker y la base de datos no tienen dirección pública: solo se alcanzan dentro de la red privada
de Railway.

**Swagger (`/docs`) no existe en producción** desde el 2026-12-05: con `NODE_ENV=production` la API no
lo publica y `/docs` responde 404 (ver `src/common/http/api-docs.ts`). Para consultar la API, levántala
en local (`.\ejecutar.ps1`) y abre `/docs` allí.

## El mapa

Todo está en la cuenta **Fortex**, tanto en Railway como en Vercel. El código está en GitHub, en
`Doarmfando/eecc`.

```
GitHub: Doarmfando/eecc   (aquí se hace push, solo a main)
   │
   ├──► RAILWAY · cuenta Fortex · workspace "Fortex's Projects"   ← PRODUCCIÓN (la única)
   │      Proyecto "eecc" · entorno "production"
   │       ├─ eecc-api     página + API (una sola imagen, Dockerfile.api)
   │       │               https://eecc-api-production-c75cc0b1.up.railway.app
   │       ├─ eecc-worker  extracción de PDF (privado, Dockerfile.worker)
   │       └─ Postgres     base de datos (plugin, privado)
   │
   └──► VERCEL · cuenta Fortex · equipo "fortexs-projects-e2e49ad4" ← DADO DE BAJA
          Proyecto "eecc" · Root Directory: frontend
          https://eecc.vercel.app  →  redirige a Railway (frontend/vercel.json)
```

| Pieza | Dónde | Dirección | Cómo se despliega hoy |
| --- | --- | --- | --- |
| Página | Railway, dentro de `eecc-api` | `eecc-api-production-c75cc0b1.up.railway.app` | Con la API, en la misma imagen |
| API | Railway, `eecc-api` | La misma, en `/v1` | **Solo, con cada push a `main`** (ver abajo) |
| Worker | Railway, `eecc-worker` | Solo red privada (`eecc-worker.railway.internal:8000`) | **Solo, con cada push a `main`** |
| Base de datos | Railway, `Postgres` | Solo red privada | Plugin; las migraciones las aplica `eecc-api` al arrancar |
| Redirección vieja | Vercel, proyecto `eecc` | `eecc.vercel.app` | Ya no se despliega (ver abajo) |

### Por qué la página está dentro de `eecc-api`

`Dockerfile.api` compila `frontend/` y copia el resultado a `/app/public`. Con `STATIC_ROOT=/app/public`,
la API entrega la página en toda ruta que no sea `/v1`, `/health` ni `/docs` (este último solo existe fuera de producción). **No hay un servicio de
frontend aparte en Railway.** Por eso, si `eecc-api` no se despliega, los cambios del frontend tampoco
llegan a producción.

Página y API comparten origen a propósito: la cookie de sesión es `SameSite=Lax` y el navegador solo la
envía al mismo sitio. Detalle en [`railway.md`](railway.md).

## Cómo se despliega hoy

### Railway: se despliega solo con cada push a `main`

Desde el 2026-12-07, `eecc-api` y `eecc-worker` **tienen otra vez disparador en `main`**: cada push a
`main` construye y publica los dos servicios, y `eecc-api` aplica las migraciones al arrancar. Lo
reconectó el agente a pedido del usuario («primero despliégalo y luego hazlo automático»), justo después
de desplegar a mano `4146998` (Gratuito con marca de agua). Sin revisar «check suites»: no espera a que
pase ninguna verificación de GitHub.

Consecuencias que hay que tener presentes:

- **Lo que entra en `main` sale a producción.** Corre los chequeos antes del push, no después.
- **Los dos servicios se publican a la vez**, no primero el worker. Si un cambio necesita que el worker
  nuevo esté antes que la API (un campo nuevo del contrato que la API exige), súbelo en dos pushes:
  primero el del worker, y el de la API cuando el worker ya esté en `SUCCESS`.
- **Una migración se aplica sola.** Una destructiva necesita autorización antes del push, no del
  despliegue.

Historia: entre el 2026-11-26 y el 2026-12-07 no hubo disparador (lo quitó Codex, con autorización del
usuario, para subir la reestructuración comercial a `main` sin publicarla, «modo manual hasta el
lanzamiento»), y todo se desplegaba a mano.

Para comprobarlo:

```bash
railway environment config --json   # source.repo con "branch": "main" = con disparador
railway api 'query($p:String!,$e:String!,$s:String!){ deploymentTriggers(projectId:$p, environmentId:$e, serviceId:$s){ edges { node { branch } } } }'   --raw-var p=<proyecto> --raw-var e=<entorno> --raw-var s=<servicio>   # edges vacío = sin disparador
railway deployment list -s eecc-api --json   # qué commit corre producción (meta.commitHash)
```

Despliegue a mano, si hace falta (por ejemplo, para publicar el worker antes que la API): desde una copia
limpia del commit, para que no suba nada que esté fuera de Git.

```bash
git archive <sha> | tar -x -C <carpeta-temporal>
# desde esa carpeta, en PowerShell (en git-bash, `railway up .` falla con "prefix not found"):
railway up -p <proyecto> -e production -s eecc-worker --detach   # primero el worker, si cambió
railway up -p <proyecto> -e production -s eecc-api --detach
```

Para volver al modo manual, desconecta la rama en los dos servicios: en el panel, en *Settings → Source*
de cada servicio. **Pide autorización antes** y regístralo aquí: la última vez no quedó escrito y una
persona del equipo creyó que su push «no funcionaba».

### Vercel: dado de baja, solo redirige

El 2026-12-05, con autorización del usuario, se quitó la copia de Vercel. `frontend/vercel.json` ya no
compila una página que se use ni reenvía `/v1`: redirige **toda** ruta a la misma ruta en Railway, con
un 307 (temporal, para poder revertirlo). Así los enlaces viejos a `eecc.vercel.app` siguen
funcionando y nadie ve una versión distinta de la real. Además, `"git": {"deploymentEnabled": false}`
evita que Vercel despliegue con cada push.

Lo que falta, y necesita sesión de Vercel de la cuenta Fortex (el agente no la tiene): borrar el
proyecto `eecc` en el panel de Vercel. Al borrarlo, `eecc.vercel.app` deja de existir y los enlaces
viejos dan error en vez de redirigir. Es opcional.

Para comprobar la redirección:

```bash
curl -sI https://eecc.vercel.app/saldo   # 307, Location: https://eecc-api-production-…/saldo
```

**Si cambia el dominio de `eecc-api`**, cambia también el destino en `frontend/vercel.json` (y quita
temporalmente `deploymentEnabled: false` para que se publique), o la redirección apuntará a un dominio
que no existe.

Historia: hasta el 2026-12-05 Vercel servía una copia completa de la página y reenviaba `/v1` a
Railway; cómo se montó está en [`vercel.md`](vercel.md). Las desventajas que llevaron a quitarla
(límite de tamaño de las subidas por el reenvío, bloqueo de commits de colaboradores en el plan
Hobby, un salto más por petición, y cambios que se veían en una copia y no en la otra) siguen
valiendo si alguien propone volver a usarla.
