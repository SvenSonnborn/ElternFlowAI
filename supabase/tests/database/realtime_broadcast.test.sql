-- pgTAP: Broadcast für Essensplan und Aufgaben (broadcast_family_change).
-- Spec: docs/superpowers/specs/2026-12-01-live-sync-essen-aufgaben-design.md
--
-- Läuft in einer Transaktion und rollt am Ende zurück; die Seed-Daten bleiben unberührt.
-- Belegt, dass jede Mutation auf meal_plan_entries und tasks genau eine Nachricht auf
-- family:<family_id> erzeugt (event = TG_OP, payload.table = Tabellenname) und dass der
-- Zweig für event_exceptions weiter über event_id nachschlägt.
--
-- Feste Kennungen:
--   Essenseintrag  5e5e5e5e-0000-4000-8000-000000000001
--   Aufgabe        a9a9a9a9-0000-4000-8000-000000000002  (…01 ist im Seed die Fremdaufgabe)

begin;

create extension if not exists pgtap with schema extensions;

select plan(4);

-- Kann `realtime.messages` jetzt eine Zeile aufnehmen? Wie in security.test.sql: Fehlt die
-- Tagespartition, macht `realtime.send` daraus nur eine WARNING, und der Beleg unten sähe
-- aus wie ein Trigger, der nicht feuert.
create function pg_temp.messages_partition_ready()
returns text
language plpgsql
as $$
begin
  begin
    insert into realtime.messages (topic, extension, event, payload, private)
    values ('pgtap:probe', 'broadcast', 'probe', '{}'::jsonb, true);
    raise exception 'Probe zurückrollen' using errcode = 'PT001';
  exception
    when sqlstate 'PT001' then
      return 'bereit';
    when others then
      return sqlstate || ' ' || sqlerrm;
  end;
end;
$$;

select is(
  pg_temp.messages_partition_ready(),
  'bereit',
  'Voraussetzung: realtime.messages hat eine Partition für heute (legt der lokale Realtime-Dienst an)'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- Datum weit weg vom Seed wegen unique (family_id, date, meal_slot).
insert into public.meal_plan_entries (id, family_id, date, meal_slot, recipe_id)
values ('5e5e5e5e-0000-4000-8000-000000000001', 'f1f1f1f1-0000-4000-8000-000000000001',
        '2031-01-06', 'dinner',
        (select id from public.recipes where recipe_dedup_hash = 'seed-ofengemuese'));
update public.meal_plan_entries set servings_override = 3
where id = '5e5e5e5e-0000-4000-8000-000000000001';
delete from public.meal_plan_entries where id = '5e5e5e5e-0000-4000-8000-000000000001';

insert into public.tasks (id, family_id, type_id, title, due_date)
values ('a9a9a9a9-0000-4000-8000-000000000002', 'f1f1f1f1-0000-4000-8000-000000000001',
        (select id from public.task_types where slug = 'besorgung' and family_id is null),
        'Beleg: Broadcast', '2031-01-06');
update public.tasks set title = 'Beleg: Broadcast (geändert)'
where id = 'a9a9a9a9-0000-4000-8000-000000000002';
delete from public.tasks where id = 'a9a9a9a9-0000-4000-8000-000000000002';

update public.event_exceptions set override = override || '{"title":"Beleg"}'::jsonb
where id = 'd1d1d1d1-0000-4000-8000-000000000001';

reset role;

-- bag_eq statt results_eq mit order by inserted_at: now() steht in der Testtransaktion still,
-- die Reihenfolge wäre Zufall.
select bag_eq(
  $$ select m.topic, m.event, m.payload ->> 'table'
     from realtime.messages m
     where coalesce(m.payload -> 'record' ->> 'id', m.payload -> 'old_record' ->> 'id')
           = '5e5e5e5e-0000-4000-8000-000000000001' $$,
  $$ values ('family:f1f1f1f1-0000-4000-8000-000000000001'::text, 'INSERT'::text, 'meal_plan_entries'::text),
            ('family:f1f1f1f1-0000-4000-8000-000000000001', 'UPDATE', 'meal_plan_entries'),
            ('family:f1f1f1f1-0000-4000-8000-000000000001', 'DELETE', 'meal_plan_entries') $$,
  'meal_plan_entries: INSERT, UPDATE, DELETE → je eine Nachricht auf family:<id>'
);

select bag_eq(
  $$ select m.topic, m.event, m.payload ->> 'table'
     from realtime.messages m
     where coalesce(m.payload -> 'record' ->> 'id', m.payload -> 'old_record' ->> 'id')
           = 'a9a9a9a9-0000-4000-8000-000000000002' $$,
  $$ values ('family:f1f1f1f1-0000-4000-8000-000000000001'::text, 'INSERT'::text, 'tasks'::text),
            ('family:f1f1f1f1-0000-4000-8000-000000000001', 'UPDATE', 'tasks'),
            ('family:f1f1f1f1-0000-4000-8000-000000000001', 'DELETE', 'tasks') $$,
  'tasks: INSERT, UPDATE, DELETE → je eine Nachricht auf family:<id>'
);

-- Beleg, dass der Zweig für event_exceptions weiter über event_id nachschlägt. Der Seed hat
-- die Exception angelegt (INSERT) und Nachrichten dazu hinterlassen; gezählt wird nur das UPDATE
-- dieser Transaktion (`inserted_at` ist `timestamp` ohne Zone, `now()` der Transaktionsbeginn).
select bag_eq(
  $$ select m.topic, m.event, m.payload ->> 'table'
     from realtime.messages m
     where coalesce(m.payload -> 'record' ->> 'id', m.payload -> 'old_record' ->> 'id')
           = 'd1d1d1d1-0000-4000-8000-000000000001'
       and m.event = 'UPDATE'
       and m.inserted_at >= now()::timestamp $$,
  $$ values ('family:f1f1f1f1-0000-4000-8000-000000000001'::text, 'UPDATE'::text, 'event_exceptions'::text) $$,
  'event_exceptions: UPDATE → Nachricht auf family:<id> über den Lookup per event_id'
);

select * from finish();

rollback;
