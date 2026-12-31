# Typed Alias Links

An Obsidian plugin. While the `[[` picker is open, press **Shift+Space** to insert
`[[highlighted file|what you typed]]` and put the cursor after the link.

Change the key in Settings > Typed Alias Links. It is not in Settings > Hotkeys, because
Obsidian swallows a command's hotkey even when the command does not apply, and
Shift+Space would then never type a space.

## Install

1. Download [`typed-alias-links.zip`](https://github.com/AndrewSuyer/typed-alias-links/releases/latest/download/typed-alias-links.zip)
   from the latest release and unzip it.
2. Move the `typed-alias-links` folder into `<vault>/.obsidian/plugins/`. Create the
   `plugins` folder if it is missing. `.obsidian` is hidden, so your file manager may
   need to show hidden files.
3. In Obsidian, open Settings > Community plugins. Turn on community plugins if you have
   not yet, click the reload icon next to "Installed plugins", and enable
   **Typed Alias Links**.

To check it, type `[[` and part of a note's name, then press Shift+Space.

To update, replace `main.js` and `manifest.json` with the new ones and restart Obsidian.
Keep `data.json` if it is there: it holds your key setting.

### As a git submodule

If your vault is a git repo:

```sh
git submodule add https://github.com/AndrewSuyer/typed-alias-links.git .obsidian/plugins/typed-alias-links
```

## Develop

```sh
nix develop
npm install
npm test
npm run build   # writes main.js
```

Obsidian needs only `main.js` and `manifest.json`, in
`<vault>/.obsidian/plugins/typed-alias-links/`.

The plugin reads Obsidian's private link picker. All of that is in `src/picker.ts`.
Tested with Obsidian 1.16.2.
