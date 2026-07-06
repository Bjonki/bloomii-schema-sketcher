import { SchematicCanvas } from "@/components/canvas/SchematicCanvas";
import { PanelHeader } from "@/components/ui";

export function CanvasPanel() {
  return (
    <div>
      <PanelHeader
        title="Canvas"
        description="Schematic-style sketch across five views. Drag blocks; click to inspect. This is a planning sketch, not a manufacturing-ready schematic."
      />
      <SchematicCanvas />
    </div>
  );
}
