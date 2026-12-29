-- Immutable site records. Only publish a record after the file has uploaded.
begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('field-media','field-media',false,4194304,array['application/octet-stream']);

create table public.field_media (
  id uuid primary key,
  room_id uuid not null references public.field_rooms(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  captured_at timestamptz not null,
  target text not null check(length(target) between 1 and 110),
  label text not null check(length(label) between 1 and 160),
  position text not null check(length(position)<=600),
  fingerprint text not null check(length(fingerprint)<=64),
  kind text not null,
  note text not null check(length(note)<=1000),
  mime text not null,
  bytes integer not null check(bytes between 0 and 262144000),
  hashes text[] not null,
  check ((kind='note' and mime='' and bytes=0 and length(trim(note))>0)
    or (bytes>0 and ((kind='photo' and mime in ('image/jpeg','image/png','image/webp'))
      or (kind='video' and mime in ('video/mp4','video/quicktime','video/webm'))
      or (kind='audio' and mime in ('audio/mp4','audio/webm','audio/ogg','audio/wav','audio/mpeg','audio/aac'))))),
  check(cardinality(hashes)=(bytes+4194303)/4194304 and pg_column_size(hashes)<8192)
);
create index field_media_room on public.field_media(room_id,created_at desc);
alter table public.field_media enable row level security;
revoke all on public.field_media from public, anon, authenticated;
grant select, insert(id,room_id,captured_at,target,label,position,fingerprint,kind,note,mime,bytes,hashes)
  on public.field_media to authenticated;

-- Inherit current room membership including designer reassignment and disabled staff.
create policy read_site_record on public.field_media for select to authenticated
  using (exists(select 1 from public.field_rooms r where r.id=room_id));
create policy add_site_record on public.field_media for insert to authenticated
  with check (created_by=(select auth.uid()) and
    (select field_private.staff_role()) in ('admin','surveyor') and
    exists(select 1 from public.field_rooms r where r.id=room_id));

-- The first two components always identify the room and uploader.
create policy add_site_part on storage.objects for insert to authenticated
  with check (bucket_id='field-media' and
    (select field_private.staff_role()) in ('admin','surveyor') and
    split_part(name,'/',2)=(select auth.uid())::text and
    name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/([0-9]|[1-5][0-9]|6[0-2])$' and
    exists(select 1 from public.field_rooms r where r.id::text=split_part(name,'/',1)));
create policy read_site_part on storage.objects for select to authenticated
  using (bucket_id='field-media' and
    exists(select 1 from public.field_rooms r where r.id::text=split_part(name,'/',1)) and
    (split_part(name,'/',2)=(select auth.uid())::text or exists(
      select 1 from public.field_media m where
      m.room_id::text=split_part(name,'/',1) and m.created_by::text=split_part(name,'/',2)
      and m.id::text=split_part(name,'/',3))));
-- Only administrators can change the assignee. The room version trigger
-- checks the chosen designer and rejects stale edits.
create function field_private.check_assignment() returns trigger language plpgsql
set search_path='' as $$
begin
  if new.designer is distinct from old.designer and
    (select field_private.staff_role()) is distinct from 'admin' then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  return new;
end
$$;
revoke execute on function field_private.check_assignment() from public,anon,authenticated;
create trigger field_assignment before update of designer on public.field_rooms
  for each row when (current_user='authenticated') execute function field_private.check_assignment();
grant update(designer) on public.field_rooms to authenticated;
commit;
