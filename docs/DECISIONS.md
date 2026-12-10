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

Cada descarga recupera bytes únicamente tras consultar propietario y relación documento/revisión. Se comparan tamaño y SHA-256 antes de responder, se registra download.authorized y se envía attachment, nombre saneado, nosniff y Cache-Control private, no-store. Una discrepancia registra download.integrity_error y rechaza el envío. El evento acredita autorización, **no recepción completa** por el cliente.

## Archivos y aprendizaje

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
