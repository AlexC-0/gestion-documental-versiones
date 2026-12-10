# API documental

Base: /api. Respuestas JSON sin contenido binario excepto la ruta de descarga. Todas las respuestas de API incluyen Cache-Control private, no-store y un X-Correlation-ID generado en servidor.

## Sesión

- POST /auth/login: JSON {username,password}. Origin igual a APP_ORIGIN y X-P13-Request: 1. Devuelve 200 {user:{id,username},csrf} y cookie p13_session HttpOnly, SameSite Strict, duración ocho horas; Secure según entorno. Error de credenciales 401 genérico. Límite: 10 solicitudes/minuto por IP.
- GET /auth/session: sesión vigente y usuario activo. 200 con el mismo formato de usuario y CSRF; 401 sin sesión.
- POST /auth/logout: requiere cookie, origen, cabecera propia y X-CSRF-Token. Revoca la sesión en PostgreSQL y retira cookie. 204.

No hay registro público, cambio de contraseña ni administración de usuarios. Usuario y contraseña ficticios se consultan en .local/credentials.json.

## Documentos

Todos requieren sesión válida. Mutaciones requieren Origin, X-P13-Request: 1 y X-CSRF-Token. Nunca enviar owner_id.

- POST /documents: multipart/form-data con title (obligatorio, 1–160 caracteres), description (opcional, máximo 2000) y file (obligatorio, uno, no vacío, máximo 10 MiB). Cabecera Idempotency-Key UUID. Primera creación y replay equivalente: 201 {id,revision_id,revision:1}. La equivalencia usa metadatos normalizados y bytes, sin depender del envoltorio multipart. Clave igual y datos distintos: 409.
- GET /documents?limit=20&offset=0: 200 {documents:[metadatos]}. Valores por defecto 50 y 0; limit 1–100 y offset 0–100000. Orden por fecha descendente e identificador. Documentos propios y compartidos con permiso vigente.
- GET /documents/:id: 200 metadatos. 404 genérico si no hay acceso, es inválido o no existe.
- GET /documents/:id/revisions/:revision/download: revision es el UUID de la revisión. 200 con bytes originales y Content-Disposition attachment. 404 genérico sin acceso/inexistente; 401 sin sesión; 500 ante discrepancia de integridad, sin bytes del archivo.

Metadatos: id, title, description, tags, created_at, updated_at, revision_id, revision, filename, mime, size, sha256, permission (owner/editor/reader) y owned (booleano). Fechas ISO 8601. Tags vacío en la versión actual. Ni listados ni detalles devuelven content.

## Validación y errores

Formato de error: {error:mensaje}. 400 campos o clave no válidos/archivo vacío, 401 sesión o credenciales, 403 protección de solicitud, 404 recurso no disponible, 409 conflicto idempotente, 413 límites, 415 contenido/formato incoherente, 429 carga o frecuencia y 500 fallo interno. Una petición multipart mal formada puede responder 400. Las denegaciones no incluyen binarios.

Formatos: application/pdf con extensión pdf y análisis PDF; text/plain con txt y UTF-8 estricto; image/png con png; image/jpeg con jpg/jpeg. Firma y decodificación coherentes en formatos binarios. No se transforman bytes. PDF cifrado o inválido e imágenes que excedan los límites de decodificación se rechazan.

Las claves UUID se normalizan a minúsculas. No se exponen sesiones, hashes de contraseñas, huellas internas de idempotencia ni trazas SQL. El token CSRF es un mecanismo de protección de petición, no una identidad.

## Revisiones e historial

Los contratos anteriores de alta, listado, detalle y descarga se conservan.

POST /documents/:id/revisions requiere sesión del propietario o de un editor con permiso vigente, Origin, X-P13-Request: 1, X-CSRF-Token e Idempotency-Key UUID. Multipart con file, reason obligatorio (1–500 caracteres) y base_revision_id (UUID de la revisión de partida). Reutiliza formatos, límites y validación del alta. La clave y los UUID se normalizan a minúsculas; el motivo normaliza NFC, saltos y espacios exteriores.

Respuesta confirmada: 201 {id,revision_id,revision}, donde id es el documento y revision es el número asignado. La revisión, cambio de vigente, evento revision.created y recibo se confirman en una sola transacción. El ámbito de clave es actor/operación revision.create; la huella incluye documento, base, motivo, nombre, MIME, tamaño y SHA-256.

Después de comprobar la autorización se reconoce el recibo antes de comparar la base. Repetir revisión 2 después de crear 3 devuelve 2 sin mover la vigente. Clave confirmada con datos diferentes: 409. Sin recibo previo y base distinta de la vigente: 409. Dos cambios distintos basados en la misma vigente producen uno confirmado y otro 409. La interfaz consulta la vigente antes de permitir preparar otra solicitud; nunca cambia la base ni reenvía automáticamente.

GET /documents/:id/revisions devuelve 200 {document_id,current_revision_id,permission,revisions:[...]}. Orden descendente por number. Cada revisión contiene id, number, created_at, author:{id,username}, reason, filename, mime, size, sha256 y current. No contiene bytes ni información de sesión.

La descarga de cualquier revisión mantiene GET /documents/:id/revisions/:revision/download; revision es su UUID, no su número ni la referencia vigente. Historial y descargas: 401 sin sesión y 404 genérico equivalente si no hay acceso o no existe.

## Colaboración y autorización

Propietario: consulta, descarga, añade revisiones y administra accesos. Editor: consulta, descarga y añade revisiones. Lector: consulta detalle/historial y descarga. Cualquier cuenta autenticada puede crear documentos propios, inicialmente privados.

La política se aplica al listado, detalle, historial, descarga, nueva revisión y replay. Sin sesión: 401. Sin acceso: 404 genérico equivalente a documento inexistente y sin descubrimiento en listados. Con acceso pero sin capacidad para la acción: 403. El permiso efectivo se obtiene en servidor; no se acepta del cliente.

GET /documents/:id/access: solo propietario. 200 {access:[{recipient_id,username,permission,created_at,updated_at}]}. Devuelve los permisos vigentes; el propietario es implícito y no aparece como concesión revocable.

GET /documents/:id/recipients?q=prefijo: solo propietario. Prefijo literal, sin comodines, de 2–80 caracteres; máximo 10 cuentas activas, ordenadas por nombre e identificador, excluyendo al propietario. 200 {recipients:[{id,username}]}. No expone contraseñas, presencia ni datos de sesión. Afina el prefijo si existen más coincidencias. Una cuenta activa no necesita tener una sesión abierta para recibir acceso.

PUT /documents/:id/access/:recipient: solo propietario, con Origin, X-P13-Request: 1 y X-CSRF-Token. JSON estricto {permission:"reader"|"editor"}, máximo 1024 bytes. 200 {recipient_id,permission}. El destinatario debe existir y estar activo. No se puede conceder ni alterar el permiso implícito del propietario: 400. La misma solicitud de estado deseado no añade otro evento si no hay cambio.

DELETE /documents/:id/access/:recipient: solo propietario y mismas protecciones. Revoca el acceso vigente; 204 también si ya no existe concesión. Permite revocar una cuenta inactiva. No elimina revisiones ni recibos. Revocar al propietario: 400.

Las concesiones, cambios y revocaciones se auditan con actor, fecha, documento, destinatario, permiso anterior/nuevo y correlación, en la misma transacción del cambio. La consulta de la auditoría histórica sigue pendiente.

## Orden transaccional

Las revisiones toman primero el bloqueo de la clave idempotente por actor/operación y después FOR UPDATE sobre la cabecera. Los cambios de acceso toman FOR UPDATE sobre esa misma cabecera. Se releen sesión y permiso después de esperar y antes del commit/replay.

Si revocación confirma primero, una revisión que esperaba queda denegada con 404, incluso con una clave ya confirmada. Si confirma primero la reducción de editor a lector, recibe 403. Si la revisión bloquea primero puede confirmar antes de la revocación; las siguientes solicitudes quedan denegadas. No se emplea un mutex de proceso.

Las descargas toman un bloqueo compartido hasta confirmar su autorización. La revocación no cancela una descarga autorizada previamente ni elimina copias recibidas. Las lecturas de listado/detalle/historial resuelven recurso y permiso conjuntamente en una instantánea de sentencia.
