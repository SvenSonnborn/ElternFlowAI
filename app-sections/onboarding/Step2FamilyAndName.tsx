import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/design-system/ui";
import {
  AVATAR_COLORS,
  clearPendingInviteToken,
  deriveShort,
  mapAuthError,
  useAcceptInvitation,
  useCreateFamily,
  useCurrentParent,
  usePendingInviteStore,
} from "@/features/auth";

import { OnboardingShell } from "./OnboardingShell";
import { Step2Edit } from "./Step2Edit";
import { Step2Fields } from "./Step2Fields";

/**
 * Onboarding-Schritt 2: Wer schon eine Eltern-Zeile hat, bearbeitet
 * (`Step2Edit`), alle anderen gründen eine Familie oder treten per Einladung
 * bei. Die Auswahl fällt bei jedem Render, nicht einmal beim Mount, weil
 * Schritt 2 im Stack hinter Schritt 3 gemountet bleibt: Nach dem Gründen
 * schaltet dieselbe Instanz auf die Bearbeitung um, und wer zurückkommt, legt
 * keine zweite Familie an.
 *
 * Die Eltern-Zeile schlägt einen gemerkten Einladungstoken (Spec
 * 2026-12-08-entscheidungsrunde, Nr. 2, „Eltern-Zeile und neuer Link
 * zugleich"): Ein Beitritt scheiterte ohnehin mit 23505.
 */
export function Step2FamilyAndName() {
  const parent = useCurrentParent();
  // `AuthGate` lädt die Eltern-Zeile, bevor es das Onboarding zeigt. Ein
  // „lädt noch" fällt deshalb aufs Gründen-Formular und schaltet um, sobald
  // die Zeile da ist.
  return parent.data ? <Step2Edit parent={parent.data} /> : <Step2Create />;
}

function Step2Create() {
  const { t } = useTranslation();
  const createFamily = useCreateFamily();
  const acceptInvitation = useAcceptInvitation();

  const [familyName, setFamilyName] = useState("");
  const [parentName, setParentName] = useState("");
  const [color, setColor] = useState<string>(AVATAR_COLORS[0]);
  const inviteToken = usePendingInviteStore((s) => s.token);
  const inviteChecked = usePendingInviteStore((s) => s.hydrated);

  const isInvitePath = inviteToken !== null;
  const familyOk = isInvitePath || familyName.trim().length >= 2;
  const parentOk = parentName.trim().length >= 2;
  const pending = createFamily.isPending || acceptInvitation.isPending;
  const canSubmit = inviteChecked && familyOk && parentOk && !pending;
  const errorKey = createFamily.error
    ? mapAuthError(createFamily.error)
    : acceptInvitation.error
      ? mapAuthError(acceptInvitation.error)
      : null;

  async function onSubmit() {
    if (!canSubmit) return;
    const short = deriveShort(parentName);
    try {
      if (isInvitePath && inviteToken) {
        await acceptInvitation.mutateAsync({
          token: inviteToken,
          parentName: parentName.trim(),
          short,
          color,
        });
      } else {
        await createFamily.mutateAsync({
          familyName: familyName.trim(),
          parentName: parentName.trim(),
          short,
          color,
        });
      }
      router.push("/(onboarding)/3");
      // Der Token kommt reaktiv aus dem Store; `push` und Verwerfen laufen im
      // selben Tick und React bündelt beide. Entscheidend ist, das Verwerfen
      // nicht vor dem `push` abzuwarten: Sonst schaltete das Formular vor dem
      // Wechsel kurz auf „Familie gründen" um.
      if (isInvitePath) void clearPendingInviteToken(inviteToken);
    } catch (err) {
      // If the user already belongs to a family (23505), the AuthGate would
      // route to /(tabs) on its next render anyway — make it explicit.
      if (mapAuthError(err) === "auth.error.alreadyInFamily") {
        router.replace("/(tabs)");
      }
    }
  }

  return (
    <OnboardingShell
      step={2}
      footer={
        <Button
          label={isInvitePath ? t("onb.s2.submitInvite") : t("onb.s2.submit")}
          tone="primary"
          variant="solid"
          size="lg"
          block
          loading={pending}
          onPress={() => {
            void onSubmit();
          }}
          disabled={!canSubmit}
        />
      }
    >
      <Step2Fields
        errorKey={errorKey}
        family={isInvitePath ? null : { value: familyName, onChange: setFamilyName }}
        parentName={parentName}
        onParentName={setParentName}
        color={color}
        onColor={setColor}
      />
    </OnboardingShell>
  );
}
