# Acta de cierre técnico local de Gestión documental V1

Fecha: 11 de diciembre de 2026.

## Resultado

Los criterios de la aplicación local reproducible están satisfechos y queda preparada el acta de cierre técnico de V1. La matriz reúne instalación, recuperación, integridad, privacidad, colaboración, concurrencia, idempotencia, búsqueda, actividad y medición proporcionada. No quedan verificaciones locales pendientes dentro de ese alcance.

## Identidad comprobada

Repositorio AlexC-0/gestion-documental-versiones, carpeta C:\Users\kaosk\source\repos\gestion-documental-versiones, rama main. Base publicada revisada: d7e83de5dcf0fb959d85682ee46c8def9036421d. Los cambios actuales no tienen staging, commit ni push; esta base publicada no se presenta como si ya incluyera los scripts nuevos.

El candidato instalado y comprobado contiene 74 archivos de ejecución, pruebas, configuración de ejemplo y fixtures. SHA-256 de su inventario canónico: 73cb047d77d0df433f7d7537ca24ec7040261caa9e67a82652a882bb30ed0858. Criterio exacto: JSON.stringify de las entradas de sources.json, con ruta/tamaño/SHA-256 de bytes locales y excluyendo docs/, README.md y AGENTS.md. Todos esos archivos del candidato actual coinciden con la copia instalada. Las modificaciones narrativas posteriores al ensayo se distinguen de los bytes de ejecución comprobados.

Recibo público inmutable: docs/evidence/local-acceptance-2026-12-11.json, 30908 bytes, SHA-256 1d8efb004278a2366f847021fe15db0a1e9bdac8c4f8413d9ea7ab9ea6be243c. No regenerarlo por cambios documentales posteriores. La vinculación a un futuro commit de publicación debe conservar este recibo y comprobar que el candidato de ejecución coincide; no se afirma una publicación que todavía no existe.

## Pruebas que sustentan el cierre

50/50 pruebas de integración y los cuatro recorridos previos correctos. El ensayo operativo instaló desde una copia limpia con configuración nueva, arrancó la API real con rol restringido, comprobó HTTP y Chromium aislado, creó un conjunto representativo, lo respaldó y recuperó sin sustituir el original.

Se compararon todas las filas, UUID, relaciones, recuentos, privilegios y hashes recalculados; la única normalización de catálogo es la asociación AND concreta del CHECK de tamaño que realiza PostgreSQL al restaurar. Las dos descargas coincidieron byte a byte. Los replays conservaron los resultados antiguos y la vigente posterior. La cuenta revocada no recuperó acceso. Una operación nueva confirmó revisión 4 solo en la copia.

Se reiniciaron PostgreSQL y API en ambas instalaciones de validación: sesiones, archivos, revisiones, metadatos, accesos, eventos y recibos se conservaron. Los respaldos alterados o incompletos fueron rechazados. Los procesos propios quedaron detenidos y los recursos/evidencias conservados.

Matriz: [ACCEPTANCE.md](ACCEPTANCE.md). Comandos/resultados completos: [VERIFICATION.md](VERIFICATION.md). Recuperación y arranque: [OPERATIONS.md](OPERATIONS.md).

## Límites y evolución

Windows 10 x64, Node.js 24.13.0, PostgreSQL 17.12 y Chromium aislado 159.0.8154.6. Volumen medido: 241 documentos, 721 revisiones y 39534754 bytes. Los tiempos son observaciones secuenciales de este entorno, sin garantizar capacidad, concurrencia de carga, RPO o RTO.

Docker, despliegue expuesto y configuración HTTPS operativa quedan como evolución futura, fuera del alcance local de V1. El modo production sigue rechazando HTTP/cookie no Secure. No se relajan autenticación, origen, CSRF, autorización, límites o inmutabilidad.

No hay antivirus, notificaciones push, retirada de copias descargadas ni persistencia de intenciones tras recarga. Las ampliaciones requieren definir un alcance nuevo; este cierre no autoriza cambios funcionales posteriores.
