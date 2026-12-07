# Registro de cambios

## v0.44.0. Borrar personas del Equipo al momento y revisión del registro (4 de diciembre de 2026)

Pedido por Enric: las personas a las que se quita el acceso no se podían borrar de la lista de Equipo. Elegido por Enric: «Borrar ahora», con la migración aplicada por Claude.

- Migración `0021_team_delete.sql`: función `tareas_team_delete`, solo para el administrador y nunca sobre él. Una invitación que nadie ha usado (sin cuenta enlazada, sin datos) se borra al momento, tenga o no el acceso quitado. Quien llegó a entrar solo se borra con el acceso ya quitado: la función adelanta los 30 días (`revoked` pasa a hace 30 días y 1 segundo) y `send-reminders`, en la siguiente o las dos siguientes pasadas, borra sus archivos y después sus filas y su cuenta, como a los 30 días. Si sigue con acceso, el servidor lo rechaza (`tareas_team_active`). Queda en `team_log` (`deleted` o `delete_requested`, con la fecha real en que se quitó el acceso). Mientras se borra, invitar de nuevo ese correo sigue rechazado (`tareas_team_removing`). Sin cambios en tablas ni en `send-reminders`.
- Ficha de la persona en Ajustes, Equipo (`memberSheet`, `deleteAsk` en `js/team.js`): sin acceso, «Invitar de nuevo» y «Borrar ahora»; invitada sin haber entrado, «Anular invitación» en lugar de «Quitar acceso». Confirmación previa que dice qué se borra; sin Deshacer. La lista dice «Borrando» mientras el servidor borra (`teamRemoving`). «Quitar acceso» avisa de que se puede borrar antes desde la ficha.
- Página de privacidad: los datos de quien pierde el acceso se borran a los 30 días o antes, si el administrador lo borra.
- Registro de Enric del 4 de diciembre (sin errores de la app; un fallo deducido y ruido):
  - Borrado de completadas (`sweepDone`): con sesión iniciada, se hacía antes de la primera sincronización del día, con los datos de la víspera. Una tarea completada hace más de 30 días que se hubiera reabierto en otro dispositivo se habría borrado igual, porque el borrado lleva la hora de ese momento y gana. Ahora, con sesión, solo se borra en los 2 minutos siguientes a una pasada que ha ido bien (`SWEEP_FRESH`, `SY.okAt`), y cada pasada correcta lanza la copia diaria y el borrado si faltan (`sweepAfterSync`). Sin sesión, como antes. La diferencia entre «eliminadas 19» y «borradas 17» del registro es normal: el ordenador ya había borrado dos.
  - Tiempo real: el corte «transport failure» que da iOS al volver de segundo plano no se anota si la app está oculta o lleva menos de 15 segundos a la vista (`SY.shownAt`); la línea «Sincronización (vuelta)» ya dice que volvió. Tres fallos seguidos siguen avisando.
  - Teclado: las medidas solo se anotan cuando la hoja tiene que subir o no cabe; con iOS 26 la ventana se encoge con el teclado y la hoja cabe, así que ya no aparecen en cada alta.
- Prueba `rm-B`: «Otro día» elegía hoy más 3 días, que un viernes es el lunes y enciende «Próx. semana»; ahora elige un día que no sea viernes ni lunes. Pruebas nuevas en `rm-DS` (borrado tras la pasada) y `rm-LA` (corte al volver sin anotar).
- `all.sql`, `check.sql` (fila 55) y `supabase/README.md` con la 0021. Pruebas en `rm-TM`: reglas de la función en PGlite (solo el administrador, nunca él, invitación, persona con acceso quitado, borrado posterior por `tareas_team_remove`) y la ficha en la app con el servidor simulado.

## v0.43.0. Día al crear, borrado de completadas y revisión de las últimas versiones (30 de noviembre de 2026)

Pedido por Enric: elegir el día al crear una tarea, borrar las completadas antiguas y revisar el código tras las notas a mano. Elegido por Enric: fechas siempre a la vista y borrado a los 30 días.

- Nueva tarea (iPhone y Boox): fila de días siempre a la vista debajo del título (`#qdates`, `dateRow` en `addSheet`): Hoy, Mañana, Viernes, Próx. semana (sin repetir días), Sin fecha y Otro día, que abre el calendario en la tira. Sale del icono de fecha de la barra y el día deja de ser una ficha. La fecha escrita en el título sigue reconociéndose y enciende su día.
- Completadas a los 30 días (`sweepDone`, `DONE_KEEP_DAYS` en `js/sheets.js`): una vez al día, después de la copia local diaria (al arrancar y al cambiar de día), se eliminan las tareas completadas hace más de 30 días y sin cambios en ese plazo, con sus pasos, notas de voz, fotos y audios; el borrado se sincroniza y el servidor purga los archivos a las 24 horas. Las tareas compartidas no se tocan, ni nada con datos de otra cuenta en el dispositivo. Ajuste del dispositivo `settings.doneSweep` con el día de la última pasada. Prueba nueva `rm-DS`.
- Revisión independiente de v0.41.0 a v0.42.1, con los hallazgos corregidos:
  - Importar PDF: guarda los archivos antes de crear la nota (sin notas a medias si falta espacio), comprueba que el proyecto sigue existiendo, distingue «sin conexión» de «PDF ilegible», y en Android descarga el lector de PDF en segundo plano para poder importar sin conexión (`pdfWarm`). El selector de archivo ya no está oculto con `display:none`.
  - Compartir imágenes que no se pueden guardar ya no deja una tarea vacía.
  - `lineWho`: un nombre entre paréntesis solo es Responsable si es un contacto o un nombre de una tarea abierta, y ya no crea contactos; «(Excel)» se queda en el título.
  - Primera conexión: el reparto de espacios por orden solo se aplica a un espacio inicial vacío, para no mover tareas locales a un espacio ajeno.
  - Dos comentarios `//` que tapaban código: la salida temprana de `attFlush` y el registro de `setWaiting` (desde v0.32.0).
  - Tinta electrónica: sin animaciones del panel y de la barra de alta del escritorio, sin desplazamiento suave, y el tema queda fijo en Claro mientras está activa.
  - Código muerto del editor de notas a mano fuera (`inkDelete`, `inkTouch`, `inkRepaint`, paletas e iconos).

## v0.42.1. Fuera «Agitar para deshacer» (29 de noviembre de 2026)

Pedido por Enric. Desaparecen el gesto, su interruptor en Ajustes (sección Gestos, solo iPhone) y el permiso de movimiento (`armShake`, `toggleShake`, `onMotion`, `settings.shakeUndo`). Deshacer sigue en el botón del aviso y, en el escritorio, con Comando Z. Sin cambios de datos. Comprobación `noShake` en `batch6`.

## v0.42.0. Importar PDF de la Boox y fuera el editor a mano (29 de noviembre de 2026)

Decidido por Enric: el editor de notas a mano no refrescaba bien en la Boox; en su lugar, traer las notas de Boox Notes. Opciones elegidas: quitar solo el editor, PDF ahora y el formato .note después (con un archivo de ejemplo), y las páginas como nota de proyecto.

- Fuera el editor: desaparecen «Nota a mano» en los adjuntos, «Nueva nota a mano» y «Añadir página a mano», y su código (`inkSheet`, `inkOpen`, `inkSave`, `newInkNote`) y estilos. Las páginas ya escritas siguen como imágenes: se ven, se abren en el visor, se borran y entran en el Acta.
- «Importar PDF» en las notas de un proyecto (iPhone y escritorio): elige un PDF y crea una nota con el nombre del archivo y una imagen JPEG por página (2.048 px por el lado largo, como las fotos), hasta 60 páginas. Las páginas son adjuntos de tipo foto de la nota, cifrados y sincronizados como cualquier foto (`pdfPages`, `pdfImport`, `pdfPick` en `js/ink.js`). pdf.js 3.11.174 (versión legacy, licencia Apache 2.0) en `vendor/pdfjs-3.11.174`, cargado solo al importar y fuera de `SHELL`; se abre con `isEvalSupported` desactivado.
- Desde otras apps de Android: un PDF compartido con Tareas abre «Importar notas» con los proyectos del espacio (`pdfShareSheet`). Las imágenes siguen yendo a una tarea; otros archivos avisan de que solo se reciben imágenes y PDF.
- Corregido: desde la v0.41.0, borrar una nota de proyecto no guardaba el borrado en el momento (un comentario tapaba la orden de guardar), así que si se cerraba la app justo después la nota volvía. También se arregla, en esta misma versión, que borrar una nota de voz no la quitara de la pantalla. Comprobación `note_delete_pages` en `rm-INK`, que falla con el código anterior.
- Las páginas verticales de una nota se ven enteras, como una hoja, y la lista de notas dice «N páginas» en una nota sin texto.
- Prueba `rm-INK` reescrita: sin editor, página antigua visible, importar PDF, dibujo de la página, Acta, líneas con responsable, borrar la nota con sus páginas y PDF compartido.

## v0.41.1. Nota a mano más grande y más rápida, y espacios en un dispositivo nuevo (29 de noviembre de 2026)

Pedido por Enric tras probar la v0.41.0 en la Boox Note Air4 C.

- Nota a mano: las herramientas, los colores y las acciones van en una columna de iconos a la izquierda (`.ink-rail`), y la hoja ocupa el resto de la pantalla (en la Boox en vertical, de unos 700 a 767 px de ancho). Cancelar y Eliminar se confirman con un segundo toque, con el aviso junto al botón (`.ink-tip`).
- Menos retraso al escribir: dos lienzos, la hoja (opaca y `desynchronized`) y encima el trazo en curso de las herramientas translúcidas; eventos `pointerrawupdate` donde el navegador los tiene (no esperan al siguiente fotograma) con sus puntos agrupados; la posición del lienzo se lee una vez por trazo; las herramientas opacas pintan cada tramo según llega, sin repintar la hoja al levantar el lápiz; la Goma y el Subrayador agrupan el repintado por fotograma (`inkSegs`, `inkSeeThrough`).
- Primera conexión de un dispositivo nuevo: un espacio inicial sin otro del mismo nombre en el servidor toma el espacio del servidor que ocupa su lugar (por orden) y que nadie ha tomado, en vez de crear uno nuevo vacío. Así, con Trabajo renombrado (por ejemplo, Deloitte), la tablet abría un «Trabajo» vacío y no se veía nada. «Solo de lunes a viernes» se mantiene en el espacio que toma el lugar de Trabajo (`syncRemapSpaces`). Comprobación `first_by_place` en `rm-S`.

## v0.41.0. Lápiz y tinta electrónica (29 de noviembre de 2026)

Pedido por Enric para su Boox Note Air4 C (Android, tinta electrónica en color), con las cuatro opciones propuestas.

- Nota a mano: «Nota a mano» en los adjuntos de una tarea y «Nueva nota a mano» en las notas de un proyecto (con «Añadir página a mano» en cada nota), en iPhone y escritorio. Hoja de proporciones A4 (1000 por 1414 unidades, igual en cualquier pantalla) a pantalla completa. Herramientas: Bolígrafo, Pluma, Rotulador, Lápiz y Subrayador (por debajo de la tinta), siete colores de tinta y cuatro de subrayador, y Goma, que quita trazos enteros a lo largo de la línea (también con el extremo de borrar del lápiz). El grosor sigue la presión. Deshacer, Borrar, Página nueva y Eliminar; Cancelar y Eliminar piden confirmación en la propia barra. En cuanto el lápiz toca la hoja, los dedos dejan de pintar; sin lápiz escribe el dedo o el ratón. Se recuerdan en el dispositivo la última herramienta de escribir y sus colores (`settings.ink`).
- Páginas editables en todos los dispositivos: cada página es un SVG con sus trazos dentro (`<metadata id="tareas-ink">`), adjunto de tipo foto con mime `image/svg+xml`, cifrado y sincronizado como cualquier foto. Tocar la página la abre para seguir escribiendo; guardar crea un adjunto nuevo con la misma fecha de creación y quita el anterior. En una nota de proyecto, el `task_id` del adjunto es el id de la nota. Borrar la nota (o su proyecto o espacio) se lleva sus páginas, con Deshacer. Miniatura dibujada a partir de los trazos. Sin cambios en Supabase: la regla del bucket ya admite `image/*` y `attachments.task_id` no exige una tarea.
- «Acta con Claude» en la tarea y en la nota: convierte las páginas en PNG, copia la petición (reunión, proyecto, fecha, notas escritas, estructura del acta y bloque final «Tareas» con una acción por línea, «Acción (Responsable) día») y abre la hoja de compartir con las imágenes; si el dispositivo no comparte archivos, las descarga. Al pegar varias líneas (Nueva tarea, «Crear tareas» de una nota, convertir notas), un nombre entre paréntesis que empieza por mayúscula pasa a Responsable y se crea el contacto (`lineWho` en `js/sheets.js`); «(urgente)» o «(SII)» se quedan en el título.
- Recibir desde otras apps (solo Android): `share_target` en `manifest.webmanifest`. El service worker guarda lo recibido en IndexedDB (`tareas-share`) y abre la app con `?shared=<id>`; la hoja «Nota recibida» crea una tarea con las imágenes (la primera línea del texto como título y el resto en las notas) o las añade a una tarea abierta, con buscador. Un PDF se rechaza con el aviso de compartirlo como imagen. Código en `js/ink.js` (`shareInbound`) y `sw.js`.
- Pantalla de tinta electrónica: Ajustes, Aspecto, interruptor del dispositivo (`settings.eink`, se conserva al cambiar de cuenta). Fuerza el tema claro, quita animaciones, transiciones y desenfoques (`RM` cuenta como «Reducir movimiento»), oscurece grises y separadores y quita transparencias.
- Escritura a mano con el teclado de Google: no necesita cambios en la app.
- Prueba nueva `rm-INK` (tinta electrónica; lápiz y palma; herramientas, colores y Goma; página abierta de nuevo; nota a mano en un proyecto; Acta con Claude; líneas con responsable; borrar la nota con sus páginas; y lo compartido a través del service worker real).

## v0.40.4. Cerrar el día un viernes y sin celda de Planificar (27 de noviembre de 2026)

Pedido por Enric el 27 de noviembre.

- En un espacio con la semana laboral activada (opción «Solo de lunes a viernes», punto 35; Trabajo de inicio), el día siguiente a un viernes (o a un sábado) es el lunes: «Cerrar el día» ofrece «Todo al lunes» y mueve allí las tareas («3 tareas pasadas al lunes»), «Decidir una a una» ofrece «Lunes» en lugar de «Mañana», el pie dice «El lunes empieza con…», Hoy cerrado muestra las del lunes («Día cerrado. Lunes 23», segmento y título «Lunes») y la regla de las 18:30 propone el lunes para las tareas nuevas («Añadida para el lunes»). En los demás espacios no cambia nada. Código: `nextOpenDay`, `openDayName`, `openDayWords`, `toOpenDay` en `js/core.js`. Prueba nueva `rm-FV`.
- La celda «Planificar el día» de arriba de Hoy desaparece (Enric no usa el recorrido); sigue en el menú de tres puntos de Hoy. Prueba `rm-PD` adaptada.
- El aviso al añadir desde Hoy nombra el día real de la tarea («Añadida para mañana» o «para el lunes»), y Hoy cerrado sin nada dice «Nada para el lunes todavía».
- `rm-C`, `rm-LH` y `rm-P` dejan de depender del día de la semana, y `rm-AU` de la hora (antes de las 08:06 su segundo dispositivo retrasaba el reloj).

## v0.40.3. Claves del equipo al abrir la app y revisión de la v0.40.2 (27 de noviembre de 2026)

Registro de Enric del 27 de noviembre y revisión independiente del código de la v0.40.2. Pruebas nuevas en `rm-SH` (`fix_keys_race`, `fix_keys_gone`, `fix_unreadable_typed`, `fix_undo_date` y `fix_read_clock` rehecha), comprobadas contra el código anterior.

- Al abrir la app, la primera pasada fallaba a veces con «Las claves del equipo no están todavía en este dispositivo» y se repetía 3 segundos después. Desde la v0.37.2 las tablas se piden a la vez, y `shared_tasks` y `shared_comments` necesitan la clave del equipo para abrir las claves de cada tarea, que al arrancar no están en memoria. La segunda petición encontraba la apertura en curso y fallaba sin esperar. `teamKeys` guarda la apertura como una promesa que esperan todos (`TM.keyP`), y una apertura de una cuenta que ya no está no escribe nada (`TM.keyGen`).
- Comentarios (corrige la v0.40.2): marcar como leído hasta el comentario más reciente podía dejar la marca en una hora futura y ocultar comentarios posteriores de alguien con el reloj en hora. `cmMarkRead` vuelve a marcar hasta la hora del dispositivo y no escribe nada si no hay nada nuevo, así que el bucle de guardados de la v0.40.1 no vuelve. Un comentario fechado por un reloj adelantado se queda sin leer hasta que llega su hora.
- Tareas compartidas con un texto que no se pudo descifrar (corrige la v0.40.2): lo escrito de nuevo en el detalle no se guardaba para los demás, porque el detalle guarda con `saveEdit` y la marca `cxBad` no se quitaba. `saveEdit` la quita, y `shTaskRecs` solo retiene los campos que siguen sin poder leerse.
- Deshacer tras completar (corrige la v0.40.2): solo devuelve la fecha de una tarea por confirmar (su día de revisión). En las demás, una fecha cambiada entretanto por otra persona se mantiene.
- Una clave de tarea que llega deja subir los cambios que esperaban y vuelve a avisar en el registro si falta otra vez (`SH_NOKEY`).
- La prueba `rm-I-guard` ya no depende del día del mes: elegía el undécimo día por llegar del mes en curso, que no existe a partir del 21 en un mes de 30 días; ahora elige el día 11 del mes siguiente.

## v0.40.2. Correcciones de las tareas compartidas tras la revisión del código (19 de noviembre de 2026)

Revisión de v0.39.0 a v0.40.1 (tareas compartidas, comentarios y recordatorios por la app). Pruebas nuevas `fix_*` en `rm-SH`, comprobadas contra el código anterior.

- Un paso cambiado en una tarea compartida podía perderse: el modificado de la tarea solo se ponía al día al preparar la subida, después de fusionar lo recibido, y una copia de otra persona algo posterior se quedaba con la lista de pasos. Ahora `syncApply` ejecuta `shStepsBump` antes de fusionar.
- Comentarios: si el reloj del otro móvil va adelantado, su comentario seguía contando como no leído y el detalle lo marcaba una y otra vez (guardado, dibujo y sincronización cada 1,5 s). `cmMarkRead` lee hasta el comentario más reciente.
- Recibidas (iPhone): tras «Añadir a mis tareas» la tarjeta seguía en la hoja, y «No, gracias» en ella sacaba de la tarea recién añadida. `shAccept` repinta la hoja (`teamRepaint`) y «No, gracias» solo actúa sobre una tarea pendiente de aceptar.
- El recuento de aplazamientos de una tarea compartida podía bajar para todos con dos copias del mismo modificado: la regla del punto 56 (gana el mayor recuento y el primer día más antiguo) vale también para `shared_tasks`.
- Cambiar el día de revisión propio de una tarea compartida por confirmar quitaba la marca común de aplazada y daba a la parte común un modificado nuevo. `updTask` ya no añade `carried:false` en ese caso.
- Deshacer tras completar una tarea compartida por confirmar perdía el día de revisión propio: `completeTask` guarda la fecha como `doneSnap`.
- Eliminar varias tareas o un espacio con tareas compartidas no avisaba: la confirmación dice ahora que las propias se eliminan también para los demás y que de las recibidas se sale (`shDeleteText`); Deshacer devuelve también las recibidas (`shUnleave`).
- Una tarea compartida con un texto que no se pudo descifrar podía subir «(texto no legible)» en lugar del título real o, sin su clave, detener cada pasada de sincronización. La marca `cxBad` pasa a la tarea y la fila no sube ese texto; una fila sin clave se deja fuera con un aviso en el registro y el resto sincroniza.
- «Cerrar sesión» y el cambio de cuenta olvidan también las claves de las tareas compartidas guardadas en el dispositivo (`shKeysForget`).
- `check.sql`: comprobaciones separadas para 0019 y 0020.

## v0.40.1. Copiar una incidencia con su registro (19 de noviembre de 2026)

- Buzón de sugerencias e incidencias (Equipo): la ficha lleva «Copiar incidencia y registro» («Copiar texto» en una sugerencia), que copia quién, cuándo, versión, dispositivo, el texto y el registro adjunto (`feedbackText`). El registro dentro de la ficha se puede seleccionar: la app bloquea la selección de texto en toda la interfaz y no se podía copiar. Prueba `admin_copies` en `rm-QT`.
- Incluye en el repositorio la migración `0019_shared_delete_fix.sql`, aplicada en Supabase el mismo día.

## Supabase 0020, recordatorio visto en las tareas compartidas (19 de noviembre de 2026, sin versión nueva de la app)

- Corregido: al marcar como visto un recordatorio por la app, el servidor lo rechazaba («tareas_nudge_to») y se paraba toda la sincronización del dispositivo (iPhone de Jorge, desde las 15:34). PostgreSQL ejecuta el disparador de inserción también cuando el upsert acaba en actualización; con la fila ya existente, `0020_shared_comment_upsert.sql` deja que decidan las reglas de la actualización, y el visto ya no se pierde. Prueba `sql_comment_upsert` en `rm-SH`. La prueba `rm-P` ya no depende de la hora (de 16:55 a 17:00 «En una hora» coincide con «Hoy a las 18:00»).

## Supabase 0019, borrados en las tablas compartidas (19 de noviembre de 2026, sin versión nueva de la app)

- Corregido: marcar como eliminada una fila de `shared_views`, `shared_members` o `shared_comments` fallaba por NOT NULL y paraba toda la sincronización del dispositivo (iPhone de Enric, de las 11:44 a las 16:01). La migración `0019_shared_delete_fix.sql` rellena esas columnas en los disparadores de inserción. Prueba `sql_delete_marks` en `rm-SH`.

## v0.40.0. Comentarios, recordatorio con ventana y día de revisión propio en las tareas compartidas (19 de noviembre de 2026)

- Comentarios (decisión 90a): sección «Comentarios» en el detalle y el inspector de una tarea compartida, debajo de los pasos, con autor, día y hora; Intro o el botón envía. Contador de no leídos en la fila (globo azul; en el escritorio, hueco propio de indicadores), sin notificación en el móvil; abrir la tarea los da por leídos (`readAt`, parte propia de cada persona, `shared_views.read_at`). Cada uno edita y borra solo los suyos, con Deshacer (tocar el propio en el iPhone; clic derecho o el botón de tres puntos en el escritorio). Cifrados con la clave de la tarea (`s1:`, datos adicionales `shared_comments.body`). No van al resumen de estado ni al texto compartido.
- Recordatorio por la app (decisión 90b): canal «En Tareas» en «Enviar recordatorio», el primero cuando la persona es del Equipo y todas las tareas elegidas están compartidas con ella; el mensaje es una frase opcional. Es un comentario de tipo `nudge` con destinatario y grupo. A quien lo recibe le sale una ventana «Enric te ha recordado esta tarea» al abrir la app o en el momento (`cmNudgeCheck`, una vez por sesión), con la frase, las tareas (tocar una la abre) y «Entendido»; visto en un dispositivo, visto en todos (`seen`). Si la cierra sin más, queda «1 recordatorio» arriba de Hoy (iPhone y escritorio). Quien lo envía ve en los comentarios «recordaste a Jorge… visto» o «sin ver». Uno cada 4 horas por tarea y persona. Las personas con las que está compartida una tarea cuentan para «Enviar recordatorio» y «Recordar todo».
- Día de revisión propio (decisión 89, confirmado por Enric): en una tarea compartida por confirmar, la fecha que ve cada persona es su día de revisión (`shared_views.review`) y la fecha común se guarda aparte (`cdate`) y es la que sube; al volver a pendiente o completarla, vuelve la fecha común. Cambiar el día de revisión ya no mueve la fecha de los demás ni les avisa de que se ha aplazado.
- Supabase: migración `0018_shared_comments.sql` con la tabla `shared_comments` (reglas solo para los participantes; el autor escribe y borra; la persona recordada solo marca visto; el servidor rechaza texto sin cifrar), las columnas `shared_views.review` y `read_at`, y el tiempo real. Sin cambios en `send-reminders`. Página de privacidad actualizada.
- Código nuevo en `js/comments.js`; cifrado de filas generalizado en `js/share.js` (`SH_SEALED`). Pruebas: `rm-SH` ampliada (reglas SQL de la 0018, comentarios en los dos sentidos, contador, lectura, borrado, ventana del recordatorio, visto, límite de 4 horas y día de revisión propio).

## v0.39.1. Tareas compartidas: aviso, con quién y «Por confirmar» de cada persona (19 de noviembre de 2026)

- Corregido (primer uso real con Jorge): el aviso «Enric ha compartido una tarea contigo» no salía nunca. La regla de escritura de `shared_members` conservaba `pushed` para cualquiera que no fuera el propietario de la tarea, también para `send-reminders` (sin usuario), así que la función reclamaba la fila cada minuto, no quedaba marcada y no avisaba; además, esas filas cambiaban cada minuto. Migración `0017_shared_fix.sql`: solo se frena a una persona con sesión que no sea el propietario. Las tareas ya aceptadas quedan marcadas sin avisar.
- «Por confirmar» pasa a ser de cada persona (decisión 89): columna nueva `shared_views.waiting`; la parte común dice pendiente (un `waiting` común escrito por la v0.39.0 se lee como pendiente). Quien marca la tarea como por confirmar la ve así; los demás la ven pendiente. Completarla sigue siendo común. Las vistas de las tareas que ya esperaban quedan esperando para su propietario. `updTask` separa el cambio entre pendiente y por confirmar (parte propia) del resto del estado (parte común).
- Con quién está compartida, sin abrirla: en el escritorio, cápsula azul con el icono y «Jorge», «Jorge y Ana» o «Jorge y 2 más» en la columna Persona (sustituye al icono de la columna de indicadores); en el iPhone, el mismo texto en azul en la línea gris. Los nombres completos, en el aviso del ratón (`shNames`, `shTagHTML`).
- «Por persona»: grupo nuevo «Compartidas con X» con las tareas compartidas con esa persona que no están en «Le toca a» ni en «Esperando a». Un miembro del Equipo es la persona de un nombre si coincide su nombre completo o su nombre de pila, o si el contacto de ese nombre tiene su correo (`memberIs`). La lista de personas cuenta también las compartidas.
- Pruebas: `rm-SH` comprueba el aviso marcado por el servicio, la columna `waiting`, el nombre en la fila de los dos lados, el grupo de «Por persona» y «Por confirmar» de cada persona.

## v0.39.0. Tareas compartidas (18 de noviembre de 2026)

- Tareas compartidas entre miembros del Equipo (decisión 88, punto 43 revisado con Enric el 18 de noviembre). «Compartir con…» sustituye a «Avisar a…» en la pulsación larga, el clic derecho, el menú del detalle, el detalle y el inspector; lo ya enviado con «Avisar a…» (Recibidas, líneas de seguimiento) sigue igual. Solo con miembros del Equipo que ya tienen sus claves, y no en tareas que se repiten.
- Una tarea compartida es la misma para todos: título, notas, pasos, fecha, entrega, prioridad, tiempo, estado y la marca de aplazada son comunes; proyecto, espacio, Ahora, recordatorio, responsable y «Esperando a» son de cada persona. Fotos y audios se quedan con quien los añadió (segunda versión). No se puede repetir ni pasar a «Algún día».
- Quien la comparte añade y quita personas y es el único que la elimina para todos (con «Se eliminará también para Víctor»); los demás «Salen de la tarea» (su Eliminar también es salir). La tarea recibida espera en Recibidas con «Añadir a mis tareas» (eligiendo proyecto) o «No, gracias». Quien es quitado o ve la tarea eliminada recibe «Enric ha dejado de compartir…» o «Enric ha eliminado…».
- Cifrado: cada tarea compartida tiene su propia clave AES-GCM, entregada a cada persona cifrada con su clave del Equipo (`t1:`); título, notas y pasos van como `s1:`. El servidor no lee nada. El service worker abre el título de un recordatorio con la clave de la tarea guardada en el dispositivo.
- Supabase: migración `0016_shared.sql` con `shared_tasks` (parte común), `shared_members` (quién está, con la clave de cada uno), `shared_views` (parte de cada persona) y `shared_events` (completada o aplazada), reglas por participante y la puerta del Equipo. `send-reminders` avisa de las tareas compartidas contigo, de tus recordatorios en ellas y de cuando otra persona las completa o aplaza, sin contenido.
- Sincronización (`js/sync.js`): las tareas compartidas se derivan como filas de `shared_tasks` y `shared_views` y se vuelven a juntar tras la fusión (`shTaskRecs`, `shViewRecs`, `shFold`); las filas antiguas de `tasks` y `subtasks` con su id se ignoran y se borran (`shExcluded`). Código nuevo en `js/share.js`.
- Página de privacidad actualizada. Pruebas: `rm-SH` nueva (SQL con PGlite y recorrido con dos cuentas), escenario de avisos compartidos en `rm-TM`, `rm-AV` adaptada.

## v0.38.1. Borrar nombres del desplegable de personas (18 de noviembre de 2026)

- Desplegable de personas de Responsable y «Esperando a» (decisión 87): solo lista los contactos y los nombres que usan las tareas abiertas (pendientes, o por confirmar en el caso de «Esperando a»), de cualquier espacio; un nombre que solo usan tareas completadas ya no sale (`pickNames`).
- Borrar desde el propio desplegable: en el iPhone, deslizar el nombre a la izquierda muestra «Eliminar»; en el ordenador, una × al pasar el ratón. El primer toque pregunta en la propia fila («¿Eliminar «X» de la lista?»), el segundo borra el contacto, con Deshacer; un toque en otra fila solo cierra. Un nombre que usa alguna tarea abierta no se borra y la fila dice «Lo usa N tareas abiertas» durante unos segundos (`pickUses`, `pickDelete`). Las tareas conservan sus nombres. Sin cambios en el modelo de datos ni en Supabase.
- Prueba nueva `rm-PK`.

## v0.38.0. Planificar el día y «Algún día» (14 de noviembre de 2026)

- Planificar el día (decisión 86, punto 72a): recorrido corto en una hoja, desde el menú de tres puntos de Hoy (iPhone y escritorio, con el día abierto) y desde una celda arriba de Hoy hasta las 12:00 mientras no se haya hecho ese día en el dispositivo (`settings.planDay`; abrirlo cuenta como hecho). Pasos, cada uno con Seguir y sin salir si no hay nada que hacer: Aplazadas («Repasar una a una» con el repaso de siempre, que vuelve al recorrido, o «Dejarlas todas para hoy»), Entregas próximas (pendientes con entrega en los próximos 3 días que no están en Hoy, con botón «Hoy» que se puede deshacer en el sitio), Carga de hoy (horas frente al tope, tiempo estimado de un toque para las que no lo tienen y, por encima del tope, casillas en las que se pueden mover, con las no prioritarias marcadas desde el final y sin más de las necesarias; «Pasar N a mañana» cuenta como aplazamiento) y Ahora (de 3 a 5, marcadas las que ya están y, hasta tres, las que propondría «¿Qué hago ahora?»). Al final, «Día planificado: 4 en Ahora, 4 h 15 de 6 h» con Deshacer de todo el recorrido; lo mismo si la hoja se cierra a medias. Código en `js/planday.js` (`planDayStart`, `pdStep`, `pdLoadPick`, `pdAhoraPick`, `pdEnd`); `reviewStart(kind, o)` acepta continuar dentro del recorrido y `restorePrev` deshace un repaso. Sin cambios de datos.
- «Algún día» (decisión 85, punto 72b): campo nuevo `someday` en Tarea (el día en que se apartó; en Supabase `tasks.someday`, migración `0015_someday.sql`). Una tarea pendiente con él, sin fecha, fuera de Ahora y sin entrega llegada no sale en Hoy, Todas, Sin fecha, los contadores de proyectos, las olvidadas, Sugerir, Planificar, Por persona ni el resumen de estado; la búsqueda sí la encuentra y la fila dice «Algún día». Se pasa desde Aplazar (pulsación larga y botón de la fila), la hoja Fecha (chip «Algún día»), el menú del detalle, el submenú Fecha del escritorio, el repaso de olvidadas y Planificar las sin fecha; al pasarla pierde la fecha, el recordatorio y Ahora, con Deshacer. Una fecha, un recordatorio, Ahora o Por confirmar la sacan (`updTask`); «Sacar de Algún día» la deja sin fecha. No se ofrece a las que se repiten ni a las por confirmar. En el iPhone, celda «Algún día (N)» en Proyectos y su pantalla agrupada por proyecto; en el escritorio, entrada en la barra lateral bajo Por confirmar. Ambas solo cuando hay alguna. Un dispositivo con una versión anterior la ve como tarea sin fecha.
- Pruebas nuevas `rm-SD` y `rm-PD`, con ayuda común en `tests/lib/pdharness.js`. `check.sql` comprueba la columna (fila 47).

## v0.37.4. Buscador recogido, Ajustes en subpantallas y menú más corto (14 de noviembre de 2026)

- iPhone (U3): el buscador de Tareas va el primero de la lista y la app lo deja recogido bajo la cabecera al abrir, al volver a Hoy tras dos horas y la primera vez que se muestra la pestaña (`tuckSearch`). Un deslizamiento corto lo muestra y otro sincroniza, como antes. La lista mide al menos la pantalla más el buscador (`.tlist`), para que pueda recogerse aunque haya pocas tareas. Mientras se busca no se recoge.
- iPhone (U6): Ajustes es un índice con Cuenta (sincronización, cifrado, notificaciones y Atajo de iOS), Equipo si se usa, Espacios y horas, Contactos, Proyectos archivados, Datos y copias, y Registro, cada una en su subpantalla (`push('settings', clave)`, `SET_SUBS`, `setSections`). El tema, «Agitar para deshacer» y la versión con Novedades siguen en el índice. Cuenta muestra la línea de sincronización, en naranja si requiere atención. El escritorio sigue con la página entera. `onSettings` cuenta las subpantallas, para que se redibujen al cambiar copias, cifrado o cuenta.
- iPhone (U7): en el menú de pulsación larga, Mover a otro espacio, Duplicar y Seleccionar pasan al submenú «Más».
- Lote C de la revisión del 14 de noviembre, aprobado por Enric con capturas del antes y el después. Sin cambios en Supabase. Ayuda común para las pruebas en `tests/lib/settings.js` (`openSetting`, `closeSetting`); comprobaciones nuevas en `rm-LA`.

## v0.37.3. Más sitio para el título (14 de noviembre de 2026)

- Escritorio (E1): cada columna de las listas que no se ha ajustado a mano mide lo que ocupa su contenido, nunca más que antes (`fitCols`, en cada dibujo y con `ResizeObserver` al cambiar el ancho). Si el título queda por debajo del 40 % de la fila, las columnas pasan bajo el título por este orden: Tiempo, Pasos, Recordatorio, Persona, Entrega y Fecha (clases `hc-*` en `.main`); sus valores salen en una línea gris (`.rsub`). Una columna ajustada a mano nunca se mueve. «Aplazada 4 veces» y «Desde el martes 27» van siempre en esa línea, en naranja, y la columna Fecha ya no se ensancha para ellas. La cabecera del recordatorio es solo la campana.
- Corregido durante la revisión: arrastrar el borde de una columna partía del ancho ajustado y queda guardado; el doble clic vuelve al ancho ajustado.
- iPhone (U1, U2): la línea gris es una fila flexible en la que se encogen primero la etiqueta del proyecto y los nombres de personas; fecha, entrega, recordatorio, tiempo y pasos no se cortan. Orden: proyecto, día, entrega, «Hecha por», recordatorio, tiempo, pasos, personas e iconos (notas, adjuntos, repetición). A la derecha solo la estrella de «Ahora» y la prioridad; una fila sin línea gris conserva sus pasos e iconos a la derecha y sigue en una línea.
- Semana (E3): la etiqueta lleva la primera palabra entera del proyecto, con «…» si no cabe (Mes sigue con 4 letras); en los días con 8 tareas o menos (`WEEK_FEW`) el título ocupa hasta dos líneas, con guiones.
- Lote B de la revisión del 14 de noviembre, aprobado por Enric con capturas del antes y el después. Sin cambios en Supabase. Pruebas actualizadas al nuevo diseño (`rm-A`, `rm-AT`, `rm-COL`, `rm-E`, `rm-EP`, `rm-F`, `rm-PC`, `rm-RC`, `rm-RF`, `rm-ST`, `rm-VN2`, `batch5`) y comprobaciones nuevas en `rm-LA`.

## v0.37.2. Pulido de sincronización, hojas y calendario (14 de noviembre de 2026)

- Sincronización: las ocho tablas se piden al servidor a la vez, no una detrás de otra (`syncPull`); las páginas de una misma tabla siguen en orden.
- Un guardado que no deja nada por enviar (un filtro, una opción de vista, un cambio deshecho) no lanza pasada si la anterior fue bien (`syncChanged`); lo que cambia en otros dispositivos llega por tiempo real y al volver a la app. Una pasada pedida mientras otra corría se hace siempre.
- Tiempo real: el corte «transport failure» que da iOS al volver de segundo plano se anota como información, como los demás cortes normales.
- iPhone: con el teclado abierto, una hoja no pasa de la altura visible (`--vvh`) y se desplaza por dentro; la lista de personas de «Esperando a» baja a 134 px. Visto en el registro de Enric del 10 de noviembre (la hoja «Por confirmar» salía 11 px por arriba).
- Detalle: unas notas vacías abren a dos líneas y toman la altura de siempre al tocarlas; no vuelven a encogerse al salir, para que las filas de debajo no se muevan bajo el dedo.
- Escritorio: en Semana, Día, la vista por horas y Mes, las tareas completadas van al final de cada día (`calDoneLast`); en Mes y «Todo el día», las que se ven se eligen primero entre las abiertas.
- Lote A de la revisión de usabilidad y rendimiento del 14 de noviembre. Sin cambios en Supabase.

## v0.37.1. Sesión al volver y registro más limpio (11 de noviembre de 2026)

- Antes de cada pasada de sincronización se comprueba la sesión: si ha caducado o caduca en menos de un minuto, se renueva primero (`ensureSession`) y el tiempo real recibe el token nuevo. Ninguna petición sale sin sesión.
- Un rechazo que es de sesión (401, token caducado, permiso denegado con el token sin renovar) se renueva y se repite una vez en silencio, sin tratarlo como falta de acceso al equipo. Una baja real sigue mostrando «Esta cuenta no tiene acceso».
- Tiempo real: tras renovar la sesión se rehace el canal con el token nuevo; los cortes normales se anotan como información, como mucho una vez por minuto, y solo los fallos repetidos como aviso.
- Conflictos: ya no cuentan los cambios seguidos del propio dispositivo ni el paso de tareas a hoy hecho en dos dispositivos (quién gana no cambia). Un recordatorio pasado que se mueve con la fecha se marca con su propia hora, igual en todos los dispositivos.
- Visto en el registro de Enric del 10 de noviembre. Sin cambios en Supabase. Prueba nueva `rm-AU`.

## v0.37.0. Seguimiento de las tareas enviadas y proyecto en el calendario (8 de noviembre de 2026)

- Seguimiento (punto 78): «Añadir a mis tareas» crea la tarea enlazada con el aviso (identificador `nt-<aviso>-<aleatorio>`). Cada dispositivo de quien la recibe comunica la fecha prevista y si está completada (o descartada al borrarla). Quien la envió lo ve en el detalle («la ha añadido, prevista para el lunes 10», «la ha completado el martes 11») y, mientras su tarea sigue abierta, «Hecha por Víctor» en verde en la fila. Los avisos enviados antes de esta versión siguen diciendo «la ha añadido a sus tareas».
- Aviso «Víctor ha completado una tarea que le enviaste», sin el título; al tocarlo se abre la tarea. Como mucho uno cada 4 horas por aviso; el retraso se mide con la hora del servidor.
- Migración `0014_notice_follow.sql`: columnas `planned`, `done`, `done_seen`, `done_pushed` y `followed` en `team_notices`; solo quien recibe puede escribir la fecha prevista y la completada, y los disparadores controlan el resto. Cambios en `send-reminders`.
- Calendario del escritorio (punto 79): cápsula con el nombre corto del proyecto en cada tarjeta (en Mes, 4 letras); tarjetas de dos líneas en Semana y Día; dentro de cada día, las de hora primero y el resto agrupado por proyecto; en Mes y en «Todo el día», las tareas que se ven se eligen por hora y prioridad antes de agrupar.
- La página de privacidad dice que quien envía una tarea ve su fecha prevista y si se ha completado. Pruebas nuevas `rm-NF` y `rm-PC`.

## v0.36.2. Estado de los avisos y origen de las tareas recibidas (6 de noviembre de 2026)

- «Añadir a mis tareas» empieza las notas con «De Enric, 6 de noviembre: «frase»» (sin frase, solo el nombre y la fecha).
- Quien envía ve en el detalle y en el inspector una línea por aviso de esa tarea: «Avisado a Víctor hoy a las 12:43: la ha añadido a sus tareas», «la ha descartado» o «sin respuesta todavía», en todos sus dispositivos. La app lee de Supabase solo las fechas y el estado de sus avisos enviados, nunca la copia cifrada. La hoja «Avisar a» muestra «Avisado hace 2 h» junto a cada persona.
- Escritorio: «Recibidas» siempre en la barra lateral para los miembros del equipo, con su contador y «No hay tareas recibidas» cuando está vacía.
- Cambio de cuenta: sin copia diaria mientras se vacía el dispositivo y la línea del registro del cambio se conserva aunque haya otra ventana abierta.
- La página de privacidad dice que quien envía una tarea ve si se ha añadido o descartado. Sin cambios en Supabase. Prueba `rm-AV` ampliada.

## v0.36.1. Página de privacidad (6 de noviembre de 2026)

- Página `privacidad.html`, publicada junto a la app, con qué datos se guardan, cómo se cifran, quién interviene (Supabase en Frankfurt, Google, GitHub y los servicios de notificaciones), cuánto tiempo se conservan y cómo pedir su borrado. Es la política de privacidad de la ficha de Google Cloud.
- El service worker la deja pasar a la red, para que no se sustituya por la app. La prueba `update` lo comprueba.

## v0.36.0. Equipo (5 de noviembre de 2026)

- Acceso solo por invitación (puntos 63b y 71): Enric, como administrador, invita desde Ajustes, «Equipo», y la app prepara el mensaje con el enlace para WhatsApp o correo. Una cuenta de Google sin invitación ve «Esta cuenta no tiene acceso» y no sincroniza nada. Supabase lo controla con reglas en todas las tablas y en Storage, más un filtro de alta que se activa en el panel.
- Cada invitado activa su cifrado al entrar por primera vez. Quitar el acceso bloquea al momento, sin aviso; los datos se borran a los 30 días.
- «Avisar a…» en una tarea: copia cifrada para la otra persona, que la recibe en «Recibidas» con «Añadir a mis tareas» o «Descartar». Como máximo un aviso cada 4 horas por tarea y persona. La notificación no muestra el contenido.
- Cupo de almacenamiento por persona (50 MB de inicio, ajustable; el administrador sin límite). Al llegar al límite solo se bloquean fotos y audios. «Almacenamiento: N de 50 MB» en Ajustes.
- «Enviar sugerencia o incidencia» en Ajustes, cifrada para el administrador, con buzón y estados en «Equipo».
- Un dispositivo con datos de otra cuenta no los mezcla: pregunta antes, hace una copia local y lo vacía para la cuenta nueva; con cambios sin enviar propone cerrar sesión.
- Migración `0013_team.sql`; cambios en `send-reminders` y `add-task`. Pruebas nuevas `rm-TM`, `rm-AV` y `rm-QT`.

## v0.35.2. Recordatorios con proyecto y canal a elegir (5 de noviembre de 2026)

- Formato (punto 74): «Hola X,» en su propia línea, una línea en blanco, «Te recuerdo esta tarea» o «estas tareas», las viñetas y «Gracias.». Cada viñeta lleva el proyecto y, si la hay, la fecha o la entrega: «Preparar SteerCo (OCA, para hoy)».
- Canal a elegir en la hoja del recordatorio: WhatsApp si el contacto tiene teléfono; Correo y Teams si tiene correo (Teams abre un chat con esa persona y el mensaje escrito); Otras apps con la hoja de compartir. Por defecto, el de siempre.
- Sin cambios de datos. Pruebas `rm-PP` y `rm-RC` actualizadas.

## v0.35.1. Recordatorios más claros (5 de noviembre de 2026)

- Recordar todo (punto 73a): la hoja muestra las tareas de la persona con una casilla cada una, todas marcadas al abrir, y «Seleccionar todo» o «Quitar todas»; el mensaje sigue a la selección hasta que se edita a mano; sin ninguna marcada no se envía.
- Formato del mensaje (punto 73b): «Hola X, te recuerdo esta tarea» o «estas tareas», una línea en blanco, una viñeta por tarea con su fecha o entrega, otra línea en blanco y «Gracias.». Igual por WhatsApp, correo y la hoja de compartir.
- Sin cambios de datos. Pruebas `rm-PP` y `rm-RC` actualizadas.

## v0.35.0. Vista «Por persona» (5 de noviembre de 2026)

- Personas (punto 65a): sección «Personas» en la pestaña Proyectos del iPhone y en la barra lateral del escritorio, con las personas que tienen alguna tarea abierta en el espacio activo, ordenadas por número de tareas.
- Pantalla de cada persona con dos grupos: «Le toca a X» (responsable) y «Esperando a X» (por confirmar); una tarea en los dos sale solo en el segundo. Orden por fecha y prioridad. Las filas no repiten la persona de la vista.
- «Recordar todo»: un solo mensaje con toda la lista de esa persona, por WhatsApp, correo o la hoja de compartir, editable. En el iPhone, celda arriba con el canal; en el escritorio, botón en la cabecera junto al buscador.
- Sin pendientes, la pantalla dice «Nada pendiente con X» y la persona sale de la lista. Renombrar el contacto mantiene la vista.
- Sin cambios en Supabase ni en el modelo de datos. Prueba nueva `rm-PP`.

## v0.34.0. Cifrado de extremo a extremo (5 de noviembre de 2026)

- Cifrado (punto 63a): en Ajustes, sección «Cifrado», se activa con una contraseña de al menos 12 caracteres con letras, números y algún símbolo, escrita dos veces, tras confirmar que no hay recuperación. Antes de cifrar se hace una copia local. Después se cifra en el servidor todo lo existente (también lo borrado, las notas de voz antiguas y los archivos de fotos y audios), con barra de avance; si se interrumpe, lo termina cualquier dispositivo desbloqueado.
- Se cifran en el dispositivo antes de subir: títulos, notas, «Esperando a», responsable, pasos, nombres de proyectos y espacios, notas de proyecto, contactos y archivos. Fechas, recordatorios, prioridad, estado y recuentos quedan en claro. Los datos del dispositivo, las copias locales y las exportaciones siguen en claro.
- Otro dispositivo pide la contraseña una vez y la recuerda; mientras no se escribe, no sincroniza nada. Contraseña incorrecta no muestra nada. «Cambiar contraseña» no obliga a volver a cifrar. «Cerrar sesión» olvida la contraseña de ese dispositivo.
- Supabase rechaza texto sin cifrar en cuanto el cifrado está activado, para que un dispositivo con una versión anterior no suba datos en claro: hay que actualizar todos los dispositivos antes de activarlo.
- Siri: la frase llega en claro y la app la borra del servidor al convertirla en tarea. Los avisos de recordatorio llevan el título cifrado y lo descifra el service worker.
- Sesión cerrada sin pedirlo (por ejemplo, desde otra app del mismo proyecto de Supabase): aviso «Se ha cerrado la sesión. Inicia sesión para sincronizar» y la contraseña se conserva.
- Revisión independiente antes de publicar: corregidos ocho fallos (doble cifrado desde un dispositivo antiguo, migración incompleta, archivos subidos durante la activación, cambio de contraseña con la conexión cortada y otros menores).
- Supabase: migración `0012_encryption.sql` (tabla `crypto_keys` con `migrated`, disparador `tareas_require_cipher` en siete tablas, permiso para vaciar frases de Siri) y nueva versión de `send-reminders` (no recorta títulos cifrados y envía el proyecto). Archivos nuevos `js/crypto.js` (también lo carga el service worker) y `js/e2e.js`. Prueba nueva `rm-E2E`.

## v0.33.1. Novedades al actualizar, columnas del escritorio y selector de personas (5 de noviembre de 2026)

- Novedades al actualizar (punto 64): al tocar «Actualizar» se abre «Novedades de la X» con lo nuevo de cada versión que faltaba, con «Actualizar» y «Más tarde». En Ajustes, «Novedades» abre la lista completa. Archivo `novedades.json`, publicado con la app y leído siempre de la red; sin conexión, la actualización funciona como antes.
- Ajustes ya no ofrece generar datos de prueba (el código se queda); si quedan datos de prueba en el dispositivo, solo aparece «Eliminar datos de prueba».
- Lista del escritorio: cada columna ocupa sitio solo si alguna tarea de esa lista la usa y su cabecera queda alineada encima; Completadas y «Por confirmar más adelante» no abren columnas en la lista. Columna nueva «Persona», ajustable, con «Esperando a» y el responsable. El título se queda con el ancho libre y pasa a dos líneas en lugar de cortarse.
- Responsable y «Esperando a» se eligen en una lista con buscador: «Sin responsable» primero, contactos por orden alfabético con icono de teléfono o correo, «Añadir «Nombre»» y marca en el actual. En el ordenador, ventana anclada con flechas, Intro y Esc; en el iPhone, lista de iOS.
- «Foco» y «Sugerir» pasan a ser dos iconos en la línea de «Ahora», alineados con las columnas.
- Sin cambios en Supabase. Prueba nueva `rm-NV`.

## v0.33.0. Modo foco y repeticiones más completas (5 de noviembre de 2026)

- Modo foco: el botón «Foco» del bloque «Ahora» deja a la vista solo esas tareas, en iPhone y ordenador. «Salir del foco» vuelve a Hoy, y al completar la última termina solo.
- Repetir desde que la hice: cada N días o semanas contando desde el día en que se completa, no por calendario.
- Fin de una serie: nunca, un día concreto o después de N veces. Al completar la última, la app avisa «era la última de la serie».
- Las series nuevas no se acumulan: si un día no se hace, la tarea pasa sola a su siguiente fecha, sin marcarse como aplazada ni contar como procrastinación, y su recordatorio se mueve con ella.
- Sin cambios en Supabase. Prueba nueva `rm-FR`.

## v0.32.0. Responsable, contactos y duración de los bloques (5 de noviembre de 2026)

- Responsable: campo nuevo en la tarea, con sugerencias de los contactos; se ve en gris en la fila, se filtra con «Responsable: X» junto al filtro de proyecto y la búsqueda lo encuentra.
- «Enviar recordatorio» a esa persona, con el mensaje editable: por WhatsApp si el contacto tiene teléfono, por correo si tiene correo, o por la hoja de compartir. Con varias tareas de la misma persona, un solo mensaje.
- Contactos: se crean solos al escribir un nombre nuevo en Responsable o en «Esperando a»; en Ajustes se les añade correo y teléfono, se renombran (también en sus tareas) o se borran. Se sincronizan.
- Vista por horas del ordenador: cada bloque mide su tiempo estimado (30 minutos sin estimación), se cambia arrastrando el borde inferior y los que se solapan van uno al lado del otro.
- Supabase: columna `responsible` y tabla `contacts` (`0011_contacts.sql`), ya aplicadas. Prueba nueva `rm-RC`.

## v0.31.0. Siri y Atajo de iOS (4 de noviembre de 2026)

- Atajo de iOS y Siri: «Oye Siri, añadir tarea» y la frase dictada llegan a una bandeja en Supabase; la app la recoge al sincronizar, con el aviso «N tareas recibidas desde Siri» y Deshacer.
- Se entienden al final de la frase: «urgente» o «prioridad alta», «prioridad media», «proyecto PAM», «15 minutos», «media hora», «una hora», «medio día», y las fechas y horas de siempre. Sin fecha dicha va a hoy, o a mañana si el día está cerrado.
- También desde la hoja de compartir: el enlace va a las notas de la tarea.
- Ajustes, sección «Atajo de iOS»: crear y revocar la clave personal y elegir el espacio (Deloitte de inicio).
- Supabase: tablas `inbox` y `shortcut_keys` (`0010_inbox.sql`) y función `add-task`, ya aplicadas. Prueba nueva `rm-SI`.

## v0.30.0. Carga en horas, tareas olvidadas, posponer recordatorios y cerrar el día (3 de noviembre de 2026)

- Carga del día en horas: Hoy suma el tiempo estimado de lo que muestra («5 h 45»), en gris, naranja desde las horas de trabajo y rojo desde 1,5 veces. Las horas de trabajo se ajustan por espacio en Ajustes (6 h de inicio). En Semana y Día, la barra de carga mide horas.
- Tareas olvidadas: las tareas sin fecha que llevan 30 días sin cambios se repasan con «Repasar N olvidadas» en Sin fecha: darles fecha, completarlas o eliminarlas, con Deshacer.
- Posponer recordatorio: 10 minutos, 1 hora, esta tarde a las 17:00 (hasta las 16:30), mañana a las 9:00 o elegir, con Deshacer. En una barra al abrir la tarea desde el aviso y en el menú de la tarea; en el ordenador, también con botones en el propio aviso cuando el navegador lo permite.
- Desde las 18:30, las tareas nuevas de Hoy se proponen para mañana y aparece «Cerrar el día».
- Cerrar el día deja el día cerrado en todos los dispositivos: Hoy pasa a mostrar las tareas de mañana, con «Reabrir hoy». A medianoche vuelve solo.
- Hoy sin tareas: una sola línea, «Todo hecho por hoy, N completadas», sin icono ni enlaces.
- Supabase: columna `closed_day` en `spaces` (`0009_closed_day.sql`), ya aplicada. Prueba nueva `rm-LH`.

## v0.29.3. Iconos de las filas alineados en el ordenador (3 de noviembre de 2026)

- La estrella de «Ahora», el icono de notas, el clip y el de repetición tienen cada uno su propia columna fija en las filas del ordenador: ya no se desplazan según los demás iconos de la fila. Una columna que ninguna fila usa no ocupa sitio.
- Prueba `rm-COL` ampliada.

## v0.29.2. Nueva tarea con el proyecto del filtro (3 de noviembre de 2026)

- Con un filtro de proyecto activo, Nueva tarea propone ese proyecto también en Todas (antes solo en Hoy), en iPhone y ordenador.
- Lo mismo con el + de la cabecera de cada día en una lista filtrada y con el doble clic en un día del Mes.
- Dentro de la pantalla de un proyecto ya se proponía su proyecto; no cambia. Una búsqueda no propone nada.
- Prueba nueva `rm-PF`.

## v0.29.1. Notas de proyecto sin duplicar en el ordenador (3 de noviembre de 2026)

- Con la columna de notas a la vista, desaparece el segmento Tareas y Notas de la cabecera del proyecto: la columna es el acceso a las notas.
- El título «Notas (N)» de la columna abre la vista completa de notas, que lleva «Volver a tareas» en la cabecera.
- Con la ventana estrecha o el detalle de una tarea abierto, el segmento sigue como antes. En el iPhone no cambia nada.
- Prueba `rm-PIT` ampliada.

## v0.29.0. Escritorio: lista a todo el ancho, columnas ajustables y notas al lado (3 de noviembre de 2026)

- Las listas del ordenador ocupan todo el ancho de la ventana; el título se queda con el espacio libre, en una línea, con el título completo al pasar el ratón.
- Cabecera de columnas (Proyecto, Tarea, Fecha, Entrega, Recordatorio, Tiempo): cada separador se arrastra para cambiar el ancho; doble clic lo devuelve al de origen. Los anchos se guardan en ese ordenador.
- Dentro de un proyecto, con la ventana ancha, columna «Notas» a la derecha con las notas como post-it: las que caben y «Ver todas», una tarjeta para escribir una nota nueva con Intro, edición en el sitio, casillas que se marcan con un clic y menú con el botón derecho. Se pliega y se oculta al abrir el detalle de una tarea.
- Pruebas nuevas `rm-COL` y `rm-PIT`.

## v0.28.2. Personas por confirmar legibles en el ordenador (3 de noviembre de 2026)

- En las filas del escritorio, la etiqueta «Esperando a» se ve entera; si falta sitio, se acorta el título de la tarea.

## v0.28.1. «Hoy» como día de revisión en «Por confirmar» (3 de noviembre de 2026)

- Al pasar una tarea a «Por confirmar», los días de revisión empiezan por «Hoy»: la tarea queda esperando a la persona, pero se mantiene en «Revisar hoy», arriba de la lista, para cerrarla en el día. Una tarea de hoy sigue proponiendo «Mañana» por defecto.

## v0.28.0. Tiempo estimado, tareas arrastradas y «¿Qué hago ahora?» (3 de noviembre de 2026)

- Tiempo estimado por tarea: 15 min, 30 min, 1 h o medio día, desde el detalle, la pulsación larga, el clic derecho y el alta, o escribiendo «15m», «30m», «1h» o «medio día» al final del título. Se ve en gris en la fila y va en compartir y CSV.
- Tareas arrastradas: la app cuenta cada vez que una tarea que ya tocaba pasa a otro día (al empezar el día, Aplazar, Cerrar el día, el repaso o arrastrándola). Con 3 veces o 7 días, la fila lo dice en naranja: «Aplazada 4 veces» o «Desde el martes 27». En el repaso de aplazadas, «Partir en pasos» abre la tarea lista para escribir el primer paso.
- «¿Qué hago ahora?»: desde «Sugerir» en el bloque Ahora o el menú de tres puntos de Hoy. Eliges el tiempo que tienes y propone tres tareas que caben: primero las que vencen, luego prioritarias, arrastradas y rápidas. Avisa si un recordatorio cae dentro de ese tiempo, y un toque pasa la tarea a Ahora.
- Supabase: migración `0008_estimate_postponed.sql` (ya aplicada). Prueba nueva `rm-EP`.

## v0.27.1. Tareas de «Ahora» que no llegaban al ordenador (3 de noviembre de 2026)

- Un dispositivo que sincronizó con una versión antigua (en el ordenador, la v0.21.0 esta mañana) recibió las tareas sin los datos que esa versión no conocía, como «Ahora», y ya no volvía a pedirlas. Ahora, cuando una versión sincroniza datos nuevos, vuelve a pedir una vez todas las filas de esa tabla y los recupera, sin enviar nada de vuelta.
- Prueba nueva `rm-RP`.

## v0.27.0. Resumen de estado para compartir (3 de noviembre de 2026)

- «Compartir estado» en el menú de cada proyecto (pantalla del proyecto, pulsación larga en Proyectos y clic derecho en la barra lateral) y «Compartir estado de la semana» en el menú de tres puntos de Tareas, para todos los proyectos del espacio.
- Prepara un texto listo para Teams, correo o Claude: Hecho, En curso, Por confirmar (con «esperando a» y el día de revisión) y Próximos pasos (14 días y hasta cinco sin fecha), con las entregas, los pasos y las prioritarias. Sin secciones vacías y con las fechas en palabras.
- Periodo «Esta semana» o «Últimos 7 días». El texto se puede retocar antes de compartir o copiar.
- Prueba nueva `rm-M4`.

## v0.26.1. Sin resumen del día (3 de noviembre de 2026)

- Desaparece el resumen del día en el iPhone y en el ordenador: las cifras (para hoy, aplazadas, prioritarias), sus filtros y «Lo primero». La lista de Hoy empieza directamente.
- Se mantienen el número del segmento Hoy, el bloque «Ahora» cuando hay tareas marcadas, «Revisar hoy», Aplazadas con «Repasar», «Mañana: N» y, desde las 19:00, la celda «Cerrar el día» al final de Hoy.
- Con todo lo de hoy hecho, Hoy muestra «Todo hecho por hoy» con las tareas completadas.
- Prueba nueva `rm-NS`.

## v0.26.0. Dictar en Notas y «Nota de voz» para el audio (3 de noviembre de 2026)

- Desaparece la nota de voz dictada: se dicta con el micrófono del teclado directamente en Notas. En el ordenador, el micrófono de la alta ampliada («Dictar») escribe en el campo de notas.
- Las notas de voz que ya había se añaden al final de las notas de su tarea, una línea por nota con su fecha y hora («2/11 18:40: texto»). Se hace solo, una vez, al abrir la app, al sincronizar, al importar y al restaurar una copia, sin duplicar líneas aunque lo hagan dos dispositivos.
- «Grabar audio» pasa a llamarse «Nota de voz» en el iPhone y en el ordenador.
- Compartir y CSV dejan la sección de notas de voz: su texto ya va en Notas.
- Sin cambios en Supabase.

## v0.25.1. «Revisar hoy» y «Por confirmar más adelante» (3 de noviembre de 2026)

- En Hoy, las tareas por confirmar cuyo día de revisión ha llegado (o con la entrega hoy) van en un grupo propio «Revisar hoy» al principio de la lista, con «Esperando a» en cada fila. Siguen contando en «para hoy».
- El bloque de abajo pasa a llamarse «Por confirmar más adelante» y solo lleva las que aún no toca revisar, con su día. El enlace «Mostrar las que esperan» u «Ocultar las que esperan» lo pliega.
- En Todas y en la pantalla de cada proyecto, el bloque «Por confirmar» reúne todas las tareas por confirmar, primero las de hoy; ya no se repiten en los grupos de días. El contador de Todas deja de contarlas.
- En el escritorio, igual en la columna; el grupo «Revisar hoy» no acepta tareas arrastradas.
- Prueba nueva `rm-RH`.

## v0.25.0. Fecha límite y «Volver a pendiente» más a mano (2 de noviembre de 2026)

- Fecha límite aparte de la fecha de trabajo, en el detalle, el inspector, la pulsación larga y el clic derecho. En la fila se lee «Entrega jueves»: en gris, en naranja desde 2 días antes y en rojo el día de entrega y después. En las tarjetas del calendario, una banderita del mismo color.
- El día de entrega la tarea entra en Hoy aunque esté aplazada, tenga otra fecha o esté por confirmar, cuenta en «para hoy» y en la insignia, y no se marca como aplazada. Sin notificación propia.
- «Cerrar el día» deja en Hoy las tareas con entrega hoy o vencida y lo indica al pie.
- Una tarea que se repite lleva la fecha límite a la siguiente con la misma distancia a su fecha, también si se había aplazado. Duplicar la copia; compartir y CSV la incluyen.
- «Por confirmar»: la hoja «Cambiar Por confirmar» lleva al pie «Volver a pendiente», y en el iPhone deslizar a la izquierda una tarea por confirmar muestra «Pendiente» en lugar de «Aplazar». Las dos con Deshacer.
- Supabase: migración `0007_deadline.sql`, incluida en `supabase/all.sql`, y una fila nueva en `check.sql`. Sin ella, la fecha límite se queda en cada dispositivo y el resto sincroniza. La función `send-reminders` no cambia.

## v0.24.1. Borrar el registro (2 de noviembre de 2026)

- En Ajustes, sección Registro, «Borrar registro» vacía el registro de este dispositivo para empezar de cero, tras confirmar y con Deshacer. Lo que se registre mientras tanto se conserva al deshacer. El botón Borrar de «Ver registro» también tiene Deshacer.
- Prueba nueva `rm-LOG`.

## v0.24.0. Notas de proyecto (2 de noviembre de 2026)

- Cada proyecto tiene ahora dos pestañas, «Tareas» y «Notas», en el iPhone y en el ordenador. Varias notas por proyecto, con título y fecha: primero las fijadas y después la más reciente.
- Texto libre que se guarda solo al escribir. Las líneas con guion se ven como lista y las de «[ ]» como casillas que se marcan con un toque. Los enlaces y teléfonos se pueden tocar. Intro continúa la lista.
- «Crear tareas» convierte líneas de la nota en tareas del proyecto, reconociendo la fecha escrita al final, con un solo Deshacer. En el ordenador también se crean a partir de las líneas seleccionadas.
- En el iPhone: deslizar a la izquierda para eliminar y pulsación larga para Fijar, Compartir, Crear tareas o Eliminar. En el ordenador: lista a la izquierda y nota abierta al lado, tecla N para una nota nueva, flechas para moverse, Intro para editar, Supr para eliminar (con confirmación) y clic derecho para el menú.
- La búsqueda encuentra las notas. Exportar, importar y las copias locales las incluyen. Eliminar un espacio borra también las notas de sus proyectos, con Deshacer. Archivar un proyecto conserva sus notas.
- Supabase: migración `0006_project_notes.sql`, incluida en `supabase/all.sql`, y una fila nueva en `check.sql`. Sin ella, las notas se quedan en cada dispositivo y el resto sincroniza.

## v0.23.1. Borrar pasos (2 de noviembre de 2026)

- Al borrar un paso deslizando, el paso desaparecía de los datos pero la fila se quedaba en pantalla si el foco seguía en ella (su botón Eliminar o su texto), y los siguientes borrados parecían no hacer nada. Ahora la fila sale siempre de la pantalla.
- Deslizar un paso mientras se edita su texto abre Eliminar en lugar de mover el cursor, y la pulsación larga no lo levanta mientras se escribe.
- Prueba nueva en `rm-ST`: tres borrados seguidos, uno de ellos con el texto del paso en edición.

## v0.23.0. Pasos dentro de una tarea (2 de noviembre de 2026)

- Grupo «Pasos» en el detalle, en el iPhone y en el ordenador: lista de casillas con «3 de 4». Intro añade el siguiente sin cerrar el teclado; pegar varias líneas crea varios pasos. Se reordenan arrastrando y se borran deslizando a la izquierda o con Supr, con Deshacer.
- Al marcar el último paso aparece «Todos los pasos hechos» con «Completar tarea»; la tarea no se completa sola. Si se completa con pasos sin marcar, se quedan como están.
- En la lista y en las tarjetas del calendario, «3/4» con un pequeño círculo de progreso.
- Una tarea que se repite, o una duplicada, llega con los pasos sin marcar. La búsqueda encuentra el texto de los pasos; compartir y exportar a CSV los incluyen.
- Supabase: migración `0005_subtasks.sql` y, para no perder nada, `supabase/all.sql` (todas las migraciones), `check.sql` (comprueba que está todo) y una guía en `supabase/README.md`.

## v0.22.1. Tareas que se repiten, «Ahora», «Por confirmar» y ajustes (2 de noviembre de 2026)

- Incluye todo lo de la v0.22.0, que no llegó a publicarse: las pruebas de GitHub pararon la publicación por una comprobación demasiado ajustada al tiempo, no por un fallo de la app.
- Los recordatorios de las tareas «Por confirmar» avisan (hay que volver a desplegar `send-reminders`). La insignia cuenta también las por confirmar cuyo día de revisión ha llegado.
- Escritorio: las «Por confirmar» se ven en Semana, Día, Horas, Mes y la agenda en su día de revisión, con el círculo a medio llenar; arrastrarlas cambia el día de revisión.
- Si la misma tarea repetida se completa a la vez en dos dispositivos sin conexión, al sincronizar queda una sola siguiente.

## v0.22.0. Tareas que se repiten, zona «Ahora» y «Por confirmar» (2 de noviembre de 2026)

- Repetir: fila nueva en el detalle con Cada día, Cada día laborable, Cada semana, Cada 2 semanas, Cada mes, Cada año y Personalizada (cada N días, semanas o meses, días de la semana, o «el primer lunes de cada mes»). Al completarla se crea la siguiente con título, proyecto, prioridad, notas y hora del recordatorio; Deshacer la quita. Al eliminar pregunta «solo esta» o «la serie». Icono de repetición en la fila.
- Ahora: hasta 5 tareas para trabajar ya, marcadas desde el menú, la estrella del detalle, la tecla A o arrastrándolas en el ordenador. Bloque arriba de Hoy en el iPhone, bloque arriba de la lista y entrada en la barra lateral en el ordenador. Se vacía al cambiar de día; la tarea conserva su fecha y su sitio.
- Por confirmar: tercer estado para lo ya hecho que espera confirmación, con «Esperando a» y un día de revisión opcional. Círculo a medio llenar, bloque plegado al final de las listas y entrada en la barra lateral del ordenador. El día de revisión vuelve a Hoy marcada «Revisar». Tocar el círculo la cierra.
- Supabase: migración `0004_repeat_focus.sql` con los campos nuevos.

## v0.21.0. Base más sólida (2 de noviembre de 2026)

- Sin cambios visibles en la app.
- Las pruebas automáticas (37 baterías) pasan a estar dentro del repositorio y GitHub las ejecuta antes de cada publicación. Si alguna falla, la versión no se publica y la app instalada sigue con la anterior.
- El código se divide en una hoja de estilos y 14 archivos por áreas (datos, listas, gestos, hojas, adjuntos, sincronización, notificaciones, escritorio, calendario), lo que reduce el riesgo de que un cambio rompa otra parte.
- La publicación solo sube los archivos de la app, no las pruebas ni la documentación.
- CLAUDE.md al día: estado actual, estructura del repositorio, mapa del código por archivo y cómo probar.

## v0.20.1. Recordatorio en escritorio: elegir día y hora (2 de noviembre de 2026)

- En el ordenador, al elegir el día en la ventana de Recordatorio, la ventana se cerraba antes de poder poner la hora. El calendario se redibuja para marcar el día y el clic se tomaba como hecho fuera. Ahora el día queda marcado, la ventana sigue abierta y Guardar aplica día y hora. Lo mismo para cualquier ventana anclada que se redibuje al hacer clic.

## v0.20.0. Escritorio más completo, 16 colores y copias que se pueden borrar (2 de noviembre de 2026)

Escritorio
- Alta ampliada: al escribir en «Nueva tarea» se despliega un panel con Notas, Fecha, Proyecto, Prioridad, Recordatorio y Nota de voz. Intro añade con todo; Esc con texto pregunta antes de descartar. Tras añadir, el panel queda listo para la siguiente.
- Selector de hora propio en Recordatorio: se escribe 9, 930, 9:30 o 21.15, lista de medias horas de 7:00 a 22:00, atajos 9:00, 12:00, 15:00 y 18:00, flechas para sumar o restar 15 minutos.
- Calendario: opción «Solo de lunes a viernes» por espacio, activada en Trabajo. Las tareas de fin de semana siguen visibles en una columna estrecha «Fin de semana».
- Arrastrar tareas entre los grupos de la lista: a otro día (o a Sin fecha), o a otro proyecto en la agrupación por proyecto, con Deshacer. El recordatorio se va con la fecha.
- Adjuntos: «Añadir foto» y «Grabar audio» quedan alineados.

iPhone y escritorio
- 16 colores de proyecto en dos filas; los proyectos actuales conservan el suyo y todas las etiquetas se leen bien en los dos temas.
- Las copias locales de Ajustes se pueden borrar una a una (deslizando en el iPhone, con clic derecho o la papelera en el escritorio) o todas a la vez, siempre con confirmación.
- Fotos y notas de audio probadas por Enric en iPhone y ordenador.

## v0.19.0. Fotos y notas de audio en las tareas (2 de noviembre de 2026)

- El detalle de cada tarea tiene un grupo Adjuntos, en el iPhone y en el panel del escritorio.
- «Añadir foto» abre la cámara o la biblioteca del iPhone, con varias fotos a la vez. En el ordenador se elige un archivo o se arrastra la imagen al panel.
- Las fotos se reducen a 2.048 píxeles por lado, se enderezan según la orientación de la cámara y pierden los datos de ubicación.
- Visor a pantalla completa: pasar de una foto a otra, pellizcar para ampliar, doble toque, arrastrar hacia abajo para cerrar, Compartir y Eliminar con Deshacer. En el ordenador también funciona con las flechas, Esc y Supr.
- «Grabar audio» abre una hoja con botón grande, contador, parada automática a los 10 minutos, escucha previa y Guardar o Descartar. Los audios se reproducen con barra de progreso y se eliminan deslizando a la izquierda, con Deshacer. Se graban en m4a para que el iPhone reproduzca también lo grabado en el ordenador.
- Un clip en la fila indica que la tarea tiene adjuntos. Al eliminar la tarea se eliminan sus adjuntos, y Deshacer los devuelve.
- Sin conexión o sin sesión, lo capturado se guarda en el dispositivo y se sube después. Cada dispositivo guarda una copia de hasta 200 MB y borra lo más antiguo; lo pendiente de subir nunca se borra.
- Supabase: tabla `attachments`, carpeta privada de archivos por usuario y borrado definitivo de los archivos a las 24 horas, a cargo de la función `send-reminders`.

## v0.18.0. Decisiones del 2 de noviembre y orden de proyectos en escritorio (2 de noviembre de 2026)

Ajustes rápidos
- Cambiar la fecha a mano desde la fila Fecha también mueve el recordatorio al nuevo día a la misma hora, con Deshacer.
- Con Hoy a la vista, el + y «Añadir tarea» proponen la fecha de hoy y el proyecto del filtro activo; se pueden quitar con un toque. La barra de alta del escritorio también recoge el filtro.
- iPhone: con los botones de una fila a la vista, el primer toque en otro sitio solo cierra la fila, como en iOS. Igual con las notas de voz.
- iPhone: la línea gris de cada fila separa sus datos con espacio, sin punto medio.

Decisiones menores
- Eliminar un espacio borra también sus proyectos, tareas y notas de voz, tras una confirmación que dice cuánto se borra. Antes se hace una copia local y hay Deshacer. El único espacio que quede no se puede eliminar.
- Cerrar la hoja de nota de voz o la de Nueva tarea con texto sin guardar pregunta «Descartar» o «Seguir editando».
- Escritorio: las confirmaciones de borrado son una alerta de Mac centrada; Intro confirma y Esc cancela.
- Vista por horas: la franja «Todo el día» muestra hasta tres tareas y «N más», que abre la vista Día.

Escritorio
- Los proyectos de la barra lateral se ordenan arrastrándolos arriba o abajo, con una línea que marca dónde caen y Deshacer. También con Alt y las flechas. El orden se sincroniza y se ve igual en el iPhone.

## v0.17.0. Bloque 9: recordatorios con notificación en el iPhone (2 de noviembre de 2026)

- A la hora del recordatorio llega una notificación con el título de la tarea y el proyecto, aunque la app esté cerrada. Tocarla abre la tarea. Las tareas completadas o eliminadas no avisan.
- La primera vez que se pone un recordatorio, una hoja explica en una frase para qué se pide el permiso. Ajustes tiene la sección Notificaciones: estado del permiso, «Activar notificaciones», «Probar notificación» y los dispositivos de la cuenta con «Revocar».
- Bajo Recordatorio, el detalle avisa cuando ese dispositivo no recibirá la notificación (permiso denegado, app no instalada, sin sesión).
- Recordatorio al aplazar (decisión de Enric): si la tarea cambia de día al pasar a hoy, al aplazar, al pasar lo pendiente a mañana, al repasar, al planificar o al arrastrarla en el calendario, el recordatorio se va con ella a la misma hora, con Deshacer. Si esa hora ya ha pasado, se conserva sin avisar.
- Supabase: tabla de dispositivos, marca de recordatorio enviado, tarea programada cada minuto y la función `send-reminders`, que envía cada recordatorio una sola vez. Un recordatorio que llega con más de una hora de retraso no avisa.

## v0.16.3. Escritorio: «Lo primero» sin tareas repetidas (2 de noviembre de 2026)

- En Hoy, en escritorio, «Lo primero» repetía las tareas prioritarias justo encima de la lista y con el mismo aspecto, así que parecían duplicadas. Con 8 tareas o menos para hoy ya no se muestra, porque todas se ven a la primera. Con más, va en un bloque gris con su título «Lo primero», separado de la lista.
- Sincronización probada por Enric entre iPhone y ordenador, también en modo avión: bloque 8 cerrado.

## v0.16.2. Configuración de Supabase que se corrige sin nueva versión (2 de noviembre de 2026)

- El archivo de configuración con la dirección y la clave pública de Supabase se pide siempre a la red y solo se usa la copia guardada sin conexión. Si se corrigen los secretos en GitHub, basta con volver a publicar; los iPhone instalados lo recogen sin esperar a otra versión.
- La publicación detecta los secretos guardados al revés (la clave en la dirección y la dirección en la clave) y los corrige, nunca publica una clave secreta y anota en su registro la forma de cada secreto, sin mostrarlos.

## v0.16.1. Dirección de Supabase escrita de cualquier forma (2 de noviembre de 2026)

- El inicio de sesión fallaba con «Cliente de Supabase no cargado»: la dirección guardada en los secretos de GitHub no tenía la forma completa (`https://xxxx.supabase.co`). La app y la publicación aceptan ahora la dirección sin `https://`, con una ruta detrás (como `/auth/v1/callback`), entre comillas o solo el identificador del proyecto.
- La publicación anota en su registro si la dirección guardada es válida, sin mostrarla.

## v0.16.0. Bloque 8: cuenta y sincronización con Supabase (2 de noviembre de 2026)

- Ajustes tiene una sección Cuenta: «Iniciar sesión con Google», el correo, cuándo se sincronizó por última vez, los cambios pendientes, «Sincronizar ahora» y «Cerrar sesión». Cerrar sesión deja los datos en el dispositivo y deja de sincronizar.
- La sincronización va en segundo plano y nunca bloquea la pantalla: al abrir la app, poco después de cada cambio, al recuperar la conexión, al volver a la app y al tirar hacia abajo de la lista en el iPhone. Los cambios de otro dispositivo llegan casi al momento, sin cerrar hojas ni perder lo que se está escribiendo.
- Sin conexión todo funciona igual; los cambios se guardan y se suben al volver. Si una misma tarea cambia en dos sitios, gana la modificación más reciente.
- Lo eliminado se elimina también en los otros dispositivos, y Deshacer lo recupera en todos.
- Primera conexión: copia local de seguridad, después los espacios Trabajo y Personal se emparejan por nombre con los de la cuenta, para que no se dupliquen, y se suben los datos. Los datos de prueba y los ajustes no se suben.
- Con la sesión iniciada, restaurar una copia local se aplica en todos los dispositivos, con aviso previo.
- Supabase: tablas de espacios, proyectos, tareas y notas de voz con reglas de acceso por usuario (`supabase/migrations/0001_init.sql`). Las claves llegan desde los secretos del repositorio al publicar, nunca en el código.

## v0.15.1. Escritorio: proyecto a la izquierda y más sitio para el título (1 de noviembre de 2026)

- La etiqueta del proyecto pasa a una columna fija a la izquierda, justo después del círculo. Todos los títulos empiezan a la misma altura. Dentro de un proyecto o con un filtro de proyecto no se muestra la columna.
- Las columnas de fecha, recordatorio e indicadores solo ocupan sitio si alguna tarea de la lista las usa. En Hoy, sin fechas que mostrar, el título gana unos 85 px.
- Con el panel de detalle abierto, la columna de fecha se estrecha y el recordatorio se muestra solo con la campana: la hora está en el aviso al pasar el ratón y en el panel. A 1280 px, el título pasa de unos 15 caracteres visibles a unos 35.
- Al pasar el ratón sobre una tarea se ve el título completo.

## v0.15.0. Roadmap R1 a R20 (1 de noviembre de 2026)

Aplicadas las veinte mejoras de la revisión de usabilidad, fluidez y diseño. Dos partes quedan fuera porque necesitan campos nuevos sin acordar: «aplazada desde» en R9 y la duración de los bloques en R20.

iPhone
- R1. Al completar, la fila se queda atenuada 1,5 segundos; si se marcan varias seguidas, salen juntas con un solo aviso y Deshacer. Tocarla otra vez la desmarca.
- R2. El círculo de completar, la casilla de selección y los botones pequeños responden en una zona de 44 puntos.
- R3. Las filas no repiten lo que ya dice la pantalla («Hoy», el proyecto dentro de su propio filtro); las aplazadas llevan «Aplazada» en naranja; notas y voz pasan a la derecha. Las cápsulas de proyecto son legibles en los dos temas.
- R4. Volver atrás, cerrar hojas y deslizar filas aceptan un gesto corto y rápido. En el detalle se vuelve deslizando desde cualquier punto, salvo en campos de texto y notas de voz.
- R5. Nueva tarea con una barra de iconos sobre el teclado (Fecha, Proyecto, Prioridad, Añadir) que no quita el foco al campo. Pulsación larga en Añadir: añadir y abrir.
- R10. La pulsación larga eleva la fila y abre un menú compacto junto a ella, con iconos; se puede elegir sin levantar el dedo. El mismo menú sustituye a las hojas del selector de espacio, del botón de tres puntos y de Proyecto y Prioridad en el detalle.

Los dos
- R6. Pegar varias líneas en Nueva tarea crea varias tareas, con un solo Deshacer. En el detalle, «Convertir N líneas en tareas» para las notas con guiones o casillas.
- R7. En el título: «#flc» asigna el proyecto, «!!!» o «!!» la prioridad y «a las 9» el recordatorio, con vista previa de lo entendido.
- R8. Desde las 19:00, «Cerrar el día» aparece al final de Hoy y en el resumen plegado, con balance y tres opciones.
- R9. «Repasar (N)» en las aplazadas: decidir una a una, con balance final y Deshacer.
- R13. Botón de opciones de vista en Tareas: seleccionar, mostrar completadas, agrupar por fecha o por proyecto (también en Hoy) y mostrar el resumen.
- R14. Todas agrupada día a día los próximos 14 días y después por meses, con cabeceras fijas, añadir en un día y mover las tareas de un día a otro. El calendario de Fecha marca la carga con puntos.
- R18. La app redibuja solo lo que cambia. Cambiar prioridad, aplazar o mover a proyecto tarda la mitad; en escritorio, moverse con las flechas pasa de unos 200 ms a 50 ms.

Escritorio
- R11. Densidad de Mac: texto de 14 px, filas de una línea con fecha, recordatorio y prioridad en columnas, resumen en una línea y desplegable «Proyecto: Todos».
- R12. Semana desde hoy (opción de lunes a domingo), columnas con desplazamiento propio, carga del día, tarjetas de una línea y bandeja lateral Sin fecha.
- R15. Fila seleccionada, flechas o J y K, Espacio para el panel, Intro o doble clic para renombrar y atajos de una tecla (C, 1, 2, 0, H, M, V, S, F, P, Supr, Comando Z, ?).
- R16. Selección múltiple con Comando y Mayúsculas, panel «N tareas seleccionadas» con acciones en bloque y arrastre de tareas a proyectos, a Hoy y a días del calendario.
- R17. Menú contextual junto al puntero con submenús, ventanas pequeñas ancladas para Fecha, Recordatorio y Proyecto, inspector con prioridad en segmento y ancho ajustable.
- R19. Vista Mes y mes en miniatura en la barra lateral, con arrastre para cambiar la fecha.
- R20. Vista por horas en Semana y Día, de 7:00 a 21:00, con bloques de media hora; arrastrar a una hora pone el recordatorio. Con más de 1400 px, Hoy muestra la agenda del día.

Revisión final
- Incluye los arreglos v0.14.1 a v0.14.5. Corregidos además: la pantalla de debajo asomaba por el borde con una hoja abierta, el contador del segmento en tema oscuro y el singular en el resumen de importar. 31 pruebas automáticas en verde.

## v0.14.5. Animaciones con el ritmo de iOS (1 de noviembre de 2026)

- Las animaciones iban demasiado rápidas. Ahora usan las duraciones de iOS con la misma curva de frenado:
  - Hojas inferiores, como Fecha, Recordatorio o Nota de voz, y entrar en una pantalla o volver atrás: medio segundo, antes 0,35.
  - Menús inferiores: 0,45 segundos, antes 0,3.
  - Oscurecido del fondo: 0,45 segundos.
  - Cambio de pestaña al deslizar, filas que vuelven a su sitio y reordenación de la lista: 0,4 segundos.
  - Aviso de Deshacer: 0,4 segundos.
- La pantalla de detrás se encoge al mismo ritmo que sube la hoja.
- Con «Reducir movimiento» activado siguen siendo fundidos cortos.

## v0.14.4. Editar y eliminar notas de voz (1 de noviembre de 2026)

- En el detalle de una tarea, cada nota de voz se desliza como una fila. A la izquierda aparece Eliminar y se queda ahí; al tocarlo, la nota se borra con Deshacer durante 4 segundos.
- A la derecha aparece Editar; un deslizamiento largo la abre directamente. La hoja «Editar nota» trae el texto para corregirlo, y «Volver a dictar» lo borra y deja el campo listo para dictar otra vez con el micrófono del teclado. Guardar ofrece Deshacer.
- En escritorio, un clic sobre la nota ofrece Editar nota y Eliminar nota.
- Modelo de datos: la nota de voz añade el campo `modified`, que se rellena al editarla. La nota muestra «editada» junto a la hora, y al importar una copia gana la versión editada más reciente. Acordado con Enric.

## v0.14.3. Botones de las hojas visibles con el teclado (1 de noviembre de 2026)

- En el iPhone, con el teclado abierto, la barra flotante del teclado tapaba Descartar y Guardar en la nota de voz. Las hojas con campo de texto (nota de voz, nueva tarea, proyecto, espacio e importar texto) llevan ahora las acciones en la cabecera, como en iOS: Cancelar o Descartar a la izquierda, el título en el centro y Guardar, Crear o Añadir a la derecha.
- Con el teclado abierto, la hoja deja sitio abajo para la barra del teclado, así el texto escrito no queda debajo.
- El registro mostró que el iPhone reduce toda la ventana al abrir el teclado y avisa tarde. La hoja ya no sube a la parte superior en ese caso, y la decisión se toma 1,2 segundos después de enfocar el campo, cuando el teclado ya está colocado. El registro anota las medidas en las cuatro primeras aperturas.

## v0.14.2. Hojas tapadas por el teclado (1 de noviembre de 2026)

- En el iPhone, al escribir en una hoja (nota de voz, nueva tarea, nombre de proyecto), la hoja podía quedarse detrás del teclado: el sistema no informaba a la app instalada de que el teclado había salido. Si medio segundo después de enfocar el campo no se ha detectado el teclado, la hoja pasa a la parte superior de la pantalla. Si el teclado se detecta, todo sigue igual.
- El registro anota una vez por arranque las medidas de pantalla al abrir el teclado, para afinarlo con datos del dispositivo.

## v0.14.1. Hojas que se cerraban solas en el iPhone (1 de noviembre de 2026)

- En el detalle de una tarea, la hoja de Fecha podía abrirse y cerrarse al instante y el menú de Proyecto aparecía de golpe. Durante el primer medio segundo tras abrir una hoja o un menú, un toque en el fondo, en un día del calendario o en una opción del menú ya no cuenta: así un toque repetido no cierra la hoja ni elige algo por error.
- Diagnóstico: si una hoja se cierra en menos de 0,8 segundos, el registro de Ajustes anota desde dónde se cerró.

## v0.14.0. Revisión completa de móvil y escritorio (1 de noviembre de 2026)

Revisión con 107 hallazgos: 83 confirmados por dos verificadores independientes y 24 confirmados al corregirlos. Corregidos 98, dos ya quedaban resueltos por otra corrección, tres son parciales y cuatro esperan decisión de Enric (al final). Cada corrección se reprodujo antes y después, y la batería de 18 pruebas pasa entera.

Errores graves
- Con el tema Claro u Oscuro casi ningún toque funcionaba: la app confundía cualquier clic con un cambio de tema.
- Escritorio: los controles del panel de detalle (Proyecto, Fecha, Recordatorio, Prioridad, Compartir, menú, nota de voz) no hacían nada; ahora actúan sobre la tarea del panel.
- Escritorio: no se podía desplazar la lista por debajo de la primera pantalla; la barra lateral, la lista y el panel tienen ahora su propio desplazamiento.
- Escritorio: las hojas cerradas seguían recibiendo clics invisibles en el centro de la pantalla.
- Dos pestañas o ventanas abiertas se pisaban los datos. Ahora cada una recoge lo que guarda la otra sin cerrar la hoja que tengas abierta ni perder lo que escribes.
- El service worker borraba las cachés de otras apps publicadas en github.io; ahora solo toca las suyas.
- Volver deslizando desde el borde cerraba varias pantallas a la vez tras unos cuantos cambios en el detalle.

Móvil
- Gestos: el deslizamiento hacia atrás que empieza sobre una fila ya no completa la tarea; los chips de proyecto se pueden desplazar sin cambiar de pestaña; un gesto interrumpido por el sistema se cancela en lugar de ejecutarse; pulsación larga en proyectos con tolerancia normal al movimiento.
- Navegación: no se pueden encadenar dos aperturas o dos vueltas atrás durante la transición; la barra de selección múltiple ya no queda tapada dentro de un proyecto; volver a la app tras dos horas no descarta lo que estabas escribiendo en una hoja.
- Nueva tarea: cancelar el menú de Proyecto o Prioridad ya no cierra la hoja; los atajos de fecha no se duplican en jueves ni domingo.
- Detalle: salir del título ya no repinta la pantalla ni pierde el siguiente toque; las notas largas no vuelven arriba al escribir; un título vacío no se guarda; la franja de enlaces se actualiza al escribir.
- Fechas pasadas: el calendario ya no deja elegir días pasados y reabrir una tarea antigua la pasa a hoy como aplazada.
- Deshacer tras Aplazar conserva la marca de aplazada.
- El área segura en horizontal se respeta en los iPhone con isla dinámica.

Escritorio
- Clic en una tarea de "Lo primero" abre el detalle.
- Cambiar de espacio cierra el proyecto y el panel del otro espacio; la barra de alta ya no guarda en el espacio anterior.
- El texto a medio escribir en la barra de alta y en la búsqueda sobrevive a los repintados.
- Clic derecho sobre un proyecto de la barra lateral: renombrar, cambiar color, subir, bajar o archivar.
- Semana: siempre hay zona "Sin fecha" para soltar, no se aplica un filtro de proyecto invisible, un arrastre cancelado no mueve otra tarea después y la búsqueda filtra también la semana.
- Escape cierra primero el menú abierto; los atajos N y / no se disparan con un menú encima.
- Al cambiar de vista la lista empieza arriba; el panel conserva su posición al editar.
- Los consejos de la primera vez y los textos de Ajustes hablan del ordenador, no del iPhone.
- El modo escritorio pide al menos 900 px de ancho y 500 de alto, así un iPhone grande en horizontal sigue en modo móvil.

Datos y fechas
- La app abre siempre en Hoy, como pide el diseño.
- Con la app abierta a medianoche, las tareas pasan a hoy, se redibuja y se hace la copia diaria, también al volver a la app otro día.
- Pasar las tareas a hoy ya no cambia su fecha de modificación, así una importación no descarta cambios hechos en otro dispositivo; archivar y restaurar proyectos sí la cambian.
- Si el almacenamiento está lleno, el aviso dice "No se pudo guardar en el dispositivo" en lugar de confirmar algo que no se guardó, y se recorta el registro para hacer sitio.
- Datos guardados con otra forma se reparan en lugar de descartarse; si no se pueden leer, se apartan en una copia y se anota en el registro.
- Un recordatorio en el pasado no se guarda y se avisa en la hoja.
- El aviso de nueva versión ya no sustituye a un Deshacer pendiente, y Actualizar funciona también en la primera sesión.
- La barra del sistema toma el color del tema oscuro.

Voz, enlaces y compartir
- Dictado: un silencio ya no oculta el micrófono, escribir a mano pausa el dictado sin que se sobrescriba, y no se duplica el texto al reanudar.
- Los saltos de línea de las notas de voz se respetan.
- Detección de enlaces y teléfonos más fiable: no convierte fechas ni números de factura en teléfonos y no se come la puntuación final.
- El texto compartido usa el formato de fecha del diseño ("31/10 09:15") y el espacio de la propia tarea.
- Copiar al portapapeles avisa si falla.
- El CSV protege las celdas que empiezan por =, +, - o @ para que Excel no las ejecute como fórmulas.

Rendimiento y fluidez
- Las acciones en bloque guardan una sola vez; seleccionar todas y completar ya no congela la app.
- Las listas de más de 200 filas solo pintan lo visible y el resto se completa al desplazarse.
- La animación al completar mide antes de mover y solo anima las filas visibles.
- Escribir en el título o las notas guarda 400 ms después de la última tecla, no en cada pulsación.
- La búsqueda filtra sin sustituir el campo, de modo que los acentos y las teclas muertas funcionan.
- Abrir un detalle o cambiar de pestaña ya no repinta pantallas ocultas; el escritorio no pinta antes la versión móvil.
- Con "Reducir movimiento" activado, los movimientos pasan a fundidos.

Pendiente de decisión de Enric
- Atajo de iOS: abre Safari, cuyo almacenamiento es distinto del de la app instalada, así que la tarea no llega a la app. Opciones en el CLAUDE.md.
- Recordatorio al aplazar: si debe moverse con la tarea manteniendo la hora.
- Nueva tarea desde Hoy: si debe proponer la fecha de hoy y el proyecto del filtro activo.
- Eliminar un espacio con proyectos archivados o completadas antiguas.
- Cerrar la hoja de nota de voz con texto: pedir confirmación o guardar borrador.
- Editar o eliminar una nota de voz ya guardada.

## v0.13.1 (31 de octubre de 2026)

- Escritorio: la vista Semana usa todo el ancho de la columna central; las tarjetas recortan el título a tres líneas y llevan la prioridad delante del texto; los nombres largos de proyecto no se parten en la barra lateral.

## v0.13.0. Versión de escritorio (31 de octubre de 2026)

A partir de 900 px de ancho la misma app cambia de disposición; en el iPhone no cambia nada.

- Barra lateral fija: espacio activo (tocar para cambiar), Hoy, Todas, Semana, proyectos con color y contador, Nuevo proyecto y Ajustes.
- Columna central con barra de alta siempre visible ("Nueva tarea… escribe la fecha al final"); Enter añade y, en Hoy, pone la fecha de hoy si no se escribe otra. Resumen, chips de proyecto, agrupaciones y búsqueda como en el móvil.
- Panel de detalle a la derecha al abrir una tarea; "Cerrar" o Escape lo cierran.
- Vista Semana: siete columnas de lunes a domingo, hoy destacado, tarjetas con color de proyecto y prioridad, flechas y botón Hoy, "+" por día para añadir con esa fecha, y arrastrar una tarjeta a otro día (o a "Sin fecha") para cambiarle la fecha, con Deshacer. Respeta el filtro por proyecto.
- Ratón: resaltado de fila, botón "•••" por fila y clic derecho abren el menú de la tarea. Las hojas y menús pasan a ser ventanas centradas.
- Teclado: N enfoca la barra de alta, / la búsqueda, Escape cierra hoja, panel o búsqueda.
- Los datos siguen siendo locales de cada navegador hasta la sincronización (bloque 8): para probar en el ordenador, exportar JSON en el iPhone e importarlo.

## v0.12.1 (31 de octubre de 2026)

- "Pasar lo pendiente a mañana" aparece a partir de las 19:00 en lugar de las 18:00.

## v0.12.0. Filtro por proyecto, cerrar el día, planificar sin fecha y CSV (31 de octubre de 2026)

- Filtro por proyecto: fila de chips bajo el segmento con los proyectos del espacio y "Sin proyecto". Tocar uno filtra Hoy o Todas; volver a tocarlo quita el filtro. Se pierde al cambiar de espacio.
- Cerrar el día: a partir de las 18:00, si quedan pendientes en Hoy, el resumen ofrece "Pasar lo pendiente a mañana (N)" con la opción de dejar fuera las prioritarias. Con Deshacer.
- Planificar sin fecha: en Todas, el grupo "Sin fecha" lleva el enlace "Planificar (N)". Recorre las tareas una a una con atajos y calendario, "Saltar" y "Terminar"; al final, "N planificadas, M saltadas". Respeta el filtro por proyecto.
- Exportar a Excel: en Ajustes, "Exportar a Excel (CSV)" genera un CSV separado por punto y coma con BOM UTF-8 y una fila por tarea (espacio, proyecto, título, fecha, prioridad, estado, completada, recordatorio, aplazada, notas, notas de voz, creada), por la hoja de compartir.

## v0.11.0. Calendario propio, Completadas por día, selección múltiple y Todas por proyecto (31 de octubre de 2026)

- Fecha: hoja con atajos (Hoy, Mañana, Este viernes, Próxima semana, Sin fecha) y calendario mensual propio, lunes primero, hoy en azul, punto bajo los días con tareas pendientes, navegación por meses. Tocar un día guarda y cierra.
- Recordatorio: mismo calendario más la hora con el selector nativo de iOS, atajos "Hoy a las 18:00", "Mañana a las 9:00", "En una hora" y Quitar.
- Completadas al estilo Recordatorios: enlace "Mostrar completadas (N, M hoy)" y, abiertas, agrupadas por Hoy, Ayer y fecha.
- Selección múltiple: "Seleccionar varias" en la pulsación larga. La barra superior pasa a "Todas / N seleccionadas / OK" y la tab bar se sustituye por Completar, Aplazar, Mover y Eliminar. Tocar filas las marca; Aplazar y Mover abren sus opciones; Eliminar pide confirmación; todo con Deshacer. Funciona en Tareas y dentro de un proyecto; salir del proyecto o cambiar de pestaña termina la selección.
- Todas: control "Por fecha / Por proyecto" bajo el segmento. Por proyecto agrupa en el orden de la pestaña Proyectos con "Sin proyecto" al final; se recuerda (`allGroup`).
- Los menús de acción se desplazan si no caben en pantalla.

## v0.9.0. Lote 6 (31 de octubre de 2026)

- Copias de seguridad locales: una instantánea diaria en IndexedDB (fuera de `localStorage`), se conservan las últimas siete. En Ajustes, "Copias de seguridad": lista con fecha y número de tareas, "Crear copia ahora" y restaurar tocando una (con confirmación y Deshacer).
- Título del detalle a varias líneas: crece con el texto; Enter cierra el teclado.
- Recordatorio con atajos "Hoy a las 18:00" (hasta las 17:00), "Mañana a las 9:00" y "En una hora".
- "Completadas (22), 3 hoy" en el pie de la lista; cuando no queda nada en Hoy, el resumen muestra "Todo hecho por hoy".
- Al final de la lista Hoy, "Mañana: N tareas" lleva a Todas.
- Primera apertura: hoja "Tres gestos" (deslizar, mantener pulsado, fecha en el título). Se muestra una vez.
- Entrada por URL: `?add=texto` abre Nueva tarea con el texto y la fecha interpretada. Pensado para un Atajo de iOS "Añadir a Tareas".
- Agitar para deshacer: interruptor en Ajustes, sección Gestos, apagado por defecto. Pide permiso de movimiento al activarlo; deshace la acción cuyo aviso esté visible.

## v0.8.0. Lote 5 (31 de octubre de 2026)

Estética
- Icono nuevo: degradado azul del sistema con círculo de verificación y dos líneas de lista. Incluye `apple-touch-icon` de 180 px.
- Proyectos como listas de Recordatorios: círculo de color con icono blanco; "Sin proyecto" en gris.
- Fechas de los próximos siete días con el nombre completo del día (Martes, Viernes).
- Indicadores de notas y de notas de voz en la línea gris de la fila.
- Toque háptico experimental en iOS: interruptor nativo oculto (`input type=checkbox switch`) que iOS 17.4 y posteriores acompañan de un toque al cambiar; se activa al completar, cambiar prioridad y cruzar el umbral del deslizamiento. Si tu iOS no lo soporta, no pasa nada.

Usabilidad
- Mover a otro espacio desde la pulsación larga y desde el menú del detalle (el proyecto se vacía). Con Deshacer.
- Enlaces y teléfonos de las notas en una franja tocable bajo el texto; en las notas de voz, tocables dentro del propio texto.
- Duplicar tarea (misma copia sin fecha) y abrir su detalle.
- "Añadir y abrir" en Nueva tarea.
- Buscar: enlace "Incluir N completadas" cuando hay completadas que coinciden.
- El resumen se muestra abierto la primera vez de cada día aunque esté plegado por volumen.
- Deshacer también al cambiar prioridad y al mover a proyecto.

## v0.7.1. Deslizar a la derecha (31 de octubre de 2026)

- Corregido: al deslizar a la derecha aparecía el fondo rojo de Eliminar en lugar del verde de completar, porque ambos fondos ocupaban la fila entera. Ahora solo se muestra el del lado hacia el que se desliza.
- El tick del fondo verde acompaña al borde de la fila y crece con el recorrido; al cruzar el umbral da un pequeño rebote y el verde se aviva. Hay un tope elástico pasado el umbral.
- Al soltar, la fila vuelve a su sitio mientras el círculo se rellena, y a continuación se desvanece y la lista se cierra. Antes salía volando por la derecha y la lista se repintaba de golpe.

## v0.7.0. Lotes 3 y 4: estética iOS y usabilidad (31 de octubre de 2026)

Estética
- Detalle al estilo Recordatorios: título y notas en el primer grupo de celdas; Proyecto, Fecha, Recordatorio y Prioridad como filas con valor y chevron; Compartir y el menú (Marcar completada, Eliminar) en la barra superior; "Añadir nota de voz" como fila del grupo de notas de voz. Desaparecen los dos botones grandes y el desplegable.
- Círculo de completar: al tocarlo se encoge, se rellena con el color del proyecto (azul si no tiene) y el tick entra con rebote.
- Resumen sin cajas: tres cifras grandes en línea; la cifra activa como filtro se marca con fondo gris.
- Barras, hojas, menús y avisos con material translúcido (desenfoque) en lugar de color sólido.
- Etiqueta de proyecto como cápsula tintada con el color del proyecto.
- Pies de Ajustes y del detalle recortados a una línea.
- Interletrado ligeramente negativo en el título y en las cifras, como SF Pro Display.

Usabilidad
- Hoy en dos bloques cuando hay aplazadas: "Aplazadas" y "Hoy".
- El resumen aparece plegado por defecto con más de 20 tareas en Hoy; al tocar el chevron la elección se recuerda (`summaryState`: auto, open, closed).
- Búsqueda sin acentos y también por nombre de proyecto.
- El botón del deslizamiento pasa de "Mañana" a "Aplazar", con hoja de opciones: Mañana, Fin de semana, Próxima semana, Elegir fecha. El menú de pulsación larga usa la misma hoja.
- Nueva tarea con chips Viernes y Próx. semana además de Hoy y Mañana; los chips se disponen en dos filas.
- Si la app lleva más de dos horas en segundo plano, al volver se coloca en Tareas, filtro Hoy, arriba del todo.

## v0.6.3 (31 de octubre de 2026)

- El campo de búsqueda ya no se desborda sobre el botón Cancelar.

## v0.6.2 (31 de octubre de 2026)

- Búsqueda: el botón Cancelar queda fuera del campo, como en iOS; antes se cortaba.
- Filas completadas: muestran proyecto y "Hecha" con fecha y hora, sin la fecha original ni la marca de prioridad tachada; la línea de datos se recorta con puntos suspensivos en lugar de desbordar.
- El aviso inferior deja libre el botón +.

## v0.6.1 (31 de octubre de 2026)

- La cifra "para hoy" del resumen ya no aparece resaltada cuando no hay filtro activo.

## v0.6.0. Lote de estética y usabilidad (31 de octubre de 2026)

Estética
- Al completar, aplazar o eliminar, la fila se desvanece y las demás se deslizan a su sitio (FLIP con `transform` y `opacity`). Las filas nuevas aparecen con fundido.
- Icono relleno en la pestaña activa de la tab bar.
- Separadores de fila con sangría a la altura del texto, como en iOS.
- Prioridad como en Recordatorios: "!!!" rojo para alta, "!!" naranja para media.
- Contador de pendientes de cada proyecto en una píldora gris.
- Al abrir una hoja (nueva tarea, fecha, nota de voz, menús), la pantalla de detrás se encoge ligeramente y se oscurece.
- Estados vacíos con acción: "Ver todas" y "Añadir tarea" en Hoy, "Borrar búsqueda" en la búsqueda, "Quitar filtro" en los filtros del resumen.
- Tamaño de texto del sistema (Dynamic Type): los tamaños pasan a `rem` sobre `font: -apple-system-body`; los campos de texto no bajan de 16 px para que Safari no haga zoom.
- Queda fuera, a propósito, la barra de estado integrada (E7).

Usabilidad
- "Todas" agrupada por tramos: Hoy, Mañana, Esta semana, Más adelante y Sin fecha.
- Contadores en el segmento Hoy y Todas.
- Las tres cifras del resumen filtran la lista al tocarlas (aplazadas, prioritarias); "para hoy" quita el filtro.
- Nueva tarea en serie: Enter guarda y deja la hoja abierta con los mismos chips; "Añadir" guarda y cierra; Enter con el campo vacío cierra. Aviso con el recuento.
- Fecha escrita en el título: "mañana", "pasado mañana", "hoy", un día de la semana, "el 12", "12/11" o "12 de noviembre" al final del título marcan el chip de fecha y se quitan del título al guardar. Si eliges una fecha a mano, deja de interpretarse.
- Menú de pulsación larga completo: Prioridad, Mañana, Elegir fecha, Mover a proyecto, Completar o Marcar pendiente, Eliminar.
- Subir y Bajar en el menú de un proyecto.
- Búsqueda con botón Cancelar y recuento de resultados; el segmento se oculta mientras buscas.
- Hoja Fecha con "Este viernes" (de lunes a jueves) y "Próxima semana".
- Títulos de fila a dos líneas.
- El área de notas del detalle crece con el texto.
- Eliminar desde la fila pide confirmación, como fijaba el diseño; Deshacer se mantiene después.

Otros
- La primera instalación del service worker ya no recarga la página (solo lo hace al aplicar una actualización).

## v0.5.1. Sin destellos de color al hacer scroll rápido (31 de octubre de 2026)

- Los fondos de los botones de acción (verde, naranja, rojo) que hay detrás de cada fila solo existen mientras la fila se está deslizando o queda abierta. Antes estaban siempre debajo y, con scroll rápido, Safari los dejaba ver antes de pintar la fila.
- Las filas dejan de ser capas de composición en reposo (sin `transform` fijo), lo que además alivia el scroll con muchas tareas.

## v0.5.0. Herramientas de prueba en Ajustes (31 de octubre de 2026)

- Datos: "Exportar a archivo" genera `tareas-AAAA-MM-DD.json` con espacios, proyectos, tareas y notas de voz (por la hoja de compartir de iOS, para guardarlo en Archivos o enviarlo; descarga directa como respaldo). "Importar desde archivo" lee ese JSON; lo nuevo se añade y lo existente se actualiza si la copia es más reciente. Se mantiene "Importar pegando texto".
- Pruebas: "Generar datos de prueba" crea 150 tareas en seis proyectos inventados dentro del espacio activo, con fechas pasadas, de hoy, futuras y sin fecha, prioridades, un 20 % completadas, notas, recordatorios y algunas notas de voz. "Eliminar datos de prueba" los quita sin tocar el resto (van marcados por el identificador `demo-`).
- Registro: la app guarda errores (excepciones, promesas rechazadas, `console.error`, fallos al guardar) y eventos (inicio, versión, actualizaciones, traspaso de vencidas, importaciones, datos de prueba), con cabecera de versión, modo y dispositivo. "Ver registro" lo muestra con Copiar, Compartir y Borrar; "Copiar registro" lo copia directamente. Últimas 400 entradas.

## v0.4.0. Espacios editables (31 de octubre de 2026)

- Los espacios dejan de ser fijos. En Ajustes, sección "Espacios": tocar uno permite renombrarlo; "Nuevo espacio" crea otro. El selector del título también ofrece "Nuevo espacio". El espacio recién creado queda activo.
- Eliminar un espacio solo es posible si está vacío (sin proyectos ni tareas) y no es el único; la hoja lo explica cuando no se puede. Pide confirmación.
- Modelo: el espacio incorpora `modified`. Trabajo y Personal se mantienen como espacios iniciales.

## v0.3.5. Tab bar pegada abajo (31 de octubre de 2026)

- El área segura inferior se contaba dos veces (la página y la tab bar), lo que dejaba la barra flotando sobre un relleno vacío y una banda negra. Ahora la tab bar llega al borde inferior y cubre ella sola la zona del indicador de inicio.
- Barra más baja: 48 puntos de contenido, iconos de 24 px. El botón + y los avisos se recolocan justo encima.

## v0.3.4. Vencidas a hoy y tope del deslizamiento (31 de octubre de 2026)

- Al abrir la app, y cada vez que vuelve a primer plano, toda tarea pendiente con fecha anterior a hoy pasa a hoy y queda marcada como aplazada (campo nuevo `carried`). Ya no hay tareas vencidas ni fechas en rojo. Cambiar la fecha a mano (Mañana, selector de fecha) quita la marca.
- Resumen del día: las tres cifras pasan a ser "para hoy", "aplazadas" (en naranja si hay) y "prioritarias" (en rojo si hay).
- Deslizar una fila a la izquierda se detiene en los botones Mañana y Eliminar, con un pequeño tope elástico. Desaparece el deslizamiento largo que ejecutaba Mañana, y el fondo verde ya no asoma por detrás.

## v0.3.3. Resumen del día más bajo (31 de octubre de 2026)

- "Lo primero" muestra solo las tareas de prioridad alta de hoy (hasta tres). Si no hay ninguna, la sección desaparece y la tarjeta se queda en las tres cifras; el recordatorio próximo sigue apareciendo cuando lo hay.
- Menos relleno interno en la tarjeta. Con el filtro Hoy, las tareas no prioritarias ya no se repiten entre la tarjeta y la lista.

## v0.3.2. Cabeceras compactas (31 de octubre de 2026)

- Las cabeceras pasan a una sola fila de 44 puntos: título a 22 px a la izquierda (en Tareas, el espacio con su chevron) y sin la fila superior vacía ni el botón duplicado a la derecha. Ahorra unos 50 puntos de alto en cada pestaña.
- La pantalla de proyecto y la de detalle llevan la barra estándar: Atrás a la izquierda y el título centrado a 17 px, con el punto de color del proyecto.
- Sustituye el título grande de 34 px que fijaba el diseño original; decisión apuntada en el CLAUDE.md.

## v0.3.1. Aviso de actualización insistente (31 de octubre de 2026)

- El aviso "Nueva versión disponible" se vuelve a ofrecer cada vez que se vuelve a la app mientras la actualización siga pendiente, no solo una vez. En Ajustes aparece además una fila "Nueva versión disponible, Actualizar" mientras haya una esperando.
- El service worker descarga los archivos nuevos saltándose la caché HTTP de GitHub Pages, para no instalar nunca una copia vieja.
- Motivo: el iPhone seguía en la v0.2.x sin enterarse de la v0.3.0.

## v0.3.0. Deslizar entre pestañas (31 de octubre de 2026)

- Deslizar lateralmente pasa de Tareas a Proyectos y a Ajustes, con la pantalla siguiendo el dedo y la curva de iOS al soltar. Si se suelta antes de un tercio del ancho (y sin impulso), vuelve a su sitio. Tocar la tab bar sigue siendo instantáneo.
- Las filas de tareas conservan sus gestos: un deslizamiento que empieza sobre una fila completa o abre Mañana y Eliminar, no cambia de pestaña. Para cambiar de pestaña se desliza sobre cualquier otra zona (cabecera, resumen, buscador, filtros o el espacio libre bajo la lista).
- La tab bar pasa a ser única y fija para toda la app; antes iba dentro de cada pantalla. El detalle y la vista de proyecto siguen tapándola al entrar.

## v0.2.1. Notas de voz con dictado del teclado (31 de octubre de 2026)

- Probado en el iPhone instalado: la Web Speech API de Safari no transcribe en modo pantalla de inicio. Según prevé el diseño, el dictado del teclado de iOS pasa a ser la vía principal: la hoja Nota de voz abre con el área de texto enfocada y el teclado desplegado; el micrófono de la app solo se ofrece en una pestaña normal de Safari y, si falla, cede al teclado.
- El foco de los campos de las hojas (nueva tarea, proyecto, nota de voz) se pone de forma síncrona dentro del toque, que es la única manera de que iOS abra el teclado solo.
- Guardar una nota vacía ya no cierra la hoja: devuelve el foco al texto.

## v0.2.0. Bloque 0 bis: repositorio y PWA (31 de octubre de 2026)

- `index.html` a partir de la v0.1 (`tareas.html`), sin cambios de comportamiento ni de aspecto.
- `manifest.webmanifest`: nombre Tareas, `display: standalone`, iconos 192 y 512, `background_color` #F2F2F7, `theme_color` #F9F9F9.
- `sw.js`: caché de la app para abrir sin conexión y aviso "Nueva versión disponible" con botón Actualizar. La nueva versión no se activa sola; se activa al tocar el aviso y la app se recarga.
- Iconos 192 y 512 px en `icons/`.
- Versión visible en Ajustes (`APP_VERSION`).
- `.gitignore` para `config.js` y `.env` (claves de Supabase).
- Dos correcciones sobre la v0.1 detectadas al probar en navegador: la pantalla raíz llevaba `data-tab` y el manejador de clics la confundía con la tab bar (ningún toque dentro de la pestaña llegaba a su destino); y las pantallas apiladas no recibían la clase `detail`, por lo que el título y las notas se mostraban con borde de formulario.
- Pendiente de comprobar en el iPhone instalado en pantalla de inicio: arranque, gestos, dictado, Compartir, insignia y aviso de actualización.

## v0.1. Bloques 1 a 7 (artefacto de chat)

- Espacios Trabajo y Personal, resumen del día, lista única con Hoy y Todas, búsqueda, añadir rápido, detalle, gestos de fila, Deshacer, proyectos con color, notas de voz por dictado, Compartir, exportar e importar JSON, tema automático, claro u oscuro. Datos en `localStorage`.
