# Gestión documental

Aplicación para iniciar sesión, guardar un documento privado con su primera revisión, consultar listado y detalle y descargar el archivo original con autorización. Los bytes se conservan en PostgreSQL bytea; cada descarga verifica tamaño y SHA-256.

Cada cuenta accede únicamente a sus documentos. La creación es transaccional e idempotente. Las revisiones posteriores, el historial y la colaboración están pendientes, junto con la edición de metadatos, búsqueda y auditoría consultable.

## Repositorio y ejecución local

Repositorio publicado: [AlexC-0/gestion-documental-versiones](https://github.com/AlexC-0/gestion-documental-versiones). Base revisada: 2248ed5073d71af56899df7c8fc6882c54dc5eb2, rama main. Los cambios actuales son locales y no están publicados.

Publicar el código en GitHub no arranca ni despliega la aplicación. La ejecución comprobada utiliza http://127.0.0.1:3013 en el equipo local.

## Requisitos

Windows 10 19045, PowerShell 5.1, Git 2.56.1, Node.js 24.13.0 y npm 11.6.2. PostgreSQL real 17.12 mediante binarios locales; React 19.3.1, Fastify 5.12.8, TypeScript 7.0.2 y Vite 8.4.2. Versiones exactas en package-lock.json.

Docker Compose es una alternativa preparada, sin validación ejecutada en este equipo. No se requieren servicios globales para la vía local comprobada.

## Instalación y arranque

Desde la raíz, para una instalación nueva:

```powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:seed
node scripts/fixtures.mjs
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
```

En una instalación existente de Windows, detener primero la API y ejecutar npm.cmd run db:stop antes de npm ci para liberar las DLL. Los datos permanecen en .local/pgdata. Para arrancar de nuevo: npm.cmd run db:start y npm.cmd start. Abrir http://127.0.0.1:3013; Ctrl+C detiene la API.

.env.example describe la configuración sin secretos. db:setup crea .env y .local/credentials.json si no existen. Las cuentas ficticias ana.demo y bruno.demo tienen contraseñas aleatorias consultables solo en ese archivo local ignorado. El seed guarda hashes scrypt y no sustituye cuentas existentes.

Identificadores técnicos compatibles: bases p13_dev/p13_test, esquema p13, roles p13_owner/p13_runtime y marcador persistido p13-documentos. DATABASE_URL utiliza el rol de ejecución; MIGRATION_DATABASE_URL se reserva a instalación y migración. No borrar .local/pgdata ni compartir credenciales.

Desarrollo con proxy: npm.cmd run dev, origen http://127.0.0.1:5174. Alternativa Docker: npm.cmd run db:setup -- --docker, seguida de migración y seed; no combinar ambas vías en el mismo puerto. Producción exige HTTPS, APP_ORIGIN correcto y COOKIE_SECURE=true; no hay despliegue productivo acreditado.

## Ejemplos y demostración

node scripts/fixtures.mjs genera guia-archivo.txt, guia-archivo.pdf y muestra-color.png/jpg en tests/fixtures. Comprueba contenido, formato y metadatos; conserva los cuatro originales históricos sin regenerarlos.

1. Entrar con ana.demo y cargar muestra-color.png con título y descripción opcional.
2. Consultar la confirmación, revisión 1, detalle, tamaño y SHA-256.
3. Descargar desde el botón y comparar directamente los bytes con el fixture.
4. Cerrar sesión y entrar con bruno.demo: el documento no aparece y su detalle/descarga directa responden 404. Sin sesión, 401.
5. La prueba visual simula una respuesta perdida después del commit y comprueba el reintento sin duplicado.

## Verificación

Con PostgreSQL propio activo, verificar primero la identidad de p13_test y ejecutar:

```powershell
npm.cmd run db:test:prepare
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:integration
npm.cmd run test:ui
node scripts/file-evidence.mjs
git diff --check
```

Las pruebas se ejecutan secuencialmente y conservan sus datos ficticios. El navegador automatizado es Chromium aislado; no se conecta al Chrome personal. Si falta: node node_modules/@playwright/test/cli.js install chromium.

Cada ejecución guarda resultados locales en una ruta nueva. [Verificación actual](docs/VERIFICATION.md), [estado](docs/STATUS.md) y [evidencias históricas de 2248ed5](docs/EVIDENCE.md) se distinguen expresamente.

## Código y alcance

- apps/web/src/main.tsx: formularios, listado, detalle y descarga.
- apps/api/src/app.ts: rutas, sesiones, CSRF y límites HTTP.
- apps/api/src/uploads.ts: campos, formatos, tamaño y SHA-256.
- apps/api/src/documents.ts: autorización, transacción, idempotencia y descarga.
- db/migrations/001_initial.sql: relaciones, revisión inicial inmutable y permisos.
- scripts/fixtures.mjs: ejemplos actuales y conservación de originales.

[Alcance](docs/PROJECT_BRIEF.md) · [API](docs/API.md) · [Decisiones](docs/DECISIONS.md).
