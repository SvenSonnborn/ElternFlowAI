import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { SubmitLock } from "@/app-sections/shared";

import { Button } from "@/design-system/ui";
import {
  deriveShort,
  mapAuthError,
  useFamily,
  useFamilyParents,
  useUpdateFamily,
  useUpdateParent,
  type ParentRow,
} from "@/features/auth";

import { OnboardingShell } from "./OnboardingShell";
import { Step2Fields } from "./Step2Fields";

/**
 * Schritt 2 für ein Elternteil, das schon eine Eltern-Zeile hat: Wer aus
 * Schritt 3 zurückkommt, bearbeitet seine Familie, statt eine zweite zu gründen
 * (Spec 2026-12-08-entscheidungsrunde, Nr. 2; `patterns/onboarding.md`: „the
 * user can step back without losing entered data"). „Weiter" schreibt nur, was
 * vom gespeicherten Stand abweicht, und geht sonst ohne Schreiben zu Schritt 3.
 *
 * Die Felder halten Entwürfe (`null` = unberührt) statt per Effekt aus den
 * Live-Werten befüllter Zustände: Familie und Elternliste können erst nach dem
 * Mount eintreffen, und ein unberührtes Feld zeigt dann einfach den Live-Wert.
 * Das Familienfeld erscheint nur, wenn beide geladen sind und der Nutzer das
 * einzige Elternteil ist; wer per Einladung beigetreten ist, sieht es nie, auch
 * nicht kurz.
 *
 * Zwei Schreibvorgänge statt eines RPC, Familie zuerst: Jede Tabelle hat ihre
 * eigene Policy und ihren vorhandenen Schreibweg. Scheitert die Eltern-Zeile,
 * ist der Familienname schon gespeichert und wird nachgeladen; ein erneutes
 * „Weiter" schreibt dann nur noch, was weiter abweicht.
 *
 * `lock` kommt von `Step2FamilyAndName` und ist dieselbe Sperre wie beim
 * Gründen (warum, steht dort). Freigegeben wird hier nur bei Fehler; nach
 * „Weiter" bleibt sie zu, bis Schritt 2 wieder den Fokus bekommt.
 */
export function Step2Edit({ parent, lock }: { parent: ParentRow; lock: SubmitLock }) {
  const { t } = useTranslation();
  const family = useFamily(parent.family_id);
  const parents = useFamilyParents(parent.family_id);
  const updateFamily = useUpdateFamily();
  const updateParent = useUpdateParent();

  const [familyDraft, setFamilyDraft] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [colorDraft, setColorDraft] = useState<string | null>(null);

  const liveFamilyName = family.data?.name ?? "";
  const familyName = familyDraft ?? liveFamilyName;
  const parentName = nameDraft ?? parent.name;
  const color = colorDraft ?? parent.color;

  const showFamily = family.data != null && parents.data?.length === 1;
  const familyChanged = showFamily && familyName.trim() !== liveFamilyName;
  const parentChanged = parentName.trim() !== parent.name || color !== parent.color;

  const familyOk = !showFamily || familyName.trim().length >= 2;
  const parentOk = parentName.trim().length >= 2;
  const pending = updateFamily.isPending || updateParent.isPending;
  const canSubmit = familyOk && parentOk && !pending;
  const error = updateFamily.error ?? updateParent.error;
  const errorKey = error ? mapAuthError(error) : null;

  async function onSubmit() {
    if (!canSubmit) return;
    if (!lock.tryLock()) return;
    // Ein Weiter, das einen Schreibvorgang überspringt, ließe dessen alte
    // Meldung stehen.
    updateFamily.reset();
    updateParent.reset();
    try {
      if (familyChanged) {
        await updateFamily.mutateAsync({ id: parent.family_id, name: familyName.trim() });
      }
      if (parentChanged) {
        await updateParent.mutateAsync({
          id: parent.id,
          name: parentName.trim(),
          short: deriveShort(parentName),
          color,
        });
      }
      router.push("/(onboarding)/3");
    } catch {
      // Die Meldung zeigt `errorKey`; der Nutzer bleibt auf Schritt 2.
      lock.unlock();
    }
  }

  return (
    <OnboardingShell
      step={2}
      footer={
        <Button
          label={t("onb.s2.submit")}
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
        family={showFamily ? { value: familyName, onChange: setFamilyDraft } : null}
        parentName={parentName}
        onParentName={setNameDraft}
        color={color}
        onColor={setColorDraft}
      />
    </OnboardingShell>
  );
}
