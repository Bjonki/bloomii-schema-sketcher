import type { ReactNode, InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { ValidationSeverity } from "@/types/schema";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-greenhouse-100 bg-white shadow-card ${className}`}>
      {children}
    </section>
  );
}

export function PanelHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-greenhouse-100 pb-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-greenhouse-800">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionCard({ title, description, actions, children }: { title?: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-4">
      {(title || actions) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-greenhouse-800">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Card>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-sm text-slate-700 outline-none transition-colors focus:border-greenhouse-400 focus:ring-2 focus:ring-greenhouse-100";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputBase} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputBase} resize-y leading-relaxed ${props.className ?? ""}`} />;
}

export function Select({ value, onChange, options, className = "" }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputBase} ${className}`}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (c: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-left transition-colors hover:bg-greenhouse-50"
    >
      <span>
        <span className="block text-sm font-medium text-slate-700">{label}</span>
        {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-greenhouse-500" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

export type Tone = "slate" | "green" | "amber" | "orange" | "red" | "blue" | "violet";

const TONE: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-600 border-slate-200",
  green: "bg-greenhouse-100 text-greenhouse-800 border-greenhouse-200",
  amber: "bg-amber-100 text-amber-800 border-amber-200",
  orange: "bg-orange-100 text-orange-700 border-orange-200",
  red: "bg-red-100 text-red-700 border-red-200",
  blue: "bg-sky-100 text-sky-800 border-sky-200",
  violet: "bg-violet-100 text-violet-700 border-violet-200",
};

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TONE[tone]}`}>{children}</span>;
}

export function Button({ children, onClick, variant = "ghost", disabled, title }: { children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "amber"; disabled?: boolean; title?: string }) {
  const styles: Record<string, string> = {
    primary: "bg-greenhouse-600 text-white hover:bg-greenhouse-700 border-transparent",
    ghost: "bg-white text-greenhouse-700 hover:bg-greenhouse-50 border-greenhouse-100",
    danger: "bg-white text-red-600 hover:bg-red-50 border-red-200",
    amber: "bg-white text-amber-700 hover:bg-amber-50 border-amber-200",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

export const SEVERITY_TONE: Record<ValidationSeverity, Tone> = {
  critical: "red",
  error: "orange",
  warning: "amber",
  info: "blue",
};

export function SeverityDot({ severity }: { severity: ValidationSeverity }) {
  const color: Record<ValidationSeverity, string> = {
    critical: "bg-red-600",
    error: "bg-orange-500",
    warning: "bg-amber-500",
    info: "bg-sky-500",
  };
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${color[severity]}`} />;
}

export function Th({ children }: { children?: ReactNode }) {
  return <th className="py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{children}</th>;
}

/** Labeled numeric input for calculator forms. */
export function NumField({ label, value, onChange, step, unit, hint }: { label: string; value: number; onChange: (v: number) => void; step?: number; unit?: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}{unit ? <span className="text-slate-400"> ({unit})</span> : null}</span>
      <input
        type="number"
        step={step ?? "any"}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => { const n = parseFloat(e.target.value); onChange(Number.isFinite(n) ? n : 0); }}
        className="w-full rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5 text-sm text-slate-700 outline-none transition-colors focus:border-greenhouse-400 focus:ring-2 focus:ring-greenhouse-100"
      />
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

/** Renders a list of severity-tagged messages (info | warning | critical). */
export function NoteList({ items }: { items: { id: string; severity: "info" | "warning" | "critical"; message: string }[] }) {
  if (items.length === 0) return <p className="text-xs text-greenhouse-600">No warnings for the current assumptions.</p>;
  return (
    <ul className="space-y-1">
      {items.map((w) => (
        <li key={w.id} className={`rounded-lg border px-2.5 py-1.5 text-xs ${w.severity === "critical" ? "border-red-200 bg-red-50 text-red-700" : w.severity === "warning" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}>
          <strong>{w.severity.toUpperCase()}:</strong> {w.message}
        </li>
      ))}
    </ul>
  );
}
