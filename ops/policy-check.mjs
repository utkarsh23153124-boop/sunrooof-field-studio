// Isolated PostgreSQL verification only. No network, credentials or client data.
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=q=>db.exec(q);
const count=async table=>(await db.query('select count(*)::integer as n from '+table)).rows[0].n;
try{
await sql(`create schema auth;create schema storage;create role anon;create role service_role;create role authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.claims')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select,insert on storage.objects to authenticated;`);
const dir=new URL('../supabase/migrations/',import.meta.url);
for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())await sql(readFileSync(new URL(name,dir),'utf8'));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const set=async(n,aal='aal1')=>sql(`reset role;set role authenticated;set test.claims='{"sub":"${id(n)}","session_id":"${id(n+100)}","aal":"${aal}"}'`);
const roles=['admin','surveyor','designer','admin','designer','surveyor','designer'];
for(const [n,role] of roles.entries())await sql(`insert into field_staff(email,role,company) values('u${n}@example.invalid','${role}','${[3,4,5].includes(n)?'second':'sunrooof'}');
insert into auth.users values('${id(n)}','u${n}@example.invalid',now(),null,null);
insert into auth.sessions values('${id(n+100)}','${id(n)}',now(),null)`);
const addRoom=n=>sql(`insert into field_rooms(id,title,mutation,document) values('${id(n+200)}','demo',gen_random_uuid(),'{"actions":[{}]}')`);
await set(1);await addRoom(1);
await sql(`insert into field_media(id,room_id,captured_at,target,label,position,fingerprint,kind,note,mime,bytes,hashes)
 values('${id(300)}','${id(201)}',now(),'room','file','','','note','demo','',0,'{}');
 insert into storage.objects values('field-media','${id(201)}/${id(1)}/${id(300)}/0')`);
await set(5);await addRoom(5);
async function visible(rooms,linked){
 assert.equal(await count('field_rooms'),rooms);
 for(const table of ['field_media','storage.objects','field_history'])assert.equal(await count(table),linked,table);
}
await set(0);assert.equal(await count('field_staff'),1);await visible(0,0);
await set(0,'aal2');assert.equal(await count('field_staff'),4);
const assign=n=>sql(`update field_rooms set designer='u${n}@example.invalid',mutation=gen_random_uuid(),revision=revision+1`);
await assert.rejects(assign(4),/this company/);
await assign(2);await visible(1,1);
await assert.rejects(sql("update field_media set delete_after=now()"),/row-level security/);
await sql("update field_media set delete_after=now()+interval '7 days'");
assert.equal(await count('field_media where delete_after is not null'),1);
await set(2);await visible(1,1);
await sql("update field_media set delete_after=null");
assert.equal(await count('field_media where delete_after is not null'),1);
await set(0,'aal2');await sql('update field_media set delete_after=null');
assert.equal(await count('field_media where delete_after is not null'),0);
await set(6);await visible(0,0);
await set(3,'aal2');await visible(1,0);
await set(1);await visible(1,1);await assert.rejects(assign(6),/Admin/);
await sql("reset role;update field_staff set enabled=false where email='u2@example.invalid'");
await set(2);await visible(0,0);
await sql("reset role;update field_staff set enabled=true where email='u2@example.invalid'");
await set(2);await visible(0,0);
await sql(`reset role;delete from auth.sessions where user_id='${id(0)}'`);
await set(0,'aal2');await visible(0,0);
await sql("reset role;update field_media set delete_after=now(),legal_hold=true");
await assert.rejects(sql('update field_media set deleting_at=now()'),/not eligible/);
await sql("update field_media set legal_hold=false,deleting_at=now()");
await assert.rejects(sql('update field_media set legal_hold=true'),/already in progress/);
await sql('delete from field_media');assert.equal(await count('field_private.removal_log'),1);
const report=readFileSync(new URL('./partial-upload-report.sql',import.meta.url),'utf8');
assert.equal(Number((await db.query(report)).rows[0].unpublished_parts_older_than_30_days),0);
await sql("update storage.objects set created_at=now()-interval '31 days'");
assert.equal(Number((await db.query(report)).rows[0].unpublished_parts_older_than_30_days),1);
// Queue across three pages and two organisations, followed by a revision change.
await sql("reset role");
await sql(`insert into field_rooms(id,owner_id,company,title,document,mutation,updated_at)
select gen_random_uuid(),'${id(1)}','sunrooof','Queue '||i,
json_build_object('actions',json_build_array(json_build_object()),'reviewRequested',i in (1,32,33,64)),
gen_random_uuid(),now()+(case when i=33 then 32 else i end)*interval '1 second' from generate_series(1,65) i`);
await set(1);
const oldest=(await db.query('select * from field_review_queue order by waiting_since asc nulls last,updated_at desc,id limit 30')).rows[0];
assert.equal(oldest.title,'Queue 1');
const receipt=v=>sql(`insert into field_reviews(room_id,revision) values ('${oldest.id}',${v})`);
await assert.rejects(receipt(1),/row-level/);
await set(3,'aal2');assert.equal(await count("field_review_queue where title like 'Queue %'"),0);
await sql("reset role");
await sql(`insert into auth.sessions values('${id(100)}','${id(0)}',clock_timestamp(),null)`);
await set(0,'aal2');
const queue=[];
for(const offset of [0,30,60]){
  const {rows}=await db.query(`select * from field_review_queue where title like 'Queue %'
    order by waiting_since asc nulls last,updated_at desc,id limit 30 offset ${offset}`);
  queue.push(...rows);
}
assert.equal(new Set(queue.map(r=>r.id)).size,65);
assert.equal(queue[0].id,oldest.id);
assert.deepEqual(queue.slice(1,3).map(r=>r.title).sort(),['Queue 32','Queue 33']);
assert.ok(queue[1].id<queue[2].id);
assert.equal(queue[3].title,'Queue 64');
assert.ok(queue.slice(4).every(r=>r.waiting_since===null));
// Two admins who loaded revision 1 must not overwrite each other's assignment.
const claim=designer=>db.query(`update field_rooms set designer='u${designer}@example.invalid',revision=2,
  mutation=gen_random_uuid() where id='${oldest.id}' and revision=1 returning id`);
assert.equal((await claim(2)).rows.length,1);
assert.equal((await claim(6)).rows.length,0);
await set(6);await assert.rejects(receipt(2),/row-level/);
// The earlier revocation invalidated the old login. Only a new login can review.
await set(2);await assert.rejects(receipt(2),/row-level/);
await sql(`reset role;update auth.sessions set created_at=clock_timestamp() where user_id='${id(2)}'`);
await set(2);await assert.rejects(receipt(1),/row-level/);await receipt(2);
await assert.rejects(receipt(2),/duplicate/);
await set(1);assert.equal(await count('field_review_queue where reviewed_at is not null'),1);
await sql(`update field_rooms set revision=3,mutation=gen_random_uuid() where id='${oldest.id}'`);
assert.equal(await count('field_review_queue where reviewed_at is not null'),0);
assert.equal(await count('field_reviews'),1);
console.log('PASS 65-room queue, assignment, role and revision-bound reviews');
console.log('PASS PostgreSQL migrations, two companies, admin MFA, enabled staff, assignment, media, history, revocation and retention holds');
}finally{await db.close();}
