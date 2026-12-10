# Gestión documental

Aplicación para documentos privados y compartidos, con revisiones, historial y descarga exacta de cada archivo. Incluye inicio/cierre de sesión, listado, detalle, edición de metadatos, búsqueda y actividad. Cada documento nace privado; solo su propietario administra los accesos.

| Permiso | Capacidades |
| --- | --- |
| Propietario | Consultar, descargar, añadir revisiones, editar metadatos, administrar accesos y consultar actividad |
| Editor | Consultar, descargar, añadir revisiones y editar metadatos |
| Lector | Consultar detalle e historial y descargar |

El listado distingue documentos propios y compartidos y muestra el permiso efectivo. Las revisiones y la auditoría permanecen inmutables. El archivo permite buscar por título/descripción y filtrar por etiquetas y propiedad.

## Repositorio y ejecución local

Repositorio: [AlexC-0/gestion-documental-versiones](https://github.com/AlexC-0/gestion-documental-versiones).
Base publicada revisada: 592991c561f095290af63a247ade8cc71a9d86bb, rama main.
La preparación anterior de colaboración quedó publicada en esa base. Los cambios actuales de organización y consulta son locales, sin publicar. Publicar código en GitHub no despliega la aplicación.

## Requisitos e instalación

Entorno comprobado: Windows 10 19045, PowerShell 5.1, Git 2.56.1, Node.js 24.13.0, npm 11.6.2 y PostgreSQL real 17.12. Versiones de dependencias en package-lock.json.

En Windows, detener la API y el PostgreSQL propio antes de npm ci para liberar sus DLL. No borrar .local/pgdata.

```powershell
# Solo si PostgreSQL propio está activo:
npm.cmd run db:stop
npm.cmd ci
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
```

Para una instalación nueva, sustituir db:start por db:setup. Abrir http://127.0.0.1:3013; Ctrl+C detiene la API. Desarrollo con proxy: npm.cmd run dev, origen http://127.0.0.1:5174.

El seed añade ana.demo, bruno.demo y carla.demo sin modificar cuentas existentes. Las contraseñas aleatorias se consultan solo en .local/credentials.json, ignorado por Git; PostgreSQL guarda hashes scrypt. .env.example documenta variables sin secretos.

Las migraciones aplicadas, UUID, revisiones, archivos, eventos y recibos se conservan. Se mantienen los identificadores técnicos de base, esquema, roles, marcador, cookie y cabeceras. No usar la cuenta de migración para atender peticiones. Docker y despliegue productivo siguen sin validación local; producción exige HTTPS, origen alineado y cookie Secure.

## Compartir y trabajar

1. Entrar con ana.demo y crear un documento con tests/fixtures/muestra-color.png.
2. En Administrar accesos, buscar el prefijo de una cuenta activa, seleccionarla y conceder Lector o Editor. Se muestran como máximo diez coincidencias, con identificador y nombre de cuenta; afinar el prefijo si es necesario.
3. Entrar con bruno.demo como lector: localizar el documento compartido, consultar su historial y descargar.
4. Conceder editor a carla.demo: puede añadir guia-archivo.txt como revisión con motivo, pero no compartir.
5. El propietario puede cambiar el nivel o revocar. La siguiente solicitud comprueba el permiso actual; la interfaz actualiza el documento al recuperar foco, pulsar Actualizar documento o recibir una denegación.

Sin sesión: 401. Sin acceso: 404 equivalente al documento inexistente y sin descubrimiento en el listado. Un lector que intenta escribir o un editor que intenta compartir recibe 403.

Las revisiones mantienen el conflicto de base obsoleta, la consulta explícita de la vigente y la conservación de clave/cuerpo ante pérdida de respuesta. El replay comprueba el permiso actual antes de recuperar el recibo. Una revocación impide también repetir una revisión confirmada.

## Verificación

Con PostgreSQL propio activo:

```powershell
npm.cmd run db:test:prepare
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:integration
npm.cmd run test:ui
node scripts/file-evidence.mjs
git diff --check
```

Se conservan las 36 pruebas anteriores y se añaden 14 de organización y consulta. Las pruebas usan PostgreSQL real, cuentas ficticias, bases auxiliares propias y Chromium aislado. No borran datos para repetir pruebas. Cada evidencia utiliza una ruta nueva.

[Estado](docs/STATUS.md) · [Verificación actual](docs/VERIFICATION.md) · [Verificación publicada en 592991c](docs/history/verification-592991c.md) · [API](docs/API.md) · [Decisiones](docs/DECISIONS.md) · [Alcance](docs/PROJECT_BRIEF.md).

## Límites

No hay notificación push: las vistas abiertas se actualizan con foco, actualización explícita o respuesta del servidor. La revocación no retira archivos ya descargados ni cancela una descarga autorizada previamente. El selector muestra cuentas activas habilitadas para autenticarse, sin exponer presencia, sesiones ni credenciales.

Las comprobaciones de restauración, capacidad medida, instalación operativa y validación productiva siguen pendientes. El cierre global permanece abierto.

## Organizar y consultar

Desde el detalle, propietario y editor pueden cambiar título, descripción y etiquetas sin sustituir el archivo. Las etiquetas se separan por comas, normalizan minúsculas y no se duplican. La edición mantiene una versión propia; ante 409 conserva el borrador y exige consultar los metadatos actuales antes de decidir otro envío. Ante pérdida de respuesta, la misma clave y el mismo cuerpo recuperan la operación confirmada sin repetir auditoría. Mantén abierta la pestaña hasta resolverla; recargar o cerrar sesión pierde la intención local.

La búsqueda usa texto literal sobre título o descripción, sin distinguir mayúsculas y conservando acentos. %, _ y barra inversa no son comodines. Todas las etiquetas elegidas, el texto y el filtro propios/compartidos se combinan con AND. Cambiar criterios vuelve a la primera página; Limpiar filtros los elimina. Los resultados y recuentos se calculan solo sobre documentos accesibles. Una respuesta antigua que llegue tarde no reemplaza los resultados actuales.

Actividad del documento muestra al propietario fecha, actor, acción y los detalles pertinentes de revisiones, metadatos y accesos, con paginación. Lectores y editores mantienen su historial de revisiones; la actividad administrativa completa no se comparte. Descarga autorizada acredita permiso de descarga, no recepción completa.
