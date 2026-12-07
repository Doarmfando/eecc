# Recursos de los exportadores

- `marca-de-agua-atlas.png`: marca de agua de ATLAS (logotipo repetido, fondo transparente,
  1414 x 2000, proporción A4 vertical). La entregó el usuario el 2026-12-07.

  Se usa cuando la API manda `watermark_above_pages` (las páginas gratis que le quedan a un
  Gratuito) y el documento trae más páginas que eso: el Excel sale con la marca reducida a
  707 x 1000 y repetida en mosaico **encima** de los datos de todas las hojas, y no se publica
  CSV (el texto no puede llevar la marca). La marca forma parte de la identidad del trabajo, así
  que un resultado con marca y uno limpio del mismo PDF nunca se comparten. Ver
  `exporters/xlsx_writer.py` y `api/app.py`.
