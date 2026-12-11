# Modelo comercial de ATLAS

Qué se vende, a cuánto, a quién se le habla y cuánto cuesta producirlo. Las decisiones técnicas
están en [ADR-0019](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md); aquí va la
parte de negocio que pide la sección 17 del prompt maestro de la reestructuración comercial
(resumido en §21 de [`tareas-en-curso.md`](../roadmap/tareas-en-curso.md)).

> **La fuente de verdad de precios y condiciones es la base de datos**, no este documento. Se
> editan en la app, en *Planes y membresías* (permiso `PLANS_MANAGE`), sin desplegar. Las cifras
> de abajo son las que sembró la migración `20261126142345_catalogo_comercial`. Si alguien las
> cambia desde la app, este documento queda desactualizado en las cifras, no en las reglas.

## Estado

- Recargas y Profesional se pueden registrar y consumir en producción desde el 2026-12-04.
- **ATLAS Personal existe, pero está retirado** (`is_active = false`) hasta el corte de las cuentas
  existentes (etapa 6, [informe](../roadmap/migracion-a-personal.md)). Hasta entonces, las
  cuentas siguen en sus planes heredados (Gratuito, Básica, Especial, Atlas).
- No hay pasarela de pagos: todo cobro se confirma a mano (Yape) y lo registra un administrador.
- Las 28 pruebas obligatorias del prompt maestro, y qué prueba cubre cada una:
  [`pruebas.md`](pruebas.md).

## Los cuatro productos

Una sola cuenta para todos, sin preguntar profesión. La cuenta tiene **una membresía** (Gratuito o
Personal), que decide qué vistas ve, y **cualquier número de compras de saldo** (Recargas,
Profesional), que solo suman páginas.

| Producto | Tipo | Precio sembrado | Páginas | Vigencia | Vistas que habilita |
| --- | --- | ---: | ---: | --- | --- |
| ATLAS Gratuito | Membresía | S/0.00 | 3, una sola vez | No vence | Solo convertir y descargar |
| ATLAS Personal | Membresía | S/19.90 al mes | 50 por periodo | El periodo (desde la activación o renovación) | Historial, Centro Financiero, Calendario Financiero |
| ATLAS Recargas | Saldo, por página | S/0.15 por página, mínimo 20 (S/3.00) | Las compradas | 90 días desde el registro | Ninguna |
| ATLAS Profesional 500 | Saldo, paquete | S/29.90 | 500 | 90 días | Ninguna |
| ATLAS Profesional 2000 | Saldo, paquete | S/59.90 | 2,000 | 90 días | Ninguna |
| ATLAS Profesional 6000 | Saldo, paquete | S/89.90 | 6,000 | 90 días | Ninguna |

Condiciones que no dependen de las cifras:

- La recarga se cobra exacta por página, sin redondear: 23 páginas son S/3.45. Antes de confirmar,
  la cotización sugiere el paquete Profesional si sale más barato.
- Cada compra es un lote aparte con su propio vencimiento. Comprar otra no mueve el vencimiento de
  las anteriores, y consumir no lo cambia.
- Las páginas se gastan primero de lo que vence antes (FEFO). Ver
  [«Saldo en lotes y consumo FEFO»](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md#saldo-en-lotes-y-consumo-fefo).
- Las páginas no usadas de un periodo de Personal o de una compra caducan con su lote.
- Cancelar la renovación de Personal no corta lo ya pagado. Al vencer Personal se cierran sus
  vistas, pero se conservan las páginas vigentes de Recargas y Profesional.
- Borrar o reemplazar documentos del historial nunca devuelve páginas.
- Profesional no desbloquea las vistas de Personal.

## Escenarios que el sistema admite

| Escenario | Membresía | Saldo adicional |
| --- | --- | --- |
| Usuario gratuito | Gratuito | Ninguno |
| Usuario Personal | Personal | Ninguno |
| Usuario por consumo | Gratuito | Recargas |
| Usuario Profesional | Gratuito | Paquetes Profesional |
| Usuario combinado | Personal | Recargas |
| Usuario combinado profesional | Personal | Paquetes Profesional |
| Usuario integral | Personal | Recargas y paquetes Profesional |

Ejemplo de saldo: Personal (50) + Profesional 500 + una recarga de 20 = 570 páginas disponibles,
cada una con su vencimiento.

## Posicionamiento

ATLAS no se presenta solo como un convertidor de PDF a Excel.

| Producto | Mensaje | Objetivo | Qué vende |
| --- | --- | --- | --- |
| Gratuito | «Conoce lo que ATLAS puede hacer por ti.» | Captar y demostrar el producto | El valor del producto |
| Personal | «Entiende tu dinero. Controla tus finanzas.» | Educación financiera, orden de gastos e ingresos, fidelizar con la suscripción | Control financiero |
| Recargas | «Paga únicamente por la capacidad adicional que necesitas.» | Flexibilidad sin cambiar de membresía | Capacidad |
| Profesional | «Procesa más documentos en menos tiempo.» | Productividad y procesamiento masivo | Productividad |

Propuesta general: **«Una sola cuenta. Diferentes necesidades. Total libertad para elegir.»**

La vista *Planes y precios* presenta los productos con estos mensajes; ATLAS Personal se ofrece desde
el 2026-12-11. No hay página *Mi saldo* (se quitó a pedido del usuario): las páginas que quedan se ven al
convertir, y los precios de recargas y suscripciones se coordinan por el número de contacto
(`SUPPORT_PHONE`).

## Rentabilidad preliminar

Estimación del responsable del producto, con una muestra de producción:

- Desde el 17 de noviembre de 2026: 1,600 páginas registradas.
- Consumo observado en Railway: US$1.07, a S/3.47 por dólar = S/3.7129.
- Costo promedio observado: S/0.00232056 por página.

| Producto | Páginas | Precio | Costo estimado | Excedente preliminar | Margen preliminar |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gratuito | 3 | S/0.00 | S/0.01 | −S/0.01 | No aplica |
| Personal | 50 | S/19.90 | S/0.12 | S/19.78 | 99.42% |
| Recarga mínima | 20 | S/3.00 | S/0.05 | S/2.95 | 98.45% |
| Profesional 500 | 500 | S/29.90 | S/1.16 | S/28.74 | 96.12% |
| Profesional 2000 | 2,000 | S/59.90 | S/4.64 | S/55.26 | 92.25% |
| Profesional 6000 | 6,000 | S/89.90 | S/13.92 | S/75.98 | 84.51% |

Los márgenes salen de los valores sin redondear.

**No es utilidad neta.** La muestra puede estar afectada por el borrado histórico de registros de
procesamiento, y el consumo de Railway incluye recursos que no son la conversión. Falta separar
costos fijos y variables y sumar: infraestructura fija, CPU, memoria, almacenamiento, tráfico,
base de datos, autenticación, Centro Financiero y Calendario, procesamientos fallidos, comisiones
de una futura pasarela, impuestos, marketing, soporte, mantenimiento y desarrollo.

En la app, el panel comercial (*Administración → Comercial*) estima costos y márgenes solo si se
configura `COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE` en `eecc-api`. Hoy está vacía, así que el panel
no muestra márgenes.

## Prueba gratuita y abuso

El prompt pide «mecanismos razonables para prevenir el abuso de la prueba gratuita». Hoy:

- **Registro abierto con código por correo** desde el 2026-12-10
  ([ADR-0024](../decisiones/ADR-0024-registro-abierto-con-codigo-por-correo.md)). La cuenta solo nace al
  escribir el código que llega al correo; los alias del mismo buzón (`+etiqueta`, puntos de Gmail) cuentan
  como una sola persona; hay límites de códigos por correo (60 s entre envíos, 5 por hora) y de solicitudes y
  cuentas por conexión (10 por hora, 5 cuentas al día). Con buzones distintos, una persona todavía puede
  repetir la prueba: los límites lo frenan, no lo impiden. `SIGNUP_ENABLED=false` lo cierra al instante.
- **Los dominios de correo** (`ALLOWED_EMAIL_DOMAINS`) solo limitan las altas de un administrador; el
  registro abierto admite cualquiera.
- **La prueba es una por persona.** Es un lote `TRIAL` único por persona y organización
  (`period_key = 'TRIAL'`), y `trial_used_at` no vuelve a nulo aunque la persona cambie de plan y
  regrese a Gratuito.
- **Cada PDF tiene un tope técnico de páginas** (`max_pages_per_document`), independiente del saldo.
- **Después de la prueba, solo con marca de agua.** Un Gratuito que gastó sus páginas sigue
  convirtiendo PDF de hasta `FREE_WATERMARK_MAX_PAGES` (5) páginas, con el Excel cubierto por la
  marca de ATLAS, sin CSV y sin descontar
  ([ADR-0023](../decisiones/ADR-0023-gratuito-con-marca-de-agua.md)). No sirve como entregable final,
  así que no reemplaza a comprar páginas.

**Cuándo revisar esto:** si se ven altas en serie, bloquear dominios de correos desechables y bajar los
límites de `SIGNUP_LIMITS`; si hiciera falta más, pedir un dato que cueste repetir (p. ej. un teléfono).
