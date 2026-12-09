// The PDF report: add the logo if wanted, preview or print, or share the file.
import React, { useState } from "react";
import { View } from "react-native";

import { Button, Card, Text } from "@/components/ui";
import { LogoPicker } from "@/features/business/components/LogoPicker";
import { monthLabel } from "@/features/business/kpi";
import { reportFileName, reportHtml, type ReportInput } from "@/features/business/reportHtml";
import { previewReport, shareReport } from "@/features/business/reportPdf";
import { useLogo } from "@/features/business/useKpi";

export function ReportCard({ companyId, report }: { companyId: string; report: ReportInput }) {
  const { logo } = useLogo(companyId);
  const [busy, setBusy] = useState<"preview" | "share" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const run = (what: "preview" | "share") => {
    if (busy) return;
    setBusy(what);
    setProblem(null);
    const html = reportHtml({ ...report, logo: report.example ? null : logo });
    void (what === "preview" ? previewReport(html) : shareReport(html, reportFileName(report.company, report.month)))
      .catch((e: unknown) => setProblem(e instanceof Error && e.message ? e.message : "The report could not be made. Please try again."))
      .finally(() => setBusy(null));
  };

  return (
    <Card style={{ gap: 12 }}>
      <View>
        <Text variant="h3">PDF report</Text>
        <Text variant="caption" color="textMuted">
          {monthLabel(report.month)}: money, measures, charts and what to check. For your partner, bank or CA.
        </Text>
      </View>
      {!report.example ? <LogoPicker companyId={companyId} /> : null}
      <Button title="Share PDF report" icon="share-outline" loading={busy === "share"} onPress={() => run("share")} />
      <Button title="Preview or print" icon="print-outline" variant="secondary" loading={busy === "preview"} onPress={() => run("preview")} />
      {problem ? (
        <Text variant="caption" color="loss">
          {problem}
        </Text>
      ) : null}
    </Card>
  );
}
