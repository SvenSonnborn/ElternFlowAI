-- Eltern Flow AI: Live-Sync auch für Essensplan und Aufgaben
-- Erweitert broadcast_family_change() aus 20260902065203_realtime_family_broadcast.sql
-- (ADR-030). `meal_plan_entries` und `tasks` tragen `family_id` selbst, brauchen also
-- keinen Lookup wie `event_exceptions`. Idempotent.

create or replace function public.broadcast_family_change()
returns trigger
security definer
set search_path = ''
language plpgsql
as $$
declare
  fid uuid;
  eid uuid;
begin
  -- Bewusst KEIN `coalesce(NEW.x, OLD.x)`: In einem Row-Trigger auf DELETE ist `NEW` nicht
  -- zugewiesen, ein Feldzugriff kann mit `record "new" is not assigned yet` abbrechen.
  --
  -- Ebenso bewusst KEIN flaches `case when TG_TABLE_NAME = … then NEW.family_id end`:
  -- PL/pgSQL löst Feldzugriffe auf NEW/OLD gegen den gebundenen Record-Typ auf, egal
  -- welcher Zweig zur Laufzeit genommen würde. `event_exceptions` hat keine Spalte
  -- `family_id`, die anderen keine Spalte `event_id`. Erst nach Tabelle, dann nach TG_OP
  -- verschachteln, damit kein Ausdruck ein Feld berührt, das der Zeilentyp nicht hat.
  if TG_TABLE_NAME in ('events', 'meal_plan_entries', 'tasks') then
    if TG_OP = 'DELETE' then
      fid := OLD.family_id;
    else
      fid := NEW.family_id;
    end if;
  elsif TG_TABLE_NAME = 'event_exceptions' then
    -- `event_exceptions` trägt keine `family_id`; sie hängt am Event.
    if TG_OP = 'DELETE' then
      eid := OLD.event_id;
    else
      eid := NEW.event_id;
    end if;
    select e.family_id into fid from public.events e where e.id = eid;
  end if;

  -- Kaskade: `on delete cascade` räumt Kindzeilen NACH der Master-Zeile ab, der Lookup
  -- läuft dann ins Leere. Das DELETE-Broadcast der Master-Zeile deckt den Fall ab; ohne
  -- diesen Ausstieg entstünde das Topic `family:` ohne Id, das niemand abonniert.
  if fid is null then
    return null;
  end if;

  perform realtime.broadcast_changes(
    'family:' || fid::text,  -- topic
    TG_OP,                   -- event
    TG_OP,                   -- operation
    TG_TABLE_NAME,           -- table
    TG_TABLE_SCHEMA,         -- schema
    NEW,                     -- new record
    OLD                      -- old record
  );
  return null;
end;
$$;

comment on function public.broadcast_family_change() is
  'AFTER-Trigger für Realtime: sendet Zeilenänderungen auf das private Topic family:<family_id>. Eine Funktion für alle familiengebundenen Tabellen (events, event_exceptions, meal_plan_entries, tasks); eine weitere Tabelle heißt, den TG_TABLE_NAME-Zweig zu erweitern und einen Trigger zu setzen. Kosten: jede Mutation schreibt zusätzlich eine Zeile in realtime.messages (Supabase partitioniert tagesweise und löscht > 3 Tage selbst).';

drop trigger if exists broadcast_meal_plan_entries_changes on public.meal_plan_entries;
create trigger broadcast_meal_plan_entries_changes
after insert or update or delete on public.meal_plan_entries
for each row execute function public.broadcast_family_change();

drop trigger if exists broadcast_tasks_changes on public.tasks;
create trigger broadcast_tasks_changes
after insert or update or delete on public.tasks
for each row execute function public.broadcast_family_change();
