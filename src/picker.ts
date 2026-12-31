// All access to Obsidian's private link picker lives in this file. Everything
// is checked before use: if an Obsidian update changes any of it, the plugin
// stops doing anything instead of writing a wrong link.
import { App, Editor, EditorSuggestContext, KeymapEventHandler, Scope, TFile } from "obsidian";

export interface LinkSuggestionItem {
  file?: TFile | null; // null or missing for a note that does not exist yet
  path?: string;
}

interface LinkSuggest {
  isOpen: boolean;
  scope: Scope;
  context: EditorSuggestContext | null;
  suggestManager: unknown; // only the built-in [[ picker has this
  suggestions: { values: LinkSuggestionItem[] | null; selectedItem: number };
  showSuggestions(values: LinkSuggestionItem[]): void;
  trigger(editor: Editor, file: TFile | null, open: boolean): boolean;
  close(): void;
}

/** What is highlighted in the picker right now. */
export interface PickerState {
  context: EditorSuggestContext;
  item: LinkSuggestionItem | undefined;
  /** The query the visible list was computed for. It lags behind the typing. */
  shownQuery: string | null;
}

export class LinkPicker {
  private shownQuery: string | null = null;
  private onShown: (() => void) | null = null;

  private constructor(private suggest: LinkSuggest) {}

  static find(app: App): LinkPicker | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all = (app.workspace as any).editorSuggest?.suggests;
    if (!Array.isArray(all)) return null;
    const s = all.find((x) => x?.suggestManager);
    const usable =
      s?.suggestions &&
      typeof s.scope?.register === "function" &&
      typeof s.scope.unregister === "function" &&
      typeof s.showSuggestions === "function" &&
      typeof s.trigger === "function" &&
      typeof s.close === "function";
    return usable ? new LinkPicker(s as LinkSuggest) : null;
  }

  /**
   * The picker updates `context.query` a moment after each keystroke, and the
   * list later still, when its search ends. Obsidian cancels outdated searches,
   * so a list always matches the query that is current when it is shown. Note
   * that query here. `onShown` runs after each new list. Returns the undo function.
   */
  watch(onShown: () => void): () => void {
    const { suggest } = this;
    const hadOwn = Object.prototype.hasOwnProperty.call(suggest, "showSuggestions");
    const original = suggest.showSuggestions;
    const picker = this;
    const wrapper = function (this: LinkSuggest, values: LinkSuggestionItem[]) {
      original.call(this, values);
      picker.shownQuery = this.context?.query ?? null;
      picker.onShown?.();
    };
    this.onShown = onShown;
    suggest.showSuggestions = wrapper;

    return () => {
      this.onShown = null;
      // If another plugin wrapped it after us, leave its chain alone.
      if (suggest.showSuggestions !== wrapper) return;
      if (hadOwn) suggest.showSuggestions = original;
      else delete (suggest as Partial<LinkSuggest>).showSuggestions;
    };
  }

  registerKey(...args: Parameters<Scope["register"]>): () => void {
    const handler: KeymapEventHandler = this.suggest.scope.register(...args);
    return () => this.suggest.scope.unregister(handler);
  }

  /** Null when the picker is closed. */
  state(): PickerState | null {
    const { isOpen, context, suggestions } = this.suggest;
    if (!isOpen || !context) return null;
    return {
      context,
      item: suggestions.values?.[suggestions.selectedItem],
      shownQuery: this.shownQuery,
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
}
