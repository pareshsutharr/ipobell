/// <reference types="node" />
// Profile pictures: the avatar set, what a stored value means, and where an uploaded photo is kept.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import {
  AVATAR_BUCKET, AVATAR_FAILURE_TEXT, AVATAR_PRESETS, CATEGORY_LABEL, classifyAvatarError, findPreset, initialsOf, MAX_PHOTO_BYTES, ownPhotoPath, parseAvatar, PHOTO_SIZE, photoPath, presetsIn, presetValue,
} from "@/features/profile/avatars";

const ROOT = join(__dirname, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");
const UID = "cfea8662-a979-438d-a6ae-b4d76ae156ca";
const BASE = "https://example.supabase.co/storage/v1/object/public/avatars";

describe("the avatar set", () => {
  it("has funny, money and crazy avatars, four of each, with their own names and keys", () => {
    expect(Object.keys(CATEGORY_LABEL)).toEqual(["funny", "money", "crazy"]);
    for (const c of ["funny", "money", "crazy"] as const) expect(presetsIn(c)).toHaveLength(4);
    expect(AVATAR_PRESETS).toHaveLength(12);
    expect(new Set(AVATAR_PRESETS.map((p) => p.key)).size).toBe(12);
    expect(new Set(AVATAR_PRESETS.map((p) => p.name)).size).toBe(12);
    for (const p of AVATAR_PRESETS) {
      expect(p.key).toMatch(/^[a-z_]{3,30}$/);
      expect(p.bg).toMatch(/^#[0-9A-F]{6}$/);
      expect(p.face).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("no two avatars look the same", () => {
    const looks = AVATAR_PRESETS.map((p) => `${p.eyes}/${p.mouth}/${p.extra}/${p.face}`);
    expect(new Set(looks).size).toBe(12);
  });

  it("every eye, mouth and extra that a preset uses is drawn", () => {
    const art = read("app", "src", "features", "profile", "AvatarArt.tsx");
    for (const p of AVATAR_PRESETS) {
      if (p.eyes !== "dots") expect(art).toContain(`case "${p.eyes}":`);
      if (p.mouth !== "smile") expect(art).toContain(`case "${p.mouth}":`);
      if (p.extra !== "none") expect(art).toContain(`case "${p.extra}":`);
    }
  });
});

describe("what a stored value means", () => {
  it("a chosen avatar", () => {
    expect(presetValue("rupee_eyes")).toBe("preset:rupee_eyes");
    expect(parseAvatar("preset:rupee_eyes")).toEqual({ kind: "preset", preset: findPreset("rupee_eyes") });
    expect(parseAvatar("preset:unknown")).toEqual({ kind: "none" });
    expect(parseAvatar("preset:")).toEqual({ kind: "none" });
  });

  it("a photo address must be https; anything else shows initials", () => {
    expect(parseAvatar(`${BASE}/${UID}/abc.jpg`)).toEqual({ kind: "photo", url: `${BASE}/${UID}/abc.jpg` });
    expect(parseAvatar("https://lh3.googleusercontent.com/a/photo=s96-c")).toMatchObject({ kind: "photo" }); // from Google sign-in
    for (const bad of [null, undefined, "", "http://example.com/a.jpg", "javascript:alert(1)", "file:///a.jpg", "data:image/png;base64,AAAA", "https://a b.com/x", 'https://x.com/"onerror', "x".repeat(700)]) {
      expect(parseAvatar(bad as string)).toEqual({ kind: "none" });
    }
  });

  it("initials when there is no picture", () => {
    expect(initialsOf("Asha Patel")).toBe("AP");
    expect(initialsOf("asha")).toBe("AS");
    expect(initialsOf("demo.user@gmail.com")).toBe("DU");
    expect(initialsOf("")).toBe("?");
    expect(initialsOf(null)).toBe("?");
  });
});

describe("uploaded photos", () => {
  it("go in the person's own folder, with a new name each time", () => {
    expect(photoPath(UID, 1763370000000)).toBe(`${UID}/${(1763370000000).toString(36)}.jpg`);
    expect(photoPath(UID.toUpperCase(), 5)).toBe(`${UID}/5.jpg`);
    expect(photoPath(UID, 1)).not.toBe(photoPath(UID, 2));
    expect(() => photoPath("../someone-else")).toThrow();
    expect(() => photoPath("")).toThrow();
  });

  it("only a photo in this person's own folder is ever removed", () => {
    expect(ownPhotoPath(`${BASE}/${UID}/abc.jpg`, UID)).toBe(`${UID}/abc.jpg`);
    expect(ownPhotoPath(`${BASE}/${UID}/abc.jpg?v=2`, UID)).toBe(`${UID}/abc.jpg`);
    expect(ownPhotoPath(`${BASE}/11111111-1111-4111-8111-111111111111/abc.jpg`, UID)).toBeNull();
    expect(ownPhotoPath(`${BASE}/${UID}/../x/abc.jpg`, UID)).toBeNull();
    expect(ownPhotoPath("https://lh3.googleusercontent.com/a/photo", UID)).toBeNull();
    expect(ownPhotoPath("preset:wink", UID)).toBeNull();
    expect(ownPhotoPath(null, UID)).toBeNull();
    expect(ownPhotoPath(`${BASE}/${UID}/abc.jpg`, "not-a-user")).toBeNull();
  });

  it("the size and the bucket match the database", () => {
    const sql = read("supabase", "migrations", "20261117000800_avatars.sql");
    expect(AVATAR_BUCKET).toBe("avatars");
    expect(sql).toContain(`values ('avatars', 'avatars', true, ${MAX_PHOTO_BYTES},`);
    expect(sql).toContain("(storage.foldername(name))[1] = (select auth.uid())::text");
    expect(sql).toMatch(/is_anonymous'\)::boolean, false\) = false/);
    expect(sql).not.toMatch(/to anon/);
    expect(PHOTO_SIZE).toBe(400);
  });

  it("failures become sentences, and a guest is told to create an account", () => {
    expect(classifyAvatarError({ message: "Bucket not found", statusCode: "404" })).toBe("not_set_up");
    expect(classifyAvatarError({ message: "new row violates row-level security policy", statusCode: "403" })).toBe("sign_in");
    expect(classifyAvatarError({ message: "The object exceeded the maximum allowed size", statusCode: "413" })).toBe("too_large");
    expect(classifyAvatarError({ message: "Network request failed" })).toBe("offline");
    expect(classifyAvatarError(null)).toBe("failed");
    for (const t of Object.values(AVATAR_FAILURE_TEXT)) expect(t.length).toBeGreaterThan(20);
    expect(AVATAR_FAILURE_TEXT.sign_in).toMatch(/Create an account/);
  });
});

describe("the screens and the server", () => {
  const api = read("app", "src", "features", "profile", "api.ts");

  it("Profile shows the picture and opens the picker", () => {
    const profile = read("app", "src", "app", "(tabs)", "(profile)", "profile.tsx");
    expect(profile).toContain("<Avatar value={profile.data?.avatar_url}");
    expect(profile).toContain('router.push("/avatar")');
  });

  it("the photo is cut square, shrunk and re-encoded before upload, and the picker is loaded only when asked", () => {
    expect(api).toContain("allowsEditing: true, aspect: [1, 1]");
    expect(api).toContain("resize: { width: PHOTO_SIZE, height: PHOTO_SIZE }");
    expect(api).toContain("format: manipulator.SaveFormat.JPEG");
    expect(api).toContain('require("expo-image-picker")');
    expect(api).not.toMatch(/^import .*expo-image-(picker|manipulator)/m);
    expect(api).toContain("exif: false");
  });

  it("replacing or removing a picture deletes the old photo file", () => {
    expect(api).toContain("if (before && before !== value) void removePhotoFile(userId, before);");
  });

  it("deleting the account removes the photo folder", () => {
    const fn = read("supabase", "functions", "delete-account", "index.ts");
    expect(fn).toContain('admin.storage.from("avatars")');
    expect(fn).toContain("avatars.list(user.id");
  });

  it("the analytics event says only what kind of picture was chosen", () => {
    const screen = read("app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "avatar.tsx");
    expect(screen).toContain('track("avatar_change", { kind });');
    expect(screen.match(/track\(/g)).toHaveLength(1);
  });
});
