// Pure text helpers. No Obsidian imports, so they can be unit tested.

export interface OpenWikilink {
  /** Column of the first `[` of the `[[`. */
  from: number;
  /** Column just past the link, including an auto-paired `]]` if there is one. */
  to: number;
  /** What the user typed between `[[` and the cursor. */
  typed: string;
}

/** Find the half-typed `[[...` that the cursor sits at the end of, if any. */
export function findOpenWikilink(line: string, cursor: number): OpenWikilink | null {
  const before = line.slice(0, cursor);
  const after = line.slice(cursor);

  const from = before.lastIndexOf("[[");
  if (from === -1) return null;

  const typed = before.slice(from + 2).trim();
  // `]` = link already closed; `#`, `^`, `|` = heading/block/display-text mode.
  if (typed === "" || /[\[\]#^|]/.test(typed)) return null;

  // Cursor is in the middle of an existing link, not at its end.
  if (/^[^\[\]]+\]\]/.test(after)) return null;

  return { from, to: after.startsWith("]]") ? cursor + 2 : cursor, typed };
}

const DELIMITER_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/**
 * Is this line a row of a Markdown table? A table is a header line, then a
 * delimiter row (`| --- | --- |`), then rows up to the next blank line.
 */
export function isTableRow(getLine: (n: number) => string, lineCount: number, line: number): boolean {
  const isDelimiter = (n: number) => {
    if (n < 1 || n >= lineCount) return false;
    const text = getLine(n);
    return text.includes("|") && DELIMITER_ROW.test(text) && getLine(n - 1).includes("|");
  };

  if (isDelimiter(line + 1)) return true; // header row
  for (let n = line; n >= 1 && getLine(n).trim() !== ""; n--) {
    if (isDelimiter(n)) return true;
  }
  return false;
}
