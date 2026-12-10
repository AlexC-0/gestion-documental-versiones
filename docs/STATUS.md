# Estado de Gestión documental

Fecha: 10 de diciembre de 2026.

## Base publicada y cambios locales

Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main; origin: https://github.com/AlexC-0/gestion-documental-versiones.git.
HEAD y base publicada revisada: 592991c561f095290af63a247ade8cc71a9d86bb.
El árbol estaba limpio al comenzar. Los cambios actuales son locales, sin staging, commit ni push. La publicación del código no despliega la aplicación.

La colaboración anterior a 592991c ya quedó publicada. Su verificación se conserva íntegra en [el histórico](history/verification-592991c.md). Sus evidencias permanecen separadas de las nuevas comprobaciones de organización y consulta.

## Implementado

Sesión, alta privada, documentos propios/compartidos, detalle, revisiones con motivo, historial y descarga exacta por UUID. Propietario administra lector/editor, cambia acceso y revoca.

Propietario y editor editan título, descripción y etiquetas normalizadas. La versión de metadatos es independiente de las revisiones del archivo. Un conflicto conserva el borrador y exige consultar el estado antes de preparar otra solicitud. Ante pérdida de respuesta se mantiene clave/cuerpo para recuperar el mismo recibo sin duplicar auditoría, incluso si hay metadatos posteriores.

La búsqueda combina texto literal por título/descripción, todas las etiquetas y propiedad mediante AND. La autorización SQL precede a recuentos y páginas. El cliente distingue carga, vacío, sin coincidencias y error, reinicia la página y descarta respuestas tardías.

Actividad del documento es paginada y exclusiva del propietario; incluye los eventos históricos y los detalles pertinentes de revisiones, metadatos y accesos. Lectores y editores conservan historial. Sin sesión: 401; sin acceso: mismo 404 que inexistente; capacidad insuficiente: 403.

Edición, revisión y cambios de acceso comparten bloqueo documental. Tras esperar se releen sesión y permiso y se comprueban antes de commit/replay. Los eventos, revisiones y recibos permanecen inmutables para ejecución.

## Comprobado

npm ci, tipos, compilación, 50/50 pruebas de integración —36 anteriores y 14 nuevas— y cuatro recorridos completos de interfaz. La expectativa SQL anterior se amplió para permitir metadatos y seguir denegando cambios de propietario. El selector de descripción del recorrido original se acotó a su formulario al añadir la búsqueda.

PostgreSQL real 17.12; Windows 10 19045, Node.js 24.13.0 y Chromium aislado 159.0.8154.6. Sin navegador personal. Descarga del original tras editar, buscar y consultar historial: 540 bytes, igualdad binaria y SHA-256 contrastados. La actividad identificó autor, cambios y permiso exclusivo del propietario.

Probados conflicto concurrente, respuesta perdida tras commit, replay antiguo sin duplicados, rollback, revocación y reducción con espera real en PostgreSQL, filtros sin descubrimiento, estados visuales y respuesta tardía. Migración sobre colaboración previa y en instalación nueva; conservación de registros y archivos históricos correcta.

Resultados, comandos, rutas nuevas y ensayos corregidos: [VERIFICATION.md](VERIFICATION.md).

## Pendiente operativo

Restauración desde respaldo, medición de capacidad, instalación productiva y arranque reproducibles, HTTPS/cookie Secure y aceptación del despliegue. Docker permanece sin validación local. El cierre global de V1 continúa abierto.

Las intenciones pendientes viven solo en la pestaña. No hay notificación push ni retirada de copias descargadas. La paginación offset puede desplazarse con altas concurrentes entre páginas. El índice y los filtros se han comprobado en las bases locales, sin afirmar capacidad ni migración sin bloqueo a escala productiva.

No hay bloqueos pendientes para los recorridos locales implementados.
