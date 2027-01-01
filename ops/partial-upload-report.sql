-- Count only. An old part may belong to a resumable offline upload.
select count(*) as unpublished_parts_older_than_30_days
from storage.objects o
where o.bucket_id='field-media' and o.created_at < now()-interval '30 days'
and not exists (
  select 1 from public.field_media m
  where m.room_id::text=split_part(o.name,'/',1)
    and m.created_by::text=split_part(o.name,'/',2)
    and m.id::text=split_part(o.name,'/',3)
);
