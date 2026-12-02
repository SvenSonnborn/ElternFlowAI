import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import type { Database } from "@/features/supabase/database.types";
import type { RowsResponse } from "@/features/supabase/rows";

import { supabase } from "@/features/supabase";

export type FamilyRow = Database["public"]["Tables"]["families"]["Row"];
export type ParentRow = Database["public"]["Tables"]["parents"]["Row"];
export type ChildRow = Database["public"]["Tables"]["children"]["Row"];
export type InvitationRow = Database["public"]["Tables"]["family_invitations"]["Row"];

export function useFamily(familyId: string | undefined): UseQueryResult<FamilyRow | null, Error> {
  return useQuery({
    queryKey: ["family", familyId, "self"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select("*")
        .eq("id", familyId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(familyId),
  });
}

export function useParent(parentId: string | undefined): UseQueryResult<ParentRow | null, Error> {
  return useQuery({
    queryKey: ["parent", parentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parents")
        .select("*")
        .eq("id", parentId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(parentId),
  });
}

export function useFamilyParents(familyId: string | undefined): UseQueryResult<ParentRow[], Error> {
  return useQuery({
    queryKey: ["family", familyId, "parents"],
    queryFn: async () => {
      const { data, error }: RowsResponse<ParentRow> = await supabase
        .from("parents")
        .select("*")
        .eq("family_id", familyId as string);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(familyId),
  });
}

export function useChild(childId: string | undefined): UseQueryResult<ChildRow | null, Error> {
  return useQuery({
    queryKey: ["child", childId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("children")
        .select("*")
        .eq("id", childId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(childId),
  });
}

export function useFamilyChildren(familyId: string | undefined): UseQueryResult<ChildRow[], Error> {
  return useQuery({
    queryKey: ["family", familyId, "children"],
    queryFn: async () => {
      const { data, error }: RowsResponse<ChildRow> = await supabase
        .from("children")
        .select("*")
        .eq("family_id", familyId as string);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(familyId),
  });
}

export function useFamilyPendingInvitations(
  familyId: string | undefined,
): UseQueryResult<InvitationRow[], Error> {
  return useQuery({
    queryKey: ["family", familyId, "invitations"],
    queryFn: async () => {
      // Mirror accept_invitation's predicate (unused AND not expired) so the
      // "Einladung ausstehend" indicator only shows invites that can still be
      // accepted.
      const { data, error }: RowsResponse<InvitationRow> = await supabase
        .from("family_invitations")
        .select("*")
        .eq("family_id", familyId as string)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(familyId),
  });
}
