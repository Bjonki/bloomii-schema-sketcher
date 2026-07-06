import type { ReactNode } from "react";
import { Bot, User } from "lucide-react";
import { CopilotActionCard } from "./CopilotActionCard";
import type { CopilotMessage as Message } from "@/lib/copilot";

/** Minimal, safe markdown renderer (headings, bold, code, lists, quote, hr). */
function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) nodes.push(<strong key={`${keyBase}-b${i}`}>{tok.slice(2, -2)}</strong>);
    else nodes.push(<code key={`${keyBase}-c${i}`} className="rounded bg-slate-100 px-1 text-[0.85em]">{tok.slice(1, -1)}</code>);
    last = m.index + tok.length;
    i += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderMarkdown(content: string): ReactNode[] {
  const lines = content.split("\n");
  const out: ReactNode[] = [];
  let list: string[] = [];
  let code: string[] | null = null;
  let key = 0;

  const flushList = () => {
    if (list.length === 0) return;
    const items = [...list];
    out.push(
      <ul key={`ul-${key++}`} className="my-1 space-y-0.5 pl-4">
        {items.map((it, idx) => (
          <li key={idx} className="list-disc text-sm text-slate-600">{renderInline(it, `li-${key}-${idx}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (code) {
        out.push(
          <pre key={`pre-${key++}`} className="my-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">{code.join("\n")}</pre>,
        );
        code = null;
      } else {
        flushList();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    if (line.startsWith("### ")) {
      flushList();
      out.push(<h4 key={`h4-${key++}`} className="mt-2 text-sm font-semibold text-greenhouse-800">{renderInline(line.slice(4), `h4-${key}`)}</h4>);
    } else if (line.startsWith("## ")) {
      flushList();
      out.push(<h3 key={`h3-${key++}`} className="mt-1 text-base font-bold text-greenhouse-800">{renderInline(line.slice(3), `h3-${key}`)}</h3>);
    } else if (line.startsWith("> ")) {
      flushList();
      out.push(<blockquote key={`q-${key++}`} className="my-1 border-l-2 border-greenhouse-300 pl-2 text-sm italic text-slate-500">{renderInline(line.slice(2), `q-${key}`)}</blockquote>);
    } else if (line.trim() === "---") {
      flushList();
      out.push(<hr key={`hr-${key++}`} className="my-2 border-greenhouse-100" />);
    } else if (/^\s*-\s+/.test(line)) {
      list.push(line.replace(/^\s*-\s+/, ""));
    } else if (/^\s*\d+\.\s+/.test(line)) {
      flushList();
      out.push(<p key={`ol-${key++}`} className="text-sm text-slate-600">{renderInline(line, `ol-${key}`)}</p>);
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      out.push(<p key={`p-${key++}`} className="text-sm leading-relaxed text-slate-600">{renderInline(line, `p-${key}`)}</p>);
    }
  }
  flushList();
  return out;
}

export function CopilotMessage({ message }: { message: Message }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}>
      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${isUser ? "bg-greenhouse-600 text-white" : "bg-greenhouse-100 text-greenhouse-700"}`}>
        {isUser ? <User size={15} /> : <Bot size={15} />}
      </span>
      <div className={`min-w-0 max-w-full flex-1 ${isUser ? "text-right" : ""}`}>
        <div className={`inline-block max-w-full rounded-xl border px-3 py-2 text-left ${isUser ? "border-greenhouse-200 bg-greenhouse-50" : "border-greenhouse-100 bg-white shadow-card"}`}>
          {isUser ? <p className="text-sm text-slate-700">{message.content}</p> : <div className="space-y-0.5">{renderMarkdown(message.content)}</div>}
        </div>
        {message.actions.length > 0 && (
          <div className="mt-2 grid grid-cols-1 gap-2 text-left sm:grid-cols-2">
            {message.actions.map((a) => (
              <CopilotActionCard key={a.id} card={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
