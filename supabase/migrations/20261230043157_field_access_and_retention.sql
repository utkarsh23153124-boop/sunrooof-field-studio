-- Existing data belongs to the original company. New staff must have an
-- explicit company. Never recycle a staff identity between companies.
begin;
alter table public.field_staff add column company text not null default 'sunrooof'
  check(company ~ '^[a-z0-9][a-z0-9_-]{0,63}$'), add column revoked_at timestamptz;
alter table public.field_staff alter column company drop default;
alter table public.field_rooms add column company text not null default 'sunrooof';
create index field_company_rooms on public.field_rooms(company,updated_at desc);

create function field_private.staff_change() returns trigger language plpgsql set search_path='' as $$
begin
  if new.company <> old.company or new.email <> old.email then
    raise exception 'Provision a separate identity for a new company or email';
  end if;
  if not new.enabled or old.enabled is distinct from new.enabled or new.role <> old.role then
    new.revoked_at=clock_timestamp();
  end if;
  return new;
end $$;
create trigger field_revoke before update on public.field_staff
  for each row execute function field_private.staff_change();

-- A signed-in admin may read their own role before second-factor verification.
-- No other staff, room, file or history access is granted by this helper.
create function field_private.member() returns text language sql stable security definer set search_path='' as $$
 select s.email from public.field_staff s join auth.users u on lower(u.email)=s.email
 join auth.sessions a on a.user_id=u.id and a.id::text=auth.jwt()->>'session_id'
 where u.id=auth.uid() and u.email_confirmed_at is not null and s.enabled and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())
 and (a.not_after is null or a.not_after>now())
 and (s.revoked_at is null or a.created_at>s.revoked_at)
$$;
create or replace function field_private.identity() returns text language sql stable security definer set search_path='' as $$
 select email from public.field_staff where email=field_private.member()
 and (role<>'admin' or auth.jwt()->>'aal'='aal2')
$$;
create function field_private.company() returns text language sql stable security definer set search_path='' as $$
 select company from public.field_staff where email=field_private.identity()
$$;
revoke execute on function field_private.member(),field_private.company(),field_private.staff_change() from public,anon,authenticated;
grant execute on function field_private.member(),field_private.company() to authenticated;
alter table public.field_rooms alter column company set default field_private.company();
alter policy own_profile on public.field_staff using (
 email=(select field_private.member()) or
 ((select field_private.staff_role())='admin' and company=(select field_private.company())));
create policy company_scope on public.field_rooms as restrictive for all to authenticated
 using (company=(select field_private.company())) with check (company=(select field_private.company()));

-- Room history, media records and private storage already require room visibility.
create function field_private.same_company() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.company<>old.company then raise exception 'Room company is fixed'; end if;
 if new.designer is not null and not exists(select 1 from public.field_staff s
    where s.email=new.designer and s.company=new.company and s.enabled and s.role='designer')
 then raise exception 'Choose an active designer from this company'; end if;
 return new;
end $$;
revoke execute on function field_private.same_company() from public,anon,authenticated;
create trigger field_company_assignment before insert or update of designer,company on public.field_rooms
 for each row execute function field_private.same_company();

-- Admins may schedule removal with a cooling-off period or cancel before
-- collection. Only the separate operator process can remove stored bytes.
alter table public.field_media add column delete_after timestamptz,
 add column legal_hold boolean not null default false, add column deleting_at timestamptz;
create index field_media_due on public.field_media(delete_after) where delete_after is not null;
grant update(delete_after) on public.field_media to authenticated;
create policy schedule_media_removal on public.field_media for update to authenticated
 using ((select field_private.staff_role())='admin' and not legal_hold and deleting_at is null
    and exists(select 1 from public.field_rooms r where r.id=room_id))
 with check ((select field_private.staff_role())='admin' and not legal_hold and deleting_at is null
    and (delete_after is null or delete_after>=now()+interval '6 days')
    and exists(select 1 from public.field_rooms r where r.id=room_id));
create table field_private.removal_log (
 media_id uuid primary key, room_id uuid not null, removed_at timestamptz not null default now(), bytes bigint not null
);
create function field_private.removal_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if old.deleting_at is not null and (new.legal_hold or new.delete_after is distinct from old.delete_after
     or new.deleting_at is distinct from old.deleting_at) then raise exception 'Removal already in progress'; end if;
 if new.deleting_at is not null and (new.legal_hold or new.delete_after is null or new.delete_after>now())
 then raise exception 'File not eligible for removal'; end if;
 return new;
end $$;
revoke execute on function field_private.removal_guard() from public,anon,authenticated;
create trigger field_removal_guard before update on public.field_media for each row execute function field_private.removal_guard();
create function field_private.log_removal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into field_private.removal_log(media_id,room_id,bytes) values(old.id,old.room_id,old.bytes);
 return old;
end $$;
revoke execute on function field_private.log_removal() from public,anon,authenticated;
create trigger field_log_removal after delete on public.field_media for each row execute function field_private.log_removal();
grant select on public.field_rooms,public.field_history,public.field_media to service_role;
grant update(deleting_at),delete on public.field_media to service_role;
commit;
