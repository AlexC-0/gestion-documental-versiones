# Estado de Gestión documental

Fecha: 10 de diciembre de 2026.

## Base publicada y trabajo local

Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama main; origin: https://github.com/AlexC-0/gestion-documental-versiones.git.
HEAD y base publicada: 6da71081cf1f2cec33e82a809ba7ba703ecd1506.
El árbol estaba limpio al comenzar. Los cambios actuales siguen locales, sin staging, commit ni push.

La preparación de presentación y ejemplos que se describió antes de 6da7108 ya quedó publicada en esa base. Sus verificaciones se conservan en [el histórico](history/verification-6da7108.md). La publicación del código no constituye un despliegue; la ejecución comprobada es local.

## Implementado y comprobado

Sesión, alta privada con revisión inicial, listado, detalle, nuevas revisiones con motivo, historial descendente y descarga de cualquier revisión por UUID. Solo el propietario accede al documento.

La migración incremental conserva datos previos y solo añade permiso de actualización sobre referencia vigente y fecha. Las revisiones y los eventos siguen inmutables. Una nueva revisión, vigente, evento y recibo se confirman juntos.

Integración: 24/24 pruebas correctas, incluidas las 13 anteriores y dos instalaciones de migración. Comprobación adicional de revisiones: 9/9 después de ampliar el caso de clave repetida con bytes distintos. Tipos y compilación correctos.

Interfaz verificada en Windows 10 19045, Chromium aislado 159.0.8154.6. Dos descargas desde el mismo historial coinciden byte a byte: PNG de 540 bytes y TXT de 106 bytes, con SHA-256 contrastados. Historial y descargas: 401 sin sesión y 404 para otra cuenta. Se verificaron la pérdida de respuesta, el replay de revisión 2 después de crear 3 y la resolución explícita de conflicto antes de crear otra revisión.

La instantánea de conservación confirma que los registros anteriores, sus UUID, cabeceras, revisiones, bytes, eventos y recibos permanecen intactos. Las evidencias nuevas están separadas de las históricas: [VERIFICATION.md](VERIFICATION.md).

## Pendiente

Colaboración lector/editor, búsqueda, edición de metadatos y auditoría consultable. No se presentan como implementadas.

Capacidad medida, despliegue productivo, restauración y validación de la alternativa Docker siguen pendientes. No se utilizó el navegador personal. Las intenciones locales no sobreviven a recargas o cierre de sesión.

No hay bloqueos pendientes para el recorrido local de revisiones e historial.
