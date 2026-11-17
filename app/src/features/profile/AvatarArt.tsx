// The drawn avatars. Each is put together from a face, eyes, a mouth and sometimes something extra, on a
// 100 × 100 canvas, so they stay sharp at any size.
import React from "react";
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import type { AvatarPreset } from "@/features/profile/avatars";

const INK = "#1F2937";

export function AvatarArt({ preset, size }: { preset: AvatarPreset; size: number }) {
  const onDark = preset.bg === "#0F2D52" || preset.bg === "#1E1B4B";
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={`${preset.name} avatar`}>
      <Circle cx={50} cy={50} r={50} fill={preset.bg} />
      <Behind preset={preset} onDark={onDark} />
      {/* face */}
      <Circle cx={50} cy={55} r={30} fill={preset.face} />
      <Ellipse cx={34} cy={64} rx={5} ry={3} fill="#FB7185" opacity={0.35} />
      <Ellipse cx={66} cy={64} rx={5} ry={3} fill="#FB7185" opacity={0.35} />
      <EyesArt kind={preset.eyes} />
      <MouthArt kind={preset.mouth} />
      <OnTop preset={preset} />
    </Svg>
  );
}

/** Things that sit behind the face. */
function Behind({ preset, onDark }: { preset: AvatarPreset; onDark: boolean }) {
  switch (preset.extra) {
    case "horns":
      return (
        <G>
          <Path d="M24 40 C10 34 8 18 16 12 C18 24 24 30 32 34 Z" fill="#FFFBEB" stroke={INK} strokeWidth={1.5} />
          <Path d="M76 40 C90 34 92 18 84 12 C82 24 76 30 68 34 Z" fill="#FFFBEB" stroke={INK} strokeWidth={1.5} />
        </G>
      );
    case "antenna":
      return (
        <G>
          <Path d="M38 30 L30 12" stroke="#86EFAC" strokeWidth={3} strokeLinecap="round" />
          <Path d="M62 30 L70 12" stroke="#86EFAC" strokeWidth={3} strokeLinecap="round" />
          <Circle cx={30} cy={11} r={4.5} fill="#FDE047" />
          <Circle cx={70} cy={11} r={4.5} fill="#FDE047" />
        </G>
      );
    case "coins":
      return (
        <G>
          {[
            [16, 26],
            [84, 30],
            [20, 80],
            [82, 78],
          ].map(([x, y], i) => (
            <G key={i}>
              <Circle cx={x} cy={y} r={8} fill="#D4A440" stroke={onDark ? "#F3E7C8" : INK} strokeWidth={1.2} />
              <SvgText x={x} y={y + 3.6} fontSize={10} fontWeight="bold" fill="#0F2D52" textAnchor="middle">
                ₹
              </SvgText>
            </G>
          ))}
        </G>
      );
    default:
      return null;
  }
}

/** Things that sit on top of the face. */
function OnTop({ preset }: { preset: AvatarPreset }) {
  switch (preset.extra) {
    case "crown":
      return (
        <G>
          <Polygon points="28,32 32,14 42,26 50,10 58,26 68,14 72,32" fill="#FBBF24" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
          <Circle cx={50} cy={25} r={2.6} fill="#EF4444" />
          <Circle cx={37} cy={27} r={2} fill="#3B82F6" />
          <Circle cx={63} cy={27} r={2} fill="#3B82F6" />
        </G>
      );
    case "tophat":
      return (
        <G>
          <Rect x={34} y={6} width={32} height={24} rx={2} fill={INK} />
          <Rect x={34} y={22} width={32} height={5} fill="#D4A440" />
          <Rect x={24} y={28} width={52} height={6} rx={3} fill={INK} />
        </G>
      );
    case "party":
      return (
        <G>
          <Polygon points="50,2 36,32 64,32" fill="#8B5CF6" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
          <Path d="M41 22 L59 22 M44 14 L56 14" stroke="#FDE047" strokeWidth={2.4} />
          <Circle cx={50} cy={3} r={3.4} fill="#F43F5E" />
        </G>
      );
    case "sweat":
      return <Path d="M82 30 C86 38 88 42 84 46 C80 48 76 44 78 39 Z" fill="#60A5FA" stroke={INK} strokeWidth={1} />;
    default:
      return null;
  }
}

function EyesArt({ kind }: { kind: AvatarPreset["eyes"] }) {
  switch (kind) {
    case "wink":
      return (
        <G>
          <Circle cx={39} cy={50} r={4} fill={INK} />
          <Path d="M56 51 Q61 46 66 51" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
        </G>
      );
    case "rupee":
      return (
        <G>
          <Circle cx={39} cy={49} r={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
          <Circle cx={61} cy={49} r={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
          <SvgText x={39} y={53.5} fontSize={12} fontWeight="bold" fill="#15803D" textAnchor="middle">
            ₹
          </SvgText>
          <SvgText x={61} y={53.5} fontSize={12} fontWeight="bold" fill="#15803D" textAnchor="middle">
            ₹
          </SvgText>
        </G>
      );
    case "stars":
      return (
        <G>
          <Star cx={39} cy={49} />
          <Star cx={61} cy={49} />
        </G>
      );
    case "spiral":
      return (
        <G>
          <Spiral cx={39} cy={49} />
          <Spiral cx={61} cy={49} />
        </G>
      );
    case "shades":
      return (
        <G>
          <Rect x={27} y={43} width={20} height={12} rx={4} fill={INK} />
          <Rect x={53} y={43} width={20} height={12} rx={4} fill={INK} />
          <Path d="M47 47 L53 47 M27 46 L21 43 M73 46 L79 43" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
          <Path d="M31 46 L37 46" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
          <Path d="M57 46 L63 46" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
        </G>
      );
    case "hearts":
      return (
        <G>
          <Heart cx={39} cy={49} />
          <Heart cx={61} cy={49} />
        </G>
      );
    case "wide":
      return (
        <G>
          <Circle cx={39} cy={49} r={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
          <Circle cx={61} cy={49} r={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
          <Circle cx={40.5} cy={50} r={3.6} fill={INK} />
          <Circle cx={59.5} cy={50} r={3.6} fill={INK} />
        </G>
      );
    default:
      return (
        <G>
          <Circle cx={39} cy={50} r={4} fill={INK} />
          <Circle cx={61} cy={50} r={4} fill={INK} />
          <Circle cx={40.3} cy={48.6} r={1.2} fill="#FFFFFF" />
          <Circle cx={62.3} cy={48.6} r={1.2} fill="#FFFFFF" />
        </G>
      );
  }
}

function MouthArt({ kind }: { kind: AvatarPreset["mouth"] }) {
  switch (kind) {
    case "grin":
      return (
        <G>
          <Path d="M36 64 Q50 82 64 64 Z" fill="#7F1D1D" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
          <Path d="M40 65.5 L60 65.5" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case "tongue":
      return (
        <G>
          <Path d="M38 65 Q50 76 62 65" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
          <Path d="M46 69 Q46 81 52 81 Q58 81 57 69 Z" fill="#FB7185" stroke={INK} strokeWidth={1.2} />
        </G>
      );
    case "oh":
      return <Ellipse cx={50} cy={70} rx={5.5} ry={7} fill="#7F1D1D" stroke={INK} strokeWidth={1.5} />;
    case "smirk":
      return <Path d="M40 68 Q52 74 63 63" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />;
    case "teeth":
      return (
        <G>
          <Rect x={36} y={63} width={28} height={12} rx={6} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
          <Path d="M43 63 L43 75 M50 63 L50 75 M57 63 L57 75 M36 69 L64 69" stroke={INK} strokeWidth={1} />
        </G>
      );
    default:
      return <Path d="M38 65 Q50 77 62 65" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />;
  }
}

function Star({ cx, cy }: { cx: number; cy: number }) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 8 : 3.4;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return <Polygon points={pts.join(" ")} fill="#F59E0B" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />;
}

function Spiral({ cx, cy }: { cx: number; cy: number }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={8} fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
      <Path d={`M${cx} ${cy} m0 -1 a2 2 0 1 1 -2 2 a4 4 0 1 1 4 4 a6 6 0 1 1 -6 -6`} stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </G>
  );
}

function Heart({ cx, cy }: { cx: number; cy: number }) {
  return <Path d={`M${cx} ${cy + 6} C${cx - 11} ${cy - 2} ${cx - 5} ${cy - 9} ${cx} ${cy - 3} C${cx + 5} ${cy - 9} ${cx + 11} ${cy - 2} ${cx} ${cy + 6} Z`} fill="#EF4444" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />;
}
