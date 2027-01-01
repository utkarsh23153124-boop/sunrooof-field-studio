begin;
-- Receipts are separate from the measurements. Editing the room creates a
-- new revision, so previous reviews are historical even on reassignment.
create table public.field_reviews (
  room_id uuid not null references public.field_rooms(id) on delete cascade,
  revision integer not null check (revision > 0),
  reviewer uuid not null default auth.uid(),
  reviewed_at timestamptz not null default now(),
  primary key (room_id,revision)
);
alter table public.field_reviews enable row level security;
revoke all on public.field_reviews from public,anon,authenticated;
grant select,insert(room_id,revision) on public.field_reviews to authenticated;
create policy see_room_reviews on public.field_reviews for select to authenticated
 using (exists(select 1 from public.field_rooms r where r.id=room_id));
create policy review_assigned_version on public.field_reviews for insert to authenticated
 with check (reviewer=(select auth.uid()) and (select field_private.staff_role())='designer'
 and exists(select 1 from public.field_rooms r where r.id=room_id
   and r.revision=field_reviews.revision and r.designer=(select field_private.identity())
   and r.document->>'reviewRequested'='true'));

-- Apply permissions on the underlying rooms and receipts before paging.
create view public.field_review_queue with (security_invoker=true) as
 select r.id,r.title,r.revision,r.mutation,r.updated_at,r.designer,
   r.document->>'reviewRequested' as requested,v.reviewed_at,
   case when r.designer is null and r.document->>'reviewRequested'='true'
     then r.updated_at end as waiting_since
 from public.field_rooms r left join public.field_reviews v
 on (v.room_id,v.revision)=(r.id,r.revision);
revoke all on public.field_review_queue from public,anon,authenticated;
grant select on public.field_review_queue to authenticated;
commit;
