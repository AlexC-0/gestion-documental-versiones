# Decisiones y recorrido

## Almacenamiento y entidades

bytea permite confirmar contenido y metadatos en la misma transacción, sin coordinar una carpeta externa ni exponer archivos estáticos. No se recodifica el archivo recibido. La decodificación de imagen y el análisis PDF se usan únicamente para validar; se persiste el Buffer original.

documents contiene identidad, propietario, título, descripción, etiquetas, fechas y referencia vigente. revisions contiene bytes, nombre saneado, MIME validado, tamaño real, SHA-256, número, autor, fecha y motivo. La clave compuesta (documento, revisión) impide apuntar a una revisión de otro documento. La referencia es obligatoria y su restricción se difiere hasta el commit, permitiendo insertar ambas entidades sin estados parciales confirmados.

El número es único por documento y positivo. El tamaño debe coincidir con octet_length y estar entre 1 y 10485760. El rol p13_runtime puede insertar revisiones y eventos y no actualizarlos, borrarlos ni truncarlos. Los triggers también rechazan UPDATE/DELETE del propietario. El propietario del clúster se reserva para instalación y migración del recurso local dedicado; no es la identidad de la API.

## Sesión y permisos

La cookie lleva un token aleatorio de 256 bits y es HttpOnly/SameSite Strict. PostgreSQL guarda únicamente su SHA-256, usuario y caducidad. La API relee sesión y usuario activo en cada petición; creación y descarga vuelven a comprobarlos dentro de la transacción. No se acepta identidad del cliente. El replay de alta comprueba la propiedad; el de revisión exige propietario o editor vigente antes de devolver el recibo.

Las mutaciones exigen Origin exacto y cabecera de solicitud propia. Las mutaciones con sesión exigen además token CSRF derivado mediante HMAC de la cookie y un secreto local. El login también exige origen y cabecera propia y tiene límite de frecuencia. Secure se activa según configuración y es obligatorio con HTTPS en modo producción.

Listado, detalle e historial consultan conjuntamente propiedad y concesión vigente. La descarga comprueba el permiso bajo bloqueo compartido de cabecera. Sin acceso e inexistente tienen el mismo 404 y cuerpo. Las denegaciones se auditan sin entregar metadatos al cliente. No hay permisos globales de demostración.

## Alta, transacción e idempotencia

La petición se recibe y valida por completo antes de abrir la transacción. Se normalizan NFC, saltos de línea y espacios exteriores de título/descripción; se sanea el nombre y se calcula SHA-256. La huella incluye esos metadatos, MIME, tamaño y hash de bytes. No depende del boundary ni del orden de partes multipart.

Con un único cliente PostgreSQL: BEGIN, autorización, bloqueo advisory transaccional por actor/operación/UUID de clave, autorización de nuevo y consulta de resultado previo. Un replay equivalente devuelve los mismos identificadores. Una huella diferente produce 409. Una creación nueva inserta documento, revisión 1, evento y resultado idempotente; el documento ya referencia la revisión generada. La respuesta 201 se envía tras COMMIT. Un error revierte las cinco piezas. Una colisión de hash del bloqueo solo serializaría solicitudes adicionales; la clave primaria sigue distinguiendo las intenciones.

No hay deduplicación global por hash. Dos claves distintas pueden crear dos documentos iguales. El formulario mantiene clave y FormData en memoria ante fallo de red, 429 o 5xx, y bloquea la edición para que el reintento conserve su intención. Una recarga pierde la intención: la interfaz lo advierte. Las credenciales de login no se conservan para reintentos.

## Límites y descarga

Un archivo por petición, cuatro cargas simultáneas por proceso, dos campos, tres partes, nombres de campo de hasta 32 bytes, campos de hasta 8000 bytes y cabeceras multipart de hasta 4096 bytes/24 pares. Cuerpo máximo: 10 MiB + 32768 bytes; la sobrecarga comprobada al terminar tampoco supera 32768 bytes. El contador observa el flujo original sin duplicar su consumo. Se limita la decodificación de imágenes a 40 millones de píxeles. No se afirma protección antivirus.

Cada descarga recupera bytes únicamente tras consultar el permiso efectivo y la relación documento/revisión. Se comparan tamaño y SHA-256 antes de responder, se registra download.authorized y se envía attachment, nombre saneado, nosniff y Cache-Control private, no-store. Una discrepancia registra download.integrity_error y rechaza el envío. El evento acredita autorización, **no recepción completa** por el cliente.

## Recorrido técnico

Recorrido: main.tsx crea FormData y una clave → app.ts valida sesión y CSRF → uploads.ts recibe/valida bytes → documents.ts confirma en PostgreSQL → el detalle muestra metadatos → el botón llama a la ruta de descarga y recibe un Blob con los bytes originales.

Para modificar un campo validado: actualizar el esquema en uploads.ts, límites y formulario en main.tsx, contratos y pruebas de normalización/límites. Si cambia un límite persistido, añadir una migración nueva; no editar migraciones ya aplicadas.

Para añadir un formato: acordar primero el alcance, añadir extensión/MIME y validación real de contenido en uploads.ts, restricción SQL mediante migración, accept/mensajes en interfaz, contrato, fixture válido y pruebas positivas/negativas e igualdad binaria. No basta con permitir la extensión.

La compatibilidad se contrastó con el [calendario de Node.js](https://github.com/nodejs/Release) y los [requisitos de Vite](https://vite.dev/guide/). La [distribución PostgreSQL para Windows](https://www.npmjs.com/package/@embedded-postgres/windows-x64) proporciona initdb, pg_ctl y postgres locales.

## Nuevas revisiones e historial

La migración incremental no modifica las revisiones ni recibos existentes. Amplía los tipos de evento/operación y concede UPDATE solo sobre referencia vigente y fecha de documents. Revisiones, eventos y recibos siguen sin permisos de modificación para ejecución.

Cada alta de revisión usa un cliente y una transacción. Tras validar el archivo completo, autoriza la sesión, toma el bloqueo de la clave por actor/operación y bloquea la cabecera del documento y verifica propiedad o permiso de editor. Relee la sesión después de esperar. Consulta el recibo confirmado antes de comparar el UUID de partida. Un replay devuelve el número original sin cambiar cabecera, timestamps ni recuentos.

Sin recibo, una base distinta de la vigente causa 409. Con base válida, se obtiene el número bajo el bloqueo de cabecera, se inserta la revisión siguiente y se actualizan vigente, evento y recibo antes del commit. El bloqueo se toma sobre la cabecera sin un join que pueda perderla al reevaluarse después de una espera concurrente.

El historial consulta propiedad y revisiones en una sola sentencia, por lo que su distintivo de vigente y sus filas pertenecen a la misma instantánea. Solo devuelve metadatos. Cada botón descarga el UUID exacto de su fila mediante la ruta existente con verificación de integridad.

El formulario conserva el cuerpo y su clave ante errores de red y bloquea la navegación mientras resuelve la operación. Ante 409 exige consultar la vigente y una acción explícita para preparar otro envío con clave nueva. No persiste archivos ni credenciales en almacenamiento del navegador.

## Colaboración documental

Una fila de document_access representa el permiso vigente del destinatario; su clave compuesta impide duplicados. El propietario conserva el control por owner_id, no por una concesión que pueda revocarse. Un trigger impide representarlo como destinatario y exige que granted_by corresponda al propietario.

La migración 003_document_access.sql conserva las filas y columnas de documentos, revisiones y recibos. Amplía los tipos de auditoría y crea access_audit_details como anexo inmutable del evento, evitando cambiar la representación de los eventos anteriores. Los permisos SQL nuevos se limitan a consultar/insertar/borrar concesiones, actualizar su nivel/fecha e insertar/consultar los detalles de auditoría. Sin UPDATE, DELETE ni TRUNCATE sobre auditoría o revisiones.

La autorización de sesión y el permiso efectivo se centralizan en authorization.ts. Las mutaciones se comprueban antes de procesar el cuerpo y de nuevo dentro de la transacción, sin confiar en la vista del navegador. La revisión recupera el recibo solo después de comprobar el permiso actual: un editor reducido o revocado no recupera un resultado confirmado mediante la ruta de escritura.

Concesiones y nuevas revisiones comparten bloqueo PostgreSQL de cabecera. Después del bloqueo se lee la concesión vigente y antes de confirmar se revalidan sesión y capacidad. Revocación confirmada primero implica 404 para la revisión pendiente; reducción a lector implica 403. Una revisión que obtiene primero el bloqueo puede terminar, y la revocación posterior deniega todo acceso siguiente. Los ensayos observan wait_event_type=Lock en PostgreSQL, no una espera simulada en memoria.

PUT define el estado deseado y DELETE es idempotente respecto de la ausencia de concesión. Solo los cambios reales generan evento y detalle; no se reenvían mutaciones de acceso automáticamente tras errores. La interfaz consulta el estado y exige una nueva decisión explícita. Los archivos ya descargados no se pueden retirar.

El propietario selecciona destinatarios entre cuentas activas mediante prefijo, con dos caracteres como mínimo y diez resultados como máximo. Solo se devuelven identificador y nombre. No se ofrece un directorio público ni información de sesiones.

La interfaz distingue propios/compartidos y muestra el permiso efectivo. Solo el propietario ve Administrar accesos; propietario/editor ven Añadir revisión. Se actualiza al recuperar foco, pulsar Actualizar documento o recibir una denegación. Al revocar se limpia el detalle y al reducir a lector se retira el formulario. No se promete notificación push.

El seed añade una tercera cuenta ficticia sin sustituir contraseñas, reactivar usuarios ni borrar actividad. Los ejemplos y migraciones históricas mantienen sus bytes; las nuevas evidencias se guardan en rutas distintas.

## Metadatos, búsqueda y actividad

La migración incremental crea una tabla pequeña de versiones de metadatos, sin añadir columnas a las filas históricas de documents ni modificar revisiones, permisos o recibos existentes. Ausencia de versión significa 0. La edición actualiza únicamente título, descripción, etiquetas y updated_at; el contador es independiente de la revisión del archivo. Una revisión nueva no invalida una edición de metadatos por sí sola ni la edición mueve la vigente.

metadata_receipts conserva el resultado normalizado confirmado por actor/clave; metadata_audit_details vincula al evento la versión y los valores anterior/nuevo. Ambas tablas son inmutables para ejecución y tienen triggers contra UPDATE/DELETE. La migración solo concede las columnas de metadatos necesarias y actualización del contador; no concede modificación de propietario, fecha de alta, revisiones ni auditoría. Los recibos originales de documentos y revisiones se conservan con sus contratos.

La secuencia de edición es autorización, bloqueo de clave por actor/operación, bloqueo FOR UPDATE de cabecera, permiso vigente, recibo antes de versión, comparación de base y escrituras. La última comprobación precede al commit. Comparte el orden documental de revocaciones y revisiones: una revocación confirmada primero deniega con 404 y una reducción a lector con 403. El bloqueo es PostgreSQL, sin mutex de proceso.

El control optimista no fusiona campos. Una base obsoleta recibe 409 y requiere consultar el estado antes de preparar otra decisión; el borrador se mantiene. Ante pérdida de respuesta se conserva clave/cuerpo para recuperar el mismo recibo sin duplicar eventos, incluso después de una edición posterior. Esa recuperación no restaura el estado antiguo. La intención vive solo en la pestaña y no persiste credenciales.

La consulta del archivo aplica autorización antes de filtrar, contar y paginar en una sola sentencia. q busca una subcadena literal sin distinguir mayúsculas, con acentos significativos. Todas las etiquetas y la propiedad se combinan con AND. No hay motor externo, interpretación de comodines ni índices de búsqueda a escala productiva. La paginación por offset tiene orden estable, pero altas concurrentes pueden desplazar páginas entre peticiones.

Los contadores visibles no incluyen documentos inaccesibles. El cliente diferencia archivo vacío, búsqueda sin coincidencias, carga y error y descarta respuestas tardías por secuencia y cuenta. Cambiar criterios reinicia la página.

La actividad completa solo pertenece al propietario porque revela destinatarios de accesos. Reutiliza eventos históricos y anexos existentes; muestra fecha, actor, acción y los detalles pertinentes sin claves, sesiones ni bytes. Lectores y editores conservan únicamente su historial de revisiones. Un índice documental por fecha/identificador soporta la consulta paginada; su creación ordinaria se ha probado sobre estas bases locales, sin afirmar migración sin bloqueo a escala productiva.

Esta migración es de avance. Una reversión que conserve actividad requiere otra migración y un procedimiento revisado; no se borran las tablas ni se elimina historia mediante un descenso automático.

## Aceptación operativa local y respaldo

V1 se acepta como aplicación local reproducible. No se convierte una demostración en producción ni se relajan controles: loopback, rol de ejecución restringido, origen exacto, CSRF, autorización e inmutabilidad siguen vigentes. HTTPS y cookie Secure continúan siendo obligatorios si se selecciona production. Docker y despliegue expuesto se documentan como evolución futura.

El respaldo usa pg_dump custom con una instantánea exportada de una transacción REPEATABLE READ READ ONLY. La comparación de datos usa esa misma instantánea para evitar diferencias por concurrencia. No se copia pgdata en caliente. La salida cero, cabecera, listado de tablas, tamaños y SHA-256 preceden al manifiesto completo. Los intentos incompletos quedan diferenciados. Los binarios de cliente se descargan localmente del distribuidor enlazado desde PostgreSQL; no se instala un servicio global.

La restauración se hace en un clúster nuevo, con puerto, directorio e identificador propios, manteniendo nombres lógicos compatibles. Se preparan p13_owner y p13_runtime con contraseñas nuevas; el segundo no tiene capacidades administrativas. pg_restore aplica propietarios y privilegios sin --clean, sobre una base vacía y en una sola transacción. Los usuarios de la aplicación y sus hashes, permisos, sesiones, revisiones, eventos, anexos, recibos y migraciones se recuperan como datos.

Todas las filas se comparan, sustituyendo únicamente bytea por su SHA-256 recalculado y manteniendo tamaño/hash persistidos. Catálogo y privilegios se comparan completos; solo se reconoce la asociación AND concreta del CHECK de tamaño que PostgreSQL normaliza al restaurar. No se ignoran otras diferencias ni se reescriben migraciones. Las descargas de PNG/TXT se contrastan también byte a byte.

La instalación limpia copia los bytes actuales sin dependencias, compilados, Git, configuración ni datos locales. Cada copia recibe origen, puertos y secretos nuevos. El entorno hijo elimina variables documentales heredadas para impedir que Node priorice una conexión anterior sobre .env. Se arranca la API compilada real, sin sustituir sus contratos por un doble de pruebas.

PostgreSQL y API se detienen y reinician en las copias. Se compara el estado completo anterior/posterior y se verifica una sesión persistida y replays antiguos sin mover la vigente. La operación nueva de recuperación se limita a esa copia; la instalación de origen mantiene su estado. Los controles de proceso verifican directorio/puerto/identificador antes de detener y usan salida a archivo para evitar handles heredados de Windows. No se cierran navegadores personales ni procesos ajenos.

Las medidas corresponden a 241 documentos y 721 revisiones en el equipo registrado, con diez muestras HTTP locales secuenciales por ruta tras dos calentamientos. El tiempo incluye el cuerpo recibido; el percentil 95 observado con diez muestras coincide con el máximo. Se separa pg_restore de la creación/comprobación del clúster. No se deriva una garantía de capacidad, concurrencia de carga, RPO o RTO de estas observaciones.
