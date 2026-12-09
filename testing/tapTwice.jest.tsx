import { screen } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable, Text } from "react-native";

import { renderScreen } from "./renderScreen";
import { tapTwice } from "./tapTwice";

const presses: number[] = [];

function Counter() {
  const [renders, setRenders] = useState(0);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        presses.push(renders);
        setRenders((n) => n + 1);
      }}
    >
      <Text>Drücken</Text>
    </Pressable>
  );
}

describe("tapTwice", () => {
  it("beide Taps sehen denselben Render", async () => {
    presses.length = 0;
    await renderScreen(<Counter />);
    await tapTwice(screen.getByRole("button", { name: "Drücken" }));
    expect(presses).toEqual([0, 0]);
  });
});
