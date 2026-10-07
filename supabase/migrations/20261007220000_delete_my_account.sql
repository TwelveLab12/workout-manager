-- Droit à l'effacement : un compte supprime son propre compte, et avec lui ses séances (la clé
-- étrangère de `workouts.user_id` est en `on delete cascade`, voir la migration des séances).
--
-- Un navigateur n'a que la clé publique : il ne peut pas supprimer un utilisateur par l'API
-- d'administration. Cette fonction s'exécute avec les droits de son propriétaire (`security definer`)
-- mais ne supprime jamais que l'appelant, identifié par sa session.

create function public.delete_my_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Il faut être connecté pour supprimer son compte.' using errcode = '28000';
  end if;
  delete from auth.users where id = caller;
end;
$$;

comment on function public.delete_my_account() is
  'Supprime le compte de l''appelant et, par cascade, ses séances. ADR 0013.';

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
