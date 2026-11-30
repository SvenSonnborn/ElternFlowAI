import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { Platform, Pressable } from "react-native";

import { RadioGroup } from "./RadioGroup";
import { SelectionPressable } from "./SelectionPressable";

// Ohne `renderScreen`: dessen ThemeProvider schreibt bei `Platform.OS === "web"`
// CSS-Variablen ins `document`, das es unter jest-expo nicht gibt.

function keyDown(key: string, repeat = false, modifiers: Record<string, boolean> = {}) {
  return { nativeEvent: { key, repeat, ...modifiers }, preventDefault: jest.fn() };
}

function Farben({
  initial,
  disabled = [],
  label = "Farbe",
  options = ["Rot", "Grün", "Blau"],
}: {
  initial: string | null;
  disabled?: string[];
  label?: string;
  options?: string[];
}) {
  const [value, setValue] = useState(initial);
  return (
    <RadioGroup accessibilityLabel={label}>
      {options.map((n) => (
        <SelectionPressable
          key={n}
          accessibilityRole="radio"
          accessibilityLabel={n}
          aria-checked={value === n}
          disabled={disabled.includes(n)}
          onPress={() => setValue(n)}
        />
      ))}
    </RadioGroup>
  );
}

const radio = (name: string) => screen.getByRole("radio", { name });

describe("RadioGroup auf Web", () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "web");
  });

  it("nur die gewählte Option ist Tab-Stopp", async () => {
    await render(<Farben initial="Grün" />);
    expect(radio("Rot").props.tabIndex).toBe(-1);
    expect(radio("Grün").props.tabIndex).toBe(0);
    expect(radio("Blau").props.tabIndex).toBe(-1);
  });

  it("ohne Auswahl ist die erste freie Option Tab-Stopp", async () => {
    await render(<Farben initial={null} disabled={["Rot"]} />);
    expect(radio("Rot").props.tabIndex).toBe(-1);
    expect(radio("Grün").props.tabIndex).toBe(0);
    expect(radio("Blau").props.tabIndex).toBe(-1);
  });

  it("ist die gewählte Option deaktiviert, wird die erste freie Tab-Stopp", async () => {
    await render(<Farben initial="Rot" disabled={["Rot"]} />);
    expect(radio("Rot").props.tabIndex).toBe(-1);
    expect(radio("Grün").props.tabIndex).toBe(0);
  });

  it("Pfeil rechts und unten wählen die nächste, am Ende die erste", async () => {
    await render(<Farben initial="Grün" />);
    const right = keyDown("ArrowRight");
    await fireEvent(radio("Grün"), "keyDown", right);
    expect(radio("Blau")).toBeChecked();
    expect(radio("Blau").props.tabIndex).toBe(0);
    expect(radio("Grün").props.tabIndex).toBe(-1);
    expect(right.preventDefault).toHaveBeenCalled();

    await fireEvent(radio("Blau"), "keyDown", keyDown("ArrowDown"));
    expect(radio("Rot")).toBeChecked();
  });

  it("Pfeil links und oben wählen die vorige, am Anfang die letzte", async () => {
    await render(<Farben initial="Grün" />);
    await fireEvent(radio("Grün"), "keyDown", keyDown("ArrowLeft"));
    expect(radio("Rot")).toBeChecked();

    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowUp"));
    expect(radio("Blau")).toBeChecked();
  });

  it("überspringt deaktivierte Optionen", async () => {
    await render(<Farben initial="Rot" disabled={["Grün"]} />);
    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowRight"));
    expect(radio("Blau")).toBeChecked();
  });

  it("Pfeil wählt die einzige Option, wenn nichts gewählt ist", async () => {
    await render(<Farben initial={null} options={["Rot"]} />);
    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowRight"));
    expect(radio("Rot")).toBeChecked();
  });

  it("Pfeil wählt die erste Option, wenn alle anderen deaktiviert sind", async () => {
    await render(<Farben initial={null} disabled={["Grün"]} options={["Rot", "Grün"]} />);
    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowRight"));
    expect(radio("Rot")).toBeChecked();
  });

  it("Pfeil löst bei einer schon gewählten einzigen Option kein onPress aus", async () => {
    const onPress = jest.fn();
    await render(
      <RadioGroup accessibilityLabel="Farbe">
        <SelectionPressable
          accessibilityRole="radio"
          accessibilityLabel="Rot"
          aria-checked
          onPress={onPress}
        />
      </RadioGroup>,
    );
    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowRight"));
    expect(radio("Rot")).toBeChecked();
    expect(onPress).not.toHaveBeenCalled();
  });

  it("ein Pfeil bleibt in seiner Gruppe", async () => {
    await render(
      <>
        <Farben initial="Rot" />
        <Farben initial="S" label="Größe" options={["S", "M", "L"]} />
      </>,
    );
    await fireEvent(radio("Rot"), "keyDown", keyDown("ArrowRight"));
    expect(radio("Grün")).toBeChecked();
    expect(radio("S")).toBeChecked();
    expect(radio("M")).not.toBeChecked();
    expect(radio("S").props.tabIndex).toBe(0);
  });

  it.each(["altKey", "ctrlKey", "metaKey", "shiftKey"])(
    "Pfeil mit %s bleibt beim Browser: keine Auswahl, kein preventDefault",
    async (modifier) => {
      await render(<Farben initial="Grün" />);
      const event = keyDown("ArrowRight", false, { [modifier]: true });
      await fireEvent(radio("Grün"), "keyDown", event);
      expect(radio("Grün")).toBeChecked();
      expect(radio("Blau")).not.toBeChecked();
      expect(event.preventDefault).not.toHaveBeenCalled();
    },
  );

  it("der Tab-Stopp folgt einer Wertänderung von außen", async () => {
    function Harness() {
      const [value, setValue] = useState("Rot");
      return (
        <>
          <Pressable accessibilityLabel="extern" onPress={() => setValue("Blau")} />
          <RadioGroup accessibilityLabel="Farbe">
            {["Rot", "Grün", "Blau"].map((n) => (
              <SelectionPressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={n}
                aria-checked={value === n}
                onPress={() => setValue(n)}
              />
            ))}
          </RadioGroup>
        </>
      );
    }
    await render(<Harness />);
    expect(radio("Rot").props.tabIndex).toBe(0);
    await fireEvent.press(screen.getByLabelText("extern"));
    expect(radio("Blau").props.tabIndex).toBe(0);
    expect(radio("Rot").props.tabIndex).toBe(-1);
  });

  it("die Leertaste wählt in der Gruppe weiter aus", async () => {
    await render(<Farben initial="Grün" />);
    const space = keyDown(" ");
    await fireEvent(radio("Rot"), "keyDown", space);
    expect(radio("Rot")).toBeChecked();
    expect(space.preventDefault).toHaveBeenCalled();
  });

  it("außerhalb einer RadioGroup: kein tabIndex", async () => {
    await render(
      <SelectionPressable
        accessibilityRole="radio"
        accessibilityLabel="Rot"
        aria-checked={false}
        onPress={() => {}}
      />,
    );
    expect(radio("Rot").props.tabIndex).toBeUndefined();
  });
});

describe("RadioGroup nativ", () => {
  it("nativ: kein tabIndex und kein Tastatur-Handler", async () => {
    await render(<Farben initial="Grün" />);
    for (const name of ["Rot", "Grün", "Blau"]) {
      expect(radio(name).props.tabIndex).toBeUndefined();
      expect(radio(name).props.onKeyDown).toBeUndefined();
    }
  });
});
