import { useMemo, useState } from "react";
import { ClipboardCopy, GitMerge, Play, RefreshCcw, TriangleAlert } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, PanelHeader, SectionCard, Select, TextArea, Th, type Tone } from "@/components/ui";
import {
  BRIEF_PARSER_PROVIDERS,
  parseBrief,
  parsedBriefToJson,
  type ParsedBrief,
  type ProposedStatus,
} from "@/lib/import/briefParser";
import { copyToClipboard } from "@/lib/export/exportTypes";
import { mergeBriefIntoProject, replaceProjectFromBrief, type MergeDiff } from "@/lib/import/briefToProject";

const SAMPLE_BRIEF = `Bloomii for Greenhouses — main device.
USB-first: powered from USB-C, with a 3.3V regulator. Battery is optional and deferred (no charger in Rev 0.1).
Compute is an ESP32 module with Wi-Fi to the cloud and optional BLE setup. Log RSSI because greenhouse Wi-Fi can be weak.
Sensors: temperature and humidity (SHT4x over I2C), one wired capacitive soil moisture probe, and an optional ambient light sensor (lux).
Include a status LED, a pair/reset button, a debug header and test points.
The device lives in a humid greenhouse with condensation, splashes, dust, insects and direct sunlight.
No camera. No pH or EC. No CO2. No automation, valves, fans or relays. No mains voltage. No wireless pods and no gateway.`;

const STATUS_TONE: Record<ProposedStatus, Tone> = {
  required: "green",
  optional: "blue",
  deferred: "amber",
  excluded: "red",
};

function statusTone(status: string): Tone {
  return STATUS_TONE[status as ProposedStatus] ?? "slate";
}

function BulletList({ items, empty, tone = "slate" }: { items: string[]; empty: string; tone?: "slate" | "amber" | "red" }) {
  if (items.length === 0) return <p className="text-xs text-slate-400">{empty}</p>;
  const color = tone === "amber" ? "text-amber-800" : tone === "red" ? "text-red-700" : "text-slate-600";
  return (
    <ul className={`list-disc space-y-1 pl-5 text-sm ${color}`}>
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

function SummaryColumn({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title} <span className="font-normal text-slate-400">({items.length})</span>
      </h3>
      <BulletList items={items} empty={empty} />
    </div>
  );
}

export function BriefImporter() {
  const project = useProjectStore((s) => s.project);
  const importProject = useProjectStore((s) => s.importProject);
  const setSection = useProjectStore((s) => s.setSection);

  const [text, setText] = useState("");
  const [providerName, setProviderName] = useState(BRIEF_PARSER_PROVIDERS[0].name);
  const [parsed, setParsed] = useState<ParsedBrief | null>(null);
  const [mergePreview, setMergePreview] = useState<MergeDiff | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const provider = useMemo(
    () => BRIEF_PARSER_PROVIDERS.find((p) => p.name === providerName) ?? BRIEF_PARSER_PROVIDERS[0],
    [providerName],
  );

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  };

  const handleParse = () => {
    setParsed(parseBrief(text, provider));
    setMergePreview(null);
    setConfirmReplace(false);
  };

  const handlePreviewMerge = () => {
    if (!parsed) return;
    const { diff } = mergeBriefIntoProject(project, parsed);
    setMergePreview(diff);
    setConfirmReplace(false);
  };

  const handleConfirmMerge = () => {
    if (!parsed) return;
    const { project: merged } = mergeBriefIntoProject(project, parsed);
    importProject(merged);
    setMergePreview(null);
    flash("Merged the parsed brief into your current project.");
  };

  const handleConfirmReplace = () => {
    if (!parsed) return;
    importProject(replaceProjectFromBrief(parsed));
    setConfirmReplace(false);
    flash("Replaced the project with a fresh one built from the brief.");
  };

  const handleCopyJson = async () => {
    if (!parsed) return;
    const ok = await copyToClipboard(parsedBriefToJson(parsed));
    flash(ok ? "Copied parsed result as JSON." : "Copy failed — your browser blocked clipboard access.");
  };

  const hasResult = parsed !== null;

  return (
    <div>
      <PanelHeader
        title="Brief Import"
        description="Paste a hardware architecture brief and turn it into a structured, reviewable project. The parser is deterministic and local — no API required — and shows exactly what it detected and assumed."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* input */}
        <div className="lg:col-span-3">
          <SectionCard
            title="Paste your brief"
            description="Plain text: how it is powered, the MCU/radio, sensors, interfaces, environment and anything explicitly excluded."
            actions={
              <Button variant="ghost" onClick={() => setText(SAMPLE_BRIEF)} title="Fill in an example Bloomii brief">
                <RefreshCcw size={14} /> Load sample
              </Button>
            }
          >
            <TextArea
              rows={14}
              value={text}
              placeholder="e.g. USB-first ESP32 greenhouse monitor with temp/humidity, a capacitive soil probe and an optional light sensor. No automation, no camera…"
              onChange={(e) => setText(e.target.value)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={handleParse} disabled={text.trim().length === 0}>
                <Play size={14} /> Parse Brief
              </Button>
              <Button variant="ghost" onClick={handlePreviewMerge} disabled={!hasResult}>
                <GitMerge size={14} /> Merge into Current Project
              </Button>
              <Button variant="amber" onClick={() => { setConfirmReplace(true); setMergePreview(null); }} disabled={!hasResult}>
                <TriangleAlert size={14} /> Replace Current Project
              </Button>
              <Button variant="ghost" onClick={handleCopyJson} disabled={!hasResult}>
                <ClipboardCopy size={14} /> Copy JSON
              </Button>
            </div>
          </SectionCard>
        </div>

        {/* provider + notice */}
        <div className="lg:col-span-2">
          <SectionCard title="Parser provider" description="v1 is a transparent local rule-based parser. A mock LLM provider shows how an LLM could be added later — still no API.">
            <Select
              value={providerName}
              onChange={setProviderName}
              options={BRIEF_PARSER_PROVIDERS.map((p) => ({ value: p.name, label: p.name }))}
            />
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              Everything detected is a <strong>candidate for expert review</strong>, not a manufacturing decision. Merge preserves your
              existing edits; Replace builds a brand-new project.
            </p>
          </SectionCard>
        </div>
      </div>

      {toast && (
        <div className="mt-4 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800">{toast}</div>
      )}

      {confirmReplace && parsed && (
        <Card className="mt-4 border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-2 text-sm text-amber-900">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Replace the entire current project?</p>
              <p className="mt-0.5 text-xs">
                This discards your current blocks, nets and edits and builds a fresh project from the parsed brief
                ({parsed.blocks.length} block{parsed.blocks.length === 1 ? "" : "s"}). This cannot be undone.
              </p>
              <div className="mt-2 flex gap-2">
                <Button variant="danger" onClick={handleConfirmReplace}>Confirm replace</Button>
                <Button variant="ghost" onClick={() => setConfirmReplace(false)}>Cancel</Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {mergePreview && (
        <Card className="mt-4 border-greenhouse-200 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-greenhouse-800">Merge preview (diff)</h2>
            <div className="flex gap-2">
              <Button variant="primary" onClick={handleConfirmMerge}>Confirm merge</Button>
              <Button variant="ghost" onClick={() => setMergePreview(null)}>Cancel</Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <SummaryColumn title="Blocks added" items={mergePreview.addedBlocks} empty="None" />
            <SummaryColumn title="Blocks updated" items={mergePreview.updatedBlocks} empty="None" />
            <SummaryColumn title="Already present (skipped)" items={mergePreview.skippedBlocks} empty="None" />
            <SummaryColumn title="Risks added" items={mergePreview.addedRisks} empty="None" />
            <SummaryColumn title="Exclusions added" items={mergePreview.addedExclusions} empty="None" />
            <SummaryColumn title="Decisions added" items={mergePreview.addedDecisions} empty="None" />
          </div>
        </Card>
      )}

      {parsed && (
        <div className="mt-4 space-y-4">
          <SectionCard title="Detection summary" description={`Parsed with: ${parsed.providerName}.`}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <SummaryColumn title="Required blocks" items={parsed.summary.requiredBlocks} empty="None detected" />
              <SummaryColumn title="Optional / deferred" items={parsed.summary.optionalDeferred} empty="None detected" />
              <SummaryColumn title="Exclusions" items={parsed.summary.exclusions} empty="None detected" />
              <SummaryColumn title="Risks" items={parsed.summary.risks} empty="None detected" />
              <SummaryColumn title="Missing recommended blocks" items={parsed.summary.missingRecommended} empty="All recommended blocks present" />
              <SummaryColumn title="Ambiguities" items={parsed.summary.ambiguities} empty="None" />
            </div>
          </SectionCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard title={`Assumptions (${parsed.assumptions.length})`} description="What the parser inferred to fill gaps.">
              <BulletList items={parsed.assumptions} empty="No assumptions were needed." />
            </SectionCard>
            <SectionCard title={`Warnings (${parsed.warnings.length})`} description="Possible scope creep or unclear scope.">
              <BulletList items={parsed.warnings} empty="No warnings." tone="amber" />
            </SectionCard>
          </div>

          <SectionCard title={`Detections (${parsed.detections.length})`} description="Each keyword found, its confidence, the source snippet and the proposed action.">
            {parsed.detections.length === 0 ? (
              <p className="text-xs text-slate-400">No keywords were recognised in the brief.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-greenhouse-100">
                      <Th>Detected</Th>
                      <Th>Kind</Th>
                      <Th>Confidence</Th>
                      <Th>Proposal</Th>
                      <Th>Status</Th>
                      <Th>Source snippet</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.detections.map((d) => (
                      <tr key={d.id} className="border-b border-greenhouse-50 align-top">
                        <td className="py-2 pr-3 font-medium text-slate-700">{d.label}</td>
                        <td className="py-2 pr-3 text-xs capitalize text-slate-500">{d.kind}</td>
                        <td className="py-2 pr-3 text-xs text-slate-600">{Math.round(d.confidence * 100)}%</td>
                        <td className="py-2 pr-3 text-xs text-slate-600">{d.proposal}</td>
                        <td className="py-2 pr-3"><Badge tone={statusTone(d.status)}>{d.status}</Badge></td>
                        <td className="py-2 pr-3 text-xs italic text-slate-400">{d.snippet}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard title={`Parsed blocks (${parsed.blocks.length})`} description="Candidate blocks for the architecture.">
              {parsed.blocks.length === 0 ? (
                <p className="text-xs text-slate-400">No blocks proposed.</p>
              ) : (
                <ul className="space-y-2">
                  {parsed.blocks.map((b) => (
                    <li key={b.id} className="rounded-lg border border-greenhouse-100 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-700">{b.name}</span>
                        <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{b.category} · {b.zone} · {b.priority}</p>
                      {b.notes && <p className="mt-1 text-xs text-slate-500">{b.notes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title={`Parsed exclusions (${parsed.exclusions.length})`} description="Explicitly ruled out in the brief.">
              {parsed.exclusions.length === 0 ? (
                <p className="text-xs text-slate-400">No exclusions detected.</p>
              ) : (
                <ul className="space-y-2">
                  {parsed.exclusions.map((e) => (
                    <li key={e.id} className="rounded-lg border border-red-100 bg-red-50/40 p-2.5">
                      <div className="flex items-center gap-2">
                        <Badge tone="red">excluded</Badge>
                        <span className="text-sm font-medium text-slate-700">{e.label}</span>
                      </div>
                      <p className="mt-1 text-xs italic text-slate-400">“{e.snippet}”</p>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title={`Parsed risks (${parsed.risks.length})`} description="Environmental / reliability risks implied by the brief.">
              {parsed.risks.length === 0 ? (
                <p className="text-xs text-slate-400">No risks detected.</p>
              ) : (
                <ul className="space-y-2">
                  {parsed.risks.map((r) => (
                    <li key={r.id} className="rounded-lg border border-greenhouse-100 p-2.5">
                      <div className="flex items-center gap-2">
                        <Badge tone={r.severity === "high" || r.severity === "critical" ? "red" : r.severity === "medium" ? "amber" : "slate"}>{r.severity}</Badge>
                        <span className="text-sm font-medium text-slate-700">{r.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{r.description}</p>
                      <p className="mt-1 text-[11px] text-greenhouse-700">Mitigation: {r.mitigation}</p>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title={`Parsed decisions (${parsed.decisions.length})`} description="Strategy decisions surfaced by the brief.">
              {parsed.decisions.length === 0 ? (
                <p className="text-xs text-slate-400">No decisions detected.</p>
              ) : (
                <ul className="space-y-2">
                  {parsed.decisions.map((d) => (
                    <li key={d.id} className="rounded-lg border border-greenhouse-100 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-700">{d.title}</span>
                        <Badge tone="violet">{d.status.replace(/_/g, " ")}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">Recommendation: {d.currentRecommendation}</p>
                      <p className="mt-1 text-[11px] text-slate-400">Smallest test: {d.smallestTest}</p>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <p className="text-[11px] text-slate-400">
            After merging or replacing, open{" "}
            <button className="underline hover:text-greenhouse-700" onClick={() => setSection("blocks")}>Blocks</button>,{" "}
            <button className="underline hover:text-greenhouse-700" onClick={() => setSection("validation")}>Validation</button> and{" "}
            <button className="underline hover:text-greenhouse-700" onClick={() => setSection("decisions")}>Decisions</button> to review the result.
          </p>
        </div>
      )}

      {!hasResult && (
        <p className="mt-4 text-sm text-slate-400">Paste a brief and click <strong>Parse Brief</strong> to see detections, assumptions and a preview.</p>
      )}
    </div>
  );
}
