import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { Platform, View, type PressableInstance, type ViewProps } from "react-native";

export type RadioGroupProps = Omit<ViewProps, "accessibilityRole" | "role"> & {
  accessibilityLabel: string;
  children: ReactNode;
};

interface RadioOption {
  checked: boolean;
  disabled: boolean;
  select: (() => void) | undefined;
  node: RefObject<PressableInstance | null>;
}

const STEPS: Partial<Record<string, 1 | -1>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

// Die Optionen liegen außerhalb von React-State: Sie melden sich in Effekten
// an, und die Gruppe rendert nur neu, wenn der Tab-Stopp wechselt.
function createRegistry(onTabStop: (id: string | null) => void) {
  const options = new Map<string, RadioOption>();

  // Anmeldereihenfolge, auf Web nach DOM-Position sortiert: Eine später
  // eingehängte Option (eine Liste wächst) meldet sich zuletzt an, steht im DOM
  // aber womöglich vorn. Unter jest fehlt `compareDocumentPosition`, die stabile
  // Sortierung lässt die Anmeldereihenfolge dann stehen.
  function ordered() {
    return [...options].sort(([, a], [, b]) => {
      const x = a.node.current;
      const y = b.node.current;
      if (typeof x?.compareDocumentPosition !== "function" || y === null) return 0;
      return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
  }

  function refresh() {
    const free = ordered().filter(([, option]) => !option.disabled);
    onTabStop((free.find(([, option]) => option.checked) ?? free[0])?.[0] ?? null);
  }

  return {
    set(id: string, option: RadioOption) {
      options.set(id, option);
      refresh();
    },
    remove(id: string) {
      options.delete(id);
      refresh();
    },
    move(id: string, step: 1 | -1) {
      const list = ordered();
      const from = list.findIndex(([key]) => key === id);
      for (let i = 1; i <= list.length; i++) {
        // Im Bereich: `from` ≥ 0, weil die rufende Option angemeldet ist; Rest modulo Länge.
        const [, target] = list[(from + step * i + list.length) % list.length]!;
        if (target.disabled) continue;
        target.node.current?.focus();
        // Der Umlauf endet bei der Startoption (i === length): ist sie schon
        // gewählt, bleibt es dabei, ohne ein weiteres onPress.
        if (!target.checked) target.select?.();
        return;
      }
    },
  };
}

// Schreibt in den Ref eines Aufrufers, wie React es täte; eine Aufräumfunktion
// eines Callback-Refs (React 19) geht an React zurück.
function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") return ref(value);
  if (ref) ref.current = value;
}

const RadioGroupContext = createContext<{
  registry: ReturnType<typeof createRegistry>;
  tabStop: string | null;
} | null>(null);

/**
 * Container für eine Einfachauswahl aus `SelectionPressable`s mit Rolle
 * `radio`. Auf Web setzt die Gruppe das ARIA-Muster „ein Tab-Stopp je Gruppe“
 * um: Tab landet auf der gewählten Option (ohne Auswahl, oder ist sie
 * deaktiviert, auf der ersten freien) und verlässt die Gruppe beim nächsten
 * Tab; die Pfeiltasten wechseln Fokus und Auswahl, mit Umlauf, über
 * deaktivierte Optionen hinweg. Nativ bleibt es bei der Rolle: VoiceOver und
 * TalkBack führen selbst durch die Optionen (ADR-054).
 *
 * Die Optionen melden sich über einen Kontext an, die Gruppe kennt deshalb nur
 * die `SelectionPressable`s darin, egal wie tief sie im Layout stecken; ihre
 * Reihenfolge folgt auf Web dem DOM (siehe `ordered`). Eine ESLint-Regel
 * verbietet die Rolle `radiogroup` außerhalb dieser Datei und hält so jede
 * Gruppe hier (ADR-062).
 */
export function RadioGroup(props: RadioGroupProps) {
  const [tabStop, setTabStop] = useState<string | null>(null);
  const [registry] = useState(() => createRegistry(setTabStop));
  const value = useMemo(() => ({ registry, tabStop }), [registry, tabStop]);
  return (
    <RadioGroupContext.Provider value={value}>
      <View
        {...props}
        // eslint-disable-next-line no-restricted-syntax -- die eine Stelle, die die Rolle setzen darf
        accessibilityRole="radiogroup"
      />
    </RadioGroupContext.Provider>
  );
}

/**
 * Anbindung einer `SelectionPressable` an ihre `RadioGroup`. Liefert `null`,
 * wenn die Option nichts beiträgt: nativ, ohne Gruppe oder mit einer anderen
 * Rolle als `radio` — dann bleibt die `SelectionPressable` wie zuvor.
 *
 * Sonst meldet sich die Option bei jedem Render mit ihrem aktuellen Stand an;
 * die Gruppe bestimmt daraus den Tab-Stopp neu, auch wenn der Aufrufer die
 * Auswahl von außen ändert. `move` ruft das jüngste `onPress` der Zieloption.
 * Den DOM-Knoten (für Fokus und Reihenfolge) hält ein eigener Ref, `ref`
 * reicht den Knoten an den Ref des Aufrufers weiter.
 */
export function useRadioOption(
  role: string | undefined,
  checked: boolean,
  disabled: boolean,
  onPress: (() => void) | undefined,
  callerRef: Ref<PressableInstance> | undefined,
) {
  const group = useContext(RadioGroupContext);
  const active = Platform.OS === "web" && role === "radio" ? group : null;
  const registry = active?.registry ?? null;
  const id = useId();
  const node = useRef<PressableInstance>(null);

  useLayoutEffect(() => {
    registry?.set(id, { checked, disabled, select: onPress, node });
  });
  // Abmelden getrennt vom Aktualisieren: Ein Abmelden vor jedem Update setzte
  // die Option in der Anmeldereihenfolge ans Ende.
  useLayoutEffect(() => {
    if (registry) return () => registry.remove(id);
  }, [registry, id]);

  const ref = useCallback(
    (instance: PressableInstance | null) => {
      node.current = instance;
      return assignRef(callerRef, instance);
    },
    [callerRef],
  );

  if (active === null) return null;
  return {
    ref,
    tabIndex: active.tabStop === id ? 0 : -1,
    /** `true`, wenn `key` eine Pfeiltaste war und die Gruppe sie verarbeitet hat. */
    move(key: string) {
      const step = STEPS[key];
      if (step === undefined) return false;
      active.registry.move(id, step);
      return true;
    },
  } as const;
}
