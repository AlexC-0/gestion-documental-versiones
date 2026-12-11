# Operación local y recuperación

El objetivo de V1 es una aplicación local reproducible. HTTPS, despliegue expuesto y Docker son evolución futura; el modo production del código sigue exigiendo HTTPS y cookie Secure. El modo local escucha únicamente en 127.0.0.1 y conserva sesión, CSRF, control de origen, permisos y auditoría.

## Instalación y diagnóstico

Windows comprobado, Node.js según package.json y PostgreSQL real. Configuración de uso habitual: npm run db:setup genera .env y .local/credentials.json. En una instalación existente, usar db:start. Antes de npm ci, comprobar db:status y detener solo el PostgreSQL propio si está activo; no borrar pgdata.

Comandos desde la raíz:

~~~powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
npm.cmd run ops:diagnose
~~~

El diagnóstico comprueba servidor, puerto, base, propietario, rol de ejecución sin privilegios de administración y marcador. También comprueba tamaño/SHA-256 de todas las revisiones y cuenta todas las tablas documentales y migraciones. No imprime contraseñas ni URL con credenciales.

## Herramientas y respaldo

El paquete de servidor integrado no contiene pg_dump/pg_restore. El comando siguiente descarga el ZIP portátil del distribuidor indicado por [PostgreSQL para Windows](https://www.postgresql.org/download/windows/) y [EDB](https://www.enterprisedb.com/download-postgresql-binaries?lang=en), y extrae solo las dos herramientas y sus DLL en .local/tools. No registra servicios ni instala componentes globales. tools.json registra versión, tamaño y SHA-256 medido del ZIP; esa huella calculada no es una firma del distribuidor.

~~~powershell
npm.cmd run db:tools
npm.cmd run db:backup
# Otra configuración local del mismo proyecto:
npm.cmd run db:backup -- --env .local/operations/CLUSTER/source/.env
~~~

El resultado identifica una carpeta nueva .local/backups/backup-UUID. Se verifican identidades antes de operar. pg_dump genera un archivo custom bajo una instantánea exportada de una transacción REPEATABLE READ READ ONLY; la comparación de registros usa esa misma instantánea. Se incluyen todas las tablas p13 y public, usuarios, sesiones, documentos, bytes, permisos, auditoría y anexos, versiones, recibos y migraciones. También se conserva la definición y los privilegios de los objetos de la base.

Primero se escribe database.dump.partial. Solo tras salida cero, cabecera PGDMP y listado pg_restore correcto se renombra y se emite manifest.json con complete=true, tamaños, SHA-256, versión de herramienta y recuentos. Un fallo conserva el intento y no produce un manifiesto de respaldo completo. La recuperación comprobada es un paso adicional; el listado del archivo por sí solo no acredita una restauración operativa.

El respaldo y snapshot.json contienen datos privados, hashes de usuarios y sesiones. credentials.json contiene contraseñas ficticias si la configuración de origen dispone de ellas. Se conservan exclusivamente en .local ignorado; no publicar ni incluir en bloques de revisión. Los roles del servidor se recrean con contraseñas nuevas en la restauración, sin reutilizar las del servidor original.

## Restaurar sin sustituir el original

~~~powershell
npm.cmd run db:restore:check -- --backup .local/backups/backup-UUID
~~~

Exige manifiesto completo, archivos esperados, tamaños y huellas correctos antes de crear recursos. Crea un clúster nuevo bajo .local/operations/recovery-UUID con puerto libre propio. initdb crea p13_owner para bootstrap/migración; se crea p13_runtime LOGIN sin SUPERUSER, CREATEDB, CREATEROLE, REPLICATION ni BYPASSRLS. Se crean p13_dev y p13_test, y se verifica que el destino de restauración esté vacío. pg_restore aplica propietarios y GRANT del respaldo en una sola transacción con exit-on-error. No se usa --clean ni se borra una instalación existente.

Se verifican servidor, puerto, base, propietario, rol y marcador. Se comparan todas las filas por valores/UUID, las huellas recalculadas de cada bytea, relaciones, restricciones, índices, triggers, funciones y privilegios de tablas/columnas. Única normalización del catálogo: la asociación AND conocida del CHECK de tamaño que pg_restore aplana; no se omiten otras definiciones ni se modifica ninguna migración aplicada. El resultado se guarda en restoration.json, separado del respaldo inmutable. El clúster queda detenido y conservado.

La restauración de aceptación mantiene el nombre lógico p13_dev. El comando rechaza restaurar sobre una base existente y no permite elegir servidores arbitrarios. Los descriptores y rutas se limitan a recursos propios dentro de .local, sin enlaces simbólicos.

## Arranque de una copia conservada

Usar las rutas exactas impresas por los comandos; CLUSTER representa una carpeta real, no un nombre que deba crearse manualmente.

~~~powershell
npm.cmd run ops:cluster -- describe --directory .local/operations/CLUSTER
npm.cmd run ops:cluster -- start --directory .local/operations/CLUSTER
node scripts/diagnose.mjs --env .local/operations/CLUSTER/app/.env
node --env-file=.local/operations/CLUSTER/app/.env apps/api/dist/server.js
# Tras detener esa API con Ctrl+C:
npm.cmd run ops:cluster -- stop --directory .local/operations/CLUSTER
~~~

La API publica su origen local en el arranque. No ejecutar desde una consola que ya exporta DATABASE_URL, PORT u otras variables documentales de otra instalación: Node prioriza variables heredadas frente al archivo. El ensayo automatizado limpia esas variables del entorno hijo. La configuración de una instalación limpia está en CLUSTER/source/.env, no en CLUSTER/app/.env; su API se arranca desde esa copia y usa sus compilados.

El control valida directorio de datos, puerto e identificador del clúster antes de detenerlo. Solo afecta al proceso propio descrito. Un clúster ya detenido no se borra ni se reinicia para detenerlo.

## Ensayo completo de aceptación

~~~powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:operations
~~~

Copia las fuentes actuales sin .git, node_modules, dist, .env, .local ni datos de desarrollo. Genera nuevas contraseñas, secreto CSRF, origen y puertos; ejecuta npm ci, migraciones, seed aditivo, tipos y compilación en esa copia. Arranca la API real con p13_runtime y comprueba HTTP y Chromium aislado. sources.json registra los bytes exactos copiados.

Crea 240 documentos ficticios con tres revisiones cada uno, tamaños nominales 1024/32768/131072 bytes, metadatos/etiquetas, lectores, editores, revocación y recibos. La primera pareja de revisiones conserva los fixtures PNG/TXT para comparar descargas; un documento adicional procede del recorrido visual de instalación. El volumen final exacto, equipo y método figuran en acceptance.json.

Verifica recuperación, descargas, permisos, actividad y replays antiguos antes de efectuar una revisión nueva legítima en la copia. Reinicia PostgreSQL y la API de instalación y recuperación, compara de nuevo las filas y comprueba sesión persistida, descargas y recibos. Mide latencia HTTP local secuencial con dos calentamientos y diez muestras por ruta; mide también almacenamiento, respaldo y restauración. No es una prueba de concurrencia de carga ni una garantía de capacidad productiva.

Cada ejecución usa rutas nuevas, conserva intentos fallidos y detiene sus APIs, navegadores y clústeres al terminar. No altera datos operativos del origen ni crea commits o publicación. Las evidencias de aceptación públicas omiten contraseñas y filas privadas; snapshots, respaldos, configuraciones y logs permanecen locales.
