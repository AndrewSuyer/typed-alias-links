"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TypedAliasLinks
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// src/hotkey.ts
var DEFAULT_HOTKEY = { modifiers: ["Shift"], key: " " };
function describe({ modifiers, key }) {
  const name = key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key;
  return [...modifiers, name].join(" + ");
}
function isHotkey(x) {
  const h = x;
  return typeof h?.key === "string" && h.key !== "" && Array.isArray(h.modifiers);
}
var PICKER_KEYS = [
  "Enter",
  "Shift+Enter",
  "Tab",
  "Escape",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "Ctrl+P",
  "Ctrl+N"
];
function problemWith({ modifiers, key }) {
  const id = [...modifiers, key.length === 1 ? key.toUpperCase() : key].join("+");
  if (PICKER_KEYS.includes(id)) return "The link picker already uses that key.";
  const onlyShift = modifiers.every((m) => m === "Shift");
  const typesText = key.length === 1 && onlyShift && !(key === " " && modifiers.length > 0);
  return typesText ? "You need that key for typing. Add Ctrl or Alt." : null;
}

// src/picker.ts
var LinkPicker = class _LinkPicker {
  constructor(suggest) {
    this.suggest = suggest;
    this.shownQuery = null;
    this.onShown = null;
  }
  static find(app) {
    const all = app.workspace.editorSuggest?.suggests;
    if (!Array.isArray(all)) return null;
    const s = all.find((x) => x?.suggestManager);
    const usable = s?.suggestions && typeof s.scope?.register === "function" && typeof s.scope.unregister === "function" && typeof s.showSuggestions === "function" && typeof s.trigger === "function" && typeof s.close === "function";
    return usable ? new _LinkPicker(s) : null;
  }
  /**
   * The picker updates `context.query` a moment after each keystroke, and the
   * list later still, when its search ends. Obsidian cancels outdated searches,
   * so a list always matches the query that is current when it is shown. Note
   * that query here. `onShown` runs after each new list. Returns the undo function.
   */
  watch(onShown) {
    const { suggest } = this;
    const hadOwn = Object.prototype.hasOwnProperty.call(suggest, "showSuggestions");
    const original = suggest.showSuggestions;
    const picker = this;
    const wrapper = function(values) {
      original.call(this, values);
      picker.shownQuery = this.context?.query ?? null;
      picker.onShown?.();
    };
    this.onShown = onShown;
    suggest.showSuggestions = wrapper;
    return () => {
      this.onShown = null;
      if (suggest.showSuggestions !== wrapper) return;
      if (hadOwn) suggest.showSuggestions = original;
      else delete suggest.showSuggestions;
    };
  }
  registerKey(...args) {
    const handler = this.suggest.scope.register(...args);
    return () => this.suggest.scope.unregister(handler);
  }
  /** Null when the picker is closed. */
  state() {
    const { isOpen, context, suggestions } = this.suggest;
    if (!isOpen || !context) return null;
    return {
      context,
      item: suggestions.values?.[suggestions.selectedItem],
      shownQuery: this.shownQuery
    };
  }
  /** Search for the current text now, not after Obsidian's typing delay. */
  refresh() {
    const { suggest } = this;
    if (suggest.context) suggest.trigger(suggest.context.editor, suggest.context.file, false);
  }
  close() {
    this.suggest.close();
  }
};

// src/wikilink.ts
function findOpenWikilink(line, cursor) {
  const before = line.slice(0, cursor);
  const after = line.slice(cursor);
  const from = before.lastIndexOf("[[");
  if (from === -1) return null;
  const typed = before.slice(from + 2).trim();
  if (typed === "" || /[\[\]#^|]/.test(typed)) return null;
  if (/^[^\[\]]+\]\]/.test(after)) return null;
  return { from, to: after.startsWith("]]") ? cursor + 2 : cursor, typed };
}
var DELIMITER_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
function isTableRow(getLine, lineCount, line) {
  const isDelimiter = (n) => {
    if (n < 1 || n >= lineCount) return false;
    const text = getLine(n);
    return text.includes("|") && DELIMITER_ROW.test(text) && getLine(n - 1).includes("|");
  };
  if (isDelimiter(line + 1)) return true;
  for (let n = line; n >= 1 && getLine(n).trim() !== ""; n--) {
    if (isDelimiter(n)) return true;
  }
  return false;
}

// src/main.ts
var MAX_WAIT_MS = 1e3;
var TypedAliasLinks = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.hotkey = DEFAULT_HOTKEY;
    this.picker = null;
    this.unregisterKey = null;
    /** Set when the key was pressed before the list caught up with the typing. */
    this.pending = null;
  }
  async onload() {
    const saved = (await this.loadData())?.hotkey;
    if (isHotkey(saved)) this.hotkey = saved;
    this.addSettingTab(new TypedAliasSettingTab(this.app, this));
    this.app.workspace.onLayoutReady(() => this.attach());
  }
  onunload() {
    this.unregisterKey?.();
  }
  attach() {
    this.picker = LinkPicker.find(this.app);
    if (!this.picker) {
      console.warn("Typed Alias Links: this Obsidian version's link picker is not supported.");
      return;
    }
    this.register(this.picker.watch(() => this.resume()));
    this.bindKey();
  }
  async setHotkey(hotkey) {
    this.hotkey = hotkey;
    this.bindKey();
    await this.saveData({ hotkey });
  }
  /**
   * The key goes on the picker's own scope, not on a command: Obsidian swallows
   * a command's hotkey even when its check callback returns false, so
   * Shift+Space would never type a space anywhere.
   */
  bindKey() {
    this.unregisterKey?.();
    this.unregisterKey = this.picker?.registerKey(this.hotkey.modifiers, this.hotkey.key, () => this.onKey()) ?? null;
  }
  /** `false` consumes the key; `undefined` lets it do what it normally does. */
  onKey() {
    try {
      const now = this.look();
      if (!now || now.settled && !now.text) return void 0;
      window.setTimeout(() => this.start());
      return false;
    } catch (e) {
      console.error("Typed Alias Links:", e);
      return void 0;
    }
  }
  start() {
    try {
      const now = this.look();
      if (!now) return;
      this.pending = { editor: now.editor, typed: now.link.typed, since: Date.now() };
      if (now.settled) this.resume();
      else this.picker?.refresh();
    } catch (e) {
      this.pending = null;
      console.error("Typed Alias Links:", e);
    }
  }
  /** A new list is showing. Finish the key press that was waiting for it. */
  resume() {
    const { pending } = this;
    if (!pending) return;
    try {
      const now = this.look();
      const same = now?.editor === pending.editor && now.link.typed === pending.typed;
      if (!now || !same || Date.now() - pending.since > MAX_WAIT_MS) {
        this.pending = null;
      } else if (now.settled) {
        this.pending = null;
        if (now.text) this.insert(now);
        else if (this.hotkey.key === " ") now.editor.replaceSelection(" ");
      }
    } catch (e) {
      this.pending = null;
      console.error("Typed Alias Links:", e);
    }
  }
  /** What accepting would do right now. Null if there is no half-typed link. */
  look() {
    const state = this.picker?.state();
    if (!state) return null;
    const { editor, file } = state.context;
    const { line, ch } = editor.getCursor();
    const link = findOpenWikilink(editor.getLine(line), ch);
    if (!link) return null;
    let text = state.item ? this.buildLink(state.item, link.typed, file?.path ?? "") : null;
    if (text && isTableRow((n) => editor.getLine(n), editor.lineCount(), line)) {
      text = text.replace("|", "\\|");
    }
    return { editor, line, link, text, settled: state.shownQuery?.trim() === link.typed };
  }
  insert({ editor, line, link, text }) {
    if (!text) return;
    this.picker?.close();
    editor.transaction(
      {
        changes: [{ from: { line, ch: link.from }, to: { line, ch: link.to }, text }],
        selection: { from: { line, ch: link.from + text.length } }
      },
      "input.autocomplete"
    );
  }
  buildLink(item, typed, sourcePath) {
    if (item.file) {
      const alias = typed === item.file.basename ? void 0 : typed;
      return this.app.fileManager.generateMarkdownLink(item.file, sourcePath, void 0, alias).replace(/^!/, "");
    }
    if (item.path) return item.path === typed ? `[[${typed}]]` : `[[${item.path}|${typed}]]`;
    return null;
  }
};
var TypedAliasSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.stopRecording = null;
  }
  display() {
    this.render();
  }
  hide() {
    this.stopRecording?.();
  }
  render(message = "") {
    this.containerEl.empty();
    if (!this.plugin.picker) {
      this.containerEl.createEl("p", {
        text: "This plugin does not support the link picker in this version of Obsidian, so it is doing nothing."
      });
    }
    const recording = this.stopRecording !== null;
    new import_obsidian.Setting(this.containerEl).setName("Accept link and keep typed text").setDesc(message || "Works while the [[ picker is open. Everywhere else the key keeps its normal meaning.").addButton(
      (b) => b.setButtonText(recording ? "Press a key\u2026 (Esc to cancel)" : describe(this.plugin.hotkey)).setTooltip("Change key").onClick(() => {
        if (!this.stopRecording) this.record();
      })
    ).addExtraButton(
      (b) => b.setIcon("rotate-ccw").setTooltip("Restore default").onClick(async () => {
        this.stopRecording?.();
        await this.plugin.setHotkey(DEFAULT_HOTKEY);
        this.render();
      })
    );
  }
  record() {
    const scope = new import_obsidian.Scope();
    this.app.keymap.pushScope(scope);
    this.stopRecording = () => {
      this.app.keymap.popScope(scope);
      this.stopRecording = null;
    };
    scope.register(null, null, (_event, { modifiers, key }) => {
      this.stopRecording?.();
      const hotkey = {
        modifiers: modifiers ? modifiers.split(",") : [],
        key: key ?? ""
      };
      const problem = hotkey.key === "Escape" || !hotkey.key ? "" : problemWith(hotkey);
      if (problem === null) void this.plugin.setHotkey(hotkey);
      this.render(problem ?? "");
      return false;
    });
    this.render();
  }
};
