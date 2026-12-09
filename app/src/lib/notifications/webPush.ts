// Phone builds: browser push does not apply. The web build uses webPush.web.ts instead (Metro picks it by extension).
export type WebPushProblem = "not-configured" | "ios-install" | "unsupported";

export const webPushProblem = (): WebPushProblem | null => "unsupported";
export const webPermission = (): "granted" | "denied" | "undetermined" => "undetermined";
export const webRequestPermission = async (): Promise<boolean> => false;
export const webPushToken = async (): Promise<string | null> => null;
export const webDeviceName = (): string => "";
export const onWebPushOpen = (_handler: (data: Record<string, unknown>) => void): (() => void) => () => undefined;
