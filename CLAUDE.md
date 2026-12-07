# Contexto para agentes de IA

Este archivo lo cargan automáticamente los agentes que trabajan en este repositorio. Es un enrutador, no la fuente de las reglas.

## Lee esto antes de tocar código

**[`AGENTS.md`](AGENTS.md) es la fuente normativa.** Léela completa: contiene reglas no negociables sobre datos financieros, límites entre capas y criterios de finalización. No es orientativa.

Después:

- [`README.md`](README.md) — qué es el proyecto y cómo está montado.
- [`EJECUTAR.md`](EJECUTAR.md) — cómo levantarlo (`.\instalar.ps1` y `.\ejecutar.ps1`).
- [`docs/README.md`](docs/README.md) — índice de toda la documentación.
- [`docs/bitacora/README.md`](docs/bitacora/README.md) — qué se hizo últimamente y por qué.
- [`docs/roadmap/tareas-en-curso.md`](docs/roadmap/tareas-en-curso.md) — **lista viva de tareas pedidas**. Léela al empezar y marca lo que termines.
- [`docs/roadmap/entrega-claude-atlas-eecc.md`](docs/roadmap/entrega-claude-atlas-eecc.md) — estado de la reestructuración comercial y punto exacto para retomarla.

## Lo mínimo que hay que saber

- El proyecto convierte **estados de cuenta bancarios** en PDF a XLSX/CSV validados. No es un conversor genérico y no debe evolucionar hacia uno.
- Tres piezas: `backend/pdf-worker` (Python, todo lo que sabe de PDF), `backend/api-backend` (NestJS, autoriza y orquesta, **nunca abre un PDF**) y `frontend` (React).
- **PostgreSQL es obligatorio**: es la única persistencia. El modo sin base de datos se retiró; ver [`ADR-0006`](docs/decisiones/ADR-0006-postgresql-como-unica-persistencia.md).
- Cada persona conserva solo sus 3 documentos más recientes (`RETAINED_STATEMENTS_PER_USER`); los anteriores se borran enteros al subir uno nuevo. Ver [`ADR-0007`](docs/decisiones/ADR-0007-cupo-de-documentos-por-persona.md).
- Las personas entran con usuario y contraseña, y la sesión es una cookie `httpOnly` con token opaco en la tabla `sessions`. Las altas las hace un administrador; no hay registro abierto. Ver [`ADR-0005`](docs/decisiones/ADR-0005-identidad-de-usuarios-y-sesiones.md).
- Nunca guardes una contraseña en claro ni la registres: se derivan con `scrypt` en `modules/auth/password-hash.ts`.
- Los importes se manejan con `Decimal`, nunca con coma flotante.
- **Se trabaja solo en `main`.** No crees ramas: commit y push directo a `main`, con `git fetch` y rebase antes, porque otra persona también sube a `main`. Lo pidió el usuario el 2026-12-05.
- **Producción está en Railway (cuenta Fortex), y solo ahí.** La aplicación es <https://eecc-api-production-c75cc0b1.up.railway.app>: el propio servicio `eecc-api` sirve la página y la API (no hay un servicio de frontend aparte). Desde el 2026-12-07, **cada push a `main` despliega solo** `eecc-api` y `eecc-worker` (a la vez) y aplica las migraciones: corre los chequeos antes del push. La copia del frontend en Vercel se dio de baja el 2026-12-05: `eecc.vercel.app` solo redirige a Railway. No publiques la página en otro sitio sin autorización. Enlaces y pasos en el [mapa de producción](docs/despliegue/README.md); léelo antes de desplegar o de tocar `Dockerfile.api`, `frontend/vercel.json` o Railway/Vercel.
- Los documentos de `referencias/` pueden contener **información financiera real**. No los abras salvo que la tarea lo exija, y nunca los pongas en registros ni los envíes a servicios externos. Para pruebas hay generadores sintéticos en `backend/pdf-worker/tests/support/`.

## Antes de dar una tarea por terminada

```powershell
cd backend\api-backend;  npm run check        # tipos, ESLint, Prettier, Prisma y pruebas
cd backend\pdf-worker;   .\scripts\check.ps1  # pytest con cobertura, Ruff y mypy
```

Y si el cambio fue material, actualiza [`docs/bitacora/README.md`](docs/bitacora/README.md); si cambiaste una decisión duradera, añade un ADR en [`docs/decisiones/`](docs/decisiones/).
