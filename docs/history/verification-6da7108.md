# Verificación de Gestión documental

Fecha: 10 de diciembre de 2026.
Base publicada: 2248ed5073d71af56899df7c8fc6882c54dc5eb2.
Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main, remoto origin en AlexC-0/gestion-documental-versiones; árbol inicialmente limpio. git ls-remote confirmó la misma base en main. Los cambios actuales no están publicados.

## Alcance y entorno

Se verifican inicio de sesión, alta privada con revisión 1, listado, detalle y descarga autorizada del original. Revisiones posteriores, historial y colaboración siguen pendientes.

Windows 10 19045, PowerShell 5.1, Git 2.56.1, Node.js 24.13.0, npm 11.6.2 y PostgreSQL real 17.12. Chromium 159.0.8154.6 headless aislado sobre Windows; no se utilizó el puente ni el Chrome personal. Los contextos, conexión CDP y procesos API de prueba propios se cerraron al terminar.

## Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| git status --short; git branch --show-current; git remote -v; git rev-parse HEAD; git ls-remote origin refs/heads/main | Identidad, base publicada y ausencia inicial de cambios comprobadas |
| npm.cmd ci | Correcto, 147 paquetes; 0 vulnerabilidades reportadas durante la instalación |
| node scripts/fixtures.mjs | Cuatro ejemplos actuales generados; contenido real y metadatos comprobados; originales conservados |
| npm.cmd run db:start | Clúster local existente arrancado, sin reinicializar ni borrar datos |
| Consulta SQL de identidad previa | p13_test, p13_runtime, p13-documentos, propietario p13_owner |
| npm.cmd run typecheck | API e interfaz correctas |
| npm.cmd run build | API y frontend compilados correctamente |
| npm.cmd run db:test:prepare | Migración comprobada y seed aditivo correctos en la base aislada |
| npm.cmd run test:integration | 13/13 pruebas correctas, 0 fallos |
| npm.cmd run test:ui | Presentación y recorrido funcional correctos |
| node scripts/file-evidence.mjs | Manifiesto nuevo de bytes exactos y SHA-256, sin sobrescribir el histórico |
| git diff --check | Correcto |

La primera consulta de base no pudo conectar porque PostgreSQL estaba detenido. Se arrancó el clúster propio conservando .local/pgdata y después se verificó la identidad antes de preparar o ejecutar pruebas.

La integración comprueba rollback sin residuos, replay sin duplicados, conflicto 409, solicitudes concurrentes, límites multipart, los cuatro formatos actuales, sesión/CSRF, permisos e inmutabilidad SQL, persistencia tras reiniciar un proceso API, normalización y archivo de exactamente 10 MiB. Los ECONNRESET de las cuatro cargas abortadas son fallos controlados de esa prueba.

## Evidencia visual actual

Resultado: .local/evidence/ui-48ee0df9-2100-4b96-8ea6-ae7427fa3b9c/ui.json.
Integración: .local/evidence/integration-d5de8953-3909-4409-b590-9d140d6e0db7/integration.json.

Título de pestaña y nombre accesible: Gestión documental. Marca visible: GD.
Documento: f8ad550a-0ba3-4b8a-8948-d83402de450e; revisión 1.
Fixture: tests/fixtures/muestra-color.png.
Descarga: ui-descarga.png dentro de la carpeta de evidencia visual.

Comparación directa de bytes correcta: 540 bytes en ambos archivos y SHA-256 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a. Sin sesión: 401. Otra cuenta: 404 en descarga y detalle, documento ausente del listado, sin binarios en la denegación.

Se perdió de forma controlada la respuesta de una subida real después del commit mediante CDP en etapa de respuesta. El reintento conservó la misma clave y devolvió el documento f859ebe5-772f-4f15-8217-d7493e482d19, con una única creación. Cierre de sesión comprobado: 401 posterior. Sin errores de ejecución de página ni desbordamiento horizontal a 375 px.

El primer intento visual, conservado en .local/evidence/ui-2a4061a5-38d0-4aa8-a85d-7b012212fa86, encontró EPERM al leer inmediatamente la descarga. La lectura posterior funcionó. Se añadió un reintento acotado solo para EPERM/EBUSY del archivo; la ejecución válida necesitó un reintento y verificó los bytes reales. No se reintentan credenciales ni se ocultan otros errores.

## Ejemplos actuales

El generador verifica UTF-8 estricto en el TXT. Del PDF vuelve a leer título, asunto, creador y productor, descomprime el flujo y contrasta el texto dibujado: Gestión documental y Documento de ejemplo. Título: Guía de archivo; creador y productor: Gestión documental. Las imágenes se decodifican y sus dimensiones son 24 × 16.

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| tests/fixtures/guia-archivo.txt | 106 | 943fe253548e4c864a0122ee73ac88727ac0bbb535656c014d1bc43a1166bb76 |
| tests/fixtures/guia-archivo.pdf | 1283 | 7f42705d1eeaf68c03732002eb481f79bdaa652933225eb4214714548699d823 |
| tests/fixtures/muestra-color.png | 540 | 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a |
| tests/fixtures/muestra-color.jpg | 529 | 9548f432990a972949a324bbf53ae5cbcb406d7aeb1f2c415b58bd63ed232ee5 |

## Conservación de la base publicada

Los siguientes archivos coinciden byte a byte con 2248ed5. Las referencias presentes en originales históricos no se trasladan a los ejemplos actuales.

| Archivo histórico | Bytes | SHA-256 |
| --- | ---: | --- |
| tests/fixtures/ejemplo.txt | 89 | 64c6eddbe485f10be75afdf9e561da625917021efbd37a3ec19fab7cb3382d71 |
| tests/fixtures/ejemplo.pdf | 804 | 1c5f21b3b7e3443cba25df769309abcc3b5b048443e47943b6df102099188cb7 |
| tests/fixtures/patron.png | 581 | 37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06 |
| tests/fixtures/patron.jpg | 443 | e28030e1ef2cb47c1a30f97e66def2498c7d39235d23181be9f7d363eef471c5 |
| db/migrations/001_initial.sql | 3754 | 7810dd0001f8e49ff3499205c571c34dedfbd864155b6cca4b9a47ddf817bfbd |
| docs/EVIDENCE.md | 10178 | 9fffacf30003a37be92b47709a59debf05cec939cf910efe3f91cc7108ae3d0f |

Criterio: SHA-256 de los bytes locales exactos, sin normalización previa. Fuentes UTF-8 sin BOM y LF; fixtures con -text para conservar también los saltos originales del TXT. Las evidencias locales existentes antes del trabajo se contrastan con .local/review-2026-12-10/before.json y no se sobrescriben.

## Revisión editorial y compatibilidad

Revisados README, AGENTS.md, docs, interfaz, mensajes de arranque, scripts, pruebas, nombres y contenido real de los ejemplos nuevos, capturas y salidas actuales. Revisión contextual sin coincidencias indebidas. Créditos, licencias y referencias técnicas legítimas se conservan.

Se mantienen los consumidores SQL de p13, bases p13_dev/p13_test, roles p13_owner/p13_runtime, marcador p13-documentos, cookie p13_session y cabecera X-P13-Request. Se conservan los nombres técnicos de workspaces y recursos Compose: no se usan como marca pública. No hay cambios en contratos HTTP, autorización, transacciones, idempotencia ni migración aplicada. El mensaje de arranque y su expectativa de integración se actualizaron conjuntamente.

## Pendiente

Revisiones posteriores, historial, colaboración, edición de metadatos, búsqueda y auditoría consultable. Capacidad, despliegue productivo, restauración y alternativa Docker sin validar aquí. La publicación del código se distingue del funcionamiento local de la aplicación.
