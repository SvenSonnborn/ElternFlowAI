import { Switch, type SwitchProps, View } from "react-native";

/**
 * Der Schalter einer Zeile, die selbst der Schalter ist. Die Zeile trägt
 * `accessibilityRole="switch"`, `aria-checked` und den Namen aus ihrem Text;
 * der RN-`Switch` darin zeigt nur den Zustand und ist keine zweite Bedienstelle.
 *
 * Auf Web rendert `Switch` ein `<input type=checkbox>` ohne Namen, das einen
 * eigenen Tab-Stopp und eine eigene Tippfläche (40×20) hätte. `inert` nimmt den
 * Teilbaum aus Tab-Reihenfolge, Zugänglichkeitsbaum und Zeigerereignissen;
 * `aria-hidden` allein ließe das Eingabefeld fokussierbar. Nativ erledigen das
 * `importantForAccessibility`, `accessibilityElementsHidden` und
 * `pointerEvents="none"` — der Tipp landet auf der Zeile.
 *
 * `pointerEvents` sitzt an einer umgebenden `View`: Android wertet es nur an
 * Views aus, am nativen Schalter nicht. Dort würde der Schalter Ziel des Tipps,
 * RNs `Switch` übernähme den Responder, und ohne `onValueChange` verpuffte der
 * Tipp, statt die Zeile auszulösen.
 *
 * Kein `disabled`: das färbt den Schalter auf Web grau um.
 */
export function DecorativeSwitch(props: Omit<SwitchProps, "disabled" | "onValueChange">) {
  return (
    <View pointerEvents="none">
      <Switch
        {...props}
        {...{ inert: true }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        tabIndex={-1}
      />
    </View>
  );
}
