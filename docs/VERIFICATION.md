# Verificación de organización y consulta documental

Fecha: 10 de diciembre de 2026.
Base publicada revisada: 592991c561f095290af63a247ade8cc71a9d86bb.
Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main y remoto origin en AlexC-0/gestion-documental-versiones. HEAD y main remoto coinciden con esa base. El árbol estaba limpio antes de editar. Los cambios actuales no están publicados ni preparados en el índice.

## Historia y conservación

La preparación de colaboración anterior a 592991c ya se publicó. Su verificación se conserva íntegra en [history/verification-592991c.md](history/verification-592991c.md): 10564 bytes, SHA-256 7ec8c76b1a11a43a2a87b77ab8bb0a0a98c088269926d4497f5a760ccf81994f. Se comparó directamente con el archivo de ese commit. Las evidencias anteriores no se han regenerado.

Instantánea previa nueva: .local/archive-review/before.json. Comprueba por registro documentos, revisiones con hash del bytea, recibos, eventos, concesiones y detalles de acceso de p13_dev y p13_test. El verificador también admite las tablas nuevas en futuras capturas. Comprobación posterior correcta: UUID, cabeceras previas, referencia vigente, revisiones, bytes, permisos, eventos, recibos y archivos históricos conservados. Las pruebas nuevas crean documentos distintos; no reescriben los anteriores para obtener aceptación.

Los ocho fixtures conservan sus bytes y huellas, incluidos los cuatro originales históricos. patron.png histórico mantiene 581 bytes y SHA-256 37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06. Los ejemplos actuales se distinguen en el manifiesto por ruta y criterio.

## Entorno realmente utilizado

Windows 10, release 10.0.19045, x64; PowerShell 5.1.19041.6456; Git 2.56.1.windows.2; Node.js v24.13.0; npm 11.6.2; PostgreSQL real 17.12.

Chromium aislado 159.0.8154.6, headless, con contextos separados por cuenta y locale es-ES. Los informes detectan plataforma, release, arquitectura, Node y versión del navegador. Se cerraron contextos, navegador y procesos/conexiones API de prueba propios. No se utilizó el puente ni el navegador personal. No hubo SQLite ni sustitutos de persistencia en memoria.

## Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| git status --short; git branch --show-current; git remote -v; git rev-parse HEAD; git ls-remote origin refs/heads/main | Carpeta, main, origin y base publicada comprobados; árbol inicial limpio |
| $env:CONSERVATION_DIR='.local/archive-review'; node --env-file=.env scripts/conservation.mjs capture | Instantánea nueva conservada |
| npm.cmd run db:stop; npm.cmd ci; npm.cmd run db:start | Parada limpia del PostgreSQL propio, 147 paquetes, 0 vulnerabilidades reportadas por instalación y arranque conservando pgdata |
| npm.cmd run db:test:prepare | Identidad, migración y seed aditivo correctos |
| npm.cmd run db:migrate | Migración compatible en desarrollo |
| npm.cmd run typecheck | API y React correctos |
| npm.cmd run build | Compilación correcta |
| node --env-file=.env --import tsx --test --test-concurrency=1 tests/archive.test.ts | 14/14 nuevas correctas tras corregir codificación |
| npm.cmd run test:integration | 50/50 correctas: las 36 anteriores y 14 nuevas |
| npm.cmd run test:ui | Cuatro recorridos completos correctos tras corregir el selector del recorrido previo |
| node --env-file=.env --import tsx tests/archive-ui.ts | Recorrido nuevo correcto tras bloquear nuevas cargas durante una edición pendiente |
| $env:CONSERVATION_DIR='.local/archive-review'; node --env-file=.env scripts/conservation.mjs verify | Registros y archivos anteriores conservados |
| node scripts/file-evidence.mjs | Manifiesto nuevo de bytes exactos y SHA-256 |
| git diff --check | Correcto |

Las 36 pruebas anteriores se mantienen. La prueba de permisos de cabecera ahora admite UPDATE de título y sigue denegando propietario, revisiones, eventos y recibos. La nueva cobertura comprueba límites y demás columnas protegidas. Los informes de regresión identifican la base actual. Los ECONNRESET de cargas abortadas son fallos controlados de los ensayos de límites.

## Migración, instalación y SQL

004_document_metadata.sql: 1844 bytes, SHA-256 13560d46e0107d4c0075f5550ccd57b6fad448aaf9aff3a579957baa4a2e0d91. Las migraciones anteriores permanecen intactas.

Crea contador de versión separado, recibos de metadatos y anexos de auditoría inmutables. Ausencia de contador significa versión 0; no cambia las filas históricas de documentos. Ejecución solo recibe lectura/inserción de esas tablas, UPDATE del contador y UPDATE de title/description/tags; conserva el permiso previo de updated_at. No recibe modificación de propietario, fecha de alta, revisiones, eventos, recibos ni detalles históricos. Los recibos y anexos nuevos rechazan UPDATE/DELETE y carecen de UPDATE/DELETE/TRUNCATE para ejecución.

Ensayos nuevos: p13_test_upgrade_0a5b1a92, preparada hasta colaboración con documento, revisión, recibo, concesión y auditoría; p13_test_install_3162da3b, instalación actual nueva. En ambas se verificaron nombre, propietario p13_owner, marcador p13-documentos y rol p13_runtime. Todas las filas anteriores coincidieron al migrar; se editó después con versión 1 y se descargaron los bytes originales.

La regresión también comprobó instalación y actualización en p13_test_upgrade_cbb1c392 y p13_test_install_9d6d4b98. Las bases auxiliares propias se conservan; no se borraron ni reutilizaron recursos ajenos. El índice ordinario de actividad se probó sobre estas bases locales. No se afirma migración sin bloqueo a escala productiva; es una migración de avance sin borrado automático de historia.

Criterio de huellas: bytes locales exactos, sin normalización previa. Fuentes UTF-8 y LF; fixtures históricos sin recodificación. El manifiesto identifica ruta, cantidad de bytes, SHA-256 y criterio por archivo.

## Metadatos, conflicto y autorización

Propietario y editor confirmaron cambios. Lector recibió 403; editor reducido recibió 403 incluso al repetir una clave confirmada; cuenta revocada recibió 404, equivalente a inexistente. Sin sesión: 401. El permiso se consulta antes del recibo, después de esperar por la cabecera y antes de confirmar.

NFC, CRLF a LF, espacios exteriores, etiquetas minúsculas sin duplicados y límites explícitos comprobados. Se rechazaron título vacío/excesivo, controles, descripción excesiva, etiquetas inválidas/excesivas, base inválida y campos desconocidos sin filas parciales. Se compararon las revisiones y los recibos de archivo completos antes y después; se conservaron bytes, nombres y vigente. Una revisión nueva no invalidó la versión de metadatos ni fue revertida por la edición.

Dos ediciones distintas con base 0: una 200 y otra 409, un evento y un recibo. Una decisión explícita sobre la base consultada pudo confirmar. Dos peticiones simultáneas con misma clave/cuerpo devolvieron el mismo resultado con un solo evento y recibo.

La API de prueba descartó la respuesta después del commit mediante un hook exclusivo del ensayo. La versión 1 quedó confirmada; después se creó la 2 y el replay de la primera devolvió 1 sin mover la 2 ni cambiar recuentos. Clave igual y datos distintos: 409. Un fallo controlado después de todas las escrituras revirtió cabecera, versión, evento y recibo; desactivar al actor antes del commit también revirtió, restaurando el estado en finally.

Se observó wait_event_type=Lock en pg_stat_activity. Revocación retenida, edición esperando y revocación confirmada primero: 404 sin edición parcial. Reducción a lector confirmada primero: 403 sin edición. El orden depende del bloqueo PostgreSQL, no de esperas simuladas ni mutex de proceso.

Informe: .local/evidence/archive-038d47a9-6e13-44d9-86e9-ef8dce335efc/archive.json.

## Búsqueda y actividad

Datos ficticios con un prefijo único: cinco documentos propios, uno compartido y uno privado ajeno. La cuenta vio seis, cinco con scope=owned y uno con scope=shared; la aparición del privado no cambió resultados ni visible_total. Tres coincidieron con todas las etiquetas. Se probaron signos literales %, _ y barra inversa, normalización, filtros AND, páginas sin solapamientos, página sin filas conservando total, sin coincidencias y parámetros inválidos. El título y la etiqueta reservados no se descubrieron.

La actividad del propietario mostró eventos históricos de alta con datos de revisión, cambios de metadatos con anterior/nuevo y autor, y datos administrativos de acceso mediante anexos existentes. Recuento y páginas de dos eventos sin duplicados. Lector/editor: 403; revocado e inexistente: mismo 404; sin sesión: 401. Sin bytes, contraseñas, huellas idempotentes o sesiones en la respuesta. SQL negó modificación/borrado/truncado de las tablas inmutables.

La autorización se aplica antes de contar y paginar. El cliente descarta resultados tardíos y distingue carga, archivo vacío, búsqueda sin coincidencias y error. La paginación offset tiene orden estable, pero altas entre peticiones pueden desplazar páginas.

## Interfaz final y descarga

Informe del recorrido nuevo en la batería completa: .local/evidence/archive-ui-11645ff4-6763-4c8b-b7b7-dc0e70032d4b/archive-ui.json.
Documento: 0a7c41fd-8589-4264-b29b-a711241ad56a.

El editor confirmó una edición cuya respuesta se perdió. El propietario mantuvo su borrador al actualizar el documento, recibió 409, consultó los valores actuales y preparó explícitamente su edición sobre ellos. Se confirmó la versión 2. El editor reintentó con la misma clave y cuerpo de la versión 1; recibió su resultado original, vio después la versión 2 y no duplicó eventos ni recibos.

Después se localizó el documento por título y dos etiquetas, con scope propio. Se consultó historial y se descargó la revisión inicial por UUID, conservando el nombre original y la vigente. El propietario consultó actividad con los dos cambios de metadatos, autor, antes/después, alta y descarga autorizada. El lector no mostró formulario de metadatos ni actividad administrativa.

Original descargado: PNG, 540 bytes, SHA-256 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a. Comparación directa byte a byte con tests/fixtures/muestra-color.png correcta. Artefacto: original-descargado.png; captura: consulta-y-actividad.png, en la misma ruta de evidencia.

Una comprobación posterior del mismo recorrido verificó además que los controles de nueva carga quedan deshabilitados mientras la edición espera confirmación, evitando sustituir el documento y perder su intención. Informe final: .local/evidence/archive-ui-cd2fc40b-0f99-4a32-b279-159d4626a05c/archive-ui.json; documento 0fc11143-1c28-43dc-a466-94b505323e14. Mismos bytes, huella y navegador; recorrido completo correcto.

Se retuvo una respuesta antigua de búsqueda, se obtuvo la nueva y se liberó la antigua: los resultados nuevos permanecieron. Veintiún documentos verificaron la segunda página y el reinicio al cambiar criterios. Se limpiaron filtros, se distinguieron vacío y sin resultados y se indujo una respuesta de error sin presentarla como vacío. Sin errores de ejecución de página.

Recorridos de regresión finales:
- Alta: .local/evidence/ui-04a3a9dc-58ae-43d7-b7e8-005c5f91e07b/ui.json; título, marca GD, nombre accesible, descarga, autorización, móvil y replay de alta correctos.
- Revisiones: .local/evidence/revisions-ui-27bb56b4-537a-440e-b21d-ab4e0655957a/revisions-ui.json; dos descargas exactas, replay de 2 tras 3 y conflicto explícito conservados.
- Colaboración: .local/evidence/collaboration-ui-bfdebb41-f160-41a3-9958-ab95fc1c41b4/collaboration-ui.json; mismo historial, lector/editor, reducción y revocación correctos.

Regresión PostgreSQL: .local/evidence/integration-6a76c24a-812f-46b6-a8c6-91f53cdba95e/integration.json, .local/evidence/revisions-747a66a4-6730-4eb3-8795-051471fd5ca6/revisions.json y .local/evidence/collaboration-5135b441-ff2c-4979-94eb-9a0d7a1fa1cd/collaboration.json.

## Ensayos corregidos conservados

- .local/evidence/archive-4f5154d2-391f-4cc4-832f-2db5970add82/failure.json: 13/14; transferencia accidental ASCII de textos nuevos. Corregida a UTF-8 y revisada la interfaz antes de la validación final.
- .local/evidence/archive-ui-ee200553-a34c-4101-80b7-7750a809aa24/failure.json y .local/evidence/archive-ui-2e902b42-f629-4dab-9d70-97c62fb1f899/failure.json: claves React compartidas por componentes hermanos duplicaban el formulario al actualizar. Claves distintas por componente; borrador y respuesta perdida verificados después.
- .local/evidence/archive-ui-bdb0e7fd-4d1f-4618-865d-55944bbf5bc9/failure.json: selector sin nombre accesible exacto. Se añadió aria-label a Documentos.
- .local/evidence/archive-corrections-225e3e2c-7d19-4562-9788-43ade9268c9d/corrections.json: literal SQL del ensayo visual corregida antes de iniciar navegador y selector del recorrido previo acotado a Nuevo documento al añadir búsqueda por descripción.
- .local/evidence/archive-ui-93156c6c-f097-4d56-9489-993c4cf794fb/failure.json: aserción isDisabled aplicada al fieldset. Se sustituyó por aserciones sobre el campo Título y el botón de carga; ambas verificaron el bloqueo y el recorrido completo pasó.
- Recorrido nuevo correcto anterior: .local/evidence/archive-ui-34b6570b-5fc3-465d-b0ad-171f9c9b01c0. La ejecución final completa permanece separada.

No se eliminaron datos ni evidencias fallidas para obtener resultados correctos. Los reintentos de copia/lectura de descargas en Windows se limitan a EPERM/EBUSY de archivos locales; no repiten subidas ni credenciales.

## Revisión editorial y aceptación pendiente

Revisados archivos propios nuevos y existentes, nombres, textos, ejemplos y salidas. Se conserva Gestión documental como marca pública. Se mantienen referencias técnicas compatibles de esquema, bases, roles, marcador, cookie y cabeceras; no se usan como marca. Créditos, licencias y evidencias históricas permanecen intactos.

La organización y consulta local quedan comprobadas. La aceptación global de V1 sigue pendiente de restauración desde respaldo, capacidad medida, instalación productiva y arranque reproducibles, HTTPS/cookie Secure y aceptación del despliegue. Docker no se validó. No hay notificación push, retirada de copias descargadas ni persistencia de intenciones tras recarga o cambio de cuenta. No se afirma capacidad productiva ni migración sin bloqueo.
