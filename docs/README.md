# Índice de documentación

La documentación se organiza por propósito:

- [`contexto/README.md`](contexto/README.md): inventario y lectura del prototipo real.
- [`contexto/conversiones-legacy.md`](contexto/conversiones-legacy.md): rutas y contratos PDF/XLSX/CSV que deben caracterizarse.
- [`arquitectura/README.md`](arquitectura/README.md): límites, flujo, estados y contratos.
- [`arquitectura/monedas.md`](arquitectura/monedas.md): monedas admitidas (soles y dólares), su formato y cómo se detectan.
- [`tecnologias/README.md`](tecnologias/README.md): stack oficial y criterios para dependencias.
- [`_base_de_datos.md`](_base_de_datos.md): PostgreSQL, Prisma, modelo lógico, seguridad, migraciones y retención.
- [`calidad/fallos-y-trampas.md`](calidad/fallos-y-trampas.md): riesgos confirmados o previstos.
- [`calidad/patrones-de-solucion.md`](calidad/patrones-de-solucion.md): método de solución y autoaprendizaje.
- [`manuales/usuario.md`](manuales/usuario.md) y [`manuales/administracion.md`](manuales/administracion.md): cómo se usa cada pantalla, para quien convierte y para quien administra cuentas, cobros y precios.
- [`comercial/README.md`](comercial/README.md): **modelo comercial**: los cuatro productos, precios sembrados y condiciones, escenarios, posicionamiento, rentabilidad preliminar y cómo se evita el abuso de la prueba gratuita.
- [`comercial/pruebas.md`](comercial/pruebas.md): matriz de las 28 pruebas obligatorias del modelo comercial, qué prueba cubre cada escenario y cómo se corren las que necesitan PostgreSQL.
- [`despliegue/README.md`](despliegue/README.md): **mapa de producción**: qué está en Railway y qué en Vercel (el frontend está duplicado), cómo se despliega hoy cada pieza y cómo quitar una de las dos copias.
- [`despliegue/railway.md`](despliegue/railway.md): base de datos y backend en Railway, y qué queda pendiente antes de abrirlo.
- [`despliegue/vercel.md`](despliegue/vercel.md): el frontend en Vercel, y por qué debe reenviar `/v1` en vez de llamar a la API directamente.
- [`bitacora/README.md`](bitacora/README.md): registro cronológico de trabajo.
- [`decisiones/README.md`](decisiones/README.md): decisiones arquitectónicas (ADR).
- [`roadmap/README.md`](roadmap/README.md): orden recomendado de implementación.

Los documentos describen tanto el estado actual como el objetivo. Cada afirmación debe distinguir claramente entre “existente”, “decidido” y “propuesto”.
