// One figure asked as a question: the box, what was typed read back in words, and last month's answer to go by.
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui";
import { Field, NumberField } from "@/features/business/components/Fields";
import type { KpiInput } from "@/features/business/kpi";
import { readBack } from "@/features/business/owner";
import { useT } from "@/lib/i18n";

export interface Typed {
  text: string;
  value: number | null;
}

export function FigureField({ input, question, value, typed, onChange, earlier, earlierLabel }: { input: KpiInput; question: string; value: number | null; typed?: Typed; onChange: (t: Typed) => void; earlier?: number; earlierLabel: string }) {
  const t = useT();
  const echo = readBack(input.unit, value);
  const before = earlier === undefined ? null : readBack(input.unit, earlier)?.text;
  return (
    <Field label={question}>
      <NumberField
        value={typed?.text ?? (value !== null ? String(value) : "")}
        onChange={(text, v) => onChange({ text, value: v })}
        prefix={input.unit === "count" ? "" : "₹"}
        suffix={input.unit === "lakh" ? t("businessTools.common.lakh") : ""}
        placeholder={input.unit === "count" ? t("businessTools.common.number") : t("businessTools.common.amount")}
      />
      {echo || before ? (
        <View style={{ gap: 2 }}>
          {echo ? (
            <Text variant="caption" color={echo.warning ? "loss" : "textMuted"}>
              {echo.text}
            </Text>
          ) : null}
          {before ? (
            <Text variant="caption" color="textFaint">
              {earlierLabel}: {before}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Field>
  );
}
