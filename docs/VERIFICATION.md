# Verificación de aceptación operativa local V1

Fecha: 11 de diciembre de 2026.
Base publicada revisada: d7e83de5dcf0fb959d85682ee46c8def9036421d.
Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main; origin en AlexC-0/gestion-documental-versiones. HEAD y main remoto coincidían con esa base y el árbol estaba limpio al comenzar. Los cambios actuales siguen locales, sin staging, commit ni push.

## Historia y criterio del cierre

La preparación funcional anterior a d7e83de ya quedó publicada. Se conserva íntegra en [history/verification-d7e83de.md](history/verification-d7e83de.md), 14546 bytes, SHA-256 5a64f447d3d46836e3a373686fd55562c3c54629641403b3ca17116102bf1aee. El archivo se contrasta con el del commit; las evidencias anteriores no se regeneran.

V1 se acepta como aplicación local reproducible. HTTPS operativo, Docker y despliegue expuesto pasan a evolución futura, sin alterar el guard de production ni los controles actuales de seguridad. La [matriz](ACCEPTANCE.md) y el [acta](CLOSURE.md) identifican el candidato comprobado; publicar el código no despliega un servicio.

Recibo inmutable público: docs/evidence/local-acceptance-2026-12-11.json, 30908 bytes, SHA-256 1d8efb004278a2366f847021fe15db0a1e9bdac8c4f8413d9ea7ab9ea6be243c. Inventario del candidato de ejecución: 74 archivos, SHA-256 73cb047d77d0df433f7d7537ca24ec7040261caa9e67a82652a882bb30ed0858, con criterio exacto y entradas completas en el recibo. Todos coinciden con la copia instalada. Las actualizaciones narrativas posteriores al ensayo se distinguen de los bytes de ejecución.

## Entorno y herramientas reales

Windows 10 10.0.19045 x64; AMD Ryzen 3 5300U with Radeon Graphics, ocho procesadores lógicos, RAM total 7852007424 bytes y disponible al comenzar 1209475072. Node.js v24.13.0; npm 11.6.2; PowerShell 5.1; Git 2.56.1; PostgreSQL real 17.12. Chromium aislado 159.0.8154.6, headless y locale es-ES; no se utilizó el navegador personal.

El paquete de servidor integrado solo ofrece initdb/pg_ctl/postgres. Se descargaron las herramientas portátiles pg_dump/pg_restore 17.12 a .local/tools. ZIP: 386263884 bytes; tools.json conserva fuente, tamaño y SHA-256 calculado de sus bytes, sin presentarlo como firma del distribuidor. No se instaló un servicio global. Procedencia y comandos: [OPERATIONS.md](OPERATIONS.md).

## Comandos ejecutados y resultados

| Comando | Resultado |
| --- | --- |
| git status --short; git branch --show-current; git remote -v; git rev-parse HEAD; git ls-remote origin refs/heads/main | Identidad, base publicada y árbol inicial limpio comprobados |
| npm.cmd ci; npm.cmd run db:start | 147 paquetes, 0 vulnerabilidades reportadas por instalación; PostgreSQL propio arrancó conservando pgdata |
| $env:CONSERVATION_DIR='.local/operations-review'; node --env-file=.env scripts/conservation.mjs capture | Instantánea nueva antes de modificar datos |
| node scripts/postgres-tools.mjs | Descarga/extracción local y ambas versiones 17.12 comprobadas |
| node --check scripts/operational-core.mjs; node --check scripts/operational-acceptance.mjs; node --check scripts/acceptance-ui.mjs | Sintaxis correcta |
| npm.cmd run ops:diagnose | Servidor, puerto, base, roles, marcador e integridad comprobados |
| npm.cmd run db:backup | Respaldo original completo en una ruta nueva |
| npm.cmd run db:restore:check -- --backup .local/backups/backup-709a883a-3ac1-415a-9510-ca432ebcd46d | Recuperación original correcta tras los ensayos corregidos; clúster detenido |
| npm.cmd run typecheck; npm.cmd run build | API y React correctos |
| npm.cmd run test:operations | Instalación, recuperación, reinicio, HTTP, Chromium y medición correctos; success=true |
| npm.cmd run db:test:prepare | Identidad aislada, migraciones y seed aditivo correctos |
| npm.cmd run test:integration | 50/50 correctas, sin eliminar casos |
| npm.cmd run test:ui | Cuatro recorridos anteriores completos correctos |
| $env:CONSERVATION_DIR='.local/operations-review'; node --env-file=.env scripts/conservation.mjs verify | Registros y archivos anteriores conservados |
| node scripts/file-evidence.mjs; git diff --check | Manifiesto nuevo de bytes/SHA-256 y formato correctos |
| Control propio y npm.cmd run db:stop | Seis clústeres de validación y PostgreSQL documental original detenidos, datos conservados |

Informe operativo completo: .local/evidence/operations-57d064f8-0ddf-44a6-93f7-5c90c55d2089/acceptance.json. Las credenciales, configuraciones, respaldos, snapshots y logs con datos quedan ignorados. Los informes públicos omiten filas privadas y contraseñas.

## Identidades y recursos conservados

Antes de operar se comprobaron host, puerto, base, propietario, rol y marcador. El control de los clústeres propios comprueba además directorio e identificador del sistema antes de detener. Misma identidad lógica de aplicación, servidores físicos distintos:

| Recurso | Servidor/puerto | Base | Propietario y ejecución | Marcador | Estado final |
| --- | --- | --- | --- | --- | --- |
| Original | 127.0.0.1:55413 | p13_dev | p13_owner / p13_runtime | p13-documentos | Detenido; filas originales intactas |
| Instalación limpia | 127.0.0.1:56447 | p13_dev | p13_owner / p13_runtime | p13-documentos | Detenido y conservado |
| Recuperación representativa | 127.0.0.1:56674 | p13_dev | p13_owner / p13_runtime | p13-documentos | Detenido y conservado |

Instalación: .local/operations/installation-d5663ee7-5b5c-4b58-91d1-aadbfaefd4ca. Recuperación: .local/operations/recovery-cee7c45b-3dfa-462f-bb2f-69d8daac34ca. Identidades/directorios completos y resto de clústeres: recibo y .local/operations-review/processes.json. No confundir la p13_dev vacía de documentos del origen —tres usuarios y cuatro migraciones— con la copia representativa medida.

La restauración del original dentro del ensayo también se conservó en recovery-9479199c-e9ec-4c26-baf7-7140a1fca704. Las bases auxiliares de la regresión se conservan dentro del PostgreSQL original, ahora detenido; no se borraron para repetir pruebas.

## Instalación limpia

Se copiaron los archivos actuales enumerados por Git sin .git, node_modules, dist, .env, .local ni datos de desarrollo. sources.json registra ruta, tamaño y SHA-256 de cada archivo. Se prepararon un clúster nuevo, roles, puertos, origen, secreto CSRF y contraseñas nuevas en la configuración ignorada de source/.env.

En esa copia se ejecutaron npm ci, db:migrate, db:seed repetido, db:test:prepare, typecheck y build. El seed repetido no cambió las filas existentes. Los siete logs y el log adicional seed-additive.log quedaron bajo el clúster. La API compilada real arrancó con p13_runtime restringido; el entorno hijo limpió variables documentales heredadas.

Chromium aislado inició sesión, creó un documento, consultó detalle/historial/actividad y descargó el PNG de 540 bytes con igualdad binaria y SHA-256. Evidencia: installation.json y installation.png bajo la carpeta del informe operativo. Sin errores de ejecución de página. Este documento se mantuvo al crear el conjunto de medición.

## Conjunto representativo y respaldo

Se generaron 240 documentos nuevos con tres revisiones cada uno, títulos/descripciones, etiquetas, versiones de metadatos y recibos. Nominales TXT de 1024, 32768 y 131072 bytes con contenido ASCII base64 pseudoaleatorio. Primera pareja: PNG y TXT actuales de fixtures. Cuatro cuentas ficticias, lector/editor, concesión y revocación; 200 permisos vigentes. La intención de metadatos 1 se conservó después de confirmar la 2, y la revisión 2 después de confirmar la 3.

Con el documento de interfaz: 241 documentos, 721 revisiones, 39534754 bytes de contenido. En el respaldo: 4 usuarios, 2 sesiones, 240 contadores de metadatos, 241 recibos/detalles de metadatos, 721 recibos originales de documento/revisión, 1165 eventos, 202 detalles de acceso, 200 concesiones y 4 migraciones.

El respaldo usa pg_dump custom en la misma instantánea exportada que snapshot.json. Se comprueban salida cero, cabecera PGDMP y entradas de datos para todas las tablas. La salida parcial no se marca válida. Archivo representativo: .local/backups/backup-57d7731d-6e75-4eee-9482-e1e6857592ef/database.dump, 36976093 bytes, SHA-256 c73bfb277e92558d557c3dfc95045afe48718f5070ecddeccc12466ae960bbef.

El respaldo del original del ensayo completo fue backup-0c4d1580-fced-4238-813d-5e5cbf372fe1/database.dump, 35744 bytes y SHA-256 90f8f0358bd62f4c9d8adc5ba74309f0538d38658a6ea1b799dc1b545c4e681d. Otro respaldo preliminar y su recuperación también permanecen conservados. Sus hashes difieren porque los archivos custom contienen metadatos de cada ejecución; la igualdad lógica se verifica mediante la comparación de registros.

Se corrompió un byte en una copia separada y se preparó un intento parcial sin manifiesto: ambos rechazados antes de restaurar. El respaldo correcto mantuvo su huella y siguió válido. No se alteró el original para demostrar esos fallos.

## Recuperación y nueva operación

Se prepararon roles con contraseñas nuevas: p13_owner para bootstrap/migración y p13_runtime LOGIN sin SUPERUSER, CREATEDB, CREATEROLE, REPLICATION ni BYPASSRLS. pg_restore conservó propietarios y GRANT, sobre una base vacía, con exit-on-error y single-transaction. No se empleó --clean ni se sustituyó una base existente.

Todas las filas coincidieron con snapshot.json, incluidos usuarios y sus hashes, sesiones, UUID, relaciones, metadatos, permisos, auditoría, recibos y migraciones. Se recalculó SHA-256 del bytea de cada revisión y se validaron tamaño y hash persistidos. Catálogo, triggers, funciones, índices y privilegios de tablas/columnas se compararon completos. Única normalización admitida: PostgreSQL aplana la asociación AND del CHECK de tamaño conocido; las demás definiciones se comparan sin omitir diferencias. Las migraciones aplicadas permanecen intactas.

Contra la copia se arrancó la API compilada real y se comprobaron inicio de sesión, permisos, búsqueda por texto/etiqueta, detalle, metadatos, historial idéntico para propietario/lector/editor, actividad exclusiva del propietario y 404 para el revocado, incluido listado sin resultados. Sin sesión: 401. Se descargaron dos revisiones distintas con igualdad binaria en HTTP y Chromium:

| Archivo/revisión | Bytes | SHA-256 |
| --- | ---: | --- |
| muestra-color.png, revisión 1 | 540 | 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a |
| guia-archivo.txt, revisión 2 | 106 | 943fe253548e4c864a0122ee73ac88727ac0bbb535656c014d1bc43a1166bb76 |

Repetir revisión 2 y metadatos 1 devolvió el resultado original sin cambiar la vigente ni los recuentos, aunque ya existían revisión 3 y metadatos 2. Una operación nueva legítima de carla.demo confirmó revisión 4 en la copia recuperada. La instalación origen mantuvo revisión 3, acreditando aislamiento.

Evidencias visuales: recovery.json y recovery.png, en la carpeta operativa. Se paginó actividad hasta el alta original, sin asumir que todos los eventos cabían en la primera página. Lector sin formulario de edición ni actividad administrativa. Sin errores de ejecución de página; solo reintentos acotados de copia local EPERM/EBUSY de descargas en Windows, sin reenviar subidas o contraseñas.

## Reinicio y persistencia

Se detuvo la API antes de capturar el estado y reiniciar PostgreSQL. Tras arrancar el mismo directorio/puerto/identificador, coincidieron todas las filas y el catálogo, tanto en instalación como recuperación. En la copia recuperada se conservaron 722 revisiones y recibos de archivo, incluida la nueva revisión; accesos, eventos, metadatos y recibos también persistieron.

La API volvió a arrancar y aceptó una sesión anterior al reinicio. Los replays antiguos siguieron sin cambiar resultado, vigente ni recuentos; las dos descargas siguieron siendo exactas. La instalación limpia repitió el recorrido HTTP después de reiniciar y conservó sus tres revisiones del documento representativo. El origen operativo original no recibió esos documentos ni cambios.

## Medición observada

Volumen en el momento del respaldo: base 51582643 bytes; almacenamiento de revisions y TOAST/índices 41730048 bytes; contenido 39534754 bytes. Se ejecutaron dos calentamientos y diez muestras secuenciales por ruta, contra la API real recuperada en loopback. El tiempo incluye cuerpo recibido y caché PostgreSQL calentada. Las demás baterías se ejecutaron después de esta medición.

| Recorrido | Mediana ms | p95 observado ms |
| --- | ---: | ---: |
| Listado (20) | 6.65 | 7.82 |
| Búsqueda y etiqueta | 5.91 | 6.76 |
| Historial de 3 revisiones | 3.79 | 4.69 |
| Descarga 131072 bytes | 12.18 | 19.15 |

Con diez muestras, el p95 por rango más próximo coincide con el máximo. Se conservan las diez observaciones, mínimo y máximo en el recibo.

pg_dump: 10.020 s; fase de respaldo registrada, incluyendo captura/listado/huellas: 11.286 s. pg_restore: 3.482 s; fase de recuperación con creación del clúster y comparación: 17.147 s, tras validar inicialmente el respaldo. Son observaciones de este equipo y volumen, sin ensayo de saturación, concurrencia de carga ni compromiso RPO/RTO.

## Regresión y conservación

50/50 pruebas de integración correctas, duración 39.319 s. Los casos se mantienen y sus informes identifican d7e83de. Los ECONNRESET de cargas deliberadamente abortadas pertenecen a los ensayos de límites, no a fallos de aceptación.

- Alta/API: .local/evidence/integration-d9cbabe2-fc27-464a-a9e7-80230ba6a79f/integration.json.
- Revisiones: .local/evidence/revisions-e183f85f-4b76-4bae-9a4e-1c752486e576/revisions.json.
- Colaboración: .local/evidence/collaboration-ce98e15a-c2f1-41c6-8e10-f5e122fbbb85/collaboration.json.
- Organización: .local/evidence/archive-c2587495-18c8-4f99-90af-4b0ccd0671f8/archive.json.
- UI de alta: .local/evidence/ui-d7c8bfe0-454e-45fe-86fd-b6ded5d35af7/ui.json.
- UI de revisiones: .local/evidence/revisions-ui-24ca1874-fe54-4646-8141-f5f9ecf9bee1/revisions-ui.json.
- UI de colaboración: .local/evidence/collaboration-ui-609c0423-840f-4da7-9c34-4febe719f9c4/collaboration-ui.json.
- UI de organización: .local/evidence/archive-ui-48314221-688e-410a-9562-7ee07e1b96bb/archive-ui.json.

Conservación: .local/operations-review/before.json y comprobación posterior correcta. No cambiaron registros previos, migraciones, fixtures o históricos. El PNG histórico patron.png mantiene 581 bytes y SHA-256 37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06; no se confunde con el ejemplo actual de 540 bytes.

Criterio de huellas de fuentes: bytes locales exactos UTF-8/LF, sin normalización previa; fixtures históricos sin recodificación. El manifiesto de file-evidence utiliza una ruta nueva y registra tamaño/SHA-256 por archivo. El recibo nuevo de aceptación se conserva por bytes.

## Ensayos corregidos y procesos

- .local/operations-review/preparation.json: PostgreSQL original estaba detenido y tenía un PID antiguo. Se arrancó el recurso propio y se capturó antes de tocar datos. No hubo borrados.
- recovery-b8bbc763-3a13-4b4e-a18f-864e79583351/failure.json: el control de arranque heredaba handles de Windows y quedaba esperando. Se terminó únicamente el proceso propio, se detuvo el clúster y se redirigió el control a archivos locales.
- recovery-d62e254b-0094-4034-bd0d-8cd95eb55192/failure.json y restored-state.json: filas idénticas pero representación asociativa del CHECK diferente. Se limitó la normalización a esa definición conocida; no se omitió el catálogo completo.
- recovery-d55add74-6653-49c4-b77a-e569c02f1c25/restoration.json: repetición corregida correcta y detenida. El ensayo completo posterior utilizó recursos nuevos y también pasó.

Esas rutas recovery-* están bajo .local/operations. Se conservaron intentos fallidos y estados; no se editaron ni borraron para obtener aceptación. El control final registró seis clústeres detenidos. El PostgreSQL documental original, inicialmente detenido, también quedó detenido al finalizar, sin borrar datos. APIs y contextos Chromium propios cerrados. No se utilizó ni cerró ninguna pestaña personal.

## Revisión editorial y límites

Revisados archivos propios nuevos/existentes, nombres, ejemplos y salidas visibles. Marca pública Gestión documental; sin numeración de coordinación, relatos privados ni atribuciones de elaboración. Se preservan créditos, licencias, referencias técnicas compatibles y evidencias históricas. Esquema, bases, roles, marcador, cookie y cabeceras conservan sus identificadores técnicos; no se usan como marca pública.

No quedan criterios de aceptación local de V1 pendientes. HTTPS externo, Docker, despliegue expuesto y garantías de capacidad/recuperación son evolución futura. El guard existente de production se probó y sigue rechazando HTTP/cookie no Secure. No se acredita antivirus, notificación push, retirada de copias descargadas ni persistencia de intenciones tras recarga. Ver requisitos y comandos reales en OPERATIONS.md.
