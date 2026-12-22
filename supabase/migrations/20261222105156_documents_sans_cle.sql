-- Un document sans `id`, `date`, `items`, `createdAt` ou `updatedAt` est refusé (#266).
--
-- Une contrainte CHECK est satisfaite quand son expression vaut NULL. Avec `=`, une clé absente du
-- document donnait NULL : la ligne passait. `is not distinct from` donne toujours vrai ou faux.
--
-- `deletedAt` ne change pas : ses deux `coalesce` ne donnent jamais NULL, et un document sans cette
-- clé est une ligne non supprimée.
--
-- Chaque `alter table` remplace sa contrainte d'un bloc et vérifie les lignes déjà en place : si une
-- seule est refusée, la migration échoue et l'ancienne contrainte reste.

alter table public.workouts
  drop constraint workouts_data_is_workout,
  add constraint workouts_data_is_workout check (
    jsonb_typeof(data) = 'object'
    and jsonb_typeof(data -> 'items') is not distinct from 'array'
    and data ->> 'id' is not distinct from id::text
    and data ->> 'date' is not distinct from date::text
    and (data ->> 'createdAt')::timestamptz is not distinct from created_at
    and (data ->> 'updatedAt')::timestamptz is not distinct from updated_at
    and coalesce((data ->> 'deletedAt')::timestamptz, 'infinity') = coalesce(deleted_at, 'infinity')
  );

alter table public.library_items
  drop constraint library_items_data_is_item,
  add constraint library_items_data_is_item check (
    jsonb_typeof(data) = 'object'
    and data ->> 'id' is not distinct from id::text
    and (data ->> 'createdAt')::timestamptz is not distinct from created_at
    and (data ->> 'updatedAt')::timestamptz is not distinct from updated_at
    and coalesce((data ->> 'deletedAt')::timestamptz, 'infinity') = coalesce(deleted_at, 'infinity')
  );
