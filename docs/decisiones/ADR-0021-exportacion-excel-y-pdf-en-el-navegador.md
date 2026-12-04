# ADR-0021: La Tabla del Centro Financiero exporta Excel y PDF en el navegador

- Estado: Aceptada
- Fecha: 2026-12-04
- Amplía: [ADR-0010](ADR-0010-centro-financiero-lee-los-csv-publicados.md) y [ADR-0020](ADR-0020-analisis-y-wrapped-en-el-navegador.md)

## Contexto

La persona necesita entregar los movimientos que está viendo (con sus filtros) en Excel y en un PDF presentable, opcionalmente
con su propio logotipo, que no debe salir de su equipo.

## Decisión

- Todo se genera en el navegador, en `features/financial-center/export/`. Sin cambios de API, base ni membresías; la vista sigue
  bajo `FINANCIAL_CENTER`.
- `export-data.ts` arma un único modelo con las filas filtradas y ordenadas de la Tabla (sin paginar). Totales y subtotales salen
  de esas filas con las funciones del `ledger`; las advertencias son las que tocan sus documentos y cuentas.
- Dependencias nuevas, todas MIT y cargadas solo al exportar:

  | Paquete | Uso | Carga diferida (min / gzip) |
  | --- | --- | --- |
  | `exceljs` 4.4.0 | XLSX con estilos, formatos, inmovilizado y autofiltro | ~944 kB / 273 kB |
  | `jspdf` 4.2.1 + `jspdf-autotable` 5.0.9 | PDF con texto real, tablas y encabezado repetido | ~429 kB / 141 kB |

  Se descartó escribir XLSX/PDF a mano (mucho código de formato propio) y la edición comunitaria de SheetJS (sin estilos).
  `exceljs` no publica versiones desde 2024 y arrastra `uuid` y `brace-expansion` con avisos de `npm audit`; son dependencias de su
  variante para Node (la web usa su paquete precompilado) y no procesan entrada ajena aquí: solo se escriben libros.
- Fórmulas: los textos van como cadenas y, si empiezan con `= + - @` o tabulación, llevan un apóstrofo inicial.
- PDF con las fuentes estándar (Latin-1); lo irrepresentable se sustituye por «?» y el reporte lo dice. En vertical, periodo,
  cuenta y origen pasan a una segunda línea de la descripción.
- Logotipo: PNG, JPG o WebP reconocidos por contenido, ≤ 2 MB, de 16 a 4000 px por lado; se reescala a 900 px como máximo y se
  incrusta como PNG. Vive solo en el estado del diálogo: no se envía, no se guarda y no se registra.

## Consecuencias

- La generación ocurre en el hilo principal: con miles de filas la pestaña se detiene unos segundos.
- El detalle de las observaciones por fila está en el Excel; el PDF las marca con «(*)».

## Criterio de revisión

Si los volúmenes crecen (decenas de miles de filas), mover la generación a un Web Worker.
