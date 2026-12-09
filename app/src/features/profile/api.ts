// Saving a profile picture: a chosen avatar, or a photo picked from the phone and uploaded to the person's own
// folder. The picker and the resizer are loaded only when asked for, so an app built before they were added
// keeps working (it offers the avatars).
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { AVATAR_BUCKET, AVATAR_FAILURE_TEXT, classifyAvatarError, MAX_PHOTO_BYTES, ownPhotoPath, PHOTO_SIZE, photoPath, type AvatarFailure } from "@/features/profile/avatars";
import type { Profile } from "@/features/ipos/types";
import { useUserId } from "@/lib/auth/hooks";
import { qk } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { isWeb, webUriBytes } from "@/lib/webFiles";

export class AvatarError extends Error {
  kind: AvatarFailure;
  constructor(kind: AvatarFailure) {
    super(AVATAR_FAILURE_TEXT[kind]);
    this.name = "AvatarError";
    this.kind = kind;
  }
}

/** Store the choice on the profile. `null` goes back to initials. */
export async function saveAvatar(userId: string, value: string | null): Promise<void> {
  const { error } = await supabase.from("profiles").upsert({ id: userId, avatar_url: value }, { onConflict: "id" });
  if (error) throw new AvatarError(classifyAvatarError(error));
}

/** Remove a photo of this person from storage. Never throws: a file left behind is not worth failing for. */
export async function removePhotoFile(userId: string, url: string | null | undefined): Promise<void> {
  const path = ownPhotoPath(url, userId);
  if (!path) return;
  await supabase.storage.from(AVATAR_BUCKET).remove([path]).then(
    () => undefined,
    () => undefined,
  );
}

/**
 * Let the person choose a photo, cut it square, shrink it and upload it. Returns its address, or null if they
 * closed the picker. Throws AvatarError with a message that can be shown.
 */
export async function pickAndUploadPhoto(userId: string): Promise<string | null> {
  let picker: typeof import("expo-image-picker");
  let manipulator: typeof import("expo-image-manipulator");
  let fs: typeof import("expo-file-system");
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    picker = require("expo-image-picker") as typeof import("expo-image-picker");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    manipulator = require("expo-image-manipulator") as typeof import("expo-image-manipulator");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fs = require("expo-file-system") as typeof import("expo-file-system");
  } catch {
    throw new AvatarError("no_picker");
  }

  let uri: string;
  try {
    // The phone's own photo picker: the app sees only the one picture the person chooses.
    const result = await picker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9, exif: false });
    if (result.canceled || !result.assets?.length) return null;
    uri = result.assets[0].uri;
  } catch (e) {
    throw new AvatarError(/permission/i.test(String((e as Error)?.message ?? "")) ? "permission" : "no_picker");
  }

  let bytes: ArrayBuffer;
  try {
    // Small square JPEG. Re-encoding also drops any location or camera details stored in the original file.
    const small = await manipulator.manipulateAsync(uri, [{ resize: { width: PHOTO_SIZE, height: PHOTO_SIZE } }], { compress: 0.72, format: manipulator.SaveFormat.JPEG });
    bytes = isWeb ? await webUriBytes(small.uri) : await new fs.File(small.uri).arrayBuffer();
  } catch {
    throw new AvatarError("failed");
  }
  if (bytes.byteLength === 0) throw new AvatarError("failed");
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new AvatarError("too_large");

  const path = photoPath(userId);
  const bucket = supabase.storage.from(AVATAR_BUCKET);
  const up = await bucket.upload(path, bytes, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
  if (up.error) throw new AvatarError(classifyAvatarError(up.error));
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Change the picture and show it at once everywhere the profile is used. */
export function useSetAvatar() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (value: string | null) => {
      if (!userId) throw new AvatarError("sign_in");
      const before = qc.getQueryData<Profile | null>(qk.profile(userId))?.avatar_url ?? null;
      await saveAvatar(userId, value);
      // the photo that was replaced is no longer needed
      if (before && before !== value) void removePhotoFile(userId, before);
      return value;
    },
    onSuccess: (value) => {
      qc.setQueryData<Profile | null>(qk.profile(userId), (prev) => (prev ? { ...prev, avatar_url: value } : prev));
      void qc.invalidateQueries({ queryKey: qk.profile(userId) });
    },
  });
}
