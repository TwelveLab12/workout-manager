-- Séances synchronisées (ADR 0010).
--
-- Une séance est une ligne : le document complet (`Workout` du domaine) est dans `data`, les
-- colonnes autour servent à l'indexer, à résoudre les conflits et à lire de façon incrémentale.
-- Les identifiants sont des UUID générés par l'application, avant tout envoi.

create table public.workouts (
  -- La clé commence par l'utilisateur : deux comptes peuvent avoir le même identifiant de séance
  -- (import d'une même sauvegarde) sans jamais se gêner.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  date date not null,
  data jsonb not null,
  created_at timestamptz not null,
  -- Horloge de l'appareil qui a écrit : elle départage deux écritures concurrentes (la plus
  -- récente gagne, voir `workouts_guard`).
  updated_at timestamptz not null,
  -- Suppression logique : la ligne reste pour que les autres appareils apprennent la suppression.
  deleted_at timestamptz,
  -- Horloge du serveur, attribuée à chaque écriture : curseur de la lecture incrémentale. Elle
  -- n'est pas celle des appareils, donc un appareil dont l'heure est fausse ne peut pas la fausser.
  synced_at timestamptz not null default clock_timestamp(),

  primary key (user_id, id),

  -- Le document et les colonnes ne peuvent pas se contredire : une ligne dont `data` dit autre
  -- chose que ses colonnes serait lue différemment selon l'appareil.
  constraint workouts_data_is_workout check (
    jsonb_typeof(data) = 'object'
    and jsonb_typeof(data -> 'items') = 'array'
    and data ->> 'id' = id::text
    and data ->> 'date' = date::text
    and (data ->> 'createdAt')::timestamptz = created_at
    and (data ->> 'updatedAt')::timestamptz = updated_at
    and coalesce((data ->> 'deletedAt')::timestamptz, 'infinity') = coalesce(deleted_at, 'infinity')
  ),
  -- Une séance d'entraînement tient largement en 1 Mo : au-delà, c'est une erreur ou un abus.
  constraint workouts_data_size check (pg_column_size(data) <= 1048576)
);

comment on table public.workouts is
  'Séances d''entraînement synchronisées, une ligne par séance (document JSONB). ADR 0010.';

-- Lecture incrémentale : « tout ce qui a changé depuis mon dernier passage ».
create index workouts_user_synced_at_idx on public.workouts (user_id, synced_at);
-- Liste des séances vivantes, de la plus récente à la plus ancienne.
create index workouts_user_date_idx on public.workouts (user_id, date desc) where deleted_at is null;

-- Garde-fou côté serveur, quel que soit le client :
--  * une écriture n'est appliquée que si elle est plus récente que la ligne en place ;
--  * le propriétaire d'une ligne ne change jamais ;
--  * `synced_at` est toujours posé par le serveur.
-- Pour un `insert ... on conflict do update`, renvoyer `null` ignore la mise à jour sans erreur.
create function public.workouts_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'Le propriétaire d''une séance ne peut pas changer.' using errcode = '42501';
    end if;
    if new.updated_at <= old.updated_at then
      return null;
    end if;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.workouts_guard() from public, anon, authenticated;

create trigger workouts_guard
  before insert or update on public.workouts
  for each row execute function public.workouts_guard();

-- Sécurité par ligne : chacun ne voit et n'écrit que ses séances, sans exception.
alter table public.workouts enable row level security;

-- Droits explicites (les projets récents n'exposent plus les nouvelles tables d'office) : aucun
-- pour les visiteurs non connectés, les quatre opérations pour un compte, filtrées par la RLS.
revoke all on table public.workouts from public, anon;
grant select, insert, update, delete on table public.workouts to authenticated;

-- `(select auth.uid())` : évalué une fois par requête et non par ligne.
create policy workouts_select on public.workouts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy workouts_insert on public.workouts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy workouts_update on public.workouts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Suppression définitive : réservée à la purge d'un compte ; l'application supprime logiquement.
create policy workouts_delete on public.workouts
  for delete to authenticated
  using ((select auth.uid()) = user_id);
