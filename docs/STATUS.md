# Estado de P13

Fecha: 8 de diciembre de 2026.

El alta de documentos y la descarga autorizada están implementadas y validadas localmente con PostgreSQL real y recorrido desde interfaz. Las revisiones posteriores y la colaboración están pendientes.

Carpeta independiente: C:\Users\kaosk\source\repos\gestion-documental-versiones. Rama main sin commits ni remoto. No se han publicado cambios. P12 no se ha modificado.

## Ejecutado

Instalación de dependencias, clúster PostgreSQL 17.12 propio, migraciones/seed en bases nuevas p13_dev y p13_test, tipos y compilación API/React. Integración: 13/13 pruebas correctas. Interfaz: carga, detalle, descarga binaria exacta y cierre de sesión correctos en Chromium aislado de Windows. Pérdida de respuesta posterior al commit simulada mediante CDP: reintento con la misma clave, un único documento. Denegación 401 sin sesión y 404 para otra cuenta, también en detalle y listado.

Rollback, replay, conflicto 409, dos solicitudes concurrentes, cuatro cargas simultáneas, validación de formatos/límites y persistencia tras reiniciar un proceso API independiente: correctos. Evidencias y ensayos previos: [EVIDENCE.md](EVIDENCE.md).

## Limitaciones y pendiente

- Docker/Compose no ejecutado: motor incapaz de arrancar; WSL deshabilitado. Vía de PostgreSQL nativo local comprobada.
- No se ha probado en Chrome personal; se ha usado Chromium headless aislado.
- No se ha medido capacidad ni ejecutado despliegue productivo, restauración o reinicio de PostgreSQL como aceptación final de V1.
- No existen todavía revisiones posteriores, historial, edición de metadatos, permisos compartidos, búsqueda ni auditoría consultable.
- La intención de carga pendiente vive en la pestaña y se pierde si se recarga o se cierra sesión. Los reintentos dentro de la pestaña conservan clave y cuerpo.
- Configuración HTTP y cookie sin Secure solo para loopback local; producción exige HTTPS y Secure.
- Repo remoto pendiente de configuración independiente; no bloquea el funcionamiento local.

Próximas funcionalidades: revisiones e historial, sujetas a una decisión de alcance independiente.
