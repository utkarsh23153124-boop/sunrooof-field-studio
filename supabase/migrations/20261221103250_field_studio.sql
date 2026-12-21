-- Dedicated Field Studio project only. Add the first approved email as postgres.
begin;
create schema if not exists field_private;
revoke all on schema field_private from public, anon, authenticated;
grant usage on schema field_private to authenticated;

create table public.field_staff (
 email text primary key check (email = lower(trim(email)) and position('@' in email)>1),
 role text not null check (role in ('admin','surveyor','designer')),
 enabled boolean not null default true
);
create table public.field_rooms (
 id uuid primary key,
 owner_id uuid not null default auth.uid() references auth.users(id),
 designer text references public.field_staff(email),
 title text not null check (length(trim(title)) between 1 and 64),
 document json not null check (json_typeof(document->'actions') is not distinct from 'array'
    and json_array_length(document->'actions') between 1 and 2000 and octet_length(document::text)<=2000000),
 revision integer not null default 1 check(revision>0),
 mutation uuid not null,
 updated_at timestamptz not null default now()
);
create index field_owner on public.field_rooms(owner_id);
create index field_designer on public.field_rooms(designer);
create index field_recent on public.field_rooms(updated_at desc);
create table public.field_history (
 room_id uuid not null references public.field_rooms(id),
 revision integer not null,
 title text not null,
 document json not null,
 updated_at timestamptz not null,
 primary key(room_id,revision)
);

alter table public.field_rooms enable row level security;
alter table public.field_history enable row level security;
alter table public.field_staff enable row level security;
revoke all on public.field_rooms, public.field_history, public.field_staff from public, anon, authenticated;
grant select on public.field_rooms, public.field_history, public.field_staff to authenticated;
grant insert(id,title,document,mutation),update(title,document,revision,mutation) on public.field_rooms to authenticated;

-- Validate membership on every request against the live, confirmed identity.
create function field_private.identity() returns text language sql stable security definer set search_path=''
as $$
 select lower(u.email) from auth.users u join public.field_staff s on s.email=lower(u.email)
 where u.id=auth.uid() and u.email_confirmed_at is not null and s.enabled and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())
$$;
create function field_private.staff_role() returns text language sql stable security definer set search_path=''
as $$select role from public.field_staff where email=field_private.identity()$$;
create function field_private.approved_signup() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from public.field_staff where email=lower(new.email) and enabled)
 then raise exception 'Registration is restricted to approved staff'; end if;
 return new;
end
$$;
create trigger field_signup before insert on auth.users for each row execute function field_private.approved_signup();

create policy own_profile on public.field_staff for select to authenticated
 using(email=(select field_private.identity()) or (select field_private.staff_role())='admin');
create policy create_room on public.field_rooms for insert to authenticated
 with check(owner_id=(select auth.uid()) and (select field_private.staff_role()) in ('admin','surveyor','designer'));
create policy read_room on public.field_rooms for select to authenticated
 using((select field_private.staff_role())='admin' or
   (owner_id=(select auth.uid()) and (select field_private.identity()) is not null) or
   (designer=(select field_private.identity()) and (select field_private.staff_role())='designer'));
create policy edit_room on public.field_rooms for update to authenticated
 using((select field_private.staff_role())='admin' or
   (owner_id=(select auth.uid()) and (select field_private.identity()) is not null) or
   (designer=(select field_private.identity()) and (select field_private.staff_role())='designer'));
create policy read_history on public.field_history for select to authenticated
 using(exists(select 1 from public.field_rooms where id=room_id));

create function field_private.version_room() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.revision<>old.revision+1 or new.mutation=old.mutation then
   raise exception 'Room revision conflict' using errcode='40001';
 end if;
 if new.designer is distinct from old.designer and new.designer is not null and not exists(
   select 1 from public.field_staff where email=new.designer and role='designer' and enabled)
 then raise exception 'Choose an active designer'; end if;
 insert into public.field_history values(old.id,old.revision,old.title,old.document,old.updated_at);
 delete from public.field_history where room_id=old.id and revision<new.revision-5;
 new.updated_at=clock_timestamp();
 return new;
end
$$;
create trigger field_version before update on public.field_rooms for each row execute function field_private.version_room();
revoke execute on all functions in schema field_private from public,anon,authenticated;
grant execute on function field_private.identity(),field_private.staff_role() to authenticated;
commit;
