// Small confetti falling from the top of a box to the bottom, again and again, for a family member who was
// allotted shares. It sits behind the text, stays inside the box, never blocks touches, and is not shown when
// the phone is set to reduce motion.
import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { rainPieces, seedOf, type RainPiece } from "@/features/applications/celebration";

export function ConfettiRain({ seed }: { seed: string }) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const [allowed, setAllowed] = useState(false);
  const pieces = useMemo(() => rainPieces(seedOf(seed)), [seed]);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (alive) setAllowed(!reduce);
      });
    return () => {
      alive = false;
    };
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((prev) => (prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1 ? prev : { width, height }));
  };

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="confetti-rain">
      {allowed && box && box.height > 0 ? pieces.map((p, i) => <Falling key={`${box.width}x${box.height}-${i}`} piece={p} width={box.width} height={box.height} />) : null}
    </View>
  );
}

function Falling({ piece, width, height }: { piece: RainPiece; width: number; height: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // falls at an even speed, then starts again from the top: continuous
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: piece.durationMs, easing: Easing.linear, useNativeDriver: true }));
    const start = setTimeout(() => loop.start(), piece.delayMs);
    return () => {
      clearTimeout(start);
      loop.stop();
    };
  }, [t, piece.durationMs, piece.delayMs]);

  const tall = piece.round ? piece.size : piece.size * 1.6;
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-tall - 2, height + 2] });
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, piece.drift * width, 0] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${Math.round(piece.spin * 360)}deg`] });
  return (
    <Animated.View
      style={{
        position: "absolute",
        top: 0,
        left: piece.x * width - piece.size / 2,
        width: piece.size,
        height: tall,
        borderRadius: piece.round ? piece.size / 2 : 1.5,
        backgroundColor: piece.color,
        opacity: 0.85,
        transform: [{ translateY }, { translateX }, { rotate }],
      }}
    />
  );
}

const styles = StyleSheet.create({ clip: { overflow: "hidden" } });
