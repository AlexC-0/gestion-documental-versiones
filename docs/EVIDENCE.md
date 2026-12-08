# Evidencias de verificación

Fecha de ejecución: 8 de diciembre de 2026. Destino: C:\Users\kaosk\source\repos\gestion-documental-versiones. Sistema Windows 10 19045; PowerShell 5.1; Git 2.56.1; Node.js 24.13.0; npm 11.6.2. PostgreSQL informa 17.12, x86_64-windows, msvc-19.44.35229. Navegador: Chromium 159.0.8154.6, headless aislado sobre Windows.

## Comandos ejecutados y resultados

| Comando, desde la raíz | Resultado real |
| --- | --- |
| git init -b main | Repositorio independiente inicializado; sin commits |
| npm.cmd install | Dependencias instaladas; lock generado |
| npm.cmd ci | Instalación limpia correcta: 147 paquetes; después de detener PostgreSQL |
| npm.cmd run db:setup | Clúster exclusivo .local/pgdata en 127.0.0.1:55413; p13_dev y p13_test |
| npm.cmd run db:migrate | Migración 001 aplicada en p13_dev nueva; repetición correcta, sin reaplicarla |
| npm.cmd run db:seed | Dos cuentas ficticias con scrypt; repetición aditiva sin sustituirlas |
| npm.cmd run db:test:prepare | Migración y seed en p13_test nueva; identidad, propietario y marcador comprobados |
| node scripts/fixtures.mjs | PDF, TXT UTF-8, PNG y JPEG ficticios generados |
| npm.cmd run typecheck | API y React correctos |
| npm.cmd run build | API compilada y frontend Vite compilado |
| npm.cmd run test:integration | 13 pruebas, 13 correctas, 0 fallos; última ejecución 14,02 s |
| node node_modules/@playwright/test/cli.js install chromium | Navegador aislado disponible |
| npm.cmd run test:ui | Recorrido, denegaciones, reintento tras pérdida de respuesta y cierre de sesión correctos |
| npm.cmd audit | 0 vulnerabilidades reportadas |
| npm.cmd run db:status | PostgreSQL propio activo, PID 20888 en la comprobación final |
| node scripts/file-evidence.mjs | Manifiesto de bytes exactos y SHA-256 en .local/evidence/files.json |
| git status --short; git diff --cached --name-only; git remote -v | Archivos nuevos sin staging, índice vacío y ningún remoto |

El análisis editorial con rg cubrió todos los archivos propios del proyecto, incluidos README, docs, AGENTS.md, fuentes, comentarios, interfaz, scripts, configuración y metadatos/lock. Revisión contextual sin coincidencias relevantes. Se excluyeron dependencias, .git, configuración secreta y datos locales. Sin materiales editoriales externos pendientes de revisión.

El estado de P12 se contrastó en modo de solo lectura: árbol de trabajo limpio. No se modificaron sus archivos ni recursos.

## Aceptación desde la interfaz

El script tests/ui.ts inicia su propia API contra p13_test, sirve la compilación real y abre Chromium aislado. No se utilizó el puente ni el Chrome personal. Se seleccionó tests/fixtures/patron.png mediante el input de archivo, se envió desde el formulario y se descargó mediante el botón. El entorno de prueba y sus conexiones se cerraron en finally.

Documento de la última demostración: **258c856c-5177-4e3e-b52f-c87e03ba7cb9**. Revisión vigente: **1**.

| Comparación | Resultado |
| --- | --- |
| Original frente a descarga, Buffer/bytes directamente | Iguales |
| Tamaño original y descargado | 581 bytes |
| SHA-256 original y descargado | 37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06 |
| Descarga directa sin sesión | 401, JSON de error |
| Descarga directa con bruno.demo | 404 genérico, sin contenido binario |
| Detalle con bruno.demo | 404, sin metadatos |
| Listado con bruno.demo | Documento no visible |
| Identificador inexistente frente a ajeno | Mismo estado y cuerpo 404 |
| Descarga con sesión cerrada | 401 |
| Errores de ejecución de página | 0 |
| Vista de 375 px | Sin desbordamiento horizontal |

Además, se interceptó mediante CDP **la respuesta** de una segunda subida real después de recibir su 201, manteniendo el envío del archivo original desde el navegador. El formulario mostró error en español, mantuvo campos bloqueados y conservó clave/cuerpo. Reintentar devolvió el mismo documento **bd6398bc-3f3c-45eb-8fed-c16f3285f509**, con una sola creación. El script comprueba igualdad de la clave en ambos intentos y ausencia de duplicados en el listado.

Resultados y capturas locales regenerables:

- .local/evidence/ui.json y integration.json: resultados estructurados.
- .local/evidence/ui-login.png, ui-documento.png, ui-movil.png, ui-otra-cuenta.png y ui-reintento.png.
- .local/evidence/ui-descarga.png: descarga comparada directamente.
- .local/evidence/integration-initial.json y ui-initial.json: resultados previos conservados.

Estos archivos locales están ignorados. La demostración se reproduce con los comandos del README; no contiene credenciales en las capturas.

## Integración PostgreSQL real

1. Alta: documento, revisión, referencia vigente obligatoria, evento e idempotencia confirmados juntos; JSON solo con metadatos.
2. Autorización: 401 sin sesión, 404 equivalente para ajeno/inexistente, sin bytes; listado y detalle protegidos.
3. Replay: mismos identificadores con una clave confirmada y datos equivalentes, sin filas adicionales. Datos distintos: 409.
4. Dos creaciones concurrentes con la misma clave: un documento, una revisión y un evento.
5. Rollback: fallo controlado después de insertar todas las piezas y antes del commit, mediante llamada interna del test; ningún endpoint de fallo. Cero residuos en documento, revisión, evento e idempotencia. La referencia vigente no puede quedar sin documento. Reintento legítimo correcto.
6. Validación: vacío 400; exceso 413; MIME incoherente, contenido no admitido y UTF-8 inválido 415; campos adicionales 413; controles no válidos en metadatos 400. Saneamiento de nombre Unicode sin cortar pares.
7. Los cuatro formatos admitidos descargan sus bytes originales.
8. CSRF/origen incorrectos 403; sesión revocada, caducada o usuario inactivo 401 antes del replay. El estado de la cuenta se restaura en finally.
9. SQL: el rol de ejecución carece de UPDATE, DELETE y TRUNCATE sobre revisiones y auditoría; número repetido y referencia inválida rechazados; trigger de revisión inmutable también para propietario.
10. Cuatro cargas incompletas mantenidas abiertas: la quinta devuelve 429. Al desconectarlas se recuperan las plazas. Los ECONNRESET registrados son parte de este fallo controlado.
11. Un proceso API independiente se detiene y se arranca de nuevo: la sesión persistida recupera exactamente los mismos bytes, tamaño y SHA-256.
12. NFC, CRLF/LF, espacios exteriores, mayúsculas de UUID y distinto orden de partes multipart mantienen una creación equivalente.
13. Archivo de exactamente 10 MiB aceptado y descargado sin cambios; sobrecarga y cuerpo excedidos con transferencia chunked devuelven 413 y no dejan filas.

Cada prueba verifica antes la base p13_test, el rol p13_runtime, el marcador p13-documentos y el propietario p13_owner. Las pruebas conservan la historia ficticia. La base de desarrollo se comprobó al final con **0 documentos** y las dos cuentas de seed.

## Bytes y criterio de hashes

Los hashes siguientes se calcularon sobre los **bytes exactos del archivo local**, sin normalización previa. Las fuentes y la migración son UTF-8 sin BOM, con LF; .gitattributes fija LF para fuentes. Los fixtures tienen -text para conservar exactamente sus bytes al pasar por Git. El TXT incluye saltos LF y CRLF deliberadamente; no representa un cambio funcional de código ni debe recodificarse.

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| db/migrations/001_initial.sql | 3754 | 7810dd0001f8e49ff3499205c571c34dedfbd864155b6cca4b9a47ddf817bfbd |
| tests/fixtures/patron.png | 581 | 37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06 |
| tests/fixtures/patron.jpg | 443 | e28030e1ef2cb47c1a30f97e66def2498c7d39235d23181be9f7d363eef471c5 |
| tests/fixtures/ejemplo.pdf | 804 | 1c5f21b3b7e3443cba25df769309abcc3b5b048443e47943b6df102099188cb7 |
| tests/fixtures/ejemplo.txt | 89 | 64c6eddbe485f10be75afdf9e561da625917021efbd37a3ec19fab7cb3382d71 |

El hash de migración identifica el archivo fuente; el instalador sustituye únicamente el nombre de base en el GRANT antes de aplicarlo. No se han reutilizado hashes ni evidencias de P12. El manifiesto local identifica cada archivo por ruta, cantidad de bytes y SHA-256.

## Ensayos corregidos

- Primera comprobación de tipos: sobrecarga de scrypt no inferida y declaración CSS ausente. Se tipó la derivación y se añadió la referencia de tipos de Vite; comprobación y compilación correctas.
- Primera integración: 10/11; archivo grande bloqueado por dos consumidores del flujo. Se sustituyó el Transform duplicado por contador sobre el flujo original. Integración posterior 13/13, incluidos máximo exacto y chunked.
- npm ci con PostgreSQL activo: EPERM al retirar DLL en uso. Se recuperó pg_ctl del mismo paquete, se verificó la ruta de datos P13 y se detuvo con fast shutdown. npm ci y arranque posteriores correctos, sin borrar datos. README documenta detener PostgreSQL antes de reinstalar.
- Primer ensayo de pérdida de respuesta mediante route.fetch: el reenvío del multipart con archivo produjo 400; no acreditaba una respuesta perdida tras commit. Se sustituyó por interceptación CDP en etapa de respuesta de la subida real. Ensayo final correcto.

Los fallos iniciales no se presentan como demostración válida ni se han corregido alterando saldos, historia de documentos o revisiones.

## Revisado documentalmente y pendiente

Revisado en código: verificación de tamaño/SHA-256 antes de enviar, registro de discrepancias de integridad, ausencia de bytes en JSON, permisos SQL y auditoría de autorización. No se ha inyectado corrupción persistente en una revisión confirmada.

Sin bloqueo para la aceptación local de las funcionalidades implementadas. Pendiente: ejecutar la alternativa Docker (motor indisponible), medir capacidad, validación productiva HTTPS, restauración y aceptación final de V1 con revisiones posteriores/colaboración. El reinicio limpio de PostgreSQL durante la reinstalación fue una operación de mantenimiento, no sustituye esa batería final. No se ha probado en Chrome personal.

Próximas funcionalidades: revisiones e historial.
