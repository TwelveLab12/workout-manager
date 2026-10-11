-- Bibliothèque d'exercices et réglages de l'utilisateur, synchronisés (ADR 0035).
--
-- Même forme que les séances (ADR 0010) : une ligne par document, le document complet dans `data`,
-- les colonnes autour servent à résoudre les conflits et à lire de façon incrémentale. Deux sortes de
-- documents : `exercise` (un exercice de la bibliothèque, supprimé logiquement quand on le retire) et
-- `settings` (un seul par compte : réglages par défaut et matériel).

create table public.library_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('exercise', 'settings')),
  data jsonb not null,
  created_at timestamptz not null,
  -- Horloge de l'appareil qui a écrit : la plus récente gagne (voir `library_items_guard`).
  updated_at timestamptz not null,
  -- Suppression logique : la ligne reste pour que les autres appareils apprennent la suppression.
  deleted_at timestamptz,
  -- Horloge du serveur, attribuée à chaque écriture : curseur de la lecture incrémentale.
  synced_at timestamptz not null default clock_timestamp(),

  primary key (user_id, id),

  constraint library_items_data_is_item check (
    jsonb_typeof(data) = 'object'
    and data ->> 'id' = id::text
    and (data ->> 'createdAt')::timestamptz = created_at
    and (data ->> 'updatedAt')::timestamptz = updated_at
    and coalesce((data ->> 'deletedAt')::timestamptz, 'infinity') = coalesce(deleted_at, 'infinity')
  ),
  -- Le document de réglages est unique par compte : son identifiant est fixe.
  constraint library_items_settings_id check (
    (kind = 'settings') = (id = '00000000-0000-4000-8000-000000000001'::uuid)
  ),
  constraint library_items_data_size check (pg_column_size(data) <= 262144)
);

comment on table public.library_items is
  'Exercices de l''utilisateur et document de réglages, synchronisés. ADR 0035.';

create index library_items_user_synced_at_idx on public.library_items (user_id, synced_at);

-- Garde-fou côté serveur, comme `workouts_guard` : la plus récente écriture l'emporte, le
-- propriétaire et la sorte d'une ligne ne changent jamais, `synced_at` est posé par le serveur.
create function public.library_items_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'Le propriétaire d''un document ne peut pas changer.' using errcode = '42501';
    end if;
    if new.kind <> old.kind then
      raise exception 'La sorte d''un document ne peut pas changer.' using errcode = '23514';
    end if;
    if new.updated_at <= old.updated_at then
      return null;
    end if;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.library_items_guard() from public, anon, authenticated;

create trigger library_items_guard
  before insert or update on public.library_items
  for each row execute function public.library_items_guard();

alter table public.library_items enable row level security;

revoke all on table public.library_items from public, anon;
grant select, insert, update, delete on table public.library_items to authenticated;

create policy library_items_select on public.library_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy library_items_insert on public.library_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy library_items_update on public.library_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Suppression définitive : réservée à la purge d'un compte (cascade) ; l'application supprime logiquement.
create policy library_items_delete on public.library_items
  for delete to authenticated
  using ((select auth.uid()) = user_id);
