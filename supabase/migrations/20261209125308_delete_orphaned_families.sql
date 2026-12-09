-- Eltern Flow AI: Die letzte Eltern-Zeile nimmt die Familie mit
-- Spec: docs/superpowers/specs/2026-12-08-entscheidungsrunde-design.md (§3, Nr. 4)
-- Idempotent.
--
-- Geht das letzte Mitglied einer Familie, auf welchem Weg auch immer (Delete per API über die
-- Policy `parents: delete self`, Löschen des Kontos in auth.users, ein Delete von Hand),
-- löscht der Trigger die Familie. Alles,
-- was an ihr hängt, geht über `on delete cascade` mit: Kinder, Termine, Aufgaben, eigene
-- Typen und Rezepte, Essensplan, Einladungen, Erinnerungen. supabase/tests/database/
-- orphaned_families.test.sql hält per Inventar fest, dass parents die einzige Tabelle ohne
-- cascade auf families ist.
--
-- Nur ein Delete-Trigger: Die Update-Policy auf parents lässt keinen Wechsel der Familie zu
-- (`with check … family_id = public.current_family_id()`), eine Zeile verlässt ihre Familie
-- also nur per Delete.

-- `security definer`, weil families keine Delete-Policy hat: Ein Mitglied darf seine Familie
-- nicht selbst löschen, der Trigger muss es, wenn das Mitglied als letztes geht.
create or replace function public.delete_orphaned_family()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Erst die Familie sperren, dann zählen. Zwei Sitzungen, die gleichzeitig die beiden
  -- letzten Mitglieder löschen, sähen sonst jede noch die Zeile der anderen, deren Löschen
  -- nicht committet ist, und die Familie bliebe ohne Eltern stehen. Mit der Sperre wartet die zweite.
  --
  -- `for update`, nicht `for no key update`: Ein gleichzeitiger Beitritt (Insert in parents)
  -- hält über den Fremdschlüssel eine Schlüssel-Sperre (`for key share`) auf der Familie.
  -- Nur `for update` wartet darauf; mit der schwächeren Sperre sähe der Trigger den Beitritt
  -- nicht, löschte die Familie, und der Beitretende bekäme 23503.
  --
  -- Davor die Einladungen der Familie: accept_invitation und regenerate_invitation sperren erst
  -- die Einladung und fügen danach eine Zeile mit Fremdschlüssel auf die Familie ein. Sperrte
  -- der Trigger zuerst die Familie, wartete seine Kaskade auf die Einladung und die Annahme auf
  -- die Familie: ein Deadlock, und das Gehen oder der Beitritt scheiterte mit 40P01. In
  -- derselben Reihenfolge wartet der Trigger, bis die Annahme committet hat, und sieht danach
  -- ihre Eltern-Zeile.
  --
  -- Ist die Familie schon weg, weil dieselbe Anweisung mehrere ihrer Eltern-Zeilen löscht und
  -- der Trigger einer früheren Zeile sie mitgenommen hat, finden beide Sperren nichts, und der
  -- Delete unten trifft null Zeilen.
  perform 1 from public.family_invitations where family_id = old.family_id for update;
  perform 1 from public.families where id = old.family_id for update;

  -- Eine eigene Anweisung, damit sie unter READ COMMITTED einen frischen Snapshot bekommt und
  -- nach dem Warten sieht, was die andere Sitzung committet hat.
  if not exists (select 1 from public.parents where family_id = old.family_id) then
    -- Die Reihenfolge der Kaskaden braucht keine Sorge: Verweise ohne cascade zwischen den
    -- mitgelöschten Zeilen (etwa meal_plan_entries.recipe_id auf ein eigenes Rezept,
    -- events.type_id auf einen eigenen Typ) prüft Postgres erst, wenn die Kaskade
    -- durchgelaufen ist; dann sind beide Seiten weg.
    delete from public.families where id = old.family_id;
  end if;

  return null;
end;
$$;

comment on function public.delete_orphaned_family() is
  'Trigger auf parents: Löscht die Familie, sobald ihre letzte Eltern-Zeile geht. Siehe Migration 20261209125308_delete_orphaned_families.sql.';

-- Trigger-Funktionen ruft niemand per RPC auf; Postgres prüft EXECUTE nur bei CREATE TRIGGER,
-- nicht beim Feuern (siehe 20261026163759_calendar_transaction_rpc.sql).
revoke execute on function public.delete_orphaned_family() from public, anon, authenticated;

drop trigger if exists delete_orphaned_family on public.parents;
create trigger delete_orphaned_family
  after delete on public.parents
  for each row execute function public.delete_orphaned_family();
