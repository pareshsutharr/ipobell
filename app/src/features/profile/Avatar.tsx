// A person's picture: the uploaded photo, the chosen avatar, or their initials.
import { Image } from "expo-image";
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { AvatarArt } from "@/features/profile/AvatarArt";
import { initialsOf, parseAvatar } from "@/features/profile/avatars";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { useSay } from "@/lib/wording";

export function Avatar({ value, name, size = 56, guest }: { value: string | null | undefined; name: string | null | undefined; size?: number; guest?: boolean }) {
  const { colors } = useTheme();
  const t = useSay();
  const choice = parseAvatar(value);
  const round = { width: size, height: size, borderRadius: size / 2, overflow: "hidden" as const };
  if (choice.kind === "preset") {
    return (
      <View style={round}>
        <AvatarArt preset={choice.preset} size={size} />
      </View>
    );
  }
  if (choice.kind === "photo") {
    return <Image source={{ uri: choice.url }} style={[round, { backgroundColor: colors.surfaceAlt }]} contentFit="cover" transition={150} cachePolicy="memory-disk" accessibilityLabel={t("shell.avatar.photoA11y")} />;
  }
  return (
    <View style={[round, { alignItems: "center", justifyContent: "center", backgroundColor: guest ? colors.surfaceAlt : colors.brand }]}>
      <Text color={guest ? colors.textMuted : colors.textOnBrand} weight="bold" style={{ fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.46) }}>
        {guest ? "?" : initialsOf(name)}
      </Text>
    </View>
  );
}
