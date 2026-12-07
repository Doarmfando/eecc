# ADR-0022: El Historial no ofrece borrar, vaciar ni elegir qué reemplazar

- Estado: Aceptada
- Fecha: 2026-12-07
- Revisa: [ADR-0014](ADR-0014-elegir-que-documento-reemplazar.md) (la interfaz ya no pregunta cuál
  reemplazar) y [ADR-0017](ADR-0017-vigencia-de-la-membresia-y-borrado-del-historial.md) (la
  interfaz ya no ofrece borrar). La API no cambia.

## Contexto

Con los planes nuevos del 2026-12-07, el usuario pidió quitar «Reemplazar y eliminar documentos del
historial». Primero se quitó solo el texto de la tarjeta de Personal en *Planes y precios*. Al
preguntarle si también se quitaban las funciones, respondió que bastaba con que ya no se vieran, y
eligió ocultar todo, también la elección de qué reemplazar al llegar al cupo.

## Decisión

La interfaz deja de mostrar:

- el botón de borrar de cada fila del Historial y «Vaciar historial»;
- «Borrar este documento» en el resultado de una conversión;
- el diálogo que, con el cupo lleno, preguntaba qué documento reemplazar.

Al llegar al cupo, la carga se envía sin `replaceStatementId` y la API retira el documento más
antiguo, como en ADR-0007. El aviso del Historial lo sigue diciendo antes de subir («al procesar el
siguiente se borra el más antiguo»), y después de subir se avisa qué se retiró.

La API conserva `DELETE /v1/statements`, `replaceStatementId` y la auditoría: es un cambio solo de
pantalla. Descartar un resultado con discrepancias (§14) sigue borrando ese documento, porque es
parte de revisar la conversión y no del Historial.

## Alternativas consideradas

- **Quitar solo el texto de *Planes y precios*:** era lo hecho primero; el usuario pidió más.
- **Quitar también las rutas de la API:** no se pidió («basta con que no se vean») y cerraría la
  vuelta atrás.
- **Bloquear la carga con el cupo lleno:** dejaría a la persona sin poder convertir.

## Consecuencias

- La persona ya no puede borrar un estado de cuenta por su cuenta antes de que salga por el cupo.
  Si lo pide, lo hace soporte o se elimina la cuenta.
- Con el cupo actual (`RETAINED_STATEMENTS_PER_USER`, 3 en producción) el cuarto documento retira
  el primero sin preguntar. Subir el cupo es una variable de `eecc-api` en Railway y ocupa más
  disco en el volumen.
- Los componentes `DeleteStatementsDialog` y `ReplaceStatementDialog` y `replaceableStatements` se
  borraron del frontend. Para volver atrás, revertir el commit que introduce este ADR.

## Criterio de revisión

Revisar si una persona necesita borrar sus documentos por privacidad, o si el cupo de 3 resulta
corto ahora que no se elige cuál sale.
