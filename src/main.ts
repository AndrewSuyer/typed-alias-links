import { App, Editor, Modifier, Plugin, PluginSettingTab, Scope, Setting } from "obsidian";
import { DEFAULT_HOTKEY, describe, Hotkey, isHotkey, problemWith } from "./hotkey";
import { LinkPicker, LinkSuggestionItem } from "./picker";
import { findOpenWikilink, isTableRow, OpenWikilink } from "./wikilink";

/** Give up waiting for the picker's search after this long. */
const MAX_WAIT_MS = 1000;

interface Candidate {
  editor: Editor;
  line: number;
  link: OpenWikilink;
  /** The finished link, or null if the highlighted row is not a note. */
  text: string | null;
  /** True once the picker's list is the one for the text in the editor. */
  settled: boolean;
}

export default class TypedAliasLinks extends Plugin {
  hotkey: Hotkey = DEFAULT_HOTKEY;
  picker: LinkPicker | null = null;
  private unregisterKey: (() => void) | null = null;
  /** Set when the key was pressed before the list caught up with the typing. */
  private pending: { editor: Editor; typed: string; since: number } | null = null;

  async onload() {
    const saved = (await this.loadData())?.hotkey;
    if (isHotkey(saved)) this.hotkey = saved;

    this.addSettingTab(new TypedAliasSettingTab(this.app, this));
    this.app.workspace.onLayoutReady(() => this.attach());
  }

  onunload() {
    this.unregisterKey?.();
  }

  private attach() {
    this.picker = LinkPicker.find(this.app);
    if (!this.picker) {
      console.warn("Typed Alias Links: this Obsidian version's link picker is not supported.");
      return;
    }
    this.register(this.picker.watch(() => this.resume()));
    this.bindKey();
  }

  async setHotkey(hotkey: Hotkey) {
    this.hotkey = hotkey;
    this.bindKey();
    await this.saveData({ hotkey });
  }

  /**
   * The key goes on the picker's own scope, not on a command: Obsidian swallows
   * a command's hotkey even when its check callback returns false, so
   * Shift+Space would never type a space anywhere.
   */
  private bindKey() {
    this.unregisterKey?.();
    this.unregisterKey =
      this.picker?.registerKey(this.hotkey.modifiers, this.hotkey.key, () => this.onKey()) ?? null;
  }

  /** `false` consumes the key; `undefined` lets it do what it normally does. */
  private onKey(): false | undefined {
    try {
      const now = this.look();
      if (!now || (now.settled && !now.text)) return undefined;
      // In fast typing the last letter may not have reached the editor yet, so
      // read the text again once the browser has finished with that input.
      window.setTimeout(() => this.start());
      return false;
    } catch (e) {
      console.error("Typed Alias Links:", e);
      return undefined;
    }
  }

  private start() {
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
  private resume() {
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
        // The key was held back but does not apply after all, so type it.
        else if (this.hotkey.key === " ") now.editor.replaceSelection(" ");
      }
    } catch (e) {
      this.pending = null;
      console.error("Typed Alias Links:", e);
    }
  }

  /** What accepting would do right now. Null if there is no half-typed link. */
  private look(): Candidate | null {
    const state = this.picker?.state();
    if (!state) return null;
    const { editor, file } = state.context;
    const { line, ch } = editor.getCursor();
    const link = findOpenWikilink(editor.getLine(line), ch);
    if (!link) return null;

    let text = state.item ? this.buildLink(state.item, link.typed, file?.path ?? "") : null;
    // In Live Preview each cell is its own editor and Obsidian escapes for us.
    if (text && isTableRow((n) => editor.getLine(n), editor.lineCount(), line)) {
      text = text.replace("|", "\\|");
    }
    return { editor, line, link, text, settled: state.shownQuery?.trim() === link.typed };
  }

  private insert({ editor, line, link, text }: Candidate) {
    if (!text) return;
    this.picker?.close();
    // One transaction = one undo step. The origin is the one the built-in picker
    // uses; without it, undo would also remove the text typed just before.
    editor.transaction(
      {
        changes: [{ from: { line, ch: link.from }, to: { line, ch: link.to }, text }],
        selection: { from: { line, ch: link.from + text.length } },
      },
      "input.autocomplete",
    );
  }

  private buildLink(item: LinkSuggestionItem, typed: string, sourcePath: string): string | null {
    if (item.file) {
      const alias = typed === item.file.basename ? undefined : typed;
      // Honours the user's link-format settings. Any "!" the user wanted is
      // already in the text, so drop one added for a non-Markdown file.
      return this.app.fileManager
        .generateMarkdownLink(item.file, sourcePath, undefined, alias)
        .replace(/^!/, "");
    }
    if (item.path) return item.path === typed ? `[[${typed}]]` : `[[${item.path}|${typed}]]`;
    return null;
  }
}

class TypedAliasSettingTab extends PluginSettingTab {
  private stopRecording: (() => void) | null = null;

  constructor(app: App, private plugin: TypedAliasLinks) {
    super(app, plugin);
  }

  display() {
    this.render();
  }

  hide() {
    this.stopRecording?.();
  }

  private render(message = "") {
    this.containerEl.empty();
    if (!this.plugin.picker) {
      this.containerEl.createEl("p", {
        text: "This plugin does not support the link picker in this version of Obsidian, so it is doing nothing.",
      });
    }
    const recording = this.stopRecording !== null;
    new Setting(this.containerEl)
      .setName("Accept link and keep typed text")
      .setDesc(message || "Works while the [[ picker is open. Everywhere else the key keeps its normal meaning.")
      .addButton((b) =>
        b
          .setButtonText(recording ? "Press a key… (Esc to cancel)" : describe(this.plugin.hotkey))
          .setTooltip("Change key")
          .onClick(() => {
            if (!this.stopRecording) this.record();
          }),
      )
      .addExtraButton((b) =>
        b
          .setIcon("rotate-ccw")
          .setTooltip("Restore default")
          .onClick(async () => {
            this.stopRecording?.();
            await this.plugin.setHotkey(DEFAULT_HOTKEY);
            this.render();
          }),
      );
  }

  private record() {
    const scope = new Scope();
    this.app.keymap.pushScope(scope);
    this.stopRecording = () => {
      this.app.keymap.popScope(scope);
      this.stopRecording = null;
    };
    scope.register(null, null, (_event, { modifiers, key }) => {
      this.stopRecording?.();
      const hotkey: Hotkey = {
        modifiers: (modifiers ? modifiers.split(",") : []) as Modifier[],
        key: key ?? "",
      };
      const problem = hotkey.key === "Escape" || !hotkey.key ? "" : problemWith(hotkey);
      if (problem === null) void this.plugin.setHotkey(hotkey);
      this.render(problem ?? "");
      return false;
    });
    this.render();
  }
}
