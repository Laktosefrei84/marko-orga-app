-- Marko Orga – komplette Einrichtung. Einmal im Supabase SQL-Editor ausführen (alles markieren → Run).
-- Kann gefahrlos mehrfach ausgeführt werden.

-- 1) Alle Einträge (Termine, To-Dos, Notizen, E-Mails, PDF-Infos, Einstellungen) in einer Tabelle
create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  id         text    not null,
  kind       text    not null,                -- item | mail | doc | setting
  data       jsonb   not null default '{}'::jsonb,
  updated_at bigint  not null,                -- Zeitstempel vom Handy (ms), neuester Stand gewinnt
  deleted    boolean not null default false,
  primary key (user_id, id)
);
create index if not exists records_user_updated on public.records (user_id, updated_at);
alter table public.records enable row level security;

-- Jeder sieht und ändert nur seine eigenen Einträge
drop policy if exists "eigene lesen" on public.records;
drop policy if exists "eigene anlegen" on public.records;
drop policy if exists "eigene ändern" on public.records;
drop policy if exists "eigene löschen" on public.records;
create policy "eigene lesen"   on public.records for select to authenticated using (user_id = auth.uid());
create policy "eigene anlegen" on public.records for insert to authenticated with check (user_id = auth.uid());
create policy "eigene ändern"  on public.records for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "eigene löschen" on public.records for delete to authenticated using (user_id = auth.uid());

-- 2) Dateien (Fotos, Sprachnotizen, PDFs) – privater Speicher, je Nutzer ein eigener Ordner
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)       -- max. 50 MB pro Datei
on conflict (id) do update set public = false;

drop policy if exists "eigene Dateien lesen" on storage.objects;
drop policy if exists "eigene Dateien anlegen" on storage.objects;
drop policy if exists "eigene Dateien ändern" on storage.objects;
drop policy if exists "eigene Dateien löschen" on storage.objects;
create policy "eigene Dateien lesen"   on storage.objects for select to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Dateien anlegen" on storage.objects for insert to authenticated with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Dateien ändern"  on storage.objects for update to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Dateien löschen" on storage.objects for delete to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3) Wachhalten (für den täglichen Abruf aus GitHub)
create table if not exists public.keepalive (id int primary key default 1, last_ping timestamptz not null default now(), constraint one_row check (id = 1));
alter table public.keepalive enable row level security;
insert into public.keepalive (id) values (1) on conflict (id) do nothing;
create or replace function public.keepalive() returns timestamptz
language sql security definer set search_path = public as $$
  update public.keepalive set last_ping = now() where id = 1 returning last_ping;
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
