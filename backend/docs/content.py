"""Document content: HTML sanitizing and file import.

Content is stored as HTML because it is what the editor (Tiptap) reads and writes
natively and what imported files convert to. Every write goes through
`sanitize_html`, so a shared document can never carry scripts to another user.
"""

import html
import io
import re
from pathlib import Path

import mammoth
import markdown as md
import nh3

MAX_CONTENT_CHARS = 1_000_000
MAX_UPLOAD_BYTES = 2 * 1024 * 1024
IMPORT_EXTENSIONS = (".txt", ".md", ".docx")

ALLOWED_TAGS = {
    "p", "br", "strong", "b", "em", "i", "u", "s", "h1", "h2", "h3",
    "ul", "ol", "li", "blockquote", "code", "pre", "hr", "a",
}
ALLOWED_ATTRIBUTES = {"a": {"href"}}


class ContentImportError(ValueError):
    """The uploaded file can't be imported; message is shown to the user."""


def sanitize_html(raw: str) -> str:
    return nh3.clean(
        raw,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        url_schemes={"http", "https", "mailto"},
        link_rel="noopener noreferrer",
    )


def _text_to_html(text: str) -> str:
    paragraphs = re.split(r"\n\s*\n", text.replace("\r\n", "\n").strip())
    return "".join(f"<p>{html.escape(p).replace(chr(10), '<br>')}</p>" for p in paragraphs if p.strip())


def _decode(data: bytes) -> str:
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ContentImportError("The file isn't valid text (expected UTF-8).")


def file_to_html(filename: str, data: bytes) -> tuple[str, str]:
    """Convert an uploaded file to (title, sanitized HTML)."""
    path = Path(filename or "")
    ext = path.suffix.lower()
    if ext not in IMPORT_EXTENSIONS:
        raise ContentImportError(f"Unsupported file type '{ext or 'none'}'. Upload .txt, .md or .docx.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ContentImportError("File is larger than 2 MB.")
    if not data.strip():
        raise ContentImportError("The file is empty.")

    if ext == ".txt":
        body = _text_to_html(_decode(data))
    elif ext == ".md":
        body = md.markdown(_decode(data), extensions=["sane_lists"])
    else:
        try:
            body = mammoth.convert_to_html(io.BytesIO(data)).value
        except Exception as exc:  # mammoth raises various zip/xml errors on bad files
            raise ContentImportError("Couldn't read this .docx file. Is it a valid Word document?") from exc

    title = (path.stem.strip() or "Imported document")[:200]
    return title, sanitize_html(body)


_TAG = re.compile(r"<[^>]+>")
_BLOCK_END = re.compile(r"</(p|h[1-3]|li|blockquote|pre)>|<br\s*/?>", re.I)


def plain_preview(content: str, length: int = 160) -> str:
    """Short plain-text excerpt for the dashboard."""
    text = html.unescape(_TAG.sub("", _BLOCK_END.sub(" ", content)))
    text = " ".join(text.split())
    return text if len(text) <= length else text[: length - 1].rstrip() + "…"
