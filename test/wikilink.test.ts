import assert from "node:assert/strict";
import { test } from "node:test";
import { problemWith } from "../src/hotkey.ts";
import { findOpenWikilink, isTableRow } from "../src/wikilink.ts";

/** `‸` marks the cursor. Returns the typed text and the replaced range. */
function find(input: string) {
  const cursor = input.indexOf("‸");
  const line = input.replace("‸", "");
  const link = findOpenWikilink(line, cursor);
  return link && [link.typed, line.slice(link.from, link.to)];
}

const cases: [string, [string, string] | null][] = [
  ["A [[Turing machine‸]] x", ["Turing machine", "[[Turing machine]]"]],
  ["A [[Turing machine‸", ["Turing machine", "[[Turing machine"]],
  ["[[A|b]] and [[btrfs‸]]", ["btrfs", "[[btrfs]]"]],
  ["[[btrfs‸ and [[B]]", ["btrfs", "[[btrfs"]],
  ["![[pic‸]]", ["pic", "[[pic]]"]],
  ["plain‸", null],
  ["[[‸]]", null],
  ["[[A]] b‸", null],
  ["[[A#h‸]]", null],
  ["[[A^b‸]]", null],
  ["[[A|b‸]]", null],
  ["[[Turing ma‸chine]]", null],
];
for (const [input, expected] of cases) {
  test(`findOpenWikilink: ${input}`, () => assert.deepEqual(find(input), expected));
}

test("isTableRow", () => {
  const lines = ["text | x", "", "| a | b |", "| --- | :-: |", "| c | d |", "e", "", "after", "---", "z | y"];
  const rows = lines.map((_, i) => isTableRow((n) => lines[n], lines.length, i));
  assert.deepEqual(rows, [false, false, true, true, true, true, false, false, false, false]);
});

test("problemWith", () => {
  assert.equal(problemWith({ modifiers: ["Shift"], key: " " }), null);
  assert.equal(problemWith({ modifiers: ["Ctrl"], key: " " }), null);
  assert.equal(problemWith({ modifiers: ["Alt"], key: "l" }), null);
  assert.ok(problemWith({ modifiers: [], key: " " }));
  assert.ok(problemWith({ modifiers: ["Shift"], key: "L" }));
  assert.ok(problemWith({ modifiers: ["Shift"], key: "Enter" }));
  assert.ok(problemWith({ modifiers: ["Ctrl"], key: "n" }));
});
