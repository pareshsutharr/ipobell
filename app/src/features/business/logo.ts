// Choose a logo from the phone's photo picker and shrink it. Returns it as a data: image, so it can be kept on
// the phone and placed in the PDF without any upload.
export class LogoError extends Error {}

const WIDTH = 320;
/** Longest data: text kept (about 450 KB of image). */
const MAX_CHARS = 600_000;

/** null = the person closed the picker. */
export async function pickLogo(): Promise<string | null> {
  let picker: typeof import("expo-image-picker");
  let manipulator: typeof import("expo-image-manipulator");
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    picker = require("expo-image-picker") as typeof import("expo-image-picker");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    manipulator = require("expo-image-manipulator") as typeof import("expo-image-manipulator");
  } catch {
    throw new LogoError("Adding a logo needs the latest version of the app.");
  }
  const result = await picker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  // PNG keeps a transparent background; re-encoding also drops location and camera details
  const small = await manipulator.manipulateAsync(asset.uri, asset.width > WIDTH ? [{ resize: { width: WIDTH } }] : [], { format: manipulator.SaveFormat.PNG, base64: true });
  if (!small.base64) throw new LogoError("That picture could not be read. Try another.");
  const data = `data:image/png;base64,${small.base64}`;
  if (data.length > MAX_CHARS) throw new LogoError("That picture is too detailed. Use a simpler logo file.");
  return data;
}
