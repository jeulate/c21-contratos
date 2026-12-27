# Hotfix: header compacto en móvil

## Problema

Por debajo de 640 px, la miga de pan tenía ancho completo y orden de segunda fila, pero ocultaba el texto de Inicio/Panel. El resultado era un icono de casa aislado y una cabecera innecesariamente alta. Tema y salida ocupaban además espacio en la fila de acciones principales.

## Comportamiento

| Elemento | Móvil, menos de 640 px | Desde 640 px |
| --- | --- | --- |
| Menú lateral | Botón en el header | Botón hasta 1023 px; sidebar visible desde 1024 px |
| Sección actual | Nombre compacto con truncado | Miga de pan completa |
| Notificaciones | Campana y contador | Campana y contador |
| Perfil / oficinas de Legal | Avatar; selector de oficinas existente | Identidad y selector existentes |
| Tema | Menú lateral: Apariencia | Header |
| Cerrar sesión | Menú lateral, con texto | Header |

La cabecera móvil conserva una sola fila. Su altura mínima se reduce a 68 px. El aspecto glass y los colores corporativos se mantienen.

Ambos controles de tema observan la clase del documento para conservar icono y etiqueta accesible correctos al cambiar de orientación o tamaño de ventana.

## Alcance

Cambios de presentación en AppShell y sincronización visual de ThemeToggle. Se conservan las acciones de sesión, el selector de oficinas, los permisos y la lógica de lectura de notificaciones.

## Verificación local

```powershell
npm run lint
npm run typecheck
npm run build
```

- A 320, 360, 390 y 430 px, comprobar una sola fila, título truncado y ausencia de icono de inicio aislado o desbordes.
- Abrir el menú lateral y comprobar Apariencia y Cerrar sesión.
- Cambiar el tema desde el menú, ampliar a escritorio y comprobar que el icono y su etiqueta corresponden al tema actual.
- Revisar campana, perfil y cambio de oficina de Legal.
- A 640, 768 y 1440 px, comprobar la miga de pan y las acciones del header.
- Revisar claro/oscuro y navegación hacia una sección con título largo.

## Presentación de Apariencia en móvil

El menú lateral usa un selector de dos opciones, Claro y Oscuro, con iconos de sol/luna, área táctil mínima de 44 px y tema activo resaltado en dorado. La selección se expresa con `aria-pressed`, conserva la preferencia `c21-theme` y se sincroniza con el botón del header de escritorio. La salida queda separada visualmente debajo del selector.
