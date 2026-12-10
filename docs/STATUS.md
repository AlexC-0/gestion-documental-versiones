# Estado de Gestión documental

Fecha: 10 de diciembre de 2026.

## Código publicado y cambios locales

Carpeta: C:\Users\kaosk\source\repos\gestion-documental-versiones.
Rama: main. Remoto origin: https://github.com/AlexC-0/gestion-documental-versiones.git.
HEAD y base publicada comprobada: 2248ed5073d71af56899df7c8fc6882c54dc5eb2.

El árbol estaba limpio al comenzar. Los cambios de presentación, ejemplos y verificaciones actuales son locales, sin staging, commit ni push. La publicación del código en GitHub no supone un despliegue: el funcionamiento acreditado es local, en http://127.0.0.1:3013.

## Funcionalidades comprobadas

Inicio y cierre de sesión; alta de documento privado con revisión 1; listado, detalle y descarga autorizada de los bytes originales. Se mantienen autorización por propietario, revisión inicial inmutable, creación transaccional e idempotencia.

Tipos y compilación correctos. Integración con PostgreSQL real: 13/13 pruebas correctas. Interfaz comprobada en Windows 10 con Chromium 159.0.8154.6 aislado: título y nombre accesible Gestión documental, marca GD, carga, detalle, descarga exacta, 401 sin sesión, 404 para otra cuenta y reintento sin duplicado.

El PNG actual descargado tiene 540 bytes y SHA-256 17644cd9ab1bba9ca8cac0886a7922360c15d12a58dcc0911fc9b225ce0fc09a. El PNG histórico conserva sus 581 bytes y su huella original. Los cuatro originales y las evidencias de la base publicada permanecen intactos.

Resultados, comandos, ensayos y hashes: [VERIFICATION.md](VERIFICATION.md).
Evidencias históricas de 2248ed5: [EVIDENCE.md](EVIDENCE.md).

## Pendiente

Revisiones posteriores, historial, colaboración lector/editor, edición de metadatos, búsqueda y auditoría consultable. No se presentan como implementados.

También quedan pendientes capacidad medida, despliegue productivo, restauración y validación de la alternativa Docker. No se ha usado el navegador personal. La intención pendiente de carga se conserva en la pestaña, pero se pierde al recargar o cerrar sesión.

No hay bloqueos pendientes para el alcance local comprobado.
