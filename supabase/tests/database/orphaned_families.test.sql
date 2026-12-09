-- pgTAP: Trigger public.delete_orphaned_family.
-- Spec: docs/superpowers/specs/2026-12-08-entscheidungsrunde-design.md (§3, Nr. 4)
--
-- Läuft in einer Transaktion und rollt am Ende zurück; die Seed-Daten bleiben unberührt.
-- Ausnahme ist der Abschnitt „Nebenläufigkeit": Ein echter Wettlauf braucht zwei weitere
-- Sitzungen (dblink), und die sehen nur Committetes. Er legt deshalb eigene Familien und
-- Nutzer an, committet sie und räumt sie am Ende wieder weg. Bricht ein Lauf vorher ab,
-- räumt der nächste zuerst auf.
--
-- Die weiteren Sitzungen melden sich mit dem Passwort des lokalen Stacks an, über die Adresse,
-- unter der dieser Test selbst verbunden ist; warum, steht im Kopf von delete_task.test.sql.
--
-- Feste Kennungen (Seed-IDs siehe Kopf von supabase/seed.sql):
--   Familien F1–F3 in dieser Transaktion     9b9b9b9b-0000-4000-8000-f0000000000N   N = 1..3
--   auth-Nutzer P1–P5                         9b9b9b9b-0000-4000-8000-00000000000N   N = 1..5
--   Eltern-Zeilen P1–P5                       9b9b9b9b-0000-4000-8000-10000000000N   N = 1..5
--     P1 und P2 in F1, P3 in F2, P4 und P5 in F3
--   Daten von F1 (Kind, Rezept, Termin …)     9b9b9b9b-0000-4000-8000-2000000000NN
--   committete Wettlauf-Familien              9a9a9a9a-0000-4000-8000-f000000000NN   NN = 61, 62, 63
--   committete auth-Nutzer                    9a9a9a9a-0000-4000-8000-0000000NNNMM   NN = Familie, MM = Mitglied
--   committete Eltern-Zeilen                  9a9a9a9a-0000-4000-8000-1000000NNNMM
--     61: Mitglieder 01 und 02 · 62 und 63: Mitglied 01, 02 tritt im Wettlauf bei
--   committete Einladung von 63               9a9a9a9a-0000-4000-8000-a00000000063

begin;

create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;

select plan(13);

-- ── Helfer ──────────────────────────────────────────────────────────────────

create function pg_temp.dsn()
returns text
language plpgsql
stable
as $$
begin
  if inet_server_addr() is null then
    raise exception 'Der Wettlauf braucht eine TCP-Verbindung (supabase test db), keinen Unix-Socket';
  end if;
  return format('host=%s port=%s dbname=%s user=postgres password=postgres',
                host(inet_server_addr()), inet_server_port(), current_database());
end;
$$;

-- Eine Anweisung in einer eigenen Sitzung als postgres, sofort committet.
create function pg_temp.committed(p_sql text)
returns void
language plpgsql
as $$
begin
  perform extensions.dblink_connect('setup', pg_temp.dsn());
  perform extensions.dblink_exec('setup', $q$set lock_timeout = '10s'$q$);
  perform extensions.dblink_exec('setup', p_sql);
  perform extensions.dblink_disconnect('setup');
end;
$$;

-- Räumt nach einem Wettlauf auf: offene dblink-Sitzungen schließen (eine offene Transaktion
-- rollt damit zurück), dann die committeten Fixtures löschen. Erst die Nutzer, das kaskadiert
-- auf ihre Eltern-Zeilen; dann die Familien, denn ohne Trigger bleiben sie stehen. Wirft
-- selbst nie, damit der ursprüngliche Fehler sichtbar bleibt.
create function pg_temp.race_cleanup()
returns void
language plpgsql
as $$
declare
  v_conn text;
begin
  foreach v_conn in array coalesce(extensions.dblink_get_connections(), '{}'::text[]) loop
    begin
      perform extensions.dblink_disconnect(v_conn);
    exception when others then
      null;
    end;
  end loop;

  begin
    perform pg_temp.committed($q$ delete from auth.users where id::text like '9a9a9a9a-%' $q$);
    perform pg_temp.committed($q$ delete from public.families where id::text like '9a9a9a9a-%' $q$);
  exception when others then
    raise warning 'Wettlauf-Fixtures 9a9a9a9a-… blieben stehen: %', sqlerrm;
  end;
end;
$$;

-- Meldet eine dblink-Sitzung in ihrer offenen Transaktion als `p_user` an. `null` lässt sie
-- postgres, ohne Rolle und ohne Claims.
create function pg_temp.sign_in(p_conn text, p_user uuid)
returns void
language plpgsql
as $$
begin
  if p_user is null then
    return;
  end if;
  perform extensions.dblink_exec(p_conn, 'set local role authenticated');
  perform extensions.dblink_exec(p_conn, format('set local request.jwt.claims to %L',
    json_build_object('sub', p_user, 'role', 'authenticated')::text));
end;
$$;

-- Der Wettlauf, gegen den die Sperre im Trigger schützt. B öffnet eine Transaktion, führt
-- `p_b_sql` aus und hält, was das an Sperren nimmt. A schickt `p_a_sql` hinterher. Erst wenn
-- A nachweislich an B wartet (pg_blocking_pids), committet B — so ist die Reihenfolge fest
-- und der Test nicht vom Zufall abhängig. Danach committet auch A; die Tests lesen den
-- committeten Stand. Rückgabe ist A's Befehlsstatus (`DELETE 1`), ein Fehler als
-- „SQLSTATE Detail". Wartete A nicht, sagt die Rückgabe das, mit A's Status dahinter.
--
-- `p_b_after` ist ein zweiter Schritt von B, den B ausführt, während A schon an ihm wartet —
-- wie accept_invitation, das erst die Einladung sperrt und danach die Eltern-Zeile einfügt.
-- Scheitert er, meldet die Rückgabe B's SQLSTATE statt A's Status.
--
-- Wirft der Ablauf selbst, räumt der Handler auf, bevor er den Fehler weiterreicht: Danach
-- ist die Testtransaktion abgebrochen, und das Aufräumen am Ende des Abschnitts liefe nicht mehr.
create function pg_temp.race(p_b_user uuid, p_b_sql text, p_a_user uuid, p_a_sql text,
                             p_b_after text default null)
returns text
language plpgsql
as $$
declare
  v_a_pid     integer;
  v_b_pid     integer;
  v_waited    boolean := false;
  v_deadline  timestamptz;
  v_result    text;
  v_detail    text;
  v_b_error   text;
begin
  begin
    perform extensions.dblink_connect('b', pg_temp.dsn());
    perform extensions.dblink_connect('a', pg_temp.dsn());
    select t.pid into v_b_pid from extensions.dblink('b', 'select pg_backend_pid()') as t(pid integer);
    select t.pid into v_a_pid from extensions.dblink('a', 'select pg_backend_pid()') as t(pid integer);

    -- Obergrenzen, damit ein Fehler im Ablauf den Testlauf nicht hängen lässt.
    perform extensions.dblink_exec('a', $q$set lock_timeout = '10s'$q$);
    perform extensions.dblink_exec('b', $q$set lock_timeout = '10s'$q$);

    perform extensions.dblink_exec('b', 'begin');
    perform pg_temp.sign_in('b', p_b_user);
    perform extensions.dblink_exec('b', p_b_sql);

    perform extensions.dblink_exec('a', 'begin');
    perform pg_temp.sign_in('a', p_a_user);
    perform extensions.dblink_send_query('a', p_a_sql);

    v_deadline := clock_timestamp() + interval '10 seconds';
    loop
      v_waited := v_b_pid = any (pg_blocking_pids(v_a_pid));
      exit when v_waited or clock_timestamp() > v_deadline;
      perform pg_sleep(0.01);
    end loop;

    if p_b_after is not null then
      begin
        perform extensions.dblink_exec('b', p_b_after);
      exception when others then
        v_b_error := sqlstate;
      end;
    end if;
    -- Nach einem Fehler ist B's Transaktion abgebrochen; commit rollt sie dann zurück.
    perform extensions.dblink_exec('b', 'commit');

    begin
      select t.r into v_result from extensions.dblink_get_result('a') as t(r text);
    exception when others then
      get stacked diagnostics v_detail = pg_exception_detail;
      v_result := sqlstate || coalesce(' ' || nullif(v_detail, ''), '');
    end;
    -- dblink verlangt einen zweiten Abruf, der leer zurückkommt, bevor die Verbindung wieder frei ist.
    perform 1 from extensions.dblink_get_result('a') as t(r text);
    -- Nach einem Fehler ist A's Transaktion abgebrochen; commit rollt sie dann zurück.
    perform extensions.dblink_exec('a', 'commit');
    perform extensions.dblink_disconnect('a');
    perform extensions.dblink_disconnect('b');
  exception when others then
    perform pg_temp.race_cleanup();
    raise;
  end;

  if not v_waited then
    return 'A hat nicht an der Sperre von B gewartet: ' || coalesce(v_result, 'null');
  end if;
  if v_b_error is not null then
    return 'B scheiterte im zweiten Schritt: ' || v_b_error;
  end if;
  return v_result;
end;
$$;

-- ── Nebenläufigkeit (zwei weitere Sitzungen, committet) ─────────────────────
--
-- Steht vor allem anderen: Diese Transaktion darf noch keine Sperre auf `families` oder
-- `parents` halten, auf die eine der beiden Sitzungen warten müsste.

do $$
begin
  perform pg_temp.race_cleanup();
  perform pg_temp.committed($q$
    insert into auth.users (id) values
      ('9a9a9a9a-0000-4000-8000-000000006101'), ('9a9a9a9a-0000-4000-8000-000000006102'),
      ('9a9a9a9a-0000-4000-8000-000000006201'), ('9a9a9a9a-0000-4000-8000-000000006202'),
      ('9a9a9a9a-0000-4000-8000-000000006301'), ('9a9a9a9a-0000-4000-8000-000000006302');
    insert into public.families (id, name) values
      ('9a9a9a9a-0000-4000-8000-f00000000061', 'Wettlauf 61'),
      ('9a9a9a9a-0000-4000-8000-f00000000062', 'Wettlauf 62'),
      ('9a9a9a9a-0000-4000-8000-f00000000063', 'Wettlauf 63');
    insert into public.parents (id, auth_user_id, family_id, name, short, color) values
      ('9a9a9a9a-0000-4000-8000-100000006101', '9a9a9a9a-0000-4000-8000-000000006101',
       '9a9a9a9a-0000-4000-8000-f00000000061', 'Erste', 'ER', '#A78BFA'),
      ('9a9a9a9a-0000-4000-8000-100000006102', '9a9a9a9a-0000-4000-8000-000000006102',
       '9a9a9a9a-0000-4000-8000-f00000000061', 'Zweite', 'ZW', '#E8A56A'),
      ('9a9a9a9a-0000-4000-8000-100000006201', '9a9a9a9a-0000-4000-8000-000000006201',
       '9a9a9a9a-0000-4000-8000-f00000000062', 'Einzige', 'EI', '#A78BFA'),
      ('9a9a9a9a-0000-4000-8000-100000006301', '9a9a9a9a-0000-4000-8000-000000006301',
       '9a9a9a9a-0000-4000-8000-f00000000063', 'Einzige', 'EI', '#A78BFA');
    insert into public.family_invitations (family_id, token) values
      ('9a9a9a9a-0000-4000-8000-f00000000063', '9a9a9a9a-0000-4000-8000-a00000000063');
  $q$);
end;
$$;

-- 61 Beide Mitglieder gehen gleichzeitig. Ohne Sperre sähe jeder Trigger die noch nicht
-- committete Zeile des anderen, und die Familie bliebe ohne Eltern stehen.
select is(
  pg_temp.race(
    '9a9a9a9a-0000-4000-8000-000000006101',
    $q$ delete from public.parents where auth_user_id = '9a9a9a9a-0000-4000-8000-000000006101' $q$,
    '9a9a9a9a-0000-4000-8000-000000006102',
    $q$ delete from public.parents where auth_user_id = '9a9a9a9a-0000-4000-8000-000000006102' $q$),
  'DELETE 1',
  '61 beide Mitglieder gehen gleichzeitig → der Zweite wartet auf den Ersten'
);

select ok(
  not exists (select 1 from public.families where id = '9a9a9a9a-0000-4000-8000-f00000000061'),
  '61 danach ist die Familie weg'
);

-- 62 Das letzte Mitglied geht, während jemand beitritt. Der Beitritt hält eine Schlüssel-Sperre
-- auf der Familie; nur `for update` wartet darauf. Mit einer schwächeren Sperre sähe der
-- Trigger den Beitritt nicht und löschte die Familie unter ihm weg.
select is(
  pg_temp.race(
    null,
    $q$ insert into public.parents (id, auth_user_id, family_id, name, short, color)
        values ('9a9a9a9a-0000-4000-8000-100000006202', '9a9a9a9a-0000-4000-8000-000000006202',
                '9a9a9a9a-0000-4000-8000-f00000000062', 'Neue', 'NE', '#E8A56A') $q$,
    '9a9a9a9a-0000-4000-8000-000000006201',
    $q$ delete from public.parents where auth_user_id = '9a9a9a9a-0000-4000-8000-000000006201' $q$),
  'DELETE 1',
  '62 das letzte Mitglied geht, während jemand beitritt → es wartet auf den Beitritt'
);

select results_eq(
  $$ select auth_user_id from public.parents where family_id = '9a9a9a9a-0000-4000-8000-f00000000062' $$,
  $$ values ('9a9a9a9a-0000-4000-8000-000000006202'::uuid) $$,
  '62 danach steht die Familie noch, mit genau der Zeile der Beigetretenen'
);

-- 63 Wie 62, aber in der Reihenfolge von accept_invitation: B sperrt erst die Einladung und fügt
-- die Eltern-Zeile erst ein, während A schon wartet. Sperrte der Trigger zuerst die Familie,
-- wartete A in der Kaskade auf die Einladung und B beim Einfügen auf die Familie: ein Deadlock,
-- und eine der beiden Seiten scheiterte mit 40P01.
select is(
  pg_temp.race(
    null,
    $q$ do $d$ begin
          perform 1 from public.family_invitations
          where token = '9a9a9a9a-0000-4000-8000-a00000000063' for update;
        end $d$ $q$,
    '9a9a9a9a-0000-4000-8000-000000006301',
    $q$ delete from public.parents where auth_user_id = '9a9a9a9a-0000-4000-8000-000000006301' $q$,
    $q$ insert into public.parents (id, auth_user_id, family_id, name, short, color)
        values ('9a9a9a9a-0000-4000-8000-100000006302', '9a9a9a9a-0000-4000-8000-000000006302',
                '9a9a9a9a-0000-4000-8000-f00000000063', 'Neue', 'NE', '#E8A56A');
        update public.family_invitations set used_at = now()
        where token = '9a9a9a9a-0000-4000-8000-a00000000063' $q$),
  'DELETE 1',
  '63 das letzte Mitglied geht, während eine Einladung angenommen wird → kein Deadlock'
);

select results_eq(
  $$ select auth_user_id from public.parents where family_id = '9a9a9a9a-0000-4000-8000-f00000000063' $$,
  $$ values ('9a9a9a9a-0000-4000-8000-000000006302'::uuid) $$,
  '63 danach steht die Familie noch, mit genau der Zeile der Beigetretenen'
);

do $$
begin
  perform pg_temp.race_cleanup();
end;
$$;

-- ── Fixtures in dieser Transaktion ──────────────────────────────────────────

insert into auth.users (id) values
  ('9b9b9b9b-0000-4000-8000-000000000001'), ('9b9b9b9b-0000-4000-8000-000000000002'),
  ('9b9b9b9b-0000-4000-8000-000000000003'), ('9b9b9b9b-0000-4000-8000-000000000004'),
  ('9b9b9b9b-0000-4000-8000-000000000005');

insert into public.families (id, name) values
  ('9b9b9b9b-0000-4000-8000-f00000000001', 'Familie F1'),
  ('9b9b9b9b-0000-4000-8000-f00000000002', 'Familie F2'),
  ('9b9b9b9b-0000-4000-8000-f00000000003', 'Familie F3');

insert into public.parents (id, auth_user_id, family_id, name, short, color) values
  ('9b9b9b9b-0000-4000-8000-100000000001', '9b9b9b9b-0000-4000-8000-000000000001',
   '9b9b9b9b-0000-4000-8000-f00000000001', 'Pia', 'PI', '#A78BFA'),
  ('9b9b9b9b-0000-4000-8000-100000000002', '9b9b9b9b-0000-4000-8000-000000000002',
   '9b9b9b9b-0000-4000-8000-f00000000001', 'Paul', 'PA', '#E8A56A'),
  ('9b9b9b9b-0000-4000-8000-100000000003', '9b9b9b9b-0000-4000-8000-000000000003',
   '9b9b9b9b-0000-4000-8000-f00000000002', 'Pit', 'PT', '#A78BFA'),
  ('9b9b9b9b-0000-4000-8000-100000000004', '9b9b9b9b-0000-4000-8000-000000000004',
   '9b9b9b9b-0000-4000-8000-f00000000003', 'Pola', 'PO', '#A78BFA'),
  ('9b9b9b9b-0000-4000-8000-100000000005', '9b9b9b9b-0000-4000-8000-000000000005',
   '9b9b9b9b-0000-4000-8000-f00000000003', 'Pius', 'PU', '#E8A56A');

-- F1 bekommt von allem, was an einer Familie hängt, eine Zeile. Das eigene Rezept ist
-- eingeplant, die eigenen Typen sind benutzt: Genau diese Verweise könnten das Löschen sperren.
insert into public.children (id, family_id, name, birthday, color) values
  ('9b9b9b9b-0000-4000-8000-200000000001', '9b9b9b9b-0000-4000-8000-f00000000001',
   'Kim', '2019-03-01', '#A78BFA');

insert into public.recipes (id, source, created_by_family_id, title, ingredients, instructions, recipe_dedup_hash)
values ('9b9b9b9b-0000-4000-8000-200000000002', 'user_custom', '9b9b9b9b-0000-4000-8000-f00000000001',
        '{"de":"Eigenes Rezept"}', '[]', '[]', 'orphaned-families-test-f1');

insert into public.meal_plan_entries (id, family_id, date, meal_slot, recipe_id) values
  ('9b9b9b9b-0000-4000-8000-200000000003', '9b9b9b9b-0000-4000-8000-f00000000001',
   '2026-12-10', 'dinner', '9b9b9b9b-0000-4000-8000-200000000002');

insert into public.event_types (id, slug, label, icon, color, family_id) values
  ('9b9b9b9b-0000-4000-8000-200000000004', 'eigen', '{"de":"Eigen","en":"Own"}', 'star', '#A78BFA',
   '9b9b9b9b-0000-4000-8000-f00000000001');

insert into public.events (id, family_id, type_id, title, start_at, end_at, timezone) values
  ('9b9b9b9b-0000-4000-8000-200000000005', '9b9b9b9b-0000-4000-8000-f00000000001',
   '9b9b9b9b-0000-4000-8000-200000000004', 'Eigener Termin',
   '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z', 'Europe/Berlin');

insert into public.task_types (id, slug, label, icon, color, family_id) values
  ('9b9b9b9b-0000-4000-8000-200000000006', 'eigen', '{"de":"Eigen","en":"Own"}', 'star', '#A78BFA',
   '9b9b9b9b-0000-4000-8000-f00000000001');

insert into public.tasks (id, family_id, type_id, title, due_date) values
  ('9b9b9b9b-0000-4000-8000-200000000007', '9b9b9b9b-0000-4000-8000-f00000000001',
   '9b9b9b9b-0000-4000-8000-200000000006', 'Eigene Aufgabe', '2026-12-11');

insert into public.family_invitations (family_id) values ('9b9b9b9b-0000-4000-8000-f00000000001');

-- ── Austritt über die App (authenticated, Policy „parents: delete self") ────

set local role authenticated;
set local request.jwt.claims to '{"sub":"9b9b9b9b-0000-4000-8000-000000000001","role":"authenticated"}';
delete from public.parents where auth_user_id = '9b9b9b9b-0000-4000-8000-000000000001';
reset role;

select ok(
  exists (select 1 from public.families where id = '9b9b9b9b-0000-4000-8000-f00000000001'),
  '1 P1 geht, P2 bleibt → F1 steht noch'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"9b9b9b9b-0000-4000-8000-000000000002","role":"authenticated"}';
delete from public.parents where auth_user_id = '9b9b9b9b-0000-4000-8000-000000000002';
reset role;

select ok(
  not exists (select 1 from public.families where id = '9b9b9b9b-0000-4000-8000-f00000000001'),
  '2 danach geht auch P2 → F1 ist weg'
);

select is(
  (select (select count(*) from public.children where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.events where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.event_types where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.tasks where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.task_types where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.recipes where created_by_family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.meal_plan_entries where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')
        + (select count(*) from public.family_invitations where family_id = '9b9b9b9b-0000-4000-8000-f00000000001')),
  0::bigint,
  '3 mit F1 gehen Kind, Termin, Typen, Aufgabe, eingeplantes Rezept und Einladung'
);

-- ── Andere Wege, auf denen die letzte Eltern-Zeile geht ─────────────────────

-- Konto löschen: auth.users kaskadiert auf parents. Als postgres, weil supabase_auth_admin
-- lokal nicht annehmbar ist; der Trigger läuft ohnehin als Besitzer.
delete from auth.users where id = '9b9b9b9b-0000-4000-8000-000000000003';

select ok(
  not exists (select 1 from public.families where id = '9b9b9b9b-0000-4000-8000-f00000000002'),
  '4 das Konto des einzigen Mitglieds wird gelöscht → F2 ist weg'
);

-- Beide Eltern-Zeilen in einer Anweisung: Der Trigger der ersten Zeile löscht die Familie,
-- der der zweiten findet sie nicht mehr.
delete from public.parents where family_id = '9b9b9b9b-0000-4000-8000-f00000000003';

select ok(
  not exists (select 1 from public.families where id = '9b9b9b9b-0000-4000-8000-f00000000003'),
  '5 beide Eltern gehen in einer Anweisung → F3 ist weg'
);

select results_eq(
  $$ select family_id, count(*)::int from public.parents
     where family_id in ('f1f1f1f1-0000-4000-8000-000000000001', 'f2f2f2f2-0000-4000-8000-000000000001')
     group by family_id order by family_id $$,
  $$ values ('f1f1f1f1-0000-4000-8000-000000000001'::uuid, 2),
            ('f2f2f2f2-0000-4000-8000-000000000001'::uuid, 1) $$,
  '6 die Seed-Familien bleiben unberührt: Testfamilie mit 2 Eltern, Fremdfamilie mit 1'
);

-- Inventar: Jede Tabelle, die auf families zeigt, geht mit der Familie (on delete cascade).
-- Einzige Ausnahme ist parents selbst — dort sitzt der Trigger. Eine neue Tabelle ohne
-- cascade schlägt hier an, denn sie würde das Löschen der Familie sperren.
select results_eq(
  $$ select (cl.relname || '.' || a.attname)::text collate "default"
     from pg_constraint c
     join pg_class cl on cl.oid = c.conrelid
     join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.confrelid = 'public.families'::regclass and c.contype = 'f' and c.confdeltype <> 'c'
     order by 1 $$,
  $$ values ('parents.family_id'::text) $$,
  '7 Inventar: nur parents.family_id zeigt ohne cascade auf families'
);

select * from finish();

rollback;
