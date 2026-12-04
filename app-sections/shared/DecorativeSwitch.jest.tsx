import { render, screen } from "@testing-library/react-native";

import { DecorativeSwitch } from "./DecorativeSwitch";

type Node = { props: { pointerEvents?: string }; parent: Node | null };

describe("DecorativeSwitch", () => {
  // Android wertet `pointerEvents` nur an Views aus, nicht am nativen Schalter:
  // Dort wird der Schalter selbst Ziel des Tipps, RNs `Switch` übernimmt den
  // Responder, und die Zeile darüber erfährt nichts.
  it("ein Vorfahr des Schalters lässt keine Tipps durch", async () => {
    await render(<DecorativeSwitch value={false} />);
    const control = screen.getByRole("switch", { includeHiddenElements: true }) as Node;
    let ancestor = control.parent;
    while (ancestor && ancestor.props.pointerEvents !== "none") ancestor = ancestor.parent;
    expect(ancestor).not.toBeNull();
  });
});
