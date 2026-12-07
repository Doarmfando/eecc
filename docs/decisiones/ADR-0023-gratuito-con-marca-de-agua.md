# ADR-0023: El Gratuito convierte con marca de agua cuando pasa sus páginas gratis

- Estado: Aceptada
- Fecha: 2026-12-07
- Revisa: [ADR-0018](ADR-0018-cobro-por-paginas-acumuladas-y-tope-tecnico.md) (la reserva ya no
  rechaza a un Gratuito con `TRIAL_ALREADY_USED`), [ADR-0019](ADR-0019-modelo-comercial-de-cuatro-productos.md)
  (la prueba sigue siendo un lote `TRIAL` único, pero gastarla ya no cierra la conversión) y
  [ADR-0003](ADR-0003-csv-derivado-del-resultado-validado.md) (un resultado con marca no publica CSV).

## Contexto

Hasta ahora, un Gratuito que gastaba sus 3 páginas de prueba no podía convertir nada más: la reserva
respondía `TRIAL_ALREADY_USED` antes de llamar al worker, y un PDF más largo que lo que le quedaba
se rechazaba con `PDF_PAGE_LIMIT_EXCEEDED`. El usuario pidió que el Gratuito acepte un archivo con más
páginas que su saldo y entregue el resultado con una marca de agua de ATLAS, y entregó la imagen
(`backend/pdf-worker/src/statement_worker/exporters/recursos/marca-de-agua-atlas.png`). Quedaban por
decidir cuántas páginas consume ese caso, si se procesa el documento entero y dónde va la marca en el
Excel y en el CSV.

## Decisión

Un Gratuito **vigente** cuyo PDF pasa las páginas gratis que le quedan lo convierte igual:

- **Hasta `FREE_WATERMARK_MAX_PAGES` páginas** (5 por defecto; variable de `eecc-api`, entre 1 y 100).
  Si el tope técnico por PDF de su plan es menor, manda ese. Un PDF más largo se rechaza con
  `PDF_PAGE_LIMIT_EXCEEDED`, para que nadie convierta documentos grandes sin pagar. La sesión lo
  publica como `freeWatermarkMaxPages`, para que la interfaz lo avise antes de subir.
- **Se procesa el documento entero**, no solo las páginas que le quedaban.
- **El Excel sale cubierto por la marca en cada hoja**: la imagen, reducida a 707 x 1000 y con
  paleta corta, se repite en mosaico **encima** de todo el rango usado. Las imágenes flotan sobre la
  hoja y no cambian ningún valor, así que la verificación del libro compara las mismas celdas.
- **No se publica CSV**: es texto y no puede llevar la marca.
- **No descuenta páginas**: no se registra `PageConsumptionEntry` y la reserva, si la hubo, se libera
  sin consumir. El intento queda con `job_attempts.watermarked = true` (migración
  `20261207020000_resultado_con_marca_de_agua`) y la respuesta lleva `watermarked: true`.

Cómo se reparte entre las capas:

- **La API decide** quién lleva marca y desde cuántas páginas. La reserva aparta lo que le queda
  (`techo`) y manda al worker `max_pages = max(techo, tope con marca)` y
  `watermark_above_pages = techo`. Sin páginas libres no aparta nada y manda
  `watermark_above_pages = 0`: todo sale con marca. Los planes de pago nunca reciben
  `watermark_above_pages`, y un Gratuito vencido sigue rechazándose con `MEMBERSHIP_EXPIRED`.
  `TRIAL_ALREADY_USED` ya no sale de la reserva.
- **El worker solo cuenta**: si el PDF trae más páginas que `watermark_above_pages`, exporta el Excel
  con marca y sin CSV, y responde `watermarked: true`. Si pdfium no puede contar las páginas, marca
  por seguridad. La marca entra en la identidad del trabajo, así que un resultado con marca y uno
  limpio del mismo PDF nunca se comparten; los trabajos ya publicados no cambian de identidad.
- **Clave de idempotencia propia**: el resultado con marca se guarda con la clave del documento más
  `:marca`. Si la persona compra páginas después, el mismo PDF busca la clave sin marca, no encuentra
  nada y se convierte limpio (y entonces sí descuenta). Repetir el mismo PDF todavía con marca devuelve
  el anterior sin registrar otro.
- **Un resultado limpio por encima de lo apartado no se registra**: si el worker devuelve un Excel sin
  marca con más páginas que `watermark_above_pages` (un worker anterior a este cambio, o un fallo), la
  API lo descarta, libera la reserva y responde `PDF_PAGE_LIMIT_EXCEEDED`. Así nunca se entrega gratis
  un resultado limpio. Por eso se despliega primero el worker y después la API.

## Alternativas consideradas

- **Seguir rechazando con `TRIAL_ALREADY_USED`:** era lo vigente; el usuario pidió lo contrario.
- **Descontar las páginas gratis que le quedaban y marcar solo el resto:** obliga a partir el
  documento y a explicar un resultado mitad limpio, mitad con marca. Se eligió no consumir nada: el
  resultado con marca no sirve como entregable final.
- **Poner la marca como fondo de la hoja:** openpyxl no escribe imágenes de fondo y Excel no las
  imprime; encima de las celdas se ve siempre.
- **Marcar también el CSV (una columna o una fila de texto):** se quita con un clic y rompe a quien lo
  importa. Se prefirió no publicarlo.
- **Sin tope de páginas con marca:** convertiría documentos grandes gratis; 5 páginas bastan para un
  estado de cuenta típico de prueba.

## Consecuencias

- Un Gratuito ya no se queda sin poder convertir: siempre puede probar con documentos cortos, aunque
  con marca. La interfaz debe avisarlo antes de subir y en el resultado (pendiente en §25).
- Convertir con marca usa CPU del worker sin cobro. El tope de 5 páginas y el cupo de 3 documentos
  guardados lo acotan; si se abusa, se baja `FREE_WATERMARK_MAX_PAGES` sin desplegar código.
- Un resultado con marca ocupa uno de los 3 documentos guardados, como cualquier otro.
- El texto de `TRIAL_ALREADY_USED` sigue en la interfaz por si una versión anterior de la API lo emite;
  ya no aparece en el uso normal.

## Criterio de revisión

Revisar si se abre el registro público (más altas = más conversiones gratis con marca), si el costo
del worker sube por conversiones con marca, o cuando exista el panel para decidir cuándo y dónde va la
marca (pedido a futuro en §25).
