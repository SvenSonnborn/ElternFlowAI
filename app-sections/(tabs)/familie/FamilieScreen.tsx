import { router } from "expo-router";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";

import {
  ChildAvatar,
  confirmDestructive,
  createSubmitLock,
  Icon,
  SectionHeader,
  TopBar,
} from "@/app-sections/shared";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Screen, Text } from "@/design-system/ui";
import {
  useCurrentParent,
  useFamilyChildren,
  useFamilyParents,
  useFamilyPendingInvitations,
  useInvitePartner,
  useRegenerateInvitation,
  useRevokeInvitation,
} from "@/features/auth";
import { ageFromBirthday } from "@/features/children";

import { PendingInviteCard } from "./PendingInviteCard";

export function FamilieScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const parent = useCurrentParent();
  const familyId = parent.data?.family_id;
  const childrenQ = useFamilyChildren(familyId);
  const parentsQ = useFamilyParents(familyId);
  const pendingQ = useFamilyPendingInvitations(familyId);
  const invite = useInvitePartner(familyId);
  const regenerate = useRegenerateInvitation();
  const revoke = useRevokeInvitation();
  const lock = useRef(createSubmitLock()).current;

  // Every invite action goes through one error banner, so only one may run at a
  // time. Without this the bottom button stayed live during a card action (and
  // vice versa): the second action's `clearActionErrors` would wipe the first
  // while it was still in flight, and the first could then report its failure
  // after the second had already finished.
  const actionInFlight = invite.isPending || regenerate.isPending || revoke.isPending;

  // TanStack keeps `isError` set until a mutation runs again or is reset.
  // Clearing all three when an action starts is what makes the banner show
  // *this* action's outcome: otherwise a failed revoke would keep the banner
  // after a later regenerate failed differently — or, worse, after one succeeded.
  function clearActionErrors() {
    invite.reset();
    regenerate.reset();
    revoke.reset();
  }

  async function handleRevoke(token: string) {
    if (!familyId) return;
    const confirmed = await confirmDestructive({
      title: t("familie.inviteRevokeTitle"),
      body: t("familie.inviteRevokeBody"),
      confirm: t("familie.inviteRevokeConfirm"),
      cancel: t("action.cancel"),
    });
    if (!confirmed) return;
    clearActionErrors();
    await revoke.mutateAsync({ familyId, token });
  }

  async function handleRegenerate(token: string) {
    if (!familyId) return;
    clearActionErrors();
    // Rotating a link nobody has seen would be pointless, so the new token goes
    // straight into the share sheet.
    const freshToken = await regenerate.mutateAsync({ familyId, token });
    await invite.shareToken(freshToken);
  }

  // Läufer für alle vier Einladungs-Aktionen. Einen Fehler zeigt das Banner
  // über den Zustand der Mutation, deshalb wird die Ablehnung hier nur
  // geschluckt; ein abgebrochenes Teilen ist ein weiches No-op, die Einladung
  // ist so oder so angelegt (oder erneuert). Die Sperre ergänzt `actionInFlight`
  // um zwei Lücken: den zweiten Tap vor dem nächsten Render und das offene
  // Teilen, bei dem keine Mutation läuft. Widerrufen sperrt schon vor dem
  // Bestätigungsdialog; ein Abbruch gibt frei, weil `run` dann zurückkehrt
  // (Spec 2026-12-09-onboarding-doppeltippen).
  function runInviteAction(run: () => Promise<unknown>) {
    if (!lock.tryLock()) return;
    void run()
      .catch(() => {})
      .finally(() => lock.unlock());
  }

  const children = childrenQ.data ?? [];
  const parents = parentsQ.data ?? [];
  const pendingInvites = pendingQ.data ?? [];
  const hasPendingInvite = pendingInvites.length > 0;
  const isLoading =
    parent.isLoading || childrenQ.isLoading || parentsQ.isLoading || pendingQ.isLoading;
  const isLoadingError =
    parent.isLoadingError ||
    childrenQ.isLoadingError ||
    parentsQ.isLoadingError ||
    pendingQ.isLoadingError;

  const sub = `${t("familie.childrenCount", { count: children.length })} · ${t("familie.parentsCount", { n: parents.length })}`;

  // At most one of the three can be in error at a time (see clearActionErrors),
  // so this chain reports the last action's outcome regardless of its order.
  const errorMessage = invite.errorKey
    ? t(invite.errorKey)
    : revoke.isError
      ? t("familie.inviteRevokeError")
      : regenerate.isError
        ? t("familie.inviteRegenerateError")
        : null;

  return (
    <Screen scroll>
      <TopBar title={t("nav.family")} sub={sub} />

      {isLoading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={theme.primary} />
        </View>
      ) : isLoadingError ? (
        <Card className="items-center py-6">
          <Text variant="body" tone="inkSecondary">
            {t("familie.loadError")}
          </Text>
        </Card>
      ) : (
        <>
          <SectionHeader title={t("familie.parents")} />
          <View className="gap-2">
            {parents.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => router.push(`/parent/${p.id}`)}
                accessibilityRole="button"
                className="active:opacity-80"
              >
                <Card className="flex-row items-center gap-3">
                  <ChildAvatar name={p.name} short={p.short} color={p.color} size="lg" decorative />
                  <View className="flex-1">
                    <Text variant="listTitle">{p.name}</Text>
                  </View>
                  <Icon name="chevron-right" size={16} color={theme.inkTertiary} />
                </Card>
              </Pressable>
            ))}
            {pendingInvites.map((inv) => (
              <PendingInviteCard
                key={inv.token}
                invitation={inv}
                onShare={() =>
                  runInviteAction(() => {
                    clearActionErrors();
                    return invite.shareToken(inv.token);
                  })
                }
                onRegenerate={() => runInviteAction(() => handleRegenerate(inv.token))}
                onRevoke={() => runInviteAction(() => handleRevoke(inv.token))}
                // One mutation instance serves every card, so scope the
                // spinner to the token actually being rotated.
                isRegenerating={regenerate.isPending && regenerate.variables.token === inv.token}
                isBusy={actionInFlight}
              />
            ))}
          </View>

          <SectionHeader title={t("familie.children")} />
          {children.length === 0 ? (
            <Card className="items-center py-6">
              <Text variant="body" tone="inkSecondary" className="text-center">
                {t("familie.empty")}
              </Text>
            </Card>
          ) : (
            <View className="gap-2">
              {children.map((child) => (
                <Pressable
                  key={child.id}
                  onPress={() => router.push(`/child/${child.id}`)}
                  accessibilityRole="button"
                  className="active:opacity-80"
                >
                  <Card className="flex-row items-center gap-3">
                    <ChildAvatar name={child.name} color={child.color} size="lg" decorative />
                    <View className="flex-1">
                      <Text variant="listTitle">{child.name}</Text>
                      <Text variant="caption" tone="inkSecondary">
                        {t("familie.yearsOld", { count: ageFromBirthday(child.birthday) })}
                        {child.grade ? ` · ${child.grade}` : ""}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={16} color={theme.inkTertiary} />
                  </Card>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}

      {errorMessage ? (
        <View
          className="mt-6 rounded-xl border border-danger bg-danger-soft p-3"
          accessibilityRole="alert"
        >
          <Text variant="body" tone="danger">
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <View className="mt-6 gap-3">
        <Button
          label={t("familie.addChild")}
          tone="primary"
          block
          onPress={() => router.push("/child/new")}
        />
        <Button
          // Always mints a new invitation. Once one is already open, say so —
          // "Partner einladen" would read like it re-opens the pending one.
          label={hasPendingInvite ? t("familie.inviteAnother") : t("familie.invitePartner")}
          variant="soft"
          tone="primary"
          block
          loading={invite.isPending}
          disabled={!invite.canSend || actionInFlight}
          onPress={() =>
            runInviteAction(() => {
              clearActionErrors();
              return invite.send();
            })
          }
        />
      </View>
    </Screen>
  );
}
