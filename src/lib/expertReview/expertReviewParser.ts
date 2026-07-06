/**
 * Expert feedback parser — deterministic, rule-based splitting of pasted review
 * text into individual feedback items. No external APIs.
 *
 * Splits on bullet points, numbered lists, labelled lines ("issue:", "risk:",
 * "recommendation:", "question:") and, as a fallback, blank-line paragraphs.
 */

const BULLET_RE = /^\s*(?:[-*•▪◦–—]|\u2022)\s+/;
const NUMBERED_RE = /^\s*(?:\d+|[a-zA-Z])[.)]\s+/;
const LABEL_RE = /^\s*(issue|risk|recommendation|rec|question|q|note|comment|concern|suggestion|must|should|critical|warning)\s*[:\-—]\s*/i;

function stripLeader(line: string): string {
  return line.replace(BULLET_RE, "").replace(NUMBERED_RE, "").trimStart();
}

function isItemStart(line: string): boolean {
  return BULLET_RE.test(line) || NUMBERED_RE.test(line) || LABEL_RE.test(line);
}

/** Split pasted expert text into raw feedback-item strings. */
export function parseFeedbackText(raw: string): string[] {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  const lines = text.split("\n");

  const hasStructure = lines.some((l) => isItemStart(l));

  const items: string[] = [];
  if (hasStructure) {
    let current: string[] = [];
    const flush = () => {
      const joined = current.join(" ").replace(/\s+/g, " ").trim();
      if (joined.length >= 3) items.push(joined);
      current = [];
    };
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed === "") {
        flush();
        continue;
      }
      if (isItemStart(line)) {
        flush();
        current.push(stripLeader(line));
      } else {
        // Continuation of the current item.
        if (current.length === 0) current.push(trimmed);
        else current.push(trimmed);
      }
    }
    flush();
  } else {
    // Fallback: split on blank-line paragraphs, then on sentences if a single blob.
    const paragraphs = text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length >= 3);
    if (paragraphs.length > 1) {
      items.push(...paragraphs);
    } else {
      // One paragraph: split into sentences so multiple comments become items.
      const sentences = text
        .replace(/\s+/g, " ")
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 3);
      items.push(...(sentences.length ? sentences : [text.replace(/\s+/g, " ").trim()]));
    }
  }

  // De-duplicate identical items while preserving order.
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = i.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A short title derived from the first clause/sentence of a feedback item. */
export function deriveTitle(rawText: string, max = 80): string {
  const cleaned = rawText.replace(/^(issue|risk|recommendation|rec|question|q|note|comment|concern|suggestion)\s*[:\-—]\s*/i, "").trim();
  const firstSentence = cleaned.split(/(?<=[.!?])\s/)[0] ?? cleaned;
  const clause = firstSentence.split(/[,;:]/)[0] ?? firstSentence;
  const base = (clause.length >= 12 ? clause : firstSentence).trim();
  return base.length > max ? `${base.slice(0, max - 1).trimEnd()}…` : base;
}

/** A one-line summary (first sentence or truncated text). */
export function deriveSummary(rawText: string, max = 200): string {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1).trimEnd()}…` : cleaned;
}
