# Manual administrativo de ATLAS

Para quienes administran cuentas, cobros y precios. El funcionamiento del sistema y sus decisiones
están en [`../comercial/README.md`](../comercial/README.md) y en
[ADR-0019](../decisiones/ADR-0019-modelo-comercial-de-cuatro-productos.md). Cómo se despliega:
[`../despliegue/README.md`](../despliegue/README.md).

## Roles: quién puede qué

| Rol | Qué hace | Pantallas de administración |
| --- | --- | --- |
| **Superadministrador** | Todo, incluido administrar a los administradores y los precios | *Usuarios*, *Comercial*, *Planes y membresías* |
| **Administrador** | Crea y administra cuentas de usuario, registra compras y pagos | *Usuarios*, *Comercial* |
| **Usuario** | Convierte con las vistas y el saldo de su membresía | Ninguna |

Nadie puede eliminar ni degradar a alguien de su mismo rango o superior. Los roles y planes son
catálogos de la base: se amplían sin desplegar código.

## 1. Cuentas: *Usuarios*

### Crear una cuenta

*Usuarios* → *Crear usuario*. Indica:

- **Correo.** Solo se aceptan los dominios permitidos (`ALLOWED_EMAIL_DOMAINS` en el servidor).
- **Rol y membresía.** La membresía decide qué vistas tiene la persona.
- **Vigencia de la membresía**: el último día en que vale. Los días se cuentan en hora de Lima.

La persona entra con la contraseña inicial que le entregues, y debe cambiarla al entrar. No hay
registro abierto: así se evita que alguien abra cuentas en serie para repetir la prueba gratuita.

### Administrar una cuenta

En la lista puedes cambiar el rol y la membresía, activar o desactivar la cuenta, cambiarle la
contraseña o eliminarla (*Eliminar usuario*). Al eliminar una cuenta se borran sus documentos, pero
**sus compras y su consumo se conservan** como evidencia comercial, sin el vínculo a la persona.

Al abrir una cuenta (*/usuarios/…*) ves su detalle: saldo por lote, historial de compras y consumo,
y las acciones de cobro.

## 2. Cobros por Yape

No hay pasarela de pagos: **todo cobro lo confirma una persona**. El flujo es siempre el mismo:

1. La persona paga por Yape y envía el comprobante a soporte.
2. Comprueba en Yape que el pago llegó y que el monto es el correcto.
3. Regístralo en el detalle de su cuenta, con el **número de operación de Yape**.

### Vender páginas: *Registrar compra de páginas*

Para Recargas y paquetes Profesional. Elige el producto, la cantidad (solo en Recargas; el mínimo
lo fija el catálogo), el número de operación y, si hace falta, una nota interna. La aplicación
calcula el precio con el catálogo vigente y lo guarda con la compra: si después cambias el precio,
lo ya vendido no cambia. Cada compra es un lote con su propio vencimiento.

### Cobrar ATLAS Personal: *Registrar pago de Personal*

Registra un periodo pagado de Personal. Reglas:

- El mismo número de operación no se puede registrar dos veces: así no se duplica un cobro ni sus
  páginas.
- Si la persona renueva antes de tiempo, el nuevo periodo empieza al terminar el vigente.
- Si el precio del catálogo cambió entre la cotización y el registro, la aplicación lo rechaza para
  que confirmes el monto.
- La renovación se cancela desde la ficha de la persona en *Usuarios* (ya no hay *Mi saldo*: la
  persona lo pide por el número de contacto); conserva lo pagado hasta el final del periodo.

> Mientras no se haga el cambio de las cuentas existentes a Personal (etapa 6,
> [informe](../roadmap/migracion-a-personal.md)), Personal está retirado del catálogo y no se
> puede registrar.

## 3. Precios y productos: *Planes y membresías* (solo superadministración)

- **Membresías**: nombre, precio publicado, páginas por periodo, si la prueba es única, tope
  técnico de páginas por PDF y vistas que incluye. Un plan en uso no se borra: se retira, y quien lo
  tiene lo conserva.
- **Productos de saldo**: *Nuevo producto de saldo* para Recargas (precio por página y mínimo) o
  paquetes (páginas y precio fijo), con su vigencia en días y el orden en que se ofrecen.

Los cambios se aplican **a las compras nuevas** al instante, sin desplegar. Las cifras sembradas al
inicio están en [`../comercial/README.md`](../comercial/README.md).

## 4. *Comercial*: panel comercial

Indicadores de ventas y uso, con filtros por fechas, cuenta, producto y estado del procesamiento:

- **Cuentas**: registradas, gratuitas, con Personal activo, vencidas y canceladas, y la **conversión
  de Gratuito** a clientes.
- **Ingresos confirmados** y **Ventas por producto**, ordenadas de la que más se vende a la que
  menos, con el ingreso mensual recurrente de Personal.
- **Páginas por producto**: otorgadas, disponibles, reservadas, vencidas y consumidas.
- **Procesamientos**: exitosos, que requieren revisión y fallidos.
- **Páginas procesadas por cuenta.**
- *Exportar CSV* con el mismo resultado que ves.

Las páginas vendidas no son las procesadas: el panel las muestra por separado.

**Costos y márgenes** aparecen solo si en el servidor se define
`COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE`, el costo estimado por página en soles. Hoy no está
definida. Es una estimación de costo variable, no una utilidad.

## 5. Teléfono de soporte

Los avisos de error y las instrucciones de compra muestran el teléfono configurado en el servidor
(`SUPPORT_PHONE` en `eecc-api`). Mantenlo al día.

## 6. Lo que no se hace desde la aplicación

| Tarea | Cómo | Autorización |
| --- | --- | --- |
| Pasar las cuentas existentes a Personal | `migrate-personal`: simula sin argumentos y solo aplica con `--apply` | Del responsable del producto, aparte |
| Desplegar una versión nueva | [`../despliegue/README.md`](../despliegue/README.md) | Sí |
| Cambiar variables del servidor | Panel de Railway (cuenta Fortex) | Sí: redespliega el servicio |
| Copias de seguridad de la base | Hoy no hay más que las del plugin de PostgreSQL | Pendiente de decidir |
