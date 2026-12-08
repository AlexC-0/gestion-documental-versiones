# Alcance y aceptación

## Propósito

Conservar documentos originales, controlar sus revisiones y permitir acceso explícitamente autorizado en un equipo pequeño. Referencia orientativa: cientos de documentos y hasta 1 GiB de contenido total; no es una cuota ni una capacidad medida.

## Funcionalidades implementadas

- Node.js/TypeScript, React/TypeScript y PostgreSQL real en un repositorio.
- Inicio/cierre de sesión con dos cuentas ficticias, hash scrypt, cookie HttpOnly, SameSite Strict, caducidad de ocho horas y CSRF.
- Documentos privados por propietario. Alta, listado paginado, detalle y descarga de una revisión concreta.
- Archivo original en bytea: 1 byte a 10 MiB. PDF válido, TXT UTF-8, PNG y JPEG; coherencia de extensión, MIME y contenido.
- Una carga de archivo por petición, máximo cuatro cargas simultáneas por proceso; campos, cabeceras multipart y cuerpo acotados.
- Documento y revisión separados; primera revisión 1, referencia vigente con clave compuesta y revisión/evento inmutables.
- Creación atómica e idempotente por usuario/operación/clave, con bloqueo transaccional PostgreSQL.
- Comprobación de tamaño y SHA-256 antes de enviar cada descarga; auditoría interna de alta, autorización, denegación y errores de integridad.
- Prevención de doble envío y conservación de la intención de carga ante errores de red, en memoria de la pestaña.

La interfaz permite listar todos los documentos propios por páginas, crear y consultar, pero no editar ni compartir. Etiquetas se representan en el modelo y quedan vacías en la versión actual.

## Criterios de aceptación

Recorrido desde interfaz: sesión → seleccionar fixture → cargar → confirmar revisión 1 → detalle → descargar → igualdad binaria, tamaño y SHA-256. La descarga sin sesión debe devolver 401. Otra cuenta debe recibir 404 en detalle/descarga y no descubrir el documento en listados. Los errores no contienen binarios.

Un fallo inducido tras las escrituras y antes del commit debe revertir todo y permitir reintento con la misma clave. El replay confirmado no añade documentos ni eventos; datos diferentes con esa clave producen 409. Deben comprobarse validación, persistencia tras reiniciar la API, migraciones/seed en base nueva, tipos, compilación y revisión editorial.

Resultados ejecutados y límites: [EVIDENCE.md](EVIDENCE.md).

## V1 completa pendiente

Pendiente de implementar: revisiones posteriores, consulta del historial, edición de metadatos, permisos lector/editor, búsqueda por metadatos y auditoría consultable. No existen endpoints de esas capacidades en la versión actual.

Política prevista: propietario consulta, descarga, edita y administra permisos; editor consulta, descarga, edita metadatos y añade revisiones; lector consulta historial y descarga. Sin permiso, sin acceso ni descubrimiento.

La aceptación final de V1 requerirá dos revisiones, concurrencia de correcciones, colaboración, reinicio de PostgreSQL y restauración probada. No se han ejecutado esas baterías ni se declara cerrada V1.
