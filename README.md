# Typed Alias Links

An Obsidian plugin. While the `[[` picker is open, press **Shift+Space** to insert
`[[highlighted file|what you typed]]` and put the cursor after the link.

Change the key in Settings > Typed Alias Links. It is not in Settings > Hotkeys, because
Obsidian swallows a command's hotkey even when the command does not apply, and
Shift+Space would then never type a space.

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
