import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { SubmitLock } from "@/app-sections/shared";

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
import { useStepLock } from "./useStepLock";

/**
 * Onboarding-Schritt 2: Wer schon eine Eltern-Zeile hat, bearbeitet
 * (`Step2Edit`), alle anderen gründen eine Familie oder treten per Einladung
 * bei. Die Auswahl fällt bei jedem Render, nicht einmal beim Mount, weil
 * Schritt 2 im Stack hinter Schritt 3 gemountet bleibt: Nach dem Gründen
 * schaltet dieselbe Instanz auf die Bearbeitung um, und wer zurückkommt, legt
 * keine zweite Familie an.
 *
 * Die Sperre gegen Doppeltippen lebt hier und geht an beide Formulare, damit
 * der Wechsel auf die Bearbeiten-Maske keine frische, freie Sperre mitbringt:
 * Sonst wäre „Weiter" direkt nach dem Gründen, während Schritt 3 noch
 * hereinfährt, wieder bedienbar (Spec 2026-12-09-onboarding-doppeltippen).
 *
 * Die Eltern-Zeile schlägt einen gemerkten Einladungstoken (Spec
 * 2026-12-08-entscheidungsrunde, Nr. 2, „Eltern-Zeile und neuer Link
 * zugleich"): Ein Beitritt scheiterte ohnehin mit 23505.
 */
export function Step2FamilyAndName() {
  const parent = useCurrentParent();
  const lock = useStepLock();
  // `AuthGate` lädt die Eltern-Zeile, bevor es das Onboarding zeigt. Ein
  // „lädt noch" fällt deshalb aufs Gründen-Formular und schaltet um, sobald
  // die Zeile da ist.
  return parent.data ? <Step2Edit parent={parent.data} lock={lock} /> : <Step2Create lock={lock} />;
}

function Step2Create({ lock }: { lock: SubmitLock }) {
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
  // Beim Beitritt zählt nur ein Fehler zum aktuellen Token: Kommt ein neuer
  // Link, verschwindet die alte Meldung. Beim Gründen bleibt der Beitrittsfehler
  // stehen, damit „Link abgelaufen" nach dem Umschalten sichtbar bleibt.
  const error = isInvitePath
    ? acceptInvitation.variables?.token === inviteToken
      ? acceptInvitation.error
      : null
    : (createFamily.error ?? acceptInvitation.error);
  const errorKey = error ? mapAuthError(error) : null;

  async function onSubmit() {
    if (!canSubmit) return;
    if (!lock.tryLock()) return;
    const short = deriveShort(parentName);
    try {
      if (isInvitePath && inviteToken) {
        // Ein alter Gründen-Fehler gewänne sonst nach 22023 gegen „Link abgelaufen".
        createFamily.reset();
        await acceptInvitation.mutateAsync({
          token: inviteToken,
          parentName: parentName.trim(),
          short,
          color,
        });
      } else {
        // Die Link-Meldung geht mit dem neuen Versuch.
        acceptInvitation.reset();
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
      // nicht vor dem `push` abzuwarten: Die Eltern-Zeile steht schon im Cache,
      // und Schritt 2 zeigte sonst vor dem Wechsel kurz das Bearbeiten-Formular.
      if (isInvitePath) void clearPendingInviteToken(inviteToken);
    } catch (err) {
      const key = mapAuthError(err);
      // If the user already belongs to a family (23505), the AuthGate would
      // route to /(tabs) on its next render anyway — make it explicit.
      if (key === "auth.error.alreadyInFamily") {
        router.replace("/(tabs)");
        return;
      }
      // Jeder andere Fehler lässt den Nutzer auf Schritt 2, auch 22023: Das
      // Formular schaltet aufs Gründen um, und „Weiter" muss sofort gründen.
      lock.unlock();
      if (key === "auth.error.linkExpired" && isInvitePath) {
        // Abgelaufen oder benutzt (22023): Token verwerfen, das Formular schaltet
        // auf „Familie gründen" um, Name und Farbe bleiben. Der Server ist die
        // eine Stelle, die über Ablauf entscheidet — kein Vorab-Check beim
        // Merken (Spec 2026-12-08-entscheidungsrunde, Nr. 3).
        void clearPendingInviteToken(inviteToken);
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
