"""Hardware-aware chunking.

Splits parsed artifact text into retrieval chunks while preserving structure
that matters for hardware Q&A:
  - preserve headings as section titles
  - keep Markdown tables intact (pin maps, BOM rows, FMEA rows)
  - chunk datasheets by section / page
  - keep CSV rows grouped with their header row
  - keep test cases / FMEA rows grouped
  - carry page numbers through for PDFs
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .knowledge_types import KnowledgeArtifactType

# Rough token estimate (~4 chars/token) — avoids a tokenizer dependency.
def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


@dataclass
class ChunkDraft:
    text: str
    sectionTitle: str | None = None
    pageNumber: int | None = None
    tokenCount: int = 0
    metadata: dict = field(default_factory=dict)


_MAX_CHUNK_CHARS = 1600
_MIN_CHUNK_CHARS = 200
_HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
_TABLE_ROW_RE = re.compile(r"^\s*\|.*\|\s*$")
_CSV_GROUP_ROWS = 25


def _is_table_line(line: str) -> bool:
    return bool(_TABLE_ROW_RE.match(line))


def chunk_markdown(text: str, *, default_section: str | None = None) -> list[ChunkDraft]:
    """Split markdown by heading, keeping tables whole within a section.

    A section that is too large is further split on blank lines, but table
    blocks are never broken apart (pin tables / BOM / FMEA rows stay together).
    """
    lines = text.splitlines()
    sections: list[tuple[str | None, list[str]]] = []
    current_title = default_section
    current: list[str] = []

    for line in lines:
        m = _HEADING_RE.match(line)
        if m:
            if current:
                sections.append((current_title, current))
                current = []
            current_title = m.group(2).strip()
        else:
            current.append(line)
    if current:
        sections.append((current_title, current))

    drafts: list[ChunkDraft] = []
    for title, body_lines in sections:
        blocks = _split_into_blocks(body_lines)
        buffer: list[str] = []
        buf_len = 0
        for block in blocks:
            block_text = "\n".join(block).strip()
            if not block_text:
                continue
            block_len = len(block_text)
            is_table = any(_is_table_line(ln) for ln in block)
            # Flush if adding this block would overflow (but never split a table).
            if buffer and buf_len + block_len > _MAX_CHUNK_CHARS:
                drafts.append(_mk_draft(buffer, title))
                buffer, buf_len = [], 0
            if is_table and block_len > _MAX_CHUNK_CHARS:
                # Oversized table: keep as its own chunk regardless of size.
                if buffer:
                    drafts.append(_mk_draft(buffer, title))
                    buffer, buf_len = [], 0
                drafts.append(_mk_draft([block_text], title))
                continue
            buffer.append(block_text)
            buf_len += block_len + 2
        if buffer:
            drafts.append(_mk_draft(buffer, title))
    return [d for d in drafts if d.text.strip()]


def _split_into_blocks(lines: list[str]) -> list[list[str]]:
    """Group lines into blocks; consecutive table rows form one block."""
    blocks: list[list[str]] = []
    current: list[str] = []
    in_table = False
    for line in lines:
        table_line = _is_table_line(line)
        if table_line and not in_table:
            if current:
                blocks.append(current)
                current = []
            in_table = True
            current.append(line)
        elif table_line and in_table:
            current.append(line)
        elif not table_line and in_table:
            blocks.append(current)
            current = [line] if line.strip() else []
            in_table = False
        elif line.strip() == "":
            if current:
                blocks.append(current)
                current = []
        else:
            current.append(line)
    if current:
        blocks.append(current)
    return blocks


def _mk_draft(parts: list[str], title: str | None, page: int | None = None) -> ChunkDraft:
    text = "\n\n".join(p for p in parts if p.strip()).strip()
    return ChunkDraft(text=text, sectionTitle=title, pageNumber=page, tokenCount=estimate_tokens(text))


def chunk_csv(text: str, *, section: str | None = None) -> list[ChunkDraft]:
    """Group CSV rows keeping the header with every chunk (BOM, pin maps)."""
    rows = [r for r in text.splitlines() if r.strip()]
    if not rows:
        return []
    header = rows[0]
    body = rows[1:]
    if not body:
        return [_mk_draft([header], section)]
    drafts: list[ChunkDraft] = []
    for i in range(0, len(body), _CSV_GROUP_ROWS):
        group = body[i : i + _CSV_GROUP_ROWS]
        block = "\n".join([header, *group])
        drafts.append(_mk_draft([block], section))
    return drafts


def chunk_pages(pages: list[dict]) -> list[ChunkDraft]:
    """Chunk PDF/image pages (from Document Intelligence) preserving page numbers.

    Each page dict: {pageNumber:int, text:str, tables:list[str]}.
    Tables are appended as their own blocks so they stay intact.
    """
    drafts: list[ChunkDraft] = []
    for page in pages:
        page_no = page.get("pageNumber")
        text = str(page.get("text", "")).strip()
        tables = page.get("tables", []) or []
        # Section title heuristic: first non-empty line of the page.
        title = next((ln.strip() for ln in text.splitlines() if ln.strip()), None)
        if title and len(title) > 80:
            title = title[:80]
        if text:
            for block in _window(text, _MAX_CHUNK_CHARS, 150):
                drafts.append(ChunkDraft(text=block, sectionTitle=title, pageNumber=page_no, tokenCount=estimate_tokens(block)))
        for tbl in tables:
            tbl_text = str(tbl).strip()
            if tbl_text:
                drafts.append(ChunkDraft(text=tbl_text, sectionTitle=(title or "Table"), pageNumber=page_no, tokenCount=estimate_tokens(tbl_text)))
    return drafts


def _window(text: str, size: int, overlap: int) -> list[str]:
    text = text.strip()
    if len(text) <= size:
        return [text] if text else []
    out: list[str] = []
    start = 0
    n = len(text)
    while start < n:
        end = min(n, start + size)
        out.append(text[start:end])
        if end >= n:
            break
        start = end - overlap
    return out


def chunk_generic(text: str) -> list[ChunkDraft]:
    """Fallback: window plain text with overlap."""
    return [ChunkDraft(text=b, tokenCount=estimate_tokens(b)) for b in _window(text, _MAX_CHUNK_CHARS, 150)]


def chunk_artifact(
    *,
    content_type: str,
    artifact_type: KnowledgeArtifactType,
    text: str,
    pages: list[dict] | None = None,
    filename: str = "",
) -> list[ChunkDraft]:
    """Dispatch to the best chunker for the artifact/content type."""
    section = artifact_type.value

    # PDFs / images parsed to pages via Document Intelligence.
    if pages:
        drafts = chunk_pages(pages)
        if drafts:
            return _merge_tiny(drafts)

    ct = (content_type or "").lower()
    name = (filename or "").lower()

    if ct in ("text/csv", "application/csv") or name.endswith(".csv"):
        return _merge_tiny(chunk_csv(text, section=section))
    if ct == "application/json" or name.endswith(".json"):
        # Keep JSON as coherent windows (structure preserved as text).
        return _merge_tiny(chunk_generic(text))
    if ct in ("text/markdown", "text/x-markdown") or name.endswith((".md", ".markdown")) or "#" in text[:200]:
        return _merge_tiny(chunk_markdown(text, default_section=section))
    return _merge_tiny(chunk_generic(text))


def _merge_tiny(drafts: list[ChunkDraft]) -> list[ChunkDraft]:
    """Merge adjacent tiny chunks (same section) to avoid noise."""
    merged: list[ChunkDraft] = []
    for d in drafts:
        if (
            merged
            and len(merged[-1].text) < _MIN_CHUNK_CHARS
            and merged[-1].sectionTitle == d.sectionTitle
            and merged[-1].pageNumber == d.pageNumber
            and len(merged[-1].text) + len(d.text) <= _MAX_CHUNK_CHARS
        ):
            merged[-1].text = f"{merged[-1].text}\n\n{d.text}".strip()
            merged[-1].tokenCount = estimate_tokens(merged[-1].text)
        else:
            merged.append(d)
    return [d for d in merged if d.text.strip()]
