# Catálogo de cargos y competencias `esm_*` (ES-465)

Cargos de Colombia, competencias y niveles que entregó Alejo en su respaldo del 23-nov-2026. **Borrador editorial**: nada está revisado por una persona experta.

## Qué trae (15 tablas, solo lectura)

6 cargos (`esm_occupations` + `esm_occupation_i18n`, ES/EN), 52 competencias (`esm_competencies`, `esm_competency_i18n`), escala `esm_practice_v1` de 4 niveles y 416 descriptores de nivel (208 ES + 208 EN), 15 tareas con 59 mapeos a competencias, 22 requisitos (con frecuencia y tamaño de muestra), 12 anuncios de muestra con 34 competencias y 41 evidencias de tareas, 12 observaciones y 5 fuentes.

## Qué NO trae (decisión de Mauricio/Infra, ES-465)

- Ningún dato de personas ni de otras tablas del respaldo (solo `esm_*`).
- **Salario**: ninguna columna `salary_*` ni montos. **Empleador**: ni `employer_name` ni `employer_confidential`.
- Las 4 tablas del marco ESCO/O*NET (`esm_frameworks`, `esm_framework_versions`, `esm_source_concepts`, `esm_occupation_mapping_assessments`). Por eso `esm_sources.version_id` es texto sin clave foránea.

## Los anuncios son una muestra, no el mercado

Los 12 anuncios son una muestra intencional (`sample_is_purposive`, `not_market_prevalence`). Una mención en un anuncio no mide el nivel de una persona. No usar conteos como porcentajes de mercado.

## Cómo se aplica

- Migración `backend/migrations/20261215010000-es465-esm-catalog.cjs`: crea las tablas (`IF NOT EXISTS`) y carga `backend/migrations/data/es465-esm-catalog.json` con `ON CONFLICT DO NOTHING`. Repetirla no duplica ni pisa ediciones. `npm run db:migrate`.
- Reversa: `ALLOW_DESTRUCTIVE_MIGRATION=true npm run db:migrate:undo` quita solo las 15 tablas `esm_*` (no con `NODE_ENV=production`).
- Lectura: `GET /api/esm/occupations` y `GET /api/esm/occupations/:id` (requiere sesión). Sin pantalla (otro ticket, con puerta de diseño).

## Regenerar los datos (solo equipo técnico)

El respaldo contiene datos personales de otro producto y **no se versiona**. Se extraen solo los bloques `COPY public.esm_*` a una carpeta nueva fuera del repo y se corre:

```
node scripts/esmBuildSeed.cjs <carpeta con los esm_*.copy> [salida.json]
```

El generador lee solo las 15 tablas y columnas permitidas y se niega a escribir si encuentra un correo.

## Pruebas

`node --test test/es-465-esm-seed.test.cjs` (sin base) y `npm run test:esm:pg` con `ES465_TEST_DATABASE_URL` (Postgres real).
