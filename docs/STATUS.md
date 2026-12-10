# Estado de Gestión documental

Fecha: 10 de diciembre de 2026.

## Base publicada y cambios locales

Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main; origin: https://github.com/AlexC-0/gestion-documental-versiones.git.
HEAD y base publicada revisada: 79f121856d04d9425997f0f07f7035e267c99674.
El árbol estaba limpio al comenzar. Los cambios actuales siguen locales, sin staging, commit ni push.

La preparación de revisiones e historial anterior a 79f1218 ya quedó publicada. Su verificación se conserva íntegra en [el histórico](history/verification-79f1218.md). Publicación de código y funcionamiento local son estados distintos.

## Implementado

Sesión, alta privada, listado, detalle, revisiones con motivo, historial y descarga por UUID. Colaboración con lector/editor: concesión, cambio de nivel y revocación, administrados solo por el propietario.

El listado distingue propios y compartidos y muestra el permiso efectivo. Lector consulta y descarga; editor también añade revisiones. El propietario mantiene siempre el control. Sin acceso: 404 y documento oculto; sin sesión: 401; permiso insuficiente en un documento accesible: 403.

La migración incremental conserva datos previos y no comparte documentos implícitamente. Las revisiones, eventos, detalles de auditoría y recibos confirmados siguen sin permisos de modificación para ejecución.

Revocación y nuevas revisiones se serializan sobre la misma cabecera PostgreSQL. Si la revocación confirma primero, una revisión que esperaba queda denegada con 404. Si confirma antes la reducción a lector, recibe 403. El permiso se relee dentro de la transacción y antes de confirmar o recuperar un recibo.

## Comprobado

npm ci, tipos, compilación, 36/36 pruebas de integración —24 previas y 12 nuevas— y tres recorridos visuales completos.

Windows 10 19045, Node.js 24.13.0, PostgreSQL 17.12 y Chromium aislado 159.0.8154.6. Propietario, lector y editor consultaron el mismo historial. El lector descargó PNG de 540 bytes y TXT de 106 bytes, con igualdad binaria y SHA-256 contrastados.

La reducción retiró la acción de añadir revisiones. La revocación retiró el documento de la vista, listado, detalle, historial y descarga, incluso con UUID conocido o clave confirmada. Se observaron las esperas reales de PostgreSQL en los ensayos concurrentes.

La instantánea de conservación confirma que los registros anteriores, archivos históricos y migraciones aplicadas permanecen intactos. Resultados, comandos, ensayos corregidos y límites: [VERIFICATION.md](VERIFICATION.md).

## Pendiente

Búsqueda documental, edición de metadatos y auditoría consultable. No se presentan como implementadas. Restauración, capacidad medida, despliegue productivo y alternativa Docker siguen pendientes; el cierre global continúa abierto.

No se utilizó el navegador personal. Las intenciones locales no sobreviven a recargas o cierre de sesión. Los cambios de acceso se reflejan al volver al documento o realizar una solicitud; no hay notificación push. La revocación no elimina copias ya descargadas.

No hay bloqueos pendientes para el recorrido local de colaboración comprobado.
