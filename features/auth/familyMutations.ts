import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";

import type { Database } from "@/features/supabase/database.types";

import { supabase } from "@/features/supabase";

import { useSession } from "./session";
import { currentParentKey, type ParentRow } from "./useCurrentParent";

type ChildInsert = Database["public"]["Tables"]["children"]["Insert"];
type ChildUpdate = Database["public"]["Tables"]["children"]["Update"];
type ParentUpdate = Database["public"]["Tables"]["parents"]["Update"];
type InvitationRow = Database["public"]["Tables"]["family_invitations"]["Row"];

interface CreateFamilyVars {
  familyName: string;
  parentName: string;
  short: string;
  color: string;
}

interface AcceptInvitationVars {
  token: string;
  parentName: string;
  short: string;
  color: string;
}

interface CreateChildVars {
  familyId: string;
  name: string;
  birthday: string; // ISO date YYYY-MM-DD
  color: string;
  school: string | null;
  allergies: string[];
  // Optional taste/grade profile. Onboarding (Step 4) omits these and lets the
  // DB defaults ('{}' / NULL) apply; the standalone child profile screen sends them.
  grade?: string | null;
  likes?: string[];
  dislikes?: string[];
}

interface UpdateChildVars {
  id: string;
  familyId: string;
  name: string;
  birthday: string; // ISO date YYYY-MM-DD
  color: string;
  school: string | null;
  allergies: string[];
  grade?: string | null;
  likes?: string[];
  dislikes?: string[];
}

interface UpdateParentVars {
  id: string;
  name: string;
  short: string;
  color: string;
}

interface UpdateFamilyVars {
  id: string;
  name: string;
}

interface DeleteChildVars {
  id: string;
  familyId: string;
}

interface CreateInvitationVars {
  familyId: string;
}

interface RevokeInvitationVars {
  familyId: string;
  token: string;
}

type RegenerateInvitationVars = RevokeInvitationVars;

/**
 * Gründet die Familie und legt den Aufrufer als ihr erstes Elternteil an, in
 * einer Transaktion über die RPC `create_family`.
 *
 * Die RPC antwortet mit der neuen Eltern-Zeile, und die geht direkt in den
 * Cache von `useCurrentParent` (ADR-069). Ein Nachladen danach ließe ein
 * Fenster offen: Wer aus Schritt 3 sofort zurückgeht, sähe noch das
 * Gründen-Formular, und ein zweites Absenden scheiterte mit `23505`.
 */
export function useCreateFamily() {
  const qc = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async ({ familyName, parentName, short, color }: CreateFamilyVars) => {
      const { data, error } = await supabase.rpc("create_family", {
        p_family_name: familyName,
        p_parent_name: parentName,
        p_short: short,
        p_color: color,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (row) => putParentRow(qc, userId, row),
  });
}

/**
 * Tritt per Einladungs-Token einer Familie bei, über die RPC
 * `accept_invitation`; sie prüft das Token und stempelt es als benutzt.
 *
 * Wie bei `useCreateFamily` geht die Eltern-Zeile aus der Antwort direkt in
 * den Cache von `useCurrentParent` (ADR-069), damit ein sofortiges Zurück aus
 * Schritt 3 das Bearbeiten-Formular zeigt.
 */
export function useAcceptInvitation() {
  const qc = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async ({ token, parentName, short, color }: AcceptInvitationVars) => {
      const { data, error } = await supabase.rpc("accept_invitation", {
        p_token: token,
        p_parent_name: parentName,
        p_short: short,
        p_color: color,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (row) => putParentRow(qc, userId, row),
  });
}

// Ein Lesen, das vor dem Anlegen gestartet ist (auf Web etwa beim Zurückkehren
// in den Tab), schreibt sein `null` sonst nach der Zeile in den Cache.
async function putParentRow(qc: QueryClient, userId: string | null, row: ParentRow) {
  const queryKey = currentParentKey(userId);
  await qc.cancelQueries({ queryKey });
  qc.setQueryData<ParentRow | null>(queryKey, row);
}

export function useCreateChild() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: CreateChildVars) => {
      const insert: ChildInsert = {
        family_id: vars.familyId,
        name: vars.name,
        birthday: vars.birthday,
        color: vars.color,
        school: vars.school,
        allergies: vars.allergies,
        ...(vars.grade !== undefined ? { grade: vars.grade } : {}),
        ...(vars.likes !== undefined ? { likes: vars.likes } : {}),
        ...(vars.dislikes !== undefined ? { dislikes: vars.dislikes } : {}),
      };
      const { data, error } = await supabase.from("children").insert(insert).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "children"] });
    },
  });
}

/**
 * Schreibt ein Kind. `grade`, `likes` und `dislikes` sind optional und landen
 * nur im Update, wenn der Aufrufer sie angibt: Onboarding-Schritt 4 zeigt sie
 * nicht. Das Update hat keine Versionsprüfung, ein Mitschicken der zuletzt
 * gelesenen Werte würde die Änderung eines anderen Elternteils still
 * zurücksetzen. Das Kindprofil schickt sie weiterhin immer mit.
 */
export function useUpdateChild() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: UpdateChildVars) => {
      const update: ChildUpdate = {
        name: vars.name,
        birthday: vars.birthday,
        color: vars.color,
        school: vars.school,
        allergies: vars.allergies,
        ...(vars.grade !== undefined ? { grade: vars.grade } : {}),
        ...(vars.likes !== undefined ? { likes: vars.likes } : {}),
        ...(vars.dislikes !== undefined ? { dislikes: vars.dislikes } : {}),
        updated_at: new Date().toISOString(),
      };
      // family_id scope is belt-and-suspenders on top of the RLS update policy.
      const { data, error } = await supabase
        .from("children")
        .update(update)
        .eq("id", vars.id)
        .eq("family_id", vars.familyId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "children"] });
      void qc.invalidateQueries({ queryKey: ["child", vars.id] });
    },
  });
}

/**
 * Edits the signed-in parent's own row — the only `parents` row RLS lets a
 * client write ("parents: update self").
 *
 * `family_id` is deliberately absent from the update: the policy's `with check`
 * pins it to `current_family_id()`, so sending it could only ever be a no-op or
 * a rejection. Switching families is an invitation flow, not a profile edit.
 */
export function useUpdateParent() {
  const qc = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async (vars: UpdateParentVars) => {
      const update: ParentUpdate = {
        name: vars.name,
        short: vars.short,
        color: vars.color,
        updated_at: new Date().toISOString(),
      };
      // auth_user_id scope is belt-and-suspenders on top of the RLS update policy.
      const { data, error } = await supabase
        .from("parents")
        .update(update)
        .eq("id", vars.id)
        .eq("auth_user_id", userId as string)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      // The row shows up under three different keys: as "me" (dashboard,
      // settings), in the family roster, and on its own profile route.
      void qc.invalidateQueries({ queryKey: currentParentKey(userId) });
      void qc.invalidateQueries({ queryKey: ["family", data.family_id, "parents"] });
      void qc.invalidateQueries({ queryKey: ["parent", data.id] });
    },
  });
}

/**
 * Renames the family through the "families: update own" policy.
 *
 * Only `name` goes out. The policy limits the row, not the columns; `settings`
 * is client-writable too. `updated_at` is stamped by the table's trigger, and the
 * DB constraint `families_name_length` (non-blank, at most 50 characters) is
 * mirrored client-side by `NAME_MAX_LENGTH` and the minimum-length check, so
 * the form rejects before a round trip. First caller: onboarding step 2 when
 * the user returns to it (entscheidungsrunde spec, Nr. 2).
 */
export function useUpdateFamily() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: UpdateFamilyVars) => {
      const { data, error } = await supabase
        .from("families")
        .update({ name })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data, vars) => {
      // The key `useFamily` reads; step 5 and the dashboard show the name.
      // Die bestätigte Zeile geht zuerst in den Cache: Schritt 2 vergleicht das
      // Feld mit dem gespeicherten Namen, und das muss auch dann der neue sein,
      // wenn das Nachladen noch läuft oder scheitert (offline).
      qc.setQueryData(["family", vars.id, "self"], data);
      void qc.invalidateQueries({ queryKey: ["family", vars.id, "self"] });
    },
  });
}

export function useDeleteChild() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, familyId }: DeleteChildVars) => {
      // family_id scope is belt-and-suspenders on top of the RLS delete policy.
      const { error } = await supabase
        .from("children")
        .delete()
        .eq("id", id)
        .eq("family_id", familyId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "children"] });
      void qc.invalidateQueries({ queryKey: ["child", vars.id] });
    },
  });
}

/**
 * Creates a partner invitation: one row, one single-use token, one person.
 *
 * Every call inserts — there is no reuse shortcut. That shortcut existed while
 * a partial unique index allowed only one open invitation per family; dropping
 * it (20260827080254) made "invite one more person" a thing the UI can express,
 * and re-sharing an existing link is now the card's own action rather than a
 * side effect of tapping create.
 */
export function useCreateInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ familyId }: CreateInvitationVars): Promise<InvitationRow> => {
      const { data, error } = await supabase
        .from("family_invitations")
        .insert({ family_id: familyId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "invitations"] });
    },
  });
}

/**
 * Rotates one invitation: the old token is retired and a fresh one takes its
 * place, for a link that leaked or that never reached the person it was meant
 * for. Returns the new token so the caller can share it right away.
 *
 * Goes through the `regenerate_invitation` RPC rather than a delete followed by
 * an insert, so the two writes cannot come apart: a client that dies between
 * them would otherwise leave the family one invitation short, with nothing left
 * to retry against. The RPC scopes to `current_family_id()` itself, since
 * SECURITY DEFINER puts it past RLS.
 */
export function useRegenerateInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ token }: RegenerateInvitationVars): Promise<string> => {
      const { data, error } = await supabase.rpc("regenerate_invitation", { p_token: token });
      if (error) throw error;
      return data; // the fresh token
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "invitations"] });
    },
  });
}

/**
 * Withdraws a pending invitation: the row is deleted, so its deep link stops
 * resolving in `accept_invitation`. Deleting rather than stamping `used_at`
 * keeps `used_at` meaning "someone joined with this token" — a revoked token
 * is not a used one.
 */
export function useRevokeInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ familyId, token }: RevokeInvitationVars) => {
      // family_id scope is belt-and-suspenders on top of the RLS delete policy.
      const { error } = await supabase
        .from("family_invitations")
        .delete()
        .eq("token", token)
        .eq("family_id", familyId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["family", vars.familyId, "invitations"] });
    },
  });
}
