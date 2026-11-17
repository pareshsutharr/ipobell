// A family check that asks for the holders' permission first when it is not on record yet (members saved
// before permission was asked for). Nothing is looked up until the owner confirms.
import { useCallback } from "react";
import { Alert } from "react-native";

import { FamilyError } from "@/features/applications/api";
import { FAILURE_TEXT, PAN_HOLDER_CONSENT_TEXT, type FamilyCheck } from "@/features/applications/family";
import { useConfirmConsent, useFamilyCheck, usePans } from "@/features/applications/hooks";
import { maskPan } from "@/features/applications/pan";

/** Returns the results, or null when the check did not happen (the owner cancelled, or it failed and they were told). */
export function useCheckWithConsent(): (ipoId: string, panIds: string[]) => Promise<FamilyCheck | null> {
  const pans = usePans();
  const familyCheck = useFamilyCheck();
  const confirmConsent = useConfirmConsent();
  const list = pans.data;
  const check = familyCheck.mutateAsync;
  const confirm = confirmConsent.mutateAsync;

  return useCallback(
    async (ipoId: string, panIds: string[]): Promise<FamilyCheck | null> => {
      const run = async (allowPrompt: boolean): Promise<FamilyCheck | null> => {
        try {
          return await check({ ipoId, panIds });
        } catch (e) {
          if (e instanceof FamilyError && e.kind === "consent" && allowPrompt) {
            const need = (list ?? []).filter((p) => (e.panIds.length ? e.panIds.includes(p.id) : panIds.includes(p.id) && !p.holder_confirmed));
            if (need.length) {
              const names = need.map((p) => `${p.label} (${maskPan(p.pan_last4)})`).join("\n");
              return await new Promise<FamilyCheck | null>((resolve) => {
                Alert.alert("Confirm permission", `${names}\n\n${PAN_HOLDER_CONSENT_TEXT}`, [
                  { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
                  {
                    text: "I confirm",
                    onPress: () => {
                      confirm(need.map((p) => p.id))
                        .then(() => run(false))
                        .then(resolve)
                        .catch((err) => {
                          Alert.alert("Couldn't save", err instanceof FamilyError ? err.message : FAILURE_TEXT.failed);
                          resolve(null);
                        });
                    },
                  },
                ]);
              });
            }
          }
          Alert.alert("Couldn't check", e instanceof FamilyError ? e.message : FAILURE_TEXT.failed);
          return null;
        }
      };
      return await run(true);
    },
    [check, confirm, list],
  );
}
