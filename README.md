# Gestión documental

Aplicación para guardar documentos privados, añadir revisiones con motivo, consultar su historial y descargar exactamente el archivo de cualquier revisión. Incluye inicio y cierre de sesión, listado y detalle. Cada cuenta accede únicamente a sus documentos.

Los bytes se conservan en PostgreSQL bytea y cada descarga verifica tamaño y SHA-256. Las altas de documento y revisión son transaccionales e idempotentes. La colaboración entre cuentas, la búsqueda y la edición de metadatos están pendientes.

## Repositorio y funcionamiento local

Repositorio: [AlexC-0/gestion-documental-versiones](https://github.com/AlexC-0/gestion-documental-versiones).
Base publicada revisada: 6da71081cf1f2cec33e82a809ba7ba703ecd1506, rama main.
Las nuevas revisiones y las verificaciones actuales son cambios locales sin publicar. Publicar código en GitHub no despliega la aplicación; el funcionamiento comprobado es local.

## Requisitos

Windows 10 19045, PowerShell 5.1, Git 2.56.1, Node.js 24.13.0, npm 11.6.2 y PostgreSQL real 17.12. React 19.3.1, Fastify 5.12.8, TypeScript 7.0.2 y Vite 8.4.2; versiones fijadas en package-lock.json.

## Instalación o actualización

En Windows, detener primero la API y el PostgreSQL propio antes de npm ci para liberar sus DLL. No borrar .local/pgdata.

```powershell
# Solo si la instalación existente tiene PostgreSQL activo:
npm.cmd run db:stop
npm.cmd ci
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
```

Para una instalación nueva, sustituir db:start por db:setup y ejecutar db:seed después de db:migrate. .env.example describe la configuración sin secretos. db:setup crea .env y .local/credentials.json si faltan. Las cuentas ficticias ana.demo y bruno.demo tienen contraseñas aleatorias en ese archivo local ignorado; el seed conserva las cuentas existentes.

Abrir http://127.0.0.1:3013. API e interfaz comparten origen; Ctrl+C detiene la API. Desarrollo con proxy: npm.cmd run dev, origen http://127.0.0.1:5174.

La migración 002_revision_history.sql conserva los UUID, revisiones, bytes, eventos y recibos existentes. Amplía los valores de operación/evento y concede a ejecución UPDATE únicamente sobre current_revision_id y updated_at. La migración inicial no se modifica.

Se conservan los identificadores técnicos de base, esquema, roles, marcador, cookie y cabeceras. No usar la cuenta de migración para atender peticiones. Docker sigue como alternativa preparada sin validación local; producción exige HTTPS, origen alineado y cookie Secure. No se acredita un despliegue productivo.

## Recorrido

1. Entrar y crear un documento con tests/fixtures/muestra-color.png.
2. Abrir el detalle y el Historial de revisiones.
3. En Añadir revisión, indicar motivo y seleccionar guia-archivo.txt. Guardar.
4. Consultar número, fecha, autor, motivo, archivo, tamaño y SHA-256; la vigente aparece identificada.
5. Descargar revisión 1 y revisión 2 desde sus botones. Cada petición usa el UUID de la revisión elegida.
6. Si la base quedó obsoleta, consultar la vigente y decidir si se prepara el cambio sobre ella. El formulario no lo reenvía automáticamente.

Ante error de red se mantienen clave, archivo, motivo y base en la pestaña. Reintentar una operación confirmada devuelve su revisión, aunque una posterior ya sea vigente, sin cambiar esa vigencia ni duplicar filas. Una recarga o cierre de sesión pierde la intención local.

## Verificación reproducible

```powershell
npm.cmd run db:test:prepare
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:integration
npm.cmd run test:ui
node scripts/file-evidence.mjs
git diff --check
```

Las pruebas verifican identidad y propiedad antes de usar PostgreSQL real. Integración conserva las 13 pruebas anteriores y añade revisiones y migración sobre datos previos y una instalación nueva. Las bases auxiliares tienen nombres propios y se conservan; no se borran datos para repetir pruebas.

La interfaz se prueba en Chromium aislado del proyecto. Si falta: node node_modules/@playwright/test/cli.js install chromium. Los informes detectan sistema y navegador reales y cada ejecución guarda evidencia en una ruta nueva.

Resultados actuales: [VERIFICATION.md](docs/VERIFICATION.md). Preparación anterior a 6da7108: [histórico](docs/history/verification-6da7108.md). Evidencias iniciales: [EVIDENCE.md](docs/EVIDENCE.md).

## Código

- apps/api/src/revisions.ts: transacción, replay antes de base obsoleta e historial autorizado.
- apps/api/src/uploads.ts: validación compartida de archivos y campos.
- apps/api/src/documents.ts: alta original y descarga por UUID, sin cambios de contrato.
- apps/web/src/RevisionHistory.tsx: historial, descarga y formulario de revisión.
- db/migrations/002_revision_history.sql: ampliación compatible de permisos y restricciones.
- scripts/conservation.mjs: instantánea y contraste de registros previos, guardados localmente.

[Estado](docs/STATUS.md) · [API](docs/API.md) · [Alcance](docs/PROJECT_BRIEF.md) · [Decisiones](docs/DECISIONS.md).
