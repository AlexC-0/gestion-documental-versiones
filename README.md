# P13 · Gestión documental y control de versiones

Aplicación independiente para conservar documentos privados y descargar sus bytes originales con autorización. La aplicación incluye inicio y cierre de sesión, listado paginado, alta con primera revisión, detalle, descarga verificada, auditoría interna e idempotencia. La interfaz está en español.

Cada cuenta accede únicamente a sus documentos. No hay registro público ni administración de cuentas. Revisiones posteriores, historial, colaboración lector/editor, búsqueda y auditoría consultable están pendientes de implementación.

## Entorno comprobado

Windows 10 19045, PowerShell 5.1, Git 2.56.1, Node.js 24.13.0 y npm 11.6.2. PostgreSQL real 17.12 mediante binarios locales de Windows; paquete de distribución 17.12.0-beta.19. El sufijo corresponde al empaquetado: el servidor informa PostgreSQL 17.12. React 19.3.1, Fastify 5.12.8, TypeScript 7.0.2 y Vite 8.4.2. Versiones exactas en package-lock.json.

Docker Compose 5.7.0 está instalado, pero el motor no pudo arrancar y WSL está deshabilitado. Compose queda como alternativa preparada, sin validación ejecutada en este equipo. La vía comprobada no instala servicios globales.

## Instalación y arranque

Desde PowerShell, en la raíz:

```powershell
Set-Location 'C:\Users\kaosk\source\repos\gestion-documental-versiones'
npm.cmd ci
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
```

Abrir **http://127.0.0.1:3013**. El proceso sirve API e interfaz desde el mismo origen y se detiene con Ctrl+C. Se enlaza únicamente a loopback. Este arranque es local; no es una publicación.

`db:setup` crea .env, contraseñas aleatorias y .local/credentials.json si no existen. Inicializa .local/pgdata, arranca PostgreSQL en 127.0.0.1:55413 y crea p13_dev, p13_test y el rol p13_runtime. No reutiliza servicios de otros proyectos. La información persiste en .local/pgdata entre reinicios. No borrar esa carpeta.

Las cuentas ficticias son **ana.demo** y **bruno.demo**. Abrir **.local/credentials.json** localmente para consultar sus contraseñas; no se incluyen en documentos versionados. El seed guarda únicamente hashes scrypt en PostgreSQL y no sustituye cuentas existentes.

.env.example describe las variables sin secretos. .env y .local están ignorados. La API utiliza DATABASE_URL con el rol de ejecución; las migraciones y el seed utilizan MIGRATION_DATABASE_URL con el propietario del clúster dedicado. No usar la cuenta de migración para servir peticiones.

```powershell
# Iniciar o consultar únicamente el PostgreSQL de P13
npm.cmd run db:start
npm.cmd run db:status
# Detenerlo cuando ya no haya procesos de P13 que lo necesiten
npm.cmd run db:stop
# Desarrollo con proxy y origen ajustado automáticamente a 5174
npm.cmd run dev
```

Para otro equipo con Docker disponible: `npm.cmd run db:setup -- --docker`, seguido de migración y seed. Elegir una sola vía por puerto; no ejecutar ambas a la vez. Compose usa el contenedor p13_documentos_pg y el volumen p13_documentos_pgdata. Esa vía aún no se ha probado aquí.

En un entorno de producción deben configurarse HTTPS, APP_ORIGIN con el origen real y COOKIE_SECURE=true. No se ha desplegado ni evaluado capacidad productiva. Mantener Node y PostgreSQL actualizados dentro de sus ramas compatibles.

En instalaciones existentes de Windows, detener primero la API y ejecutar `npm.cmd run db:stop` **antes de npm ci**, ya que las DLL de PostgreSQL en node_modules permanecen bloqueadas mientras el servidor funciona. Después ejecutar db:setup para arrancar conservando .local/pgdata.

## Demostración

1. Iniciar sesión con ana.demo.
2. Cargar tests/fixtures/patron.png con título y descripción opcional.
3. Ver la confirmación con identificador y revisión 1; revisar tamaño y SHA-256 en el detalle.
4. Pulsar Descargar archivo. Comparar el original y la descarga: 581 bytes y SHA-256 `37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06`.
5. Cerrar sesión y entrar con bruno.demo: el documento no aparece. Su detalle y descarga directa devuelven 404; sin sesión devuelven 401.

La comparación binaria directa y las solicitudes adversas están automatizadas. La prueba visual utiliza un navegador aislado, sin conexión con Chrome personal.

## Verificación reproducible

```powershell
npm.cmd run db:test:prepare
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:integration
node node_modules/@playwright/test/cli.js install chromium
npm.cmd run test:ui
npm.cmd audit
```

Ejecutar integración e interfaz **secuencialmente**: comparten la base p13_test. Antes de probar se verifican nombre, marcador, propietario y rol. Las pruebas conservan sus documentos ficticios; no limpian la base. El seed es aditivo. Cada ejecución utiliza identificadores nuevos.

Los resultados detallados, capturas y descarga comparada quedan en .local/evidence. Los resultados revisables y los ensayos corregidos se resumen en [docs/EVIDENCE.md](docs/EVIDENCE.md). Estado real en [docs/STATUS.md](docs/STATUS.md).

## Estructura y decisiones

- apps/web/src/main.tsx: formularios, listado, detalle y descarga.
- apps/api/src/app.ts: rutas, sesiones, CSRF y límites HTTP.
- apps/api/src/uploads.ts: normalización, formato, tamaño y SHA-256.
- apps/api/src/documents.ts: autorización, transacción, replay y descarga.
- db/migrations/001_initial.sql: entidades, relaciones, inmutabilidad y permisos.
- scripts: preparación local, migraciones y seed.
- tests: fixtures, integración PostgreSQL y recorrido visual.

Los bytes se guardan en PostgreSQL bytea junto a sus metadatos: no se crean rutas públicas de archivos. Documento, revisión, referencia vigente, evento y resultado idempotente se confirman juntos. El rol de ejecución no puede actualizar ni borrar revisiones o eventos.

[Alcance](docs/PROJECT_BRIEF.md) · [Contratos de API](docs/API.md) · [Decisiones y recorrido del código](docs/DECISIONS.md).
