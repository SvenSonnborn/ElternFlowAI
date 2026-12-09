import { act, type screen } from "@testing-library/react-native";

/**
 * Tippt ein Element zweimal, bevor React dazwischen rendert: ruft den
 * `onClick`-Handler des Host-Elements zweimal synchron in **einem** `act` auf.
 * So sehen beide Taps denselben Render, genau wie ein Doppeltipp, der vor dem
 * nächsten Frame ankommt, und ein Test beweist die synchrone Sperre statt
 * eines `isPending`, das erst nach dem Render greift.
 *
 * Zweimal `fireEvent.press` taugt dafür nicht: Jeder Aufruf öffnet sein
 * eigenes `act`, ohne `await` überlappen sie ("overlapping act()"), mit
 * `await` rendert React dazwischen und der Test prüft nicht mehr, was er soll.
 * `onClick`, weil daran RN-Pressability (`Pressable`, `Button`) am
 * Host-Element hängt.
 */
export async function tapTwice(element: ReturnType<typeof screen.getByRole>): Promise<void> {
  const onClick = element.props.onClick as (event: { nativeEvent: object }) => void;
  await act(() => {
    onClick({ nativeEvent: {} });
    onClick({ nativeEvent: {} });
  });
}
