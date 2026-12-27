import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DS } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";

import type { ConflictEntry } from "./conflictStore";

interface ConflictDialogProps {
  entry: ConflictEntry;
  onKeepMine: () => void;
  onKeepTheirs: () => void;
}

/**
 * Der Vergleich zweier Fassungen, mit zwei Auswegen.
 *
 * `Modal` statt `Alert.alert`, und das ist keine Geschmacksfrage:
 * react-native-web implementiert `Alert.alert` als No-Op (`static alert() {}`),
 * der Dialog wäre im Web-Bundle unsichtbar — ausgerechnet dort, wo der
 * Zwei-Client-Test läuft (ADR-031). Die Bauform ist dieselbe wie in
 * `DateTimePickerSheet.web.tsx`.
 *
 * Bewusst nur **zwei** Aktionen: „Abbrechen" fiele mit „Andere Fassung
 * behalten" zusammen, weil das Bearbeiten-Sheet längst zu ist — es gibt kein
 * Formular mehr, in das ein Abbruch zurückführen könnte. Der Scrim-Tap wirkt
 * wie „behalten": nichts tun heißt hier, dass die fremde Fassung gilt.
 *
 * `rows` darf leer sein (siehe `ShowConflictOptions.rows` in `conflictStore.ts`
 * für die möglichen Gründe). Dann stehen der Text und höchstens `warning`
 * allein — stilles Durchwinken wäre der Fehler, gegen den der Dialog gebaut ist.
 *
 * `warning` steht unter der Liste statt als letzte Zeile darin: Bei vielen
 * Zeilen läge sie sonst außer Sicht, während der Knopf, vor dem sie warnt,
 * schon zu sehen ist.
 */
export function ConflictDialog({ entry, onKeepMine, onKeepTheirs }: ConflictDialogProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onKeepTheirs}>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 24,
          // Oben und unten gleich, damit die Karte in der Mitte bleibt.
          paddingVertical: Math.max(24, insets.top, insets.bottom),
        }}
      >
        {/*
          Der Scrim liegt neben der Karte, nicht um sie herum: Unter einem
          `Pressable`, das die Berührung annimmt, scrollt die Liste auf iOS nicht
          (`_shouldDisableScrollInteraction` in React Native), und Zeilen blieben
          unsichtbar.

          `accessible={false}` ist Absicht: Sonst wäre er eine bildschirmfüllende
          Fläche für den Screenreader und ausgerechnet der verwerfende Weg der
          erste. Wer den Screenreader benutzt, nimmt den benannten Knopf.
        */}
        <Pressable
          testID="conflict-scrim"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: DS.components.bottomSheet.scrimColor,
          }}
          accessible={false}
          importantForAccessibility="no"
          onPress={onKeepTheirs}
        />
        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 20,
            padding: 20,
            gap: 14,
            width: "100%",
            maxWidth: 420,
            flexShrink: 1,
          }}
        >
          {/*
            Überschrift und Text scrollen mit: Bei großer Systemschrift füllen sie
            allein den Bildschirm, und der zweite Knopf läge darunter.
          */}
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 14 }}>
            <Text variant="h2">{entry.title}</Text>
            <Text variant="body" tone="inkSecondary">
              {entry.body}
            </Text>
            {entry.rows.length > 0 ? (
              <View style={{ gap: 12 }}>
                {entry.rows.map((row) => (
                  <View
                    key={row.label}
                    style={{
                      backgroundColor: theme.cardSubtle,
                      borderRadius: 14,
                      padding: 12,
                      gap: 6,
                    }}
                  >
                    <Text variant="caption" tone="inkTertiary">
                      {row.label}
                    </Text>
                    <Text variant="body">{row.theirs}</Text>
                    {row.mine === undefined ? null : (
                      <Text variant="body" tone="primaryStrong">
                        {row.mine}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>

          {entry.warning ? (
            <View className="rounded-xl bg-warning-soft px-3 py-2">
              <Text variant="caption" tone="accentStrong">
                {entry.warning}
              </Text>
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Button label={entry.keepMineLabel} size="lg" block onPress={onKeepMine} />
            <Button
              label={entry.keepTheirsLabel}
              variant="soft"
              tone="neutral"
              size="lg"
              block
              onPress={onKeepTheirs}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
