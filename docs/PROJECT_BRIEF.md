# Alcance y aceptación

## Propósito

Conservar documentos originales y sus revisiones, con acceso controlado. Referencia orientativa: cientos de documentos y hasta 1 GiB de contenido; no es una cuota ni una capacidad medida.

## Implementado

- Node.js/TypeScript, React/TypeScript y PostgreSQL real.
- Inicio/cierre de sesión con tres cuentas ficticias, scrypt, cookie HttpOnly/SameSite Strict, caducidad y CSRF.
- Documentos inicialmente privados; propietario fijo que administra los accesos.
- Un permiso vigente por documento y destinatario: lector o editor.
- Propietario: consulta, descarga, revisiones y gestión de accesos. Editor: consulta, descarga y revisiones. Lector: consulta detalle/historial y descarga.
- Listado de propios y compartidos con permiso efectivo, detalle e historial común.
- Concesión, cambio y revocación transaccionales, con auditoría inmutable del destinatario y valores anterior/nuevo.
- Selector de cuentas activas por prefijo, mínimo dos caracteres y máximo diez coincidencias; solo identificador y nombre de cuenta.
- Archivos PDF, TXT UTF-8, PNG y JPEG de 1 byte a 10 MiB. Una carga por petición y máximo cuatro cargas simultáneas compartido entre altas y revisiones.
- Revisiones y eventos inmutables; UUID y bytes originales conservados.
- Alta de documento y revisión transaccional e idempotente por actor, operación y clave.
- Motivo y base obligatorios, conflicto de revisión 409 y decisión explícita antes de preparar otro envío.
- Historial descendente y descarga por UUID, con verificación de tamaño y SHA-256.
- Autorización en servidor, repetida dentro de la transacción y antes del commit/replay.

## Aceptación

El propietario comparte con lector y editor, cambia sus niveles y revoca. El lector consulta y descarga pero no escribe ni comparte. El editor añade revisiones pero no administra accesos. Todos consultan las mismas revisiones y descargan bytes originales.

Una cuenta sin acceso recibe 404 equivalente al recurso inexistente y no descubre el documento en listados. Sin sesión: 401. La revocación o reducción se aplica también al replay de una clave confirmada.

Revisión y revocación comparten bloqueo de cabecera. Si la revocación confirma primero, la revisión pendiente queda denegada; si confirma primero la reducción a lector, no puede escribir. Si la revisión bloquea primero puede confirmar antes de la revocación, que deniega las solicitudes posteriores.

Se mantienen el replay de revisión 2 después de crear 3 sin mover la vigente, el conflicto por datos distintos y el rollback completo. Se conservan las 24 pruebas previas. La migración se verifica sobre revisiones y recibos anteriores, manteniendo privados los documentos sin concesión explícita.

Resultados: [VERIFICATION.md](VERIFICATION.md).

## Pendiente y límites

Búsqueda documental, edición de metadatos, edición de etiquetas y auditoría consultable. No hay registro público ni plataforma de administración de cuentas.

La aceptación global sigue pendiente de funcionalidades y verificaciones operativas restantes: restauración, capacidad y despliegue productivo. No hay notificación push ni retirada de copias descargadas.
