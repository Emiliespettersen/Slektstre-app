-- =============================================================
--  Database for Emilies Slektstre
--  Lim inn hele fila i Supabase: SQL Editor -> New query -> Run
--  (Det er trygt å kjøre den på nytt; den sletter ingenting.)
-- =============================================================

-- ---------- Tabeller ----------

-- Et slektstre. Hver bruker kan ha flere trær.
create table if not exists trees (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  share_code  text not null unique,          -- koden du deler med familien
  owner_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- Hvem som har tilgang til hvilket tre.
create table if not exists tree_members (
  tree_id    uuid not null references trees(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'editor',  -- 'owner' eller 'editor'
  email      text,                             -- bare for å vise hvem som er med
  joined_at  timestamptz not null default now(),
  primary key (tree_id, user_id)
);

-- En person i treet.
-- Barn finner vi ved å se etter personer som har deg som parent1 eller parent2.
create table if not exists persons (
  id          uuid primary key default gen_random_uuid(),
  tree_id     uuid not null references trees(id) on delete cascade,
  first_name  text not null,
  middle_name text,
  last_name   text,
  gender      text,                      -- 'female', 'male' eller null
  birth_date  text,                      -- '1976', '1976-08' eller '1976-08-29'
  death_date  text,
  birth_place text,
  notes       text,
  photo       text,                      -- bildet lagret som en liten base64-tekst
  parent1_id  uuid references persons(id) on delete set null,
  parent2_id  uuid references persons(id) on delete set null,
  spouse_id   uuid references persons(id) on delete set null,   -- partneren
  partner_type text default 'married',  -- 'married' (gift), 'cohabitant' (samboer) eller 'dating' (kjæreste)
  ex_partner_ids uuid[] not null default '{}',  -- de personen er skilt fra (kan være flere)
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists persons_tree_idx on persons(tree_id);

-- Oppdateringer for databaser som ble laget med en eldre versjon av denne fila
alter table persons add column if not exists middle_name text;
alter table persons add column if not exists partner_type text default 'married';
alter table persons add column if not exists ex_partner_ids uuid[] not null default '{}';
alter table persons alter column birth_date type text using birth_date::text;
alter table persons alter column death_date type text using death_date::text;

-- ---------- Hjelpefunksjon ----------

-- Er innlogget bruker med i dette treet?
create or replace function is_tree_member(t uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from tree_members where tree_id = t and user_id = auth.uid()
  );
$$;

-- ---------- Funksjoner appen kaller (RPC) ----------

-- Lag et nytt tre med en tilfeldig delingskode, og gjør deg til eier.
create or replace function create_tree(tree_name text)
returns trees
language plpgsql security definer set search_path = public
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code  text;
  new_tree trees;
begin
  if auth.uid() is null then
    raise exception 'Du må være logget inn';
  end if;

  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from trees where share_code = code);
  end loop;

  insert into trees (name, share_code, owner_id)
  values (tree_name, code, auth.uid())
  returning * into new_tree;

  insert into tree_members (tree_id, user_id, role, email)
  values (new_tree.id, auth.uid(), 'owner', auth.email());

  return new_tree;
end;
$$;

-- Bli med i et tre ved å skrive inn delingskoden.
create or replace function join_tree(code text)
returns trees
language plpgsql security definer set search_path = public
as $$
declare
  found trees;
begin
  if auth.uid() is null then
    raise exception 'Du må være logget inn';
  end if;

  select * into found from trees where share_code = upper(trim(code));
  if found.id is null then
    raise exception 'Fant ikke noe tre med den koden';
  end if;

  insert into tree_members (tree_id, user_id, role, email)
  values (found.id, auth.uid(), 'editor', auth.email())
  on conflict (tree_id, user_id) do nothing;

  return found;
end;
$$;

-- ---------- Sikkerhet (Row Level Security) ----------
-- Bare medlemmer av et tre kan se og endre personene i det.

alter table trees        enable row level security;
alter table tree_members enable row level security;
alter table persons      enable row level security;

drop policy if exists "medlemmer ser treet" on trees;
create policy "medlemmer ser treet" on trees
  for select using (is_tree_member(id));

drop policy if exists "eier endrer treet" on trees;
create policy "eier endrer treet" on trees
  for update using (owner_id = auth.uid());

drop policy if exists "eier sletter treet" on trees;
create policy "eier sletter treet" on trees
  for delete using (owner_id = auth.uid());

drop policy if exists "medlemmer ser hverandre" on tree_members;
create policy "medlemmer ser hverandre" on tree_members
  for select using (is_tree_member(tree_id));

drop policy if exists "forlat eller fjern medlem" on tree_members;
create policy "forlat eller fjern medlem" on tree_members
  for delete using (
    user_id = auth.uid()
    or exists (select 1 from trees where id = tree_id and owner_id = auth.uid())
  );

drop policy if exists "medlemmer leser personer" on persons;
create policy "medlemmer leser personer" on persons
  for select using (is_tree_member(tree_id));

drop policy if exists "medlemmer legger til personer" on persons;
create policy "medlemmer legger til personer" on persons
  for insert with check (is_tree_member(tree_id));

drop policy if exists "medlemmer endrer personer" on persons;
create policy "medlemmer endrer personer" on persons
  for update using (is_tree_member(tree_id));

drop policy if exists "medlemmer sletter personer" on persons;
create policy "medlemmer sletter personer" on persons
  for delete using (is_tree_member(tree_id));

-- ---------- Tilgang for innloggede brukere ----------
-- Nye Supabase-prosjekter gir ikke automatisk tilgang til tabeller.
-- Reglene over bestemmer HVILKE rader du får se; dette gir lov til å bruke tabellene i det hele tatt.
grant select, insert, update, delete on trees, tree_members, persons to authenticated;
grant execute on function is_tree_member(uuid), create_tree(text), join_tree(text) to authenticated;

-- ---------- Sanntid ----------
-- Gjør at endringer fra andre dukker opp med en gang uten å laste siden på nytt.
do $$
begin
  alter publication supabase_realtime add table persons;
exception when duplicate_object then null;
end $$;
