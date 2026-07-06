import { RefreshCw } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button, Field, PanelHeader, SectionCard, TextArea } from "@/components/ui";

export function BriefPanel() {
  const project = useProjectStore((s) => s.project);
  const patchProject = useProjectStore((s) => s.patchProject);
  const regenerate = useProjectStore((s) => s.regenerateReviewQuestions);

  const listEditor = (label: string, value: string[], key: "designGoals" | "hardExclusions") => (
    <Field label={label} hint="One item per line.">
      <TextArea rows={6} value={value.join("\n")} onChange={(e) => patchProject({ [key]: e.target.value.split("\n").filter((l) => l.trim() !== "") } as never)} />
    </Field>
  );

  return (
    <div>
      <PanelHeader title="Brief" description="The product framing that drives the architecture and review pack." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Product context">
          <TextArea rows={5} value={project.productContext} onChange={(e) => patchProject({ productContext: e.target.value })} />
        </SectionCard>
        <SectionCard title="Operating environment">
          <TextArea rows={5} value={project.operatingEnvironment} onChange={(e) => patchProject({ operatingEnvironment: e.target.value })} />
        </SectionCard>
        <SectionCard title="Design goals">{listEditor("Design goals", project.designGoals, "designGoals")}</SectionCard>
        <SectionCard title="Hard exclusions">{listEditor("Hard exclusions", project.hardExclusions, "hardExclusions")}</SectionCard>
      </div>
      <div className="mt-4">
        <SectionCard
          title="Review questions"
          description={`${project.reviewQuestions.length} questions currently defined.`}
          actions={
            <Button variant="primary" onClick={regenerate}>
              <RefreshCw size={14} /> Regenerate from project
            </Button>
          }
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            {project.reviewQuestions.map((q) => (
              <li key={q.id}>{q.question}</li>
            ))}
          </ol>
        </SectionCard>
      </div>
    </div>
  );
}
