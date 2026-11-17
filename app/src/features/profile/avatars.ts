// Profile pictures: a set of drawn avatars to pick from, or a photo uploaded from the phone.
// What is stored in profiles.avatar_url is either "preset:<key>" or the https address of the uploaded photo.
// Pure: no network, no drawing.

export type AvatarCategory = "funny" | "money" | "crazy";
export type Eyes = "dots" | "wink" | "rupee" | "stars" | "spiral" | "shades" | "hearts" | "wide";
export type Mouth = "smile" | "grin" | "tongue" | "oh" | "smirk" | "teeth";
export type Extra = "none" | "crown" | "tophat" | "coins" | "horns" | "antenna" | "party" | "sweat";

export interface AvatarPreset {
  key: string;
  name: string;
  category: AvatarCategory;
  /** Background circle. */
  bg: string;
  /** Face colour. */
  face: string;
  eyes: Eyes;
  mouth: Mouth;
  extra: Extra;
}

export const CATEGORY_LABEL: Record<AvatarCategory, string> = { funny: "Funny", money: "Money", crazy: "Crazy" };

export const AVATAR_PRESETS: AvatarPreset[] = [
  // funny
  { key: "big_grin", name: "Big grin", category: "funny", bg: "#FDE68A", face: "#FBBF24", eyes: "dots", mouth: "grin", extra: "none" },
  { key: "wink", name: "Wink", category: "funny", bg: "#BFDBFE", face: "#FCD34D", eyes: "wink", mouth: "smirk", extra: "none" },
  { key: "tongue_out", name: "Tongue out", category: "funny", bg: "#FBCFE8", face: "#FDBA74", eyes: "wide", mouth: "tongue", extra: "none" },
  { key: "cool_shades", name: "Cool shades", category: "funny", bg: "#A7F3D0", face: "#FCD34D", eyes: "shades", mouth: "smile", extra: "none" },
  // money
  { key: "rupee_eyes", name: "Rupee eyes", category: "money", bg: "#BBF7D0", face: "#FDE047", eyes: "rupee", mouth: "teeth", extra: "none" },
  { key: "gold_coins", name: "Gold coins", category: "money", bg: "#0F2D52", face: "#FCD34D", eyes: "stars", mouth: "grin", extra: "coins" },
  { key: "top_hat", name: "Top hat", category: "money", bg: "#D4A440", face: "#FDE68A", eyes: "dots", mouth: "smirk", extra: "tophat" },
  { key: "ipo_king", name: "IPO king", category: "money", bg: "#C7D2FE", face: "#FCD34D", eyes: "shades", mouth: "smile", extra: "crown" },
  // crazy
  { key: "bull_run", name: "Bull run", category: "crazy", bg: "#86EFAC", face: "#F59E0B", eyes: "wide", mouth: "teeth", extra: "horns" },
  { key: "dizzy", name: "Dizzy", category: "crazy", bg: "#DDD6FE", face: "#FDBA74", eyes: "spiral", mouth: "oh", extra: "sweat" },
  { key: "alien", name: "Alien", category: "crazy", bg: "#1E1B4B", face: "#86EFAC", eyes: "wide", mouth: "smile", extra: "antenna" },
  { key: "party", name: "Party", category: "crazy", bg: "#FECACA", face: "#FDE047", eyes: "hearts", mouth: "tongue", extra: "party" },
];

export const PRESET_PREFIX = "preset:";

export function presetValue(key: string): string {
  return `${PRESET_PREFIX}${key}`;
}

export function findPreset(key: string | null | undefined): AvatarPreset | null {
  return AVATAR_PRESETS.find((p) => p.key === key) ?? null;
}

export function presetsIn(category: AvatarCategory): AvatarPreset[] {
  return AVATAR_PRESETS.filter((p) => p.category === category);
}

export type AvatarChoice = { kind: "preset"; preset: AvatarPreset } | { kind: "photo"; url: string } | { kind: "none" };

/** What a stored value means. Anything that is not a known avatar or an https picture address is "none". */
export function parseAvatar(value: string | null | undefined): AvatarChoice {
  if (typeof value !== "string" || !value || value.length > 600) return { kind: "none" };
  if (value.startsWith(PRESET_PREFIX)) {
    const preset = findPreset(value.slice(PRESET_PREFIX.length));
    return preset ? { kind: "preset", preset } : { kind: "none" };
  }
  return /^https:\/\/[^\s"'<>]+$/i.test(value) ? { kind: "photo", url: value } : { kind: "none" };
}

/** One or two letters for when there is no picture. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

// ---------------------------------------------------------------------------------------------------------
// Uploaded photos
// ---------------------------------------------------------------------------------------------------------
export const AVATAR_BUCKET = "avatars";
/** The photo is cut to a square and made this many pixels wide before it is uploaded. */
export const PHOTO_SIZE = 400;
export const MAX_PHOTO_BYTES = 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a person's photo is kept: their own folder, a new name each time so an old picture is never shown from a cache. */
export function photoPath(userId: string, stamp: number = Date.now()): string {
  if (!UUID.test(userId)) throw new Error("bad user id");
  return `${userId.toLowerCase()}/${Math.max(0, Math.floor(stamp)).toString(36)}.jpg`;
}

/** The path inside our bucket of a stored photo address, if it is one of ours and belongs to this person. */
export function ownPhotoPath(url: string | null | undefined, userId: string): string | null {
  if (!url || !UUID.test(userId)) return null;
  const m = new RegExp(`/storage/v1/object/public/${AVATAR_BUCKET}/(${userId.toLowerCase()}/[a-z0-9]+\\.jpg)(?:\\?.*)?$`, "i").exec(url);
  return m ? m[1] : null;
}

export type AvatarFailure = "sign_in" | "no_picker" | "permission" | "too_large" | "not_set_up" | "offline" | "failed";

export const AVATAR_FAILURE_TEXT: Record<AvatarFailure, string> = {
  sign_in: "Create an account to upload your own photo. You can still pick any of the avatars.",
  no_picker: "Uploading a photo needs the next app update. You can pick any of the avatars now.",
  permission: "Allow access to your photos in the phone's settings to choose a picture.",
  too_large: "That picture is too large. Please choose another one.",
  not_set_up: "Photo upload is being set up. Please try again shortly, or pick an avatar.",
  offline: "Couldn't reach the server. Check your connection and try again.",
  failed: "Couldn't save the picture. Please try again.",
};

export function classifyAvatarError(e: { message?: string | null; statusCode?: string | number | null; status?: number | null } | null | undefined): AvatarFailure {
  const text = `${e?.statusCode ?? ""} ${e?.status ?? ""} ${e?.message ?? ""}`;
  if (/bucket not found|not found.*bucket|404/i.test(text)) return "not_set_up";
  if (/row-level security|unauthorized|403|401/i.test(text)) return "sign_in";
  if (/payload too large|exceeded the maximum|413/i.test(text)) return "too_large";
  if (/network request failed|failed to fetch|timeout/i.test(text)) return "offline";
  return "failed";
}
