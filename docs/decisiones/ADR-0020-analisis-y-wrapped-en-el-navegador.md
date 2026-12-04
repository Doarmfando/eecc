# ADR-0020: Análisis por descripción y Wrapped se calculan en el navegador

- Estado: Aceptada
- Fecha: 2026-12-03
- Amplía: [ADR-0010](ADR-0010-centro-financiero-lee-los-csv-publicados.md)

## Contexto

El Centro Financiero gana una vista «Análisis» y un resumen anual («Wrapped»). No hay tabla de movimientos: se leen los CSV
publicados, ya autorizados por persona y trabajo, y la API exige la función `FINANCIAL_CENTER` para listar esos documentos.
Cada persona conserva un número limitado de documentos (ADR-0007, cupo global).

## Decisión

- La agregación vive en el frontend (`features/financial-center/analysis.ts`) sobre las filas del `ledger`; Panel, Análisis y
  Wrapped la comparten. No hay endpoint, tabla ni migración nuevos. Con el volumen actual agregar es lineal (30 000 filas en
  milisegundos en pruebas) y se pagina lo que se pinta.
- Agrupación por descripción normalizando solo espacios y mayúsculas; tildes, números y referencias distinguen. Sin categorías
  nuevas. Importes en centavos enteros y una moneda por vez.
- Se reutilizan las reglas de duplicados del `ledger`: las copias exactas se apartan; las posibles repeticiones de documentos
  superpuestos se cuentan y se avisan, no se borran.
- El Wrapped usa el año de la fecha del movimiento, declara siempre los meses cubiertos y no estima lo que falta.
- La exportación PNG (1080×1920) se dibuja en un canvas del navegador, sin librerías nuevas ni envío de datos. Por defecto no
  incluye descripciones; al incluirlas se enmascaran números y correos y se advierte que pueden contener nombres.

## Consecuencias

- El resumen anual solo cubre los documentos que la persona conserva y tiene marcados. Un año completo con varias cuentas
  puede no caber en el cupo.
- Los totales de Análisis salen de las filas listadas; la tarjeta del Panel usa los totales que declara el documento. En un
  documento que no cuadra pueden diferir (ya se señala en «Avisos»).
- El enmascarado no reconoce nombres de personas: por eso incluir descripciones es opcional y con vista previa.

## Pendiente de decisión comercial

El Wrapped queda dentro de `FINANCIAL_CENTER`, sin regla nueva. Si debe ofrecerse aparte (por ejemplo, gratis como gancho o solo
en una membresía), lo decide el responsable del producto y requerirá una función nueva en el catálogo.

## Criterio de revisión

El mismo de ADR-0010: si se necesita comparar años o buscar en documentos ya borrados por el cupo, habrá que persistir
movimientos y agregar en el backend.
