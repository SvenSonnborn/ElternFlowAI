export { AuthGate } from "./AuthGate";
export {
  AVATAR_COLOR_NAMES,
  AVATAR_COLORS,
  capShort,
  deriveShort,
  NAME_MAX_LENGTH,
  normalizeShort,
} from "./avatarColor";
export {
  useChild,
  useFamily,
  useFamilyChildren,
  useFamilyParents,
  useFamilyPendingInvitations,
  useParent,
  type ChildRow,
  type FamilyRow,
  type InvitationRow,
} from "./familyQueries";
export {
  decideRoute,
  segmentToGroup,
  type RouteDecisionInput,
  type RouteGroup,
  type RoutePath,
} from "./decideRoute";
export {
  decideInviteLink,
  type InviteLinkAction,
  type InviteLinkDone,
  type InviteLinkInput,
} from "./decideInviteLink";
export { initDeepLinkHandler, parseDeepLink, type ParsedDeepLink } from "./deepLinkHandler";
export { type AuthLink, usePendingAuthLinkStore } from "./pendingAuthLink";
export {
  clearPendingInviteToken,
  markInviteLinkDone,
  usePendingInviteStore,
} from "./pendingInvite";
export { mapAuthError, type AuthErrorKey } from "./errors";
export { inviteExpiry, type InviteExpiry } from "./inviteStatus";
export { useSignUp, useSignIn, useSignOut, useResetPassword, useUpdatePassword } from "./mutations";
export {
  onboardingResumeStep,
  ONBOARDING_RESUME_HREF,
  type OnboardingResumeInput,
  type OnboardingResumeStep,
} from "./onboardingResume";
export { passwordStrength, type PasswordStrength, type StrengthLabel } from "./passwordStrength";
export {
  useCreateFamily,
  useAcceptInvitation,
  useCreateChild,
  useUpdateChild,
  useDeleteChild,
  useUpdateParent,
  useUpdateFamily,
  useCreateInvitation,
  useRegenerateInvitation,
  useRevokeInvitation,
} from "./familyMutations";
export {
  selectStatus,
  useInitSession,
  useSession,
  useSessionStore,
  type SessionStatus,
  type SessionStoreSnapshot,
} from "./session";
export {
  currentParentKey,
  shouldFetchParent,
  useCurrentParent,
  type ParentRow,
} from "./useCurrentParent";
export { useInvitePartner } from "./useInvitePartner";
