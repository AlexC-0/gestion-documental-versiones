# Verificación de colaboración documental

Fecha: 10 de diciembre de 2026.
Base publicada revisada: 79f121856d04d9425997f0f07f7035e267c99674.
Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main; origin en AlexC-0/gestion-documental-versiones. HEAD y main remoto coincidían y el árbol estaba limpio al comenzar. Los cambios actuales no están publicados.

## Historia y conservación

La preparación anterior de revisiones e historial se publicó en 79f1218. Su documento se conserva íntegro en [history/verification-79f1218.md](history/verification-79f1218.md), 8943 bytes y SHA-256 00b56b58317552a77e3ef77bc7830a17f5872480cfc9f2cb22d3c7fcd2ed8e72. Las evidencias anteriores no se han regenerado.

Se capturaron documentos, revisiones con SHA-256 de bytea, eventos y recibos de desarrollo y pruebas en .local/collaboration-review/before.json. El contraste posterior comprueba cada registro anterior, no solo recuentos. Se conservaron también fixtures, migraciones aplicadas e históricos versionados.

## Entorno real

Windows 10, release 10.0.19045, x64; PowerShell 5.1; Git 2.56.1; Node.js v24.13.0; npm 11.6.2; PostgreSQL real 17.12. Los informes detectan plataforma, release, arquitectura y Node desde el proceso.

Chromium 159.0.8154.6 headless aislado sobre Windows. No se utilizó el puente ni el navegador personal. Se cerraron los contextos, conexiones CDP y procesos API de prueba propios.

## Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| git status --short; git branch --show-current; git remote -v; git rev-parse HEAD; git ls-remote origin refs/heads/main | Identidad, base publicada y árbol inicial limpio comprobados |
| $env:CONSERVATION_DIR='.local/collaboration-review'; node --env-file=.env scripts/conservation.mjs capture | Instantánea nueva, sin sobrescribir la anterior |
| npm.cmd run db:stop; npm.cmd ci; npm.cmd run db:start | Parada limpia, 147 paquetes, 0 vulnerabilidades reportadas por instalación y arranque conservando datos |
| npm.cmd run db:test:prepare | Identidad aislada, migración y seed aditivo correctos |
| npm.cmd run db:migrate; npm.cmd run db:seed | Actualización local compatible y tres cuentas ficticias, sin sustituir las existentes |
| npm.cmd run typecheck | API y React correctos |
| npm.cmd run build | Compilación correcta |
| npm.cmd run test:integration | 36/36 correctas: las 24 anteriores y 12 de colaboración |
| npm.cmd run test:ui | Tres recorridos completos correctos: alta, revisiones y colaboración |
| $env:CONSERVATION_DIR='.local/collaboration-review'; node --env-file=.env scripts/conservation.mjs verify | Registros y archivos anteriores conservados |
| node scripts/file-evidence.mjs | Manifiesto nuevo de bytes exactos y SHA-256 |
| git diff --check | Correcto |

Los casos de las 24 pruebas anteriores se conservaron; sus informes se identifican ahora con la base publicada actual. Los ECONNRESET de cargas abortadas son fallos controlados de las pruebas de límites.

## Migración y permisos SQL

003_document_access.sql tiene 2160 bytes y SHA-256 2af223ae6e7263d9cb39895dd8a25dafce367688b6e7cb33a5a4005e63a3182b.

Las migraciones aplicadas permanecen intactas:
- 001_initial.sql: 3754 bytes, SHA-256 7810dd0001f8e49ff3499205c571c34dedfbd864155b6cca4b9a47ddf817bfbd.
- 002_revision_history.sql: 549 bytes, SHA-256 56e73fe23a717bbf9213d6815f1dc6d89ca466fbb1a50c0f81a3fc15c36a5e06.

Se crea un permiso vigente por documento/destinatario. Un trigger impide convertir al propietario en destinatario y exige que el otorgante sea el propietario. Ejecución solo recibe SELECT/INSERT/DELETE sobre concesiones y UPDATE de permiso/fecha. El anexo de auditoría recibe SELECT/INSERT y un trigger de inmutabilidad; no obtiene UPDATE, DELETE ni TRUNCATE. Las revisiones y eventos mantienen sus restricciones.

Los datos previos se contrastaron en las bases existentes. Además, p13_test_upgrade_4f8a58d7 se preparó hasta la migración anterior, con documento, dos revisiones, eventos y recibos reales. Tras aplicar colaboración, todas esas filas coincidían y document_access estaba vacía: ningún documento pasó a compartirse implícitamente.

La batería anterior también verificó actualización e instalación nueva en p13_test_upgrade_c38f2cf6 y p13_test_install_c5436376. Todas son bases auxiliares propias, con propietario, rol y marcador verificados, conservadas sin borrados. No se utilizó SQLite ni persistencia en memoria.

Criterio de hashes: bytes locales exactos, sin normalización previa. Fuentes UTF-8 y LF; fixtures conservados sin recodificación. El manifiesto identifica cada archivo por ruta, cantidad de bytes y SHA-256.

## Matriz y replays

| Actor | Detalle/historial/descarga | Añadir revisión | Administrar/seleccionar accesos |
| --- | --- | --- | --- |
| Propietario | Permitido | Permitido | Permitido |
| Editor | Permitido | Permitido | 403 |
| Lector | Permitido | 403 | 403 |
| Sin acceso | 404 | 404 | 404 |
| Sin sesión | 401 | 401 | 401 |

El listado incorpora solo documentos propios o con concesión vigente. Se contrastaron permission y owned, ausencia de descubrimiento y cuerpo 404 equivalente al inexistente.

Un editor creó revisión 2. Al reducirlo a lector, repetir la clave confirmada devolvió 403; tras revocar, devolvió 404. La revisión, vigente, eventos y recibos no se duplicaron ni cambiaron. El propietario mantuvo acceso.

El directorio exige prefijo de dos caracteres, devuelve como máximo diez cuentas activas y solo id/username. Se prepararon doce coincidencias ficticias y se obtuvieron diez. La repetición del seed conservó identificadores, nombres, hashes de contraseña y estados activos de las cuentas existentes; no se publican esos hashes.

## Auditoría, rollback y concurrencia

Conceder lector, cambiar a editor y revocar produjo exactamente access.granted, access.changed y access.revoked, con destinatario y valores anterior/nuevo. Repetir el estado deseado no añadió eventos. La clave compuesta mantuvo un único permiso vigente. La ejecución no puede actualizar, borrar ni truncar los detalles de auditoría.

Un fallo interno controlado después de escribir concesión y auditoría revirtió todo. Otra prueba desactivó al actor antes del commit: se releyó la sesión y no se confirmó el cambio. El estado se restauró en finally. No hay un endpoint ordinario para inducir fallos.

Los ensayos observaron wait_event_type=Lock en pg_stat_activity:
- Revocación retenida bajo bloqueo, revisión esperando y revocación confirmada primero: 404 y ninguna revisión parcial.
- Reducción a lector confirmada primero: 403 y ninguna revisión parcial.
- Revisión con bloqueo primero: confirmó revisión 2; la revocación posterior denegó el replay con 404.

La regla es transaccional sobre la cabecera; no depende de un mutex de proceso ni de permisos cacheados en el cliente.

Informe: .local/evidence/collaboration-9bfcfd03-05de-42d6-b047-50b38bb994d7/collaboration.json.
Regresión: .local/evidence/integration-98084797-7996-4867-8f56-cbd4ddce7bed/integration.json y .local/evidence/revisions-ad623d4b-992f-45e9-9885-444863b7b075/revisions.json.

## Interfaz

Recorrido final: .local/evidence/collaboration-ui-a7c7a050-2878-4dce-8cbb-9c30ffb858ca/collaboration-ui.json.
Documento: 404adf03-e2b6-4b14-926c-10a7bf0634fa.

Ana concedió lector a bruno.demo y editor a carla.demo desde React. El lector abrió y descargó; la editora añadió revisión 2 sin poder compartir. Las tres cuentas autorizadas consultaron exactamente el mismo historial.

| Descarga del lector | Bytes | SHA-256 |
| --- | ---: | --- |
| Revisión 1, PNG | 540 | 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a |
| Revisión 2, TXT | 106 | 943fe253548e4c864a0122ee73ac88727ac0bbb535656c014d1bc43a1166bb76 |

Ambas se compararon directamente byte a byte con los fixtures. Las peticiones usaron el UUID de cada revisión seleccionada.

Al reducir la editora a lector, una petición real de revisión devolvió 403; la vista mostró Lector y retiró el formulario. Al revocar cada destinatario, la actualización mostró la denegación, limpió el detalle y ocultó el documento. UUID conocidos devolvieron 404. El propietario conservó el control y sin sesión se obtuvo 401. Sin errores de ejecución de página.

La ejecución completa preservó también:
- Alta: .local/evidence/ui-f8e40b31-7e7d-402b-94f1-214e7cf160c4/ui.json.
- Revisiones: .local/evidence/revisions-ui-8c5922c7-f981-4444-b01f-1afe1a057438/revisions-ui.json, incluido replay de 2 después de 3 y consulta explícita de la vigente ante 409.
- Un recorrido de colaboración correcto anterior en .local/evidence/collaboration-ui-de1d171e-faa1-4a07-bf2f-89a54e75a446.

## Ensayos corregidos y conservados

- .local/evidence/collaboration-ui-1e0548cb-4d73-4ccc-89e8-12beb590218a/failure.json: el selector no se localizaba por la etiqueta exacta. Se añadieron nombres accesibles explícitos a Destinatario y Permiso. El recorrido posterior pasó.
- .local/evidence/revisions-ui-5639f198-3764-4f61-a537-565a427bc707/failure.json: EPERM al copiar un artefacto de descarga en Windows. Se añadió un reintento acotado solo a la copia local EPERM/EBUSY. No repite peticiones de subida ni credenciales y los bytes se comparan después. La ejecución completa posterior pasó.
- La primera ampliación del ensayo de migración emitió una advertencia por consultas encoladas en el mismo cliente. Se ejecutan ahora secuencialmente; la ejecución final no la emitió.

No se borraron documentos, revisiones, eventos ni recibos para obtener una comprobación válida.

## Revisión editorial y límites

Revisados archivos propios nuevos y existentes, nombres, contenido, interfaz, ejemplos y salidas visibles. Créditos, licencias, referencias técnicas compatibles y evidencias históricas se conservan. Se mantienen nombres de base/esquema/roles, marcador persistido, cookie y cabeceras; no se usan como marca pública.

Las vistas se actualizan por foco, acción explícita o respuesta de permiso denegado, sin notificación push. La revocación afecta a las siguientes solicitudes; no retira copias recibidas ni cancela descargas autorizadas antes de confirmar. Las concesiones no se reenvían automáticamente tras errores de red.

Búsqueda documental, edición de metadatos y auditoría consultable siguen pendientes. También restauración, capacidad, despliegue productivo y alternativa Docker. El cierre global permanece abierto; no hay bloqueos pendientes para la colaboración local comprobada.
