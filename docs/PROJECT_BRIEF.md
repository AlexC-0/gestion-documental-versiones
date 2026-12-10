# Alcance y aceptación

## Propósito

Conservar documentos originales y sus revisiones, con acceso explícitamente autorizado. Referencia orientativa: cientos de documentos y hasta 1 GiB de contenido; no es una cuota ni una capacidad medida.

## Implementado

- Node.js/TypeScript, React/TypeScript y PostgreSQL real.
- Inicio/cierre de sesión, dos cuentas ficticias, scrypt, cookie HttpOnly/SameSite Strict, caducidad y CSRF.
- Documentos privados por propietario: alta, listado, detalle, nuevas revisiones, historial y descarga.
- PDF, TXT UTF-8, PNG y JPEG de 1 byte a 10 MiB. Un archivo por petición y máximo cuatro cargas simultáneas compartido entre altas y revisiones.
- Documento y revisión separados. UUID y bytes originales conservados; revisiones y eventos inmutables.
- Creación transaccional e idempotente por usuario, operación y clave.
- Motivo obligatorio y UUID de revisión de partida al añadir una revisión.
- Historial descendente con vigente, número, fecha, autor, motivo, archivo, tamaño y SHA-256.
- Descarga por UUID de cualquier revisión, con integridad comprobada antes de enviar.
- Conflicto 409 ante cambios distintos basados en la misma vigente; consulta y decisión explícita en interfaz antes de preparar otro envío.
- Clave y cuerpo pendientes conservados en la pestaña ante fallos de red.

## Aceptación

El propietario puede abrir un documento existente, añadir una revisión con motivo, consultar todas sus revisiones y descargar dos archivos distintos desde ese mismo historial, comparando bytes y SHA-256.

Después de crear revisión 2 y después 3, repetir la petición original de 2 devuelve 2, mantiene 3 vigente y conserva los recuentos. Misma clave con datos o bytes distintos produce 409. Dos cambios concurrentes distintos con igual base confirman uno y rechazan el otro con 409.

Un fallo tras todas las escrituras y antes del commit revierte revisión, referencia vigente, evento y recibo. El reintento legítimo funciona. No hay un endpoint ordinario para inducir fallos.

Sin sesión: 401. Documento ajeno o inexistente: 404 equivalente en historial y descarga, sin metadatos ni binarios. La migración incremental se verifica sobre documentos previos y en una instalación aislada nueva. Las 13 pruebas anteriores permanecen en la batería.

Resultados: [VERIFICATION.md](VERIFICATION.md).

## Pendiente

Colaboración lector/editor, búsqueda, edición de metadatos y auditoría consultable. Las etiquetas siguen sin edición. No hay registro público ni administración de cuentas.

La aceptación global también requerirá restauración, reinicio de PostgreSQL, colaboración y capacidad operativa evaluada. No se declara cerrado el alcance global por haber implementado revisiones e historial.
