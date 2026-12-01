# Contratos C21

Aplicación web para registrar, administrar y consultar contratos inmobiliarios de una oficina Century 21.

**Tecnologías:** Next.js 15.5.28 (App Router y Server Actions), TypeScript, Tailwind CSS y Redis local.

La interfaz cuenta con navegación responsive, tema oscuro persistente y vistas para contratos, usuarios y dashboard con acceso por rol.

## Requisitos locales

- Node.js 24 LTS y npm.
- Docker Desktop con Docker Compose habilitado.
- Visual Studio Code (recomendado).

El proyecto usa Node.js 24 para el desarrollo. La versión 20 que indicaba la base ya está fuera de soporte; Node.js 24 es una versión LTS vigente. ([Calendario oficial de versiones de Node.js](https://nodejs.org/en/about/previous-releases))

## Preparar el entorno en VS Code (Windows / PowerShell)

1. Abre la carpeta `c21-contratos` en VS Code.
2. Abre una terminal PowerShell en la raíz del proyecto.
3. Instala las dependencias y prepara las variables locales:

   ```powershell
   npm ci
   Copy-Item .env.example .env.local
   ```

4. Edita `.env.local`. Genera un secreto de sesión con:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   Copia el resultado en `AUTH_SECRET` y reemplaza `ADMIN_PASSWORD` por una contraseña local de al menos 12 caracteres.
5. Inicia Redis local y crea el administrador inicial:

   ```powershell
   npm run db:up
   npm run seed
   ```

6. Inicia la aplicación:

   ```powershell
   npm run dev
   ```

Abre [http://localhost:3000](http://localhost:3000) e ingresa con `ADMIN_USER` y `ADMIN_PASSWORD` de `.env.local`.

> La aplicación y Redis se ejecutan en tu equipo. No hace falta una cuenta de Upstash ni credenciales de Vercel para probar este entorno.

## Comandos habituales

| Comando | Uso |
|---|---|
| `npm run dev` | Inicia Next.js en modo desarrollo |
| `npm run lint` | Revisa estilo y errores de ESLint |
| `npm run typecheck` | Ejecuta la comprobación de TypeScript |
| `npm run build` | Genera la compilación local de producción |
| `npm run db:up` | Inicia Redis con Docker Compose |
| `npm run db:logs` | Muestra los logs de Redis |
| `npm run db:down` | Detiene Redis y conserva sus datos locales |
| `npm run seed` | Crea o actualiza el administrador local |

Los datos de Redis se guardan en el volumen Docker `c21-contratos-redis-data`. Para reiniciar por completo la base local, ejecuta `docker compose down -v`; esto borra los datos y usuarios locales.

Las imágenes de respaldo se comprimen en el navegador y se guardan fuera de Redis. En desarrollo local usan `storage/contract-evidence` (excluida de Git); en Vercel deben usar Bunny Storage, porque el disco de una función no es persistente. Se requieren al menos 3 imágenes y se admiten hasta 20 por contrato; cada imagen se reduce a un máximo de 1 MB. Redis conserva los metadatos de los adjuntos y Bunny Storage sus archivos.

Para Bunny, crea una Storage Zone privada y configura `CONTRACT_EVIDENCE_STORAGE=bunny`, `BUNNY_STORAGE_ZONE`, `BUNNY_STORAGE_PASSWORD` y `BUNNY_STORAGE_REGION` (código de región: `de`, `uk`, `ny`, `la`, `sg`, `se`, `br`, `jh` o `syd`). La contraseña se encuentra en la pestaña **Access** de la Storage Zone. En Vercel registra esas variables para Production, Preview y Development según corresponda; no uses el API key global de Bunny. Las imágenes se transfieren mediante la API privada de Storage y se sirven a través de las rutas autenticadas de C21, por lo que no se publican URLs directas del CDN.

Para desarrollo local puedes seguir usando el disco con `CONTRACT_EVIDENCE_STORAGE=local` y, si quieres cambiar su carpeta, `CONTRACT_EVIDENCE_DIR`. La configuración local no debe usarse en Vercel.

## Validación local antes de guardar cambios

```powershell
npm run lint
npm run typecheck
npm run build
```

No hay workflows de GitHub Actions ni despliegues de Vercel configurados en esta etapa. La integración remota se preparará cuando el piloto local esté validado.

## Git y ramas

Repositorio: [github.com/jeulate/c21-contratos](https://github.com/jeulate/c21-contratos).

- `main`: versiones validadas del piloto.
- `develop`: integración del trabajo diario.
- `feature/<nombre>` y `fix/<nombre>`: cambios basados en `develop`, integrados mediante pull request.

Para iniciar una tarea desde VS Code / PowerShell:

```powershell
git switch develop
git pull --ff-only origin develop
git switch -c feature/nombre-descriptivo
```

Ejecuta `npm run lint`, `npm run typecheck` y `npm run build` localmente antes de integrar cambios. No hay workflows de GitHub Actions ni despliegue a Vercel en esta etapa. La etiqueta `v0.1.0` se creará cuando el primer piloto esté validado.

## Oficinas y acceso multiempresa

El sistema separa contratos, plantillas y configuraciones por oficina. La cuenta de plataforma se configura con `PLATFORM_ADMIN_USERNAME` en Vercel; debe contener el nombre de usuario de la cuenta administradora existente. Solo esa cuenta puede abrir **Empresas**, crear oficinas y activar o suspender su acceso. Una cuenta administradora de oficina conserva permisos dentro de su propia oficina.

En el primer acceso después de instalar esta versión, el sistema crea **Oficina Rita Quiroga**, asigna allí los usuarios y contratos existentes, y copia las plantillas y ajustes actuales al espacio de esa oficina. El proceso conserva los registros originales y deja el marcador de migración al terminar. Configura Bunny Storage antes de desplegar la versión en producción para que el sistema pueda crear la carpeta raíz `offices/`.

Cada oficina usa una carpeta `offices/{id}` y sus archivos se guardan dentro de `advisors/{usuario}/contracts/{contrato}`. Los adjuntos históricos continúan disponibles y se copian a la nueva ruta privada la primera vez que se consultan. Los nuevos usuarios se crean desde **Usuarios** y el administrador de plataforma puede asignarlos a una oficina activa.

## Roles

| Rol | Permisos |
|---|---|
| `asesor` | Mantener su perfil y crear/editar sus propios contratos; completar datos de propietario e inmueble y previsualizar/descargar el Word generado cuando Legal active el modelo. |
| `administrativo` | Ver contratos, consultar el dashboard y exportar CSV. |
| `legal` | Consultar contratos y gestionar versiones Word: cargar borradores, descargarlos y activar una versión; cambiar estados con observación registrada. |
| `admin` | Permisos administrativos dentro de su oficina: crear o desactivar usuarios, cambiar contraseñas, gestionar plantillas y cambiar estados de contratos. Solo la cuenta definida por `PLATFORM_ADMIN_USERNAME` puede administrar oficinas y suscripciones. |

## Estructura principal

```text
src/lib/contract-types.ts       Tipos y campos de contrato
src/lib/contracts.ts            Acceso a contratos, historial y estadísticas
src/lib/users.ts                Usuarios y contraseñas
src/lib/session.ts / auth.ts    Sesiones y autorización por rol
src/middleware.ts               Protección de rutas
src/app/actions.ts              Server Actions
src/app/(app)/                  Dashboard, contratos y usuarios
src/app/api/contratos/           Generación privada de documentos Word
src/app/api/plantillas/          Descarga privada de plantillas
src/app/api/export/              Exportación CSV
scripts/seed-admin.mjs          Inicialización del administrador local
```

## Flujo de plantillas Word

Legal carga en **Plantillas legales** una copia `.docx` del modelo con marcadores de doble llave, la revisa y la activa. El sistema conserva cada versión y la asigna a los contratos nuevos de ese tipo. Los contratos existentes mantienen su versión original. El asesor completa los datos del propietario y del inmueble; su identidad se obtiene del perfil y queda guardada como snapshot en el contrato. Al guardar, la ficha del contrato muestra la vista previa Word y permite descargar el archivo generado.

Los modelos originales deben conservarse como fuente legal. Antes de cargarlos, Legal sustituye cada espacio variable por un marcador compatible, por ejemplo `{{owner1.fullName}}`, `{{property.registry}}`, `{{advisor.fullName}}` o `{{contract.amount}}`. La página Plantillas legales muestra los marcadores que reconoce al cargar el archivo. El archivo se guarda en Redis local/privado y no debe agregarse al repositorio.

En la ficha del contrato, Legal o Admin puede pasarlo de **Borrador** a **En revisión** o **Anulado**, devolverlo de revisión a borrador, y marcarlo como **Firmado** o **Anulado** desde revisión. Cada cambio exige una observación y queda en el historial. Los estados firmado y anulado son finales.

## Modelo de datos

| Clave | Tipo | Contenido |
|---|---|---|
| `user:{username}` | JSON | Usuario, rol y hash de contraseña |
| `users:all` | Set | Nombres de usuario |
| `contract:{id}` | JSON | Contrato, campos adicionales e historial |
| `evidencias` | Lista JSON dentro de `contract:{id}` | Nombre, formato, tamaño e identificadores de las imágenes adjuntas; los archivos se conservan en disco privado |
| `contracts:all` | Sorted set | Contratos ordenados por fecha de creación |
| `contracts:by:{username}` | Sorted set | Contratos de cada asesor |

## Próximas mejoras

- Adjuntar archivos PDF de contratos.
- Exportar a Excel y filtrar por rangos de fechas.
- Permitir anotaciones legales por campo y devolución estructurada al asesor.
- Añadir límites a los intentos de inicio de sesión.
- Incorporar gráficos mensuales de cierres y comisiones.
- Añadir notificaciones por Telegram.
- Incorporar pruebas automatizadas antes de habilitar CI.
- Añadir paginación para volúmenes mayores de contratos.

## Seguridad en desarrollo

`.env.local` contiene secretos y está excluido de Git. No guardes datos reales de clientes en el entorno de pruebas; utiliza información ficticia hasta definir y aprobar el entorno del piloto.
