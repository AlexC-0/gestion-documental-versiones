# Verificación de revisiones e historial

Fecha: 10 de diciembre de 2026.
Base publicada: 6da71081cf1f2cec33e82a809ba7ba703ecd1506.
Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main, remoto origin en AlexC-0/gestion-documental-versiones. HEAD y main remoto coincidían; árbol inicialmente limpio. Los cambios nuevos no están publicados.

## Historia y conservación

La preparación de presentación y ejemplos anterior a 6da7108 se publicó en esa base. Su documento de verificación se conserva íntegro en [history/verification-6da7108.md](history/verification-6da7108.md). Las evidencias iniciales de [EVIDENCE.md](EVIDENCE.md) no se han regenerado.

Antes de instalar o migrar se guardó .local/revisions-review/before.json con los registros de documents, revisions, audit_events e idempotency de las bases de desarrollo y pruebas. Las revisiones incluyen un SHA-256 calculado por PostgreSQL sobre bytea. El contraste posterior comprueba cada registro anterior: UUID, metadatos, referencia vigente, bytes, evento y recibo. Se conservaron también la migración inicial y todos los fixtures.

## Entorno real

Windows 10, release 10.0.19045, x64; PowerShell 5.1; Git 2.56.1; Node.js v24.13.0; npm 11.6.2; PostgreSQL real 17.12. Los informes obtienen plataforma, release, arquitectura y Node desde el proceso.

Chromium 159.0.8154.6 headless aislado sobre Windows. No se utilizó el puente ni el navegador personal. Los contextos, conexión CDP y procesos API de prueba propios se cerraron al terminar.

## Comandos ejecutados y resultados

| Comando | Resultado |
| --- | --- |
| git status --short; git branch --show-current; git remote -v; git rev-parse HEAD; git ls-remote origin refs/heads/main | Identidad, base publicada y árbol inicial limpio comprobados |
| node --env-file=.env scripts/conservation.mjs capture | Instantánea de conservación anterior a cambios de datos |
| npm.cmd run db:stop; npm.cmd ci; npm.cmd run db:start | Parada limpia, 147 paquetes instalados, 0 vulnerabilidades reportadas y arranque conservando datos |
| npm.cmd run db:test:prepare | Identidad de la base aislada verificada por el entorno; migración y seed aditivo correctos |
| npm.cmd run db:migrate | Actualización compatible de la instalación local existente |
| npm.cmd run typecheck | API y React correctos |
| npm.cmd run build | API y frontend compilados correctamente |
| npm.cmd run test:integration | 24/24 correctas: 13 previas, 9 de revisiones y 2 de migración |
| node --env-file=.env --import tsx --test --test-concurrency=1 tests/revisions.test.ts | 9/9 al ampliar el caso de clave repetida con bytes distintos |
| npm.cmd run test:ui | Recorrido anterior y recorrido de revisiones correctos |
| node --env-file=.env --import tsx tests/revisions-ui.ts | Recorrido final correcto tras mantener bloqueada la navegación hasta completar la operación |
| node --env-file=.env scripts/conservation.mjs verify | Registros y archivos anteriores conservados |
| node scripts/file-evidence.mjs | Nuevo manifiesto de bytes exactos y SHA-256, sin sobrescribir históricos |
| git diff --check | Correcto |

Las 13 pruebas previas mantienen sus casos; se actualizó únicamente la identificación de base y entorno del informe. Los ECONNRESET registrados al abortar deliberadamente cargas incompletas pertenecen a esas comprobaciones controladas.

## Migración

002_revision_history.sql amplía las restricciones de evento y operación sin modificar filas previas. Añade UPDATE únicamente sobre documents.current_revision_id y updated_at. No concede UPDATE, DELETE ni TRUNCATE sobre revisiones, eventos o recibos; tampoco permite editar título, descripción o propietario.

La migración inicial permanece en sus 3754 bytes y SHA-256 7810dd0001f8e49ff3499205c571c34dedfbd864155b6cca4b9a47ddf817bfbd. La migración nueva tiene 549 bytes y SHA-256 56e73fe23a717bbf9213d6815f1dc6d89ca466fbb1a50c0f81a3fc15c36a5e06. El histórico verification-6da7108.md conserva sus 7234 bytes y SHA-256 dd860464ad3c8d1e1b8a71e624c68473b8733144babc40db5a0c425518c2eaa2. Los hashes se calculan sobre bytes locales exactos; fuentes UTF-8 y LF, fixtures sin normalización.

Bases auxiliares creadas expresamente y conservadas:

- p13_test_upgrade_286d9d7a: migración inicial, seed, documento/revisión/recibo reales, instantánea, migración incremental y comparación íntegra. Revisión 2 creada después sin alterar revisión 1 ni el recibo original.
- p13_test_install_7f181e4f: instalación nueva con ambas migraciones, seed y recorrido de dos revisiones mediante servicios reales.

Se verificaron nombre, propietario p13_owner, rol de ejecución p13_runtime y marcador persistido p13-documentos. No se utilizó SQLite ni persistencia en memoria. Cada repetición crea recursos nuevos con nombres explícitos; no se borran bases anteriores.

Evidencias: .local/evidence/migration-8048c6a9-2431-45a2-af0a-261fe10a16b1/migration.json y .local/evidence/migration-d5309245-283f-49f1-b7f8-a2ce72d40925/migration.json.

## Integración

La batería verifica:

- Creación de revisión 2 e historial [2,1], campos completos y dos descargas exactas distintas.
- Creación de 3 y replay de 2 con su clave y cuerpo originales: devuelve 2, mantiene 3 y conserva vigente, filas, eventos y recibos.
- Misma clave con otro motivo o bytes distintos: 409 sin escrituras.
- Dos cambios diferentes desde igual base: 201 y 409; solo se prepara otro envío después de consultar la vigente.
- Dos reintentos concurrentes iguales: mismo resultado y una sola revisión, evento y recibo.
- Fallo interno inducido después de revisión, vigente, evento y recibo, antes del commit: rollback completo y reintento legítimo correcto. Sin endpoint ordinario de fallo.
- Historial, descargas y replay protegidos: 401 sin sesión/inactivo, 404 ajeno/inexistente.
- Validación compartida de archivo, motivo y UUID de partida.
- Permisos adicionales mínimos y cuatro cargas simultáneas compartidas.

Informe completo inicial: .local/evidence/integration-9e858b82-c727-4285-97d3-ce0d1b438902/integration.json.
Informes nuevos: .local/evidence/revisions-aaeab337-2681-4902-99b9-638dbc075240/revisions.json y .local/evidence/revisions-3a7b43b0-0023-432e-81cb-11a83c47c49b/revisions.json.

## Interfaz

Recorrido previo conservado: .local/evidence/ui-532aa312-211f-435d-98b8-434e0a6dc354/ui.json.
Recorrido final de revisiones: .local/evidence/revisions-ui-eb3ee034-3edc-4ab4-9e9e-26dc528b11f2/revisions-ui.json.
Una ejecución correcta anterior se conserva en .local/evidence/revisions-ui-cf6fcd5c-7c46-4cfe-b1dc-2f0ed8efa924.

Documento final: c4d89452-3453-4ce9-84bc-c44d539db3a9.

| Descarga desde el mismo historial | UUID de revisión | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Revisión 1, PNG | 419ebafc-98b7-4314-a18c-2d11f666548a | 540 | 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a |
| Revisión 2, TXT | 01b79fb9-4f41-4510-b4b6-231dff5f3c53 | 106 | 943fe253548e4c864a0122ee73ac88727ac0bbb535656c014d1bc43a1166bb76 |

Ambas descargas se compararon directamente byte a byte con sus fixtures. Las peticiones del navegador usaron el UUID seleccionado, sin depender de la vigente.

Se interrumpió con CDP la respuesta de la subida real de revisión 2 después del commit. Se creó revisión 3 antes de pulsar Reintentar revisión pendiente. La interfaz devolvió 2, mostró 3 vigente y mantuvo todos los recuentos y updated_at. Misma clave en ambos envíos.

Después se provocó una base obsoleta: se creó 4 por otra petición del mismo propietario y se envió desde la interfaz con base 3. Resultado 409, sin reenvío automático. Fue obligatorio consultar 4 antes de preparar y guardar 5. Historial final [5,4,3,2,1].

Comprobados número, fecha, autor, motivo, nombre, tamaño, SHA-256 y distintivo de vigente. Sin sesión: 401; otra cuenta: 404 en historial y ambas descargas, sin documento en listado. Sin errores de ejecución de página ni desbordamiento a 375 px. El lector de artefactos necesitó dos reintentos acotados de lectura Windows; no reintenta credenciales.

No hubo ensayos fallidos nuevos en esta ejecución. Se mantienen los fallos históricos y sus correcciones en los documentos y rutas anteriores.

## Revisión editorial y límites

Revisados archivos propios modificados y nuevos, nombres, interfaz, mensajes, ejemplos e informes. Se conservan licencias, créditos, contratos HTTP, identificadores técnicos compatibles y referencias históricas verificadas. Se conservan los nombres y contratos de cookie, cabecera, esquema, roles y marcador, y los bytes de los fixtures originales.

El alcance sigue limitado al propietario. Colaboración, búsqueda, edición de metadatos y auditoría consultable quedan pendientes. Tampoco se acredita capacidad medida, despliegue productivo, restauración ni alternativa Docker. Publicación de código y funcionamiento local se distinguen expresamente.
