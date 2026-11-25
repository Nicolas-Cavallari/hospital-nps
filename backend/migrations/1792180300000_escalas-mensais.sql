-- Up Migration
-- Importações mensais de equipes por setor, data e turno. O histórico é preservado.
alter table public.teams
  add constraint teams_id_sector_shift_key unique (id, sector_id, shift_id);

create table public.schedule_imports (
  id uuid primary key default gen_random_uuid(),
  sector_id uuid not null references public.sectors(id) on delete restrict,
  reference_month date not null check (extract(day from reference_month) = 1),
  original_filename text not null,
  record_count integer not null check (record_count > 0),
  imported_by uuid not null references public.users(id) on delete restrict,
  imported_at timestamptz not null default now(),
  constraint schedule_imports_id_sector_key unique (id, sector_id)
);
create index schedule_imports_sector_month_idx
  on public.schedule_imports(sector_id, reference_month, imported_at desc);

create table public.schedule_import_entries (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null,
  sector_id uuid not null,
  work_date date not null,
  shift_id uuid not null references public.shifts(id) on delete restrict,
  team_id uuid not null,
  constraint schedule_entries_unique_date_shift unique (import_id, work_date, shift_id),
  constraint schedule_entries_import_sector_fk foreign key (import_id, sector_id)
    references public.schedule_imports(id, sector_id) on delete cascade,
  constraint schedule_entries_team_fk foreign key (team_id, sector_id, shift_id)
    references public.teams(id, sector_id, shift_id) on delete restrict
);
create index schedule_entries_lookup_idx
  on public.schedule_import_entries(sector_id, work_date, shift_id);

alter table public.schedule_imports enable row level security;
alter table public.schedule_import_entries enable row level security;

-- Down Migration
drop table public.schedule_import_entries;
drop table public.schedule_imports;
alter table public.teams drop constraint teams_id_sector_shift_key;
