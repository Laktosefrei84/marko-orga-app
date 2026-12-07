-- Einmal im Supabase SQL-Editor ausführen.
-- Kleine Tabelle + Funktion, die der tägliche Abruf aufruft. Sie verrät keine Daten.
create table if not exists public.keepalive (id int primary key default 1, last_ping timestamptz not null default now(), constraint one_row check (id = 1));
alter table public.keepalive enable row level security;   -- niemand kann die Tabelle direkt lesen oder schreiben
insert into public.keepalive (id) values (1) on conflict (id) do nothing;
create or replace function public.keepalive() returns timestamptz
language sql security definer set search_path = public as $$
  update public.keepalive set last_ping = now() where id = 1 returning last_ping;
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
