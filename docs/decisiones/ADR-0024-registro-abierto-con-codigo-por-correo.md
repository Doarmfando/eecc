# ADR-0024: Registro abierto con código por correo y portada sin herramientas

- Estado: Aceptada
- Fecha: 2026-12-10
- Reemplaza en parte: [ADR-0005](ADR-0005-identidad-de-usuarios-y-sesiones.md) («no existe registro
  abierto»). Las altas de un administrador siguen igual.
- Relacionadas: [ADR-0019](ADR-0019-modelo-comercial-de-cuatro-productos.md) (Gratuito como prueba única),
  [ADR-0023](ADR-0023-gratuito-con-marca-de-agua.md) (después de la prueba, con marca de agua).

## Contexto

El producto se va a vender por usuario. Hasta ahora toda la aplicación exigía sesión, pero las cuentas solo
las creaba un administrador después de que la persona escribiera por WhatsApp. El responsable del producto
pidió (2026-12-10):

- que la aplicación se presente como uso gratuito y sin herramientas a quien llega sin cuenta;
- que obligue a crear un usuario antes de usarla, sea Gratuito o de pago;
- que la verificación sea con **código por correo** (elegido frente a «al instante con límites» y
  «aprobación de un admin»);
- que sin sesión se vea la vista para cargar un estado de cuenta y que, al intentarlo, se pida registrarse o
  iniciar sesión;
- que el login se rediseñe para este caso como **modal**, porque aparece encima de una acción que interrumpe.

`comercial/README.md` ya advertía que abrir el registro exige como mínimo verificar el correo, limitar las
altas por origen y detectar varias cuentas de la misma persona: si no, cada alta repite la prueba gratuita.

## Decisión

### La cuenta nace al verificar el código

- `POST /v1/auth/signup` (nombre, correo y contraseña) guarda una **solicitud** en `signup_requests` y envía
  un código de 6 dígitos. La contraseña se guarda ya derivada con `scrypt` y el código solo como SHA-256 junto
  al id de la solicitud.
- `POST /v1/auth/signup/verify` (correo y código) crea la cuenta y abre la sesión con la misma cookie que el
  login. Hasta entonces no existe fila en `users`, así que nadie aparta el correo de otra persona sin tener su
  buzón.
- Pedir otro código con el mismo correo reemplaza el anterior y los datos: no se crea nada nuevo.
- El código vence a los **15 minutos**, es de un solo uso y caduca tras **5 intentos** equivocados. Los
  intentos se anotan fuera de la transacción que crea la cuenta, para que el rechazo no los deshaga.
- `GET /v1/auth/signup` dice si el registro está abierto y cuántas páginas trae la prueba (del catálogo).

### Qué recibe la cuenta nueva

Rol **Usuario** (`MEMBER`) y plan **Gratuito**, **sin vencimiento**: la prueba es única y, gastada, convierte
con marca de agua (ADR-0023). Entra en la organización de `SIGNUP_ORGANIZATION_ID` o, vacía, en la activa más
antigua (la única en un despliegue normal), y los administradores la ven en *Usuarios* para venderle un plan
como hasta ahora. El alta se audita como `member.created` con `source: 'signup'`, la misma acción que cuenta
el panel comercial.

### Contra el abuso de la prueba

- **Un buzón, una cuenta.** Se compara el correo sin alias (`+etiqueta` en cualquier dominio; además, sin
  puntos y con `googlemail.com` igual a `gmail.com` en Gmail). `ana.perez+x@gmail.com` cuenta como la cuenta
  de `anaperez@gmail.com`.
- **Sin revelar qué correos existen.** Un correo que ya tiene cuenta recibe la misma respuesta de la API, pero
  le llega un aviso con cómo entrar en vez del código.
- **Límites** (constantes en `SIGNUP_LIMITS`): 60 s entre códigos y 5 por hora al mismo correo; 10
  solicitudes por hora y 5 cuentas por día desde una misma conexión. La conexión se guarda como HMAC de la IP
  con `FINGERPRINT_SECRET`, nunca la IP. Pasarse responde `429 SIGNUP_RATE_LIMITED` con los segundos de espera.
- **Dominios:** el registro admite cualquier dominio. `ALLOWED_EMAIL_DOMAINS` sigue rigiendo solo las altas y
  los cambios de correo que hace un administrador.
- **Interruptor:** `SIGNUP_ENABLED=false` cierra el registro al instante, sin desplegar código.

### Envío del correo

Por la API HTTP de **Resend**, sin librería nueva (`fetch`). Al proveedor solo llegan el destinatario y el
texto del correo, sin el nombre ni nada escrito por la persona, para que el registro no sirva para mandar
texto propio a un buzón ajeno. Variables de `eecc-api`: `RESEND_API_KEY` y `EMAIL_FROM` (remitente de un
dominio verificado en Resend, p. ej. `ATLAS <no-responder@atlasgo.pro>`).

- **En producción sin esas variables el registro queda apagado** (`enabled: false`): el modal solo ofrece
  iniciar sesión y dice a quién pedir la cuenta.
- **En producción tampoco vale el remitente de prueba de Resend** (`onboarding@resend.dev`), aunque haya
  clave: solo entrega al dueño de la cuenta de Resend, y el registro se anunciaría abierto para fallar con
  todos los demás. Fuera de producción sí se acepta, para probar con el buzón propio.
- **Fuera de producción sin clave**, el correo se escribe en la consola de la API para poder probarlo en local.

### Portada sin herramientas y modal de acceso

- `/` se ve sin sesión: la vista de carga, con la barra lateral reducida a «Nuevo documento» y una invitación a
  crear la cuenta; la cabecera ofrece «Iniciar sesión» y «Crear cuenta». Las demás rutas siguen exigiendo
  sesión: sin ella llevan a la portada con el modal de entrar y, al entrar, vuelven a la ruta pedida.
- Al pulsar «Procesar estado de cuenta» sin sesión, el archivo **no se envía**: se abre el modal con el nombre
  del archivo, pestañas «Crear cuenta» e «Iniciar sesión» y, en registro, los dos pasos (datos y código).
- Es un modal y no una página porque interrumpe una acción: la pantalla de debajo no se desmonta, así que al
  entrar siguen el archivo, el banco y la contraseña del PDF. **No se reanuda solo**: se cierra el modal, un
  aviso dice que el archivo sigue cargado y la persona pulsa «Procesar» después de ver el aviso de páginas
  (con 3 páginas gratis, un PDF más largo saldría con marca de agua y eso se avisa antes de subir).
- **No hay página de entrada** (decisión del usuario, 2026-12-10): todo pasa por el modal. `/?acceso=entrar` y
  `/?acceso=registro` abren la portada con el modal levantado (es el enlace de la landing); `/entrar` y
  `/registro` solo redirigen ahí, para no romper enlaces viejos. Una sesión cerrada con motivo (p. ej. tras
  cambiar la contraseña) abre el modal con el aviso (`AccesoAutomatico`).

## Consecuencias

- Cualquiera con un correo puede crear una cuenta Gratuita. Con varios buzones distintos (no alias) se puede
  repetir la prueba de 3 páginas; los límites por conexión lo frenan, no lo impiden.
- Hace falta una cuenta en Resend con el dominio verificado. Es el único servicio externo nuevo, y sin él el
  registro no funciona en producción.
- La tabla `signup_requests` guarda correos y hashes de contraseña de solicitudes no verificadas. Todavía no se
  borran las viejas: con el volumen actual no hace falta, pero conviene una limpieza periódica más adelante.

## Pendiente

- Recuperar la contraseña por correo (hoy la asigna un administrador): el envío de correo ya existe.
- Bloquear dominios de correos desechables si se ve abuso.
- Cambiar el botón «Solicitar acceso por WhatsApp» de la landing por «Crear cuenta gratis» (`/registro`).
