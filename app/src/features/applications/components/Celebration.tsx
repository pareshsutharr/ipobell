// Two party-popper bursts over the screen when someone is allotted shares. No text. It never blocks touches,
// and it is skipped when the phone is set to reduce motion.
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";

import { BURST_GAP_MS, BURSTS, burstPieces, celebrationMs, PIECE_FLIGHT_MS, type Piece } from "@/features/applications/celebration";

/** Change `trigger` to a new number to fire. 0 (or the same number again) does nothing. */
export function Celebration({ trigger }: { trigger: number }) {
  const { width, height } = useWindowDimensions();
  const [running, setRunning] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    if (!trigger || trigger === last.current) return;
    last.current = trigger;
    let alive = true;
    let done: ReturnType<typeof setTimeout> | undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive || reduce) return;
        setRunning(trigger);
        // "boom, boom": a tap in the hand with each burst
        for (let b = 0; b < BURSTS; b++) {
          timers.push(setTimeout(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined), b * BURST_GAP_MS));
        }
        done = setTimeout(() => alive && setRunning(0), celebrationMs());
      });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      if (done) clearTimeout(done);
    };
  }, [trigger]);

  const bursts = useMemo(() => (running ? Array.from({ length: BURSTS }, (_, b) => burstPieces(b + running * BURSTS, width, height)) : []), [running, width, height]);
  if (!running) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="celebration">
      {bursts.map((pieces, b) => pieces.map((p, i) => <Confetti key={`${running}-${b}-${i}`} piece={p} startDelay={b * BURST_GAP_MS + p.delayMs} />))}
    </View>
  );
}

function Confetti({ piece, startDelay }: { piece: Piece; startDelay: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.timing(t, { toValue: 1, duration: PIECE_FLIGHT_MS, delay: startDelay, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [t, startDelay]);

  // up to the peak in the first part of the flight, then down
  const translateX = t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [piece.fromX, piece.peakX, piece.endX] });
  const translateY = t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [piece.fromY, piece.peakY, piece.endY] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${Math.round(piece.spin * 360)}deg`] });
  const opacity = t.interpolate({ inputRange: [0, 0.02, 0.75, 1], outputRange: [0, 1, 1, 0] });
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: -piece.size / 2,
        top: -piece.size / 2,
        width: piece.size,
        height: piece.round ? piece.size : piece.size * 1.6,
        borderRadius: piece.round ? piece.size / 2 : 2,
        backgroundColor: piece.color,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate }],
      }}
    />
  );
}
