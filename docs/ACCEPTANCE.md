# Matriz final de aceptación local V1

Fecha: 11 de diciembre de 2026. Alcance: aplicación local reproducible de Gestión documental. Base publicada d7e83de; candidato actual identificado en el acta y en el recibo, sin commit ni publicación nuevos.

| Objetivo | Comando o recorrido | Evidencia | Resultado |
| --- | --- | --- | --- |
| Instalación limpia | npm run test:operations → npm ci, migraciones, seed, tipos/build en copia nueva | installation.json y sources.json del clúster installation-d5663ee7-5b5c-4b58-91d1-aadbfaefd4ca | Correcto; configuración y secretos nuevos, seed conserva filas |
| Arranque real | server.js compilado con p13_runtime y origen propio; HTTP e interfaz | installation.json y .local/evidence/operations-57d064f8-0ddf-44a6-93f7-5c90c55d2089/installation.json | Correcto; sesión, alta y descarga exacta |
| Respaldo consistente | npm run db:backup; mismo helper en test:operations | .local/backups/backup-57d7731d-6e75-4eee-9482-e1e6857592ef/manifest.json | Completo, 36976093 bytes, SHA-256 comprobado |
| Recuperación | npm run db:restore:check; recuperación representativa dentro de test:operations | restoration.json de recovery-cee7c45b-3dfa-462f-bb2f-69d8daac34ca | Todas las filas coinciden; catálogo equivalente y privilegios conservados |
| Integridad | HTTP y Chromium aislado descargan dos revisiones | recovery.json y acceptance.json del ensayo operativo | PNG 540 bytes y TXT 106 bytes, igualdad binaria y SHA-256 |
| Reinicio y persistencia | stop/start de PostgreSQL y nueva API en ambas copias | recoveredRestart e installationRestart en acceptance.json | Filas/catálogo conservados, sesión y replays válidos |
| Operación tras recuperar | Editora confirma revisión nueva | newOperation e isolation en acceptance.json | Revisión 4 confirmada solo en copia; origen sigue en 3 |
| Privacidad y colaboración | tests de permisos, consultas y revocación; HTTP restaurado | collaboration.json, collaboration-ui.json y recoveredHttp | 401 sin sesión, 404 revocado, lector/editor restringidos, propietario administra |
| Concurrencia y rollback | npm run test:integration | revisions.json, collaboration.json, archive.json | Bloqueos PostgreSQL, 409 de base obsoleta y rollback sin filas parciales |
| Idempotencia | replay tras respuesta perdida y después de reiniciar/recuperar | archive-ui.json y acceptance.json | Resultado original sin duplicados ni cambio de vigente |
| Metadatos, búsqueda y actividad | npm run test:ui y recorrido restaurado | archive-ui.json y recovery.json | Filtros autorizados, estados visuales y actividad solo del propietario |
| Medición proporcionada | test:operations, dos calentamientos y diez muestras por ruta | measurements en acceptance.json | 241 documentos/721 revisiones; observaciones locales registradas |
| Regresión e historia | 50 pruebas, cuatro recorridos, conservation verify, file-evidence y diff --check | VERIFICATION.md y manifiesto de archivos nuevo | Correcto; historial, migraciones y fixtures conservados |
| Aislamiento y procesos | Identidad, directorio y sistema antes del control; cierre propio | .local/operations-review/processes.json | Seis clústeres y PostgreSQL propio detenidos, datos conservados |

Recibo inmutable público: [local-acceptance-2026-12-11.json](evidence/local-acceptance-2026-12-11.json). Incluye referencias exactas y datos públicos suficientes para revisar resultados; los respaldos, snapshots con usuarios/sesiones y contraseñas permanecen exclusivamente en rutas locales ignoradas.

La aceptación no acredita despliegue externo, Docker, cifrado en tránsito fuera de loopback, capacidad productiva, saturación, RPO o RTO garantizados. No son criterios pendientes del alcance local cerrado. Si se usa production, el control existente exige HTTPS y cookie Secure.
