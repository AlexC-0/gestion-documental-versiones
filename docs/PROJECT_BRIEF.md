# Alcance y aceptación

## Propósito

Conservar documentos originales y sus revisiones, organizarlos mediante metadatos y localizar únicamente los que cada cuenta puede consultar. La aceptación local midió 241 documentos, 721 revisiones y 39534754 bytes de contenido. La referencia de hasta 1 GiB no se midió y no constituye una cuota ni una garantía.

## Implementado

- Node.js/TypeScript, React/TypeScript y PostgreSQL real.
- Inicio/cierre de sesión con cuentas ficticias, scrypt, cookie HttpOnly/SameSite Strict, caducidad y CSRF.
- Alta inicialmente privada, propietario fijo, listado y detalle. Archivos PDF, TXT UTF-8, PNG y JPEG de hasta 10 MiB.
- Revisiones inmutables con motivo y base, historial común y descarga exacta por UUID con comprobación SHA-256.
- Lector consulta y descarga; editor también añade revisiones y edita metadatos; propietario además administra accesos y consulta actividad completa.
- Concesión, cambio y revocación transaccionales y auditados. Selector de cuentas activas acotado y con datos mínimos.
- Título, descripción y etiquetas normalizados, con límites explícitos y etiquetas sin duplicados. Presentes en listado y detalle.
- Edición optimista con versión propia: conflicto 409, consulta explícita y conservación del borrador; reintentos idempotentes tras pérdida de respuesta.
- Metadatos, versión, evento, detalle anterior/nuevo y recibo confirmados en una transacción. No altera bytes, nombres ni revisión vigente.
- Búsqueda literal por título/descripción y filtros de todas las etiquetas y de propiedad, combinados con AND. Paginación y orden estable; autorización SQL anterior a recuentos y páginas.
- Estados de carga, archivo vacío, búsqueda sin coincidencias y error; limpieza de filtros, reinicio de página y descarte de respuestas tardías.
- Actividad paginada exclusiva del propietario, con eventos históricos y anexos inmutables de revisiones, metadatos y accesos.

## Criterios de aceptación funcional

El propietario y el editor editan; lector no escribe y cuenta revocada no recupera operaciones confirmadas. La autorización se resuelve en servidor y dentro de la transacción, tras esperar y antes de commit/replay. Una revocación o reducción confirmada antes de la edición pendiente la deniega.

Dos ediciones distintas con la misma base producen una confirmada y otra 409. Recuperar un recibo antiguo no revierte metadatos posteriores ni duplica auditoría. El rollback no deja campos, versiones, eventos o recibos parciales. Las versiones de metadatos y del archivo son independientes.

Texto, etiquetas y propiedad no exponen títulos, etiquetas ni cantidades de documentos ajenos. El propietario consulta su actividad; lector y editor reciben 403 en esa consulta y conservan historial. Sin acceso: mismo 404 que inexistente; sin sesión: 401.

La migración incremental se comprueba sobre datos previos con colaboración y en instalación nueva. Se conservan las 50 pruebas de integración y los cuatro recorridos de interfaz. La aceptación operativa añade instalación limpia, recuperación, reinicio y medición en copias aisladas, sin eliminar las comprobaciones anteriores.

Resultados ejecutados y evidencias: [VERIFICATION.md](VERIFICATION.md).

## Aceptación local V1

El objetivo de esta versión es una aplicación local reproducible. Se verificaron instalación de fuentes actuales con configuración nueva, migraciones y seed aditivo, arranque con el rol de ejecución, recuperación desde respaldo consistente y conservación tras reiniciar PostgreSQL y la API. Se compararon datos, UUID, relaciones, recuentos, privilegios y huellas; se descargaron dos revisiones distintas y se confirmó una operación nueva en la copia. La matriz y el acta sitúan el cierre técnico en el candidato local comprobado.

HTTPS, despliegue externo y Docker son evolución futura y no bloquean la aceptación local. El código mantiene la protección de production: HTTPS y cookie Secure. Publicar código en GitHub no despliega un servicio. Véanse [ACCEPTANCE.md](ACCEPTANCE.md) y [CLOSURE.md](CLOSURE.md).

No hay administración pública de usuarios, antivirus, notificación push ni retirada de copias descargadas. Las intenciones pendientes solo viven en la pestaña. La paginación offset puede desplazarse con altas concurrentes entre páginas. No se afirma migración sin bloqueo ni rendimiento a escala productiva.
