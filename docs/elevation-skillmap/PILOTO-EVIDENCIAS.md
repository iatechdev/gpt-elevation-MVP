# Piloto de evidencias a perfil profesional

Base del diagnóstico · `main` en `f2a4d3da`, 3 de diciembre de 2026. Los identificadores de este documento son locales al backlog. Las referencias ES ayudan a conciliarlo con Jira.

## Diagnóstico

El código activo es React/TypeScript/Vite en `frontend/` y Express/Sequelize/PostgreSQL en `backend/`. Claude es el proveedor configurado. El README histórico describe parcialmente `platform/`, que queda fuera de este recorrido. La guía visual vigente se comprueba en `docs/hu-tecnicas/DESIGN-SYSTEM.md` y los tokens de Cartografía.

| Tramo | Recorrido observado en el código | Brecha para el piloto |
| --- | --- | --- |
| Objetivo | Brújula y El Puente → `/api/user/context`, `/api/career-context` → contexto personal y versiones del contexto profesional | La entrada del piloto debe permitir registrar un objetivo profesional sin completar el recorrido emocional. |
| Evidencias | `/app/evidence` y sus rutas de crear, ver y editar → `/api/evidence` → `Evidence` y `EvidenceVersion` | Ya hay borrador, revisión, confirmación, borrado y conflictos por versión. Una edición puede confirmar una versión ajena a la evidencia editada si se reutiliza un identificador de solicitud de la misma cuenta. |
| Capacidades | `/app/skill-map` → `/api/skill-map` y análisis con worker → catálogo, evaluaciones, `AiJob` y `SkillCandidate` | Hay autoevaluación y revisión de sugerencias. Falta verificar el recorrido simple desde una evidencia manual confirmada hasta una capacidad explicada con un fragmento visible. |
| Perfil y CV | `/app/context/resumes` y actualización → `/api/user/resumes` y `/api/user/resume-skills` → PDF cifrado, historial, propuestas y evidencias | El flujo de CV importa datos. En las rutas registradas no se identificó un editor de perfil autónomo con procedencia por afirmación. |
| Siguiente paso | `/app/next-step` → cliente servidor, catálogo, experimentos y plan | La ruta tiene bandera y admite un modo fixture explícito. Disponibilidad y procedencia del catálogo desplegado pendientes. |

En el código, Express verifica la sesión, Evidencias consulta con el ID de la persona y devuelve `Cache-Control: no-store`, y el borrado vacía el contenido de las versiones e invalida derivados. CV limita el multipart, depura datos de contacto antes del análisis, exige consentimiento para IA y consulta por propietario. En Supabase, ES-117 restringe PostgREST con RLS y privilegios; la conexión de la app puede saltar RLS, por lo que los filtros de propietario siguen siendo decisivos. El Puente separa vista previa, confirmación y revocación. Es alta la certeza sobre estas rutas en el código y limitada respecto a políticas efectivas, almacenamiento, copias y retención del entorno desplegado. La prueba de guardado incorrecto concierne a evidencias de la misma cuenta.

## Backlog

### PIL-01 · Confirmación de guardado para la evidencia editada

- **Prioridad / estado / tamaño.** Bloqueador del piloto · Terminada en local · S.
- **Como** persona que edita una evidencia, **quiero** que el servidor reconozca únicamente el reintento de esa edición **para** saber qué versión quedó guardada. Una confirmación incorrecta puede ocultar una edición perdida.
- **Alcance.** Acotar la comprobación de idempotencia de `PUT /api/evidence/:id`. Se conservan la interfaz, el esquema, el ámbito del identificador por cuenta y las reglas de versiones. Queda fuera el contrato de creación por POST.
- **Aceptación.** Dada una edición guardada, cuando se repite para la misma evidencia y versión base, entonces se devuelve la versión original sin generar otra. Dado un identificador usado en otra evidencia o versión base, cuando se intenta editar, entonces se responde con conflicto y el historial queda intacto. Dada otra cuenta o una evidencia borrada, cuando se intenta editar, entonces se mantiene el 404.
- **Privacidad, seguridad y accesibilidad.** Resolver propiedad antes de la colisión, evitar contenido en errores y reutilizar el estado de conflicto accesible y bilingüe del formulario.
- **Pruebas.** Regresión HTTP y PostgreSQL, reintento y permisos. Navegador con datos sintéticos para comprobar que un conflicto conserva lo escrito y permite un nuevo intento.
- **Dependencias y riesgos.** Contrato ES-27 y editor ES-28. Verificar que los reintentos legítimos siguen funcionando tras una edición posterior. No requiere migración.

### PIL-02 · Objetivo y reanudación de una evidencia manual

- **Prioridad / estado / tamaño.** Bloqueador del piloto · Terminada en local · M.
- **Como** persona adulta en transición, **quiero** registrar mi objetivo y retomar una experiencia **para** convertirla en evidencia sin volver a escribirla.
- **Alcance.** Entrada profesional, borrador, reanudación, confirmación deliberada y borrado con confirmación explícita. Quedan fuera chat, diario, carga de CV y sugerencias.
- **Aceptación.** Dada una cuenta sin evidencias, cuando define el objetivo y guarda un borrador, entonces puede reabrirlo tras volver a entrar. Si una solicitud falla, conserva lo escrito y puede reintentar. Un borrador no alimenta el perfil. Tras confirmar el borrado, desaparece de la lista y sus derivados se invalidan.
- **Privacidad, seguridad y accesibilidad.** Campos mínimos con validación de servidor, propiedad, etiquetas visibles, errores junto al campo, foco en cambios de estado y recorrido ES/EN por teclado.
- **Pruebas.** Validación y contratos unitarios, integración de versiones y borrado, E2E vacío/error/reanudación/confirmación en móvil y escritorio.
- **Dependencias y riesgos.** PIL-01, ES-25/27/28 y decisión de entrada del piloto. Evitar duplicar contexto profesional y mantener compatibilidad con borradores existentes.

### PIL-03 · Capacidades sugeridas con citas comprobables

- **Prioridad / estado / tamaño.** Bloqueador del piloto · Terminada en local · M.
- **Como** persona con una evidencia confirmada, **quiero** ver por qué se sugiere cada capacidad y decidir si conservarla **para** describir mi experiencia con palabras propias.
- **Alcance.** Una evidencia manual vigente, referencias versionadas, fragmentos de apoyo, edición, aceptación y rechazo. Quedan fuera puntuaciones objetivas y certificaciones.
- **Aceptación.** Dada una evidencia confirmada y permiso de IA, cuando se genera una sugerencia, entonces la fuente y el fragmento aparecen y se validan en servidor. Si no hay base suficiente o falla el proveedor, se informa y no se añade nada. Ante edición, borrado o revocación, una sugerencia obsoleta pierde vigencia.
- **Privacidad, seguridad y accesibilidad.** Consentimiento por propósito, solo texto profesional necesario, salida del modelo validada, distinción visible y textual entre sugerencia y decisión.
- **Pruebas.** Unitarias de citas y salida inválida, integración con proveedor simulado más prueba explícita del proveedor autorizado, E2E de revisión y fallo.
- **Dependencias y riesgos.** PIL-02, ES-29/89/161, catálogo y configuración de Claude. Riesgo de atribución sin respaldo y de clasificar ausencia de evidencia como incapacidad.

### PIL-04 · Perfil profesional editable y privado

- **Prioridad / estado / tamaño.** Bloqueador del piloto · Terminada en local · L.
- **Como** persona que revisó sus capacidades, **quiero** redactar un perfil con enlaces a mis evidencias **para** reutilizar afirmaciones que puedo sustentar.
- **Alcance.** Editor privado, resumen, afirmaciones verificables y navegación a la fuente. Quedan fuera publicación, difusión automática y rediseño de importación de CV.
- **Aceptación.** Dadas capacidades revisadas, cuando guardo o edito una afirmación, entonces se conserva su referencia a evidencia propia, confirmada y vigente. Si la evidencia pierde vigencia, se marca la afirmación para revisión. Si falta respaldo, queda explícito.
- **Privacidad, seguridad y accesibilidad.** Propiedad comprobada en cada lectura y escritura, control de versión, contenido en texto seguro, diseño accesible y bilingüe.
- **Pruebas.** Unitarias de validación, integración de referencias ajenas u obsoletas y E2E de edición y reapertura.
- **Dependencias y riesgos.** PIL-02/03 y contrato de datos aprobado. Resolver qué afirmaciones se consideran materiales y cómo se representa la evidencia histórica.

### PIL-05 · Verificar aislamiento, revocación y borrado

- **Prioridad / estado / tamaño.** Bloqueador del piloto · En curso. Validación operativa pendiente · M.
- **Como** titular, **quiero** controlar qué persiste y quién puede acceder **para** usar el piloto sin divulgar mi historial por defecto.
- **Alcance.** Matriz de propietario para CV, perfil, evidencia y derivados, verificación de retención, borrado y revocación. Si se incorpora compartición, se exige selección granular y acción explícita. Quedan fuera cambios en producción.
- **Aceptación.** Dadas dos cuentas sintéticas, cuando una usa el ID de la otra, entonces no accede ni altera datos. Tras revocar, caducan los accesos asociados. Tras borrar, el contenido deja de recuperarse y se documentan los plazos aplicables a copias y registros.
- **Privacidad, seguridad y accesibilidad.** Revisar RLS y roles, archivos, caché, logs y consentimiento. Acciones destructivas con copia bilingüe, confirmación y foco claro.
- **Pruebas.** Integración PostgreSQL de propietario, políticas y derivados, y E2E con dos sesiones. Revisión operativa de retención y copias.
- **Dependencias y riesgos.** Ejecutar controles existentes temprano. Cierre depende de PIL-04, del responsable de contratos de datos y de un entorno autorizado que reproduzca la configuración real.

### PIL-06 · Próximo paso con procedencia verificable

- **Prioridad / estado / tamaño.** Importante · Pendiente · S.
- **Como** persona con un perfil, **quiero** elegir una acción realizable **para** aplicar lo que descubrí de mi experiencia.
- **Alcance.** Una acción propia o un recurso vigente y verificable. Se retiran del camino del piloto los fixtures, el contenido de mercado sin fuente y los enlaces pendientes de publicación.
- **Aceptación.** Dado un perfil guardado, cuando el catálogo está vacío, entonces se puede definir una acción propia. Si se muestra un recurso, incluye su fuente y fecha de revisión. Un error de catálogo conserva el perfil y ofrece recuperación.
- **Privacidad, seguridad y accesibilidad.** Ausencia de transferencias automáticas, promesas de empleo y ejemplos presentados como oportunidades reales. Navegación y estados ES/EN comprobables por teclado.
- **Pruebas.** Unitarias de clasificación del catálogo, integración de filtros y E2E con catálogo válido, vacío y en error.
- **Dependencias y riesgos.** PIL-04/05 y ES-237/410/413. Fuentes verificadas y configuración de despliegue pendientes.

## Registro de PIL-01

La comprobación de propiedad y existencia continúa antes de resolver el reintento. El servidor exige que la versión asociada al identificador pertenezca a la evidencia pedida y sea la siguiente a la base original. Las dos peticiones concurrentes siguen contendiendo por el índice único existente. Solo la ganadora modifica los datos. La pantalla usa el aviso y el foco existentes, con un texto bilingüe específico que permite volver a guardar.

Áreas modificadas:

- Identidad del reintento y error HTTP en `backend/utils/evidence.js`.
- Contrato de error, texto ES/EN y manejo del guardado en `frontend/src/evidence/api.ts`, `frontend/src/evidence/copy.ts` y `frontend/src/pages/EvidencePages.tsx`.
- Pruebas en `backend/test/es-27-evidence.test.cjs`, `backend/test/integration/es-27-postgres.cjs` y `e2e/tests/evidence.spec.ts`.

### Comprobaciones

Los comandos se ejecutaron desde el módulo indicado en Windows con Node 25.6.0 y npm 11.8.0. El workflow de CI fija Node 22. PostgreSQL embebido 17.10 y Chromium de Playwright corrieron en localhost con datos sintéticos.

| Comando | Resultado |
| --- | --- |
| Backend y E2E, `npm.cmd ci --ignore-scripts --no-audit --no-fund` en backend y `npm.cmd ci --no-audit --no-fund` en E2E. Frontend, `npm.cmd ci --legacy-peer-deps --no-audit --no-fund`. | Dependencias instaladas. `npm.cmd rebuild embedded-postgres @embedded-postgres/windows-x64` preparó los binarios. |
| Backend, `node --require ./test/quiet-console.cjs --test --test-name-pattern 'una edición solo confirma' test/es-27-evidence.test.cjs` | RED esperado. La API devolvió 200 donde debía devolver 409. |
| Backend, `npm.cmd run test:evidence:pg` | Con la prueba nueva y antes del arreglo, hubo dos respuestas satisfactorias para una sola escritura. Después, 8/8. El primer intento falló por falta de la URL de PostgreSQL desechable. |
| Backend, `npm.cmd test` y `npm.cmd run lint` | 923/923 iniciales y 924/924 después del cambio. Lint correcto. |
| Frontend, `npm.cmd test` y `npm.cmd run lint` | 1.157/1.157 en la línea base y tras el cambio. La primera corrida de lint coincidió con un temporal de pruebas y dio ENOENT. Lint en serie correcto. |
| Frontend, `npm.cmd run build` | Tipos con `tsc -b` y build con Vite correctos antes y después del cambio. |
| Backend, `npm.cmd run test:owner-matrix:pg`, `npm.cmd run test:rls:pg`, `npm.cmd run test:evidence-source-revoke:pg`, `npm.cmd run test:resume:pg` y `npm.cmd run test:bridge-source-consent:pg` | 9/9, 8/8, 7/7, 8/8 y 11/11, respectivamente. |
| E2E, `npm.cmd run browsers` y `npm.cmd test -- evidence.spec.ts --project=escritorio` | Chromium instalado. RED en el navegador antes del arreglo, con un falso aviso de borrador guardado. |
| E2E, `npm.cmd test -- evidence.spec.ts publico.spec.ts --workers=4` | 38/38. Dos pruebas de edición (escritorio y móvil) y 36 comprobaciones públicas, incluidas accesibilidad automatizada y navegación por teclado. |
| Tras refactorizar, frontend, `npm.cmd run lint`, `node --test test/es-28-evidence.test.mjs test/es-235-evidencias-teclado.test.mjs test/es-164-evidencias.test.mjs`, `npm.cmd run build` y `npm.cmd run build:check`. E2E, `npm.cmd test -- evidence.spec.ts --workers=2`. | Lint, tipos y build correctos. 14/14 pruebas específicas, presupuesto del bundle correcto y 2/2 pruebas de navegador. |
| Git, `git diff --check` | Sin errores de espacios. |

Las variables de las seis suites PostgreSQL fueron `ES27_TEST_DATABASE_URL`, `ES281_TEST_DATABASE_URL`, `ES117_TEST_DATABASE_URL`, `ES296_TEST_DATABASE_URL`, `ES109_TEST_DATABASE_URL` y `ES233_TEST_DATABASE_URL`, todas hacia un PostgreSQL desechable en loopback. Las pruebas de roles de staging y Claude real quedaron sin ejecutar. El equipo tampoco verificó el estado desplegado de datos, proveedores, retención, backups ni reglas de compartición. PIL-01 no introduce migraciones. Las pruebas de políticas usaron sus propias bases de prueba.

### Reproducción local

1. Instalar dependencias. Desde `backend/`, ejecutar `npm.cmd run db:local` y usar la URL de desarrollo que imprime. Configurar `DB_SSL=false`, `JWT_SECRET` y `DATA_ENCRYPTION_KEY` con valores locales de prueba. Dejar que el servidor cree tablas exclusivamente en la base desechable.
2. Desde `frontend/`, ejecutar `npm.cmd run build`. Levantar Express sirviendo el build y la API en el mismo origen local. Para escuchar exclusivamente en loopback, desde `backend/` ejecutar `node -e "require('./server').listen(4398, '127.0.0.1')"`.
3. Preparar una cuenta activa sintética con el onboarding completado en esa base. Con esa cuenta, abrir `/app/evidence`, crear un borrador con título y situación, reabrirlo, editar y guardar. Recargar el editor y verificar que muestra el texto guardado.
4. Para provocar el conflicto de modo reproducible, desde `e2e/` usar `E2E_BASE_URL=http://127.0.0.1:4398`, `E2E_USER_EMAIL` y `E2E_USER_PASSWORD` de la cuenta de prueba. Ejecutar `npm.cmd run browsers` y `npm.cmd test -- evidence.spec.ts`. La prueba crea y borra sus propios borradores sintéticos.

## Diseño aprobado para PIL-02

Agregar una tarjeta de objetivo a la entrada de Evidencias para la cohorte piloto. Mantener visibles las evidencias existentes y recuperar los borradores desde la lista. La entrada profesional no requiere pasar por Chat, Diario ni El Puente.

```text
Mis evidencias / My evidence
┌─────────────────────────────────────────────────┐
│ Tu objetivo profesional / Your career goal      │
│ [Campo de texto asociado a su etiqueta]          │
│ [Guardar objetivo / Save goal]                   │
└─────────────────────────────────────────────────┘
[Nueva evidencia / New evidence]
Borradores y evidencias existentes / Saved evidence
```

Usar `EvidenceShell`, `Card`, `TextAreaField`, `Button`, `Banner` y los tokens vigentes de Cartografía. Una columna al reducir el ancho. Orden de teclado desde el título, campo y botón hasta la lista. Los mensajes de error reciben foco cuando corresponde y preservan el texto. Los estados de carga y guardado se anuncian con las convenciones actuales.

| Estado | ES | EN |
| --- | --- | --- |
| Cargando | Cargando tu objetivo… | Loading your goal… |
| Vacío | ¿Qué te gustaría lograr en tu vida profesional? | What would you like to achieve in your career? |
| Guardando | Guardando tu objetivo… | Saving your goal… |
| Error | No pudimos guardar tu objetivo. Tu texto sigue aquí. | We could not save your goal. Your text is still here. |
| Éxito | Objetivo guardado. | Goal saved. |

Reutilizar `GET/PUT /api/user/context`, su control de versión y el campo `careerGoal`. Partir de la versión más reciente, cambiar solo ese campo en la representación enviada y preservar los datos existentes. Usar el modo `save_draft` para evitar los requisitos del onboarding. Confirmar que el objetivo queda en el contexto privado y que guardar no activa El Puente ni cambia consentimientos. El plan no requiere nuevas tablas. Las pruebas cubrirán cuenta nueva, convivencia con datos previos, error de red, conflicto de versión y reanudación del borrador en dos tamaños.

La persona usuaria aprobó en el chat la entrada en Mis evidencias, los criterios funcionales y el uso local de `PIL-02` como referencia provisional el 3 de diciembre de 2026. ES-14, ES-28 y ES-308 son antecedentes del recorrido y las pantallas existentes.

## Registro de PIL-02

La tarjeta permite registrar y editar un objetivo privado desde Mis evidencias. Usa el contexto cifrado y versionado de la cuenta. Conserva los demás campos y permite comparar con el objetivo guardado en otra pestaña antes de volver a guardar. La revisión, confirmación y eliminación de evidencias usan el recorrido y los contratos que ya existían.

La bandera `VITE_ENABLE_EVIDENCE_GOAL=true` activa la tarjeta al compilar para un entorno piloto aislado. Queda apagada por defecto. La bandera opera por entorno y no selecciona cuentas individuales en una instancia compartida. La historia no introduce rutas de API, tablas, migraciones, llamadas a IA ni transferencias a El Puente.

Archivos de PIL-02:

- `frontend/src/evidence/CareerGoalCard.tsx` para edición, recuperación y comparación.
- `frontend/src/pages/EvidencePages.tsx`, `frontend/src/evidence/copy.ts` y `frontend/.env.example` para montaje, textos y activación.
- `e2e/tests/evidence-goal.spec.ts` para verificación de extremo a extremo.

### Verificación de PIL-02

| Comando | Resultado |
| --- | --- |
| E2E, `npm.cmd test -- evidence-goal.spec.ts --project=escritorio` | RED esperado. Falló porque la entrada aprobada no tenía campo para el objetivo. |
| Frontend, `npm.cmd run lint` y `npm.cmd test` | Lint correcto y 1.157/1.157. La primera ronda detectó que el módulo nuevo no importaba su catálogo de traducciones. La importación quedó corregida y la suite se volvió a ejecutar completa. |
| Frontend, `$env:VITE_ENABLE_EVIDENCE_GOAL='true'; npm.cmd run build` y `npm.cmd run build:check` | TypeScript, Vite y presupuesto del bundle correctos. |
| Frontend, `$env:VITE_ENABLE_EVIDENCE_GOAL='false'; npm.cmd run build -- --outDir ../../pil02-no-goal-dist` | Build correcto. El editor de objetivo queda fuera del build con la bandera apagada. |
| Backend, `node --test test/integration/es-14-postgres.cjs` | 9/9 con `ES14_TEST_DATABASE_URL` local. Aislamiento y cifrado, primera escritura concurrente, conflicto de versión y reversión del esquema existente. |
| Backend, `npm.cmd run test:evidence:pg` | 8/8 con `ES27_TEST_DATABASE_URL` local. Incluye cifrado, concurrencia y borrado con invalidación de derivados. |
| E2E, `npm.cmd test -- evidence-goal.spec.ts evidence.spec.ts --workers=1` | 4/4 en Chromium con PostgreSQL local. PIL-02 pasó en escritorio ES y móvil EN, con cuentas sintéticas distintas. Incluye error de lectura y guardado, conflicto con cambios de otra pestaña, contexto de El Puente intacto, cierre de sesión, reanudación, revisión, confirmación, cancelación del borrado y borrado efectivo. PIL-01 pasó de nuevo en ambos tamaños. |

Para probar manualmente, reconstruir el frontend con la bandera activa y abrir `/app/evidence` en la app local descrita arriba. Guardar un objetivo y un borrador, cerrar sesión, volver a entrar, retomar el borrador, confirmarlo y luego borrarlo. Para ejecutar E2E, usar dos cuentas activas sintéticas diferentes en una base local desechable. Configurar `E2E_USER_EMAIL` y `E2E_USER_PASSWORD` para escritorio, y `E2E_PILOT_MOBILE_EMAIL` y `E2E_PILOT_MOBILE_PASSWORD` para móvil. El staging, el despliegue y la selección de participantes en un entorno compartido quedaron sin verificar.

## Diseño aprobado para PIL-03

El servicio existente de propuestas del Mapa admite referencias con citas opcionales y toma el conjunto de evidencias confirmadas de la cuenta. Para el piloto, se propone empezar en el detalle de una evidencia confirmada y enviar solo su versión seleccionada tras una autorización explícita para este propósito. El catálogo existente proporciona los nombres de las capacidades. El servidor debe comprobar que cada fragmento pertenece a esa versión y volver a validar la fuente antes de aceptar una propuesta.

```text
Detalle de la evidencia / Evidence details
  [Sugerir capacidades / Suggest skills]

  Sugerencia de IA / AI suggestion
  Capacidad + fragmento de esta evidencia
  [Editar explicación / Edit explanation]
  [Aceptar / Accept] [Rechazar / Reject]
```

Usar las tarjetas, botones y avisos de Cartografía, con una columna en móvil. Tras solicitar sugerencias, anunciar la carga y dirigir el foco al resultado o al aviso. Si falta respaldo, mostrar «No encontramos un fragmento que sustente una sugerencia» / «We found no excerpt that supports a suggestion». Para una caída del proveedor, mostrar un error reintentable. Aceptar exige una acción explícita y rechazar elimina la sugerencia de la revisión. El estado aceptado debe conservar el enlace a la versión confirmada.

La persona usuaria aprobó el permiso separado, el diseño y la referencia local provisional `PIL-03` el 3 de diciembre de 2026.

## Registro de PIL-03

La opción aparece para una evidencia manual confirmada y vigente. Autorizar el permiso `evidence_ai` no inicia un análisis. Cada solicitud posterior envía solo fragmentos de la versión elegida. El servidor excluye metas, adjuntos y campos con señales de contacto, secretos o crisis detectadas. Valida las citas literalmente y descarta racionales con números no presentes en la fuente. La revisión distingue el fragmento escrito por la persona de la propuesta de IA.

La aceptación guarda la explicación revisada y su cita, cifradas y asociadas a la versión de la evidencia. Rechazar quita la propuesta de la revisión en curso. Editar o borrar la evidencia invalida la confirmación de una versión anterior. Retirar el permiso impide nuevos análisis, invalida los tokens anteriores aunque se vuelva a autorizar y borra las capacidades aceptadas de PIL-03. Se puede retirar tanto desde el detalle como desde Mis evidencias con la lista vacía. Las evidencias se conservan al retirar el permiso.

La API reutiliza el catálogo, los límites de Claude, las comprobaciones de sesión y propietario, el historial de consentimiento y los tokens de propuesta. El permiso se vuelve a comprobar justo antes de enviar al proveedor. Si una retirada coincide con una llamada autorizada ya en curso, el retiro se serializa con la llamada. La retirada no recupera una transmisión que ya se produjo. El cifrado, la exportación al titular y el borrado utilizan el ciclo de vida de `EvidenceVersion`.

### Áreas modificadas

- Servicio y rutas en `backend/utils/evidenceCapabilities.js` y `backend/routes/evidence.js`. Consentimiento, envío al proveedor, exportación y borrado en `backend/utils/consent.js`, `backend/utils/aiClient.js`, `backend/utils/aiProposals.js`, `backend/utils/personalData.js` y `backend/utils/evidence.js`.
- El modelo `backend/EvidenceVersion.js` y la migración aditiva `backend/migrations/20261203010000-pil03-evidence-capabilities.cjs` añaden una columna cifrada nullable. La migración se verificó sobre PostgreSQL local. Su reversión elimina las decisiones de PIL-03 y queda protegida con la guarda de migraciones destructivas del repositorio.
- Interfaz en `frontend/src/evidence/CapabilityPanel.tsx`, cliente en `frontend/src/evidence/capabilitiesApi.ts`, montaje y traducción en Evidencias, y bandera `VITE_ENABLE_EVIDENCE_CAPABILITIES`, apagada por defecto.

### Comprobaciones de PIL-03

| Comando | Resultado |
| --- | --- |
| Backend, `node --require ./test/quiet-console.cjs --test --test-name-pattern 'PIL-03' test/es-28-proposals.test.cjs` | RED antes de implementar las rutas y el propósito de consentimiento. Después pasaron ambas pruebas, incluidos cita inventada, número sin respaldo, permiso independiente, versión obsoleta y fallo del proveedor. |
| E2E, `npm.cmd test -- evidence-capabilities.spec.ts --project=escritorio` y `npm.cmd test -- evidence-capabilities.spec.ts --project=movil` | RED inicial por ausencia de la pantalla. La prueba móvil también reprodujo que el permiso quedaba inaccesible tras borrar la última evidencia. |
| Backend, `npm.cmd run lint` y `npm.cmd test` | Lint correcto y 926/926. Una corrida previa detectó que el conteo de propósitos aún era el anterior. Se actualizó la prueba para exigir también el propósito nuevo. |
| Backend, `npm.cmd run test:proposals:pg`, `npm.cmd run test:owner-matrix:pg`, `npm.cmd run test:data-rights:pg` y `npm.cmd run test:rls:pg` | 6/6, 9/9, 14/14 y 8/8. Se comprobaron migración, cifrado, concurrencia, propietario, exportación, revocación y políticas. |
| Frontend, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` y `npm.cmd run build:check` | Lint correcto, 1.157/1.157, tipos, build y presupuesto correctos. Se corrigieron el constructor incompatible con la configuración de TypeScript y una coincidencia del detector estático de traducciones. |
| Frontend, `$env:VITE_ENABLE_EVIDENCE_CAPABILITIES='false'; npm.cmd run build -- --outDir ../../pil03-disabled-dist` | Compilación correcta. Se verificó que el cliente específico del permiso no quedara en el bundle desactivado. |
| E2E, `npm.cmd test -- evidence-capabilities.spec.ts evidence-goal.spec.ts evidence.spec.ts --workers=1` | 6/6 en Chromium, incluidas PIL-03 en escritorio ES y móvil EN con PostgreSQL real y Claude simulado, más regresión de PIL-01 y PIL-02. En móvil se retiró el permiso desde la lista tras borrar la última evidencia. |

Las pruebas PostgreSQL usaron `ES28_TEST_DATABASE_URL`, `ES281_TEST_DATABASE_URL`, `ES23_TEST_DATABASE_URL` y `ES117_TEST_DATABASE_URL` hacia loopback. Para validar manualmente, aplicar las migraciones de backend con `npm.cmd run db:migrate` solo sobre una base local desechable, configurar un catálogo de pruebas y compilar con `VITE_ENABLE_EVIDENCE_CAPABILITIES=true`. Crear y confirmar una evidencia manual, abrir su detalle, autorizar el permiso, pedir sugerencias, verificar que las citas aparecen en la evidencia, editar y aceptar una, rechazar otra, y retirar el permiso desde Mis evidencias. El E2E usa `E2E_PILOT_CAPABILITIES_STUB=true` únicamente con un servidor local que sustituye el SDK por respuestas sintéticas. Claude real, su retención y el comportamiento desplegado quedan por verificar en un entorno y con un presupuesto autorizados. La coincidencia literal verifica procedencia. La pertinencia de la explicación sigue requiriendo revisión humana.

## Diseño aprobado para PIL-04

Agregar **Mi perfil profesional / My professional profile** como siguiente paso desde Mis evidencias. El editor ofrece un resumen privado y una lista de afirmaciones. Al añadir una afirmación, la persona elige una capacidad que aceptó y ve el fragmento de la evidencia confirmada que la respalda. Puede cambiar la redacción y guardar. Si una fuente se borra, cambia de versión o pierde el permiso correspondiente, el perfil marca la afirmación **Requiere revisión / Needs review**.

Usar controles de Cartografía, una columna en móvil y enlaces al detalle de cada evidencia. Incluir estados de carga, vacío, guardando, guardado, error y conflicto, con foco visible. La API debe verificar propietario y referencias en cada escritura. El modelo privado necesita un contrato de versión, una decisión de exportación y una migración aditiva con reversión probada. La propuesta deja publicación, compartición y exportación de CV para el trabajo de privacidad posterior.

La persona usuaria aprobó la adaptación de Elevation Portada v7, revisó los textos ES/EN y autorizó avanzar el 3 de diciembre de 2026. Se usó `PIL-04` como referencia local.

## Registro de PIL-04

**Mi perfil profesional** se abre desde Mis evidencias y mantiene la composición aprobada, con cabecera inspirada en la portada v7, resumen editable y el panel de evidencia vinculada. La sección **Lo que sé hacer** permite añadir, editar y quitar capacidades. Cada entrada requiere elegir una capacidad previamente aceptada y escribir el texto en términos propios. El resumen queda a cargo de la persona.

El API privado sirve la versión actual, guarda con versión esperada y rechaza referencias ajenas, inventadas o sin vigencia. Un conflicto conserva el borrador en la interfaz y requiere consultar la versión guardada antes de reintentar. Un cambio de evidencia o la retirada del permiso deja la afirmación con **Requiere revisión**, conserva lo escrito y retira el fragmento de respaldo de esa vista. Volver a aceptar una capacidad tras revocar el permiso no reactiva el vínculo antiguo. La persona debe volver a vincularla.

La tabla `ProfessionalProfiles` almacena una versión cifrada por cuenta, con referencias a evidencia y capacidad. La cita se resuelve al leer y no se duplica en el perfil. El archivo de datos personales incluye el resumen y sus vínculos. El proceso vigente de borrado de cuenta elimina el perfil junto con los demás datos. La migración es aditiva y mantiene RLS y privilegios restrictivos. La reversión está protegida por la guarda común, requiere respaldar o aceptar la pérdida de los perfiles y solo se ensayó en una base de pruebas. El perfil no llama a Claude.

Áreas modificadas:

- `backend/ProfessionalProfile.js`, `backend/migrations/20261203020000-pil04-professional-profile.cjs`, `backend/utils/professionalProfile.js` y `backend/routes/professionalProfile.js` para almacenamiento, versión y API.
- Resolución de fuentes desde `backend/utils/evidenceCapabilities.js` e integración en `backend/utils/personalData.js`.
- `frontend/src/professional-profile/` para interfaz, API y textos aprobados. Entrada desde `frontend/src/pages/EvidencePages.tsx` y bandera `VITE_ENABLE_PROFESSIONAL_PROFILE`, apagada por defecto en el frontend.
- `e2e/tests/professional-profile.spec.ts` y pruebas de HTTP, exportación, migración y permisos.

### Comprobaciones de PIL-04

| Comando | Resultado |
| --- | --- |
| Backend, `node --require ./test/quiet-console.cjs --test --test-name-pattern 'PIL-04' test/es-28-proposals.test.cjs` | RED al faltar la ruta. GREEN para propietario, cita, referencia ajena, fuente obsoleta y borrador conservado. |
| Backend, `npm.cmd run lint` y `npm.cmd test` | Lint correcto y 927/927. |
| Backend, `npm.cmd run test:data-rights:pg`, `npm.cmd run test:owner-matrix:pg`, `npm.cmd run test:rls:pg` y `npm.cmd run db:drift` | 15/15, 9/9 y 8/8. Esquema y migraciones sin deriva, incluida la reaplicación en bases desechables. Se repitió la comprobación de deriva en serie tras un conflicto con los roles temporales de otra suite del mismo clúster. |
| Frontend, `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build` | Lint correcto, 1.157/1.157, tipos y build correctos tras ajustar dos comprobaciones de TypeScript. |
| Frontend, `npm.cmd run build:check` | Presupuesto del bundle correcto. |
| E2E, `npm.cmd test -- professional-profile.spec.ts evidence-capabilities.spec.ts evidence-goal.spec.ts evidence.spec.ts --workers=1` | 8/8 con Chromium, PostgreSQL local y Claude simulado durante la preparación de las capacidades. PIL-04 incluye escritorio ES y móvil EN, conflicto real entre guardados, cita persistida, fuente editada o revocada, revinculación explícita y quitar una capacidad sin borrar su evidencia. |

En PostgreSQL local desechable, aplicar las migraciones de backend y compilar con `VITE_ENABLE_EVIDENCE_GOAL=true`, `VITE_ENABLE_EVIDENCE_CAPABILITIES=true` y `VITE_ENABLE_PROFESSIONAL_PROFILE=true`. Desde Mis evidencias, confirmar una experiencia, aceptar una capacidad y abrir **Mi perfil profesional**. Guardar un resumen, añadir la capacidad y comprobar el enlace de respaldo. Editar la evidencia o retirar el permiso y recargar el perfil para ver el estado de revisión. En E2E, usar las dos cuentas sintéticas y la misma configuración de proveedor simulado de PIL-03.

## Avance de PIL-05

El perfil no tiene ruta pública ni aparece en la vista de revisores. La verificación local cubre aislamiento de cuentas, reglas PostgreSQL, descarga del propio perfil y borrado de cuenta. Los controles y resultados adicionales corresponden exclusivamente a PostgreSQL local y datos sintéticos.

| Comando | Resultado |
| --- | --- |
| `npm.cmd run test:professional-reviews:pg` con `ES175_TEST_DATABASE_URL` | 15/15. Acceso por revisor autorizado, revocación, aislamiento y registro del permiso. |
| `npm.cmd run test:resume:pg` con `ES109_TEST_DATABASE_URL` | 8/8. Histórico cifrado, aislamiento, revocación, exportación de metadatos y purga. |
| `npm.cmd run test:validation-upload:pg` con `ES99_TEST_DATABASE_URL` | 6/6. Validación del archivo, permisos de descarga y errores controlados de almacenamiento. |
| `npm.cmd run test:bridge-source-consent:pg` con `ES233_TEST_DATABASE_URL` | 11/11. Consentimiento por fuente y revocación en concurrencia. |

La suite `npm.cmd run test:data-rights:pg` (15/15) comprobó que el titular puede exportar el perfil y que la purga lo elimina. Al reintroducir su fila cifrada para simular una restauración, la cuenta eliminada siguió sin acceso. Reaplicar el borrado eliminó la fila restaurada y conservó el perfil de otra cuenta. Esta prueba ejercita el mecanismo de reaplicación sobre PostgreSQL local.

Se actualizaron los borradores en español e inglés del aviso de privacidad y de conservación y supresión en `docs/legal`. Los textos describen qué fragmentos recibe Claude cuando se solicitan sugerencias, cómo retirar el permiso y qué ocurre con el perfil. La verificación documental ES-335 pasó 10/10. Los avisos publicados quedan fuera de este cambio.

**Validación operativa pendiente.** Confirmar un entorno de pruebas con base de datos y almacenamiento privado separados de producción. El runbook `docs/DESPLIEGUE-RAILWAY.md` registra que el staging compartía Supabase con producción el 2 de noviembre de 2026. En el entorno autorizado, verificar la configuración de exportación y borrado (VF-18), el recorrido con cuentas sintéticas y la reaplicación de borrados tras restaurar un respaldo, usando un registro independiente (PC-13 y VF-17). Confirmar la retención efectiva de respaldos y logs (PC-13, PC-15), y las condiciones de uso y retención de los datos enviados a Anthropic (VF-02). Las pruebas locales usaron Claude simulado.


## Entregas del diseño v7 en la plataforma

La portada de la vista previa permite seguir un ejemplo sin cuenta. El rediseño interior usa su misma paleta, tipografía y tono, con una acción principal acorde a cada pantalla. El orden se guía por el recorrido de una persona que quiere registrar su primera evidencia y ver cómo respalda su perfil.

| Orden | Tareas | Criterio de aprobación |
| --- | --- | --- |
| 1 | Portada, inicio de sesión, registro, recuperación e invitaciones. Llevar la paleta v7 al componente compartido y aclarar el paso posterior al registro. | Una persona puede elegir entre ver el ejemplo, registrarse o entrar, entiende qué hacer al crear la cuenta y puede volver a la portada. Las rutas de recuperación e invitación muestran acciones claras ante un enlace inválido. |
| 2 | Punto de partida, panel personal y Mis evidencias. Revisar navegación y textos, priorizar Nueva evidencia y aclarar la diferencia entre borrador y confirmación. | Una persona nueva llega sola a Nueva evidencia, guarda un borrador y sabe cómo confirmarlo. |
| 3 | Detalle de evidencia, sugerencias y perfil profesional. Unificar los estados de permiso, sugerencia, aceptación, fuente y revisión. | Una persona encuentra el fragmento que respalda la sugerencia, decide y comprueba el vínculo desde su perfil. Entiende qué ocurre al retirar el permiso. |
| 4 | Mapa, conversación, diario, hojas de vida y Mis datos. Aplicar patrones compartidos, revisar estados vacíos y probar navegación entre pantallas. | Los títulos y las acciones principales explican para qué sirve cada pantalla y qué hacer después. Se verifican ambos idiomas, móvil, teclado y permisos. |
| 5 | Profesionales, facilitación, administración y junta. Levantar el inventario por rol y adaptar los componentes necesarios. | Cada rol puede completar sus tareas con la navegación y el acceso aplicables. Se prueban pantallas con y sin datos y estados de error. |
| 6 | Validación con participantes y publicación por grupos de pantallas. | QA aprueba cada grupo. El recorrido de la primera evidencia se completa sin instrucciones externas. PIL-05 conserva su validación de privacidad antes de activar nuevas funciones del piloto en producción. |

Las adaptaciones visuales se comprueban primero en la vista previa aislada. La recuperación por correo y los enlaces de invitación válidos requieren su verificación con un servicio de prueba antes del despliegue general.

### Avance de la entrega 1

El acceso v7 está publicado en la vista previa. Inicio de sesión, registro, recuperación e invitaciones usan la paleta compartida con la portada. El registro explica el siguiente paso, conserva el correo al pasar a inicio de sesión y vuelve a pedir la contraseña. Las condiciones de uso, las validaciones, la seguridad de sesión y el proceso del servidor siguen el contrato existente.

Pasaron 28 pruebas locales de acceso, términos, recuperación y escena. También se comprobaron lint y build. En la copia publicada se probaron con cuentas ficticias el registro, los errores de campos, el inicio de sesión, Tu punto de partida y Nueva evidencia en escritorio ES y móvil EN. La evaluación automática de accesibilidad del registro no detectó infracciones en esas dos configuraciones. Se verificaron el formulario de recuperación y una invitación inválida. Quedan pendientes la entrega de correo, el restablecimiento desde un enlace recibido y una invitación válida con un servicio de prueba.

Para la entrega 2, el panel hoy muestra el acceso a Mis evidencias al final del contenido. El diseño de esa entrega debe priorizar un acceso visible desde el inicio del panel y explicitar qué ocurre al guardar un borrador y al confirmar una evidencia.


### Seguimiento en Jira y reanudación

| Épica | Actividades |
| --- | --- |
| ES-427 · Portada pública y acceso | ES-433 integra la portada y el acceso con el repositorio. ES-434 valida recuperación por correo e invitación válida. |
| ES-428 · De la primera evidencia al perfil | ES-430 hace visible Nueva evidencia. ES-431 aclara borradores y confirmación. ES-432 cubre sugerencias y respaldo en el perfil. |
| ES-429 · Espacio personal y pantallas por rol | ES-435 adapta el resto del espacio personal. ES-436 adapta pantallas por rol. ES-437 cubre validación y publicación por etapas. ES-438 conserva los pendientes de privacidad de PIL-05. |

Para reanudar, tomar ES-430, en Por hacer y con prioridad alta al 3 de diciembre de 2026. El criterio es encontrar Nueva evidencia desde el inicio del panel y guardar el primer borrador sin ayuda.

La portada oficial del repositorio usa `VITE_ENABLE_LANDING_V7`. La variante validada en el entorno aislado y el acceso con su paleta usan `VITE_ENABLE_DAWN_LANDING`. La portada oficial tiene prioridad si se activan ambas. ES-433 sigue abierta para conciliar la versión oficial con lo validado en la vista previa y acordar la puesta en producción. El pendiente de enlaces legales y título de la portada oficial está en ES-426. El material de demostración y el proveedor simulado del servicio aislado pertenecen a la configuración de ese entorno.
