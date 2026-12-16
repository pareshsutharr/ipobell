// How far the keyboard covers a view, measured rather than guessed, so an input bar sits right on top of the
// keyboard on every device. Some Android phones shrink the window for the keyboard (then the overlap is 0 and
// nothing moves), others draw edge to edge and the keyboard covers the screen (then the view is lifted by exactly
// the covered part). A fixed offset or KeyboardAvoidingView gets one of these wrong and leaves a gap or hides
// the input; measuring the view's bottom against the keyboard's top is right in both.
//
//   const kb = useKeyboardOverlap();
//   <View ref={kb.attach} onLayout={kb.onLayout} style={{ flex: 1, paddingBottom: kb.overlap }}>…</View>
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { Keyboard, Platform, type KeyboardEvent, type View } from "react-native";

type Node = React.ComponentRef<typeof View>;

export function useKeyboardOverlap() {
  // A callback ref kept in state (not useRef), so the value can be read during render.
  const [node, setNode] = useState<Node | null>(null);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [bottom, setBottom] = useState<number | null>(null);

  const measure = useCallback(() => {
    node?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      if (Number.isFinite(y) && Number.isFinite(h) && h > 0) setBottom(y + h);
    });
  }, [node]);

  useEffect(() => {
    const ios = Platform.OS === "ios";
    const onShow = (e: KeyboardEvent) => {
      setKeyboardTop(e.endCoordinates.screenY);
      // The window may have just been resized (and the tab bar hidden): measure again once it has settled.
      requestAnimationFrame(measure);
      setTimeout(measure, 120);
    };
    const onHide = () => {
      setKeyboardTop(null);
      setTimeout(measure, 120);
    };
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", onShow);
    const change = ios ? Keyboard.addListener("keyboardWillChangeFrame", onShow) : null;
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", onHide);
    return () => {
      show.remove();
      change?.remove();
      hide.remove();
    };
  }, [measure]);

  const overlap = keyboardTop !== null && bottom !== null && Platform.OS !== "web" ? Math.max(0, Math.round(bottom - keyboardTop)) : 0;
  return { attach: setNode, onLayout: measure, overlap, open: keyboardTop !== null };
}
