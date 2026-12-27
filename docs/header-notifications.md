# Notificaciones en el header

La campana muestra hasta seis avisos recientes de la oficina activa, con desplazamiento interno y un enlace permanente a `/notificaciones`. El contador muestra los avisos sin leer y la lista los ordena del más reciente al más antiguo. Abrir el panel no cambia su lectura: seleccionar un aviso registra la lectura y abre el contrato o cierre correspondiente.

## Visibilidad por rol

| Rol | Contratos | Cierres |
| --- | --- | --- |
| Administración y Administrativo | Contratos en revisión | Cierres pendientes de revisión, si el módulo está habilitado |
| Legal | Contratos en revisión de la oficina activa | Sin avisos de cierres, conforme a sus permisos actuales |
| Asesor | Última respuesta por contrato propio: observado, aprobado, anulado o recordatorio de respaldo | Última revisión de cierres registrados por él: observado, verificado, rechazado o anulado |

El administrador de plataforma conserva su dashboard global; esta campana corresponde a las cuentas operativas de oficina. Los avisos de cierres observados para corregir se muestran al asesor; cuando reenvía la corrección, Administración recibe un nuevo aviso pendiente de revisión.

## Lectura, permisos y datos

- La consulta y escritura se ejecutan en el contexto Redis de la oficina autenticada.
- Los avisos leídos se registran por usuario y evento en `header-notifications:read:{username}` dentro de ese contexto. Otro revisor conserva sus propios avisos.
- Las lecturas anteriores de respuestas de contratos y cierres se respetan. La lectura de un contrato desde la campana también actualiza sus marcadores de respuesta existentes; al abrir una aprobación, actualiza además el marcador del aviso de aprobación del listado.
- La identidad del aviso incorpora la fecha del envío o de la revisión. Un reenvío o un nuevo recordatorio vuelve a generar un aviso; editar otros datos del registro no reactiva un envío ya leído.
- Antes de registrar la lectura, el servidor vuelve a comprobar la oficina activa y reconstruye los avisos permitidos. La ruta de destino se obtiene de los registros del servidor.
- El cliente no envía una ruta arbitraria ni un usuario destinatario. Una selección obsoleta o de otra oficina se rechaza y actualiza la lista.
- Marcar leído agrega identificadores a conjuntos Redis. No modifica estados, datos de contratos/cierres ni sus historiales de revisión.
- Al abrir la campana se actualiza la información del layout. No requiere servicio externo de notificaciones ni migración de los registros existentes.

## Interfaz

- Campana junto al selector de tema; identidad, cambio de oficina y cierre de sesión se conservan.
- Lista con icono de contrato/cierre, asunto, detalle, remitente y fecha en `America/La_Paz`.
- Colores corporativos; aprobaciones/verificaciones en verde y rechazos/anulaciones/recordatorios de respaldo en rojo con contraste para ambos temas.
- Panel con desplazamiento interno y dimensiones limitadas a la ventana. Se renderiza fuera del header glass para evitar recortes por su filtro visual.
- Cierre con Escape, botón o clic exterior; controles accesibles mediante teclado.
- Los bloques de avisos y bandejas pendientes del dashboard operativo se trasladan a la campana. Los indicadores, gráficos, vencimientos y listados mantienen los datos reales del trámite.

## Verificación local

```powershell
npm run lint
npm run typecheck
npm run build
```

1. Ingresar como Administrativo o administrador de oficina. Comprobar avisos de contratos en revisión y cierres pendientes; abrir la campana y cerrarla sin seleccionar: el contador se conserva.
2. Seleccionar un contrato y un cierre. Comprobar navegación, reducción del contador y persistencia al recargar. El trámite conserva su estado pendiente en su listado.
3. Ingresar con otro revisor de la misma oficina: conserva sus avisos sin leer. Cambiar de oficina con una cuenta Legal habilitada: solo aparecen los contratos de la oficina seleccionada.
4. Como asesor, comprobar aprobación, observación, anulación, revisión de cierre y recordatorio de respaldo. El recordatorio abre la sección de fotografías del contrato.
5. Reenviar una corrección de contrato/cierre: aparece un nuevo aviso para Administración. Enviar un nuevo recordatorio: vuelve a aparecer para el asesor.
6. Deshabilitar el módulo de cierres desde la gestión autorizada de oficinas: la campana deja de incluir esos avisos.
7. Revisar teclado, cierre exterior, estado vacío, modos claro/oscuro y anchos de 320, 390 y 1440 píxeles.

## Bandeja completa `/notificaciones`

- Lista de todos los avisos sin leer que permite el rol en la oficina activa; conserva el orden de la campana.
- Filtros Todas, Contratos y Cierres, búsqueda por código/nombre/descripción/remitente y paginación de 20 avisos.
- Entrar a la página, buscar, filtrar o cambiar de página no marca los avisos como leídos. Solo seleccionar un aviso utiliza la acción autenticada existente.
- Se conserva la validación de oficina/rol y la lectura por usuario/evento; el contador del header se actualiza con la misma fuente.
- La vista previa reserva un espacio fijo para el enlace final: permanece accesible al desplazar la lista.
- La barra de desplazamiento usa tonos dorados y oscuros, y aparece cuando la lista supera la altura disponible.
- El administrador de plataforma conserva su dashboard global; la ruta corresponde a las cuentas operativas de oficina.

Prueba adicional: con más de seis avisos, comprobar desplazamiento en la campana, acceso a la bandeja, filtros/búsqueda, siguiente/anterior si existen más de 20 y lectura persistente al volver de un contrato o cierre.
