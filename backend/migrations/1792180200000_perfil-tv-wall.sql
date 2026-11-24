-- Up Migration
-- Perfil dedicado ao painel TV Wall: só pode acessar a API agregada do painel.
alter table public.users drop constraint users_role_valid;
alter table public.users add constraint users_role_valid
  check (role in ('super_admin', 'gestor', 'ouvidoria', 'tv_wall'));

-- Down Migration
do $$
begin
  if exists (select 1 from public.users where role = 'tv_wall') then
    raise exception 'Desative ou remova as contas TV Wall antes de reverter esta migração.';
  end if;
end;
$$;
alter table public.users drop constraint users_role_valid;
alter table public.users add constraint users_role_valid
  check (role in ('super_admin', 'gestor', 'ouvidoria'));
