-- Eltern Flow AI: Gründen und Beitreten liefern die angelegte Eltern-Zeile (ADR-069)
--
-- Bisher gaben `create_family` und `accept_invitation` die Familien-ID zurück, die App lud
-- danach die eigene Eltern-Zeile nach. Ein Zurück aus Schritt 3 in diesem Fenster zeigte noch
-- das Gründen-Formular. Jetzt legt die App die Antwort direkt in ihren Cache; die Familien-ID
-- steckt weiter in `family_id`.
--
-- Ein neuer Rückgabetyp geht nur über drop + create, Rechte und Kommentare kommen deshalb neu.
-- Prüfungen und Schreibvorgänge sind unverändert gegenüber 20260529091002_onboarding_rpcs.sql.
--
-- Rollout: vor dem Client-Merge einspielen. Der alte Client wertet die Antwort nicht aus.

drop function if exists public.create_family(text, text, text, text);

create function public.create_family(
  p_family_name text,
  p_parent_name text,
  p_short text,
  p_color text
) returns public.parents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family_id uuid;
  v_parent public.parents;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.parents where auth_user_id = v_uid) then
    raise exception 'user already belongs to a family' using errcode = '23505';
  end if;

  insert into public.families (name) values (p_family_name) returning id into v_family_id;

  insert into public.parents (auth_user_id, family_id, name, short, color)
  values (v_uid, v_family_id, p_parent_name, p_short, p_color)
  returning * into v_parent;

  return v_parent;
end;
$$;

revoke execute on function public.create_family(text, text, text, text) from public;
revoke execute on function public.create_family(text, text, text, text) from anon;
grant execute on function public.create_family(text, text, text, text) to authenticated;

comment on function public.create_family(text, text, text, text) is
  'Onboarding: legt eine Familie an und den Aufrufer als ihr erstes Elternteil. Rückgabe: die neue Eltern-Zeile. Fehler: 42501 ohne Nutzer, 23505 wenn der Nutzer schon eine Eltern-Zeile hat.';

drop function if exists public.accept_invitation(uuid, text, text, text);

create function public.accept_invitation(
  p_token uuid,
  p_parent_name text,
  p_short text,
  p_color text
) returns public.parents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invitation record;
  v_parent public.parents;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.parents where auth_user_id = v_uid) then
    raise exception 'user already belongs to a family' using errcode = '23505';
  end if;

  select * into v_invitation from public.family_invitations
  where token = p_token
    and used_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'invitation invalid or expired' using errcode = '22023';
  end if;

  insert into public.parents (auth_user_id, family_id, name, short, color)
  values (v_uid, v_invitation.family_id, p_parent_name, p_short, p_color)
  returning * into v_parent;

  update public.family_invitations set used_at = now() where token = p_token;

  return v_parent;
end;
$$;

revoke execute on function public.accept_invitation(uuid, text, text, text) from public;
revoke execute on function public.accept_invitation(uuid, text, text, text) from anon;
grant execute on function public.accept_invitation(uuid, text, text, text) to authenticated;

comment on function public.accept_invitation(uuid, text, text, text) is
  'Beitritt per Einladung: prüft das Token (gesperrt mit FOR UPDATE), legt den Aufrufer als Elternteil der Familie an und stempelt used_at. Rückgabe: die neue Eltern-Zeile. Fehler: 42501 ohne Nutzer, 23505 wenn der Nutzer schon eine Eltern-Zeile hat, 22023 für ein unbekanntes, abgelaufenes oder benutztes Token.';
