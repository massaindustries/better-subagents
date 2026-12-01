# better-subagents

A small **TUI plugin for [OpenCode](https://opencode.ai)** that puts the subagents
of the current session in the right-hand sidebar. One row per live subagent, an
animated braille spinner while it works, and a click to open it — no keybinds, no
custom logic, just OpenCode's own navigation.

```
 Subagents
 ⠹ Map opencode config dir
 ⠼ Find "Subagents" strings
 ○ Summarize OpenTUI layout docs
```

## Demo

![better-subagents in the OpenCode TUI](demo-v2.gif)

Three real code-review missions are launched from one message. The sidebar lists
them with a live braille spinner; the subagent picker is opened with the arrow
keys and shows their Running state; pressing Enter lands in a child, where the
list stays visible in the right-hand bar.

Full-quality MP4: [`demo-v2.mp4`](demo-v2.mp4)

## What it does

- Lists the live subagents of the current session in the sidebar, one row each.
- Status on the left: a 6-dot braille spinner while the subagent works, `○` when
  it is starting or at rest.
- Clicking a row opens that session, exactly like arrow-navigation + Enter.
- A row is removed the moment its subagent finishes (`idle`).
- Inside a subagent session — where OpenCode hides the native sidebar — the list
  is mirrored in a non-focusable right-hand bar, so it stays visible while you
  read the child. The composer and the built-in keyboard navigation are untouched.
- The "Subagents" heading is bold.

## Install

Local TUI plugins live under your OpenCode config directory and are registered by
folder in `cli.json`.

1. Clone this repo into your config directory:

   ```sh
   git clone https://github.com/massaindustries/better-subagents \
     ~/.config/opencode/better-subagents
   ```

   On Windows the config directory is `%USERPROFILE%\.config\opencode`.

2. Add the folder to `plugins` in `~/.config/opencode/cli.json`:

   ```json
   {
     "plugins": ["./better-subagents"]
   }
   ```

3. Restart OpenCode.

A folder without a `package.json` is loaded from its root entry point
(`tui.tsx`), which is exactly what this repo ships.

## How it works

The plugin registers two UI slots and holds no state of its own:

| Slot | Role |
| --- | --- |
| `sidebar.content` | the list in the normal right sidebar |
| `app` | a non-focusable, absolutely-positioned right-hand bar, shown only inside a subagent session |

- **Scope.** The list is always derived from the *root* session, so it stays
  stable while you navigate between children.
- **Status.** `session.status(id)` is normalised (`busy` / `retry` / `running` /
  `working` → working; `idle` → finished). An unknown status keeps the row
  visible, so a row is never hidden by mistake.
- **Spinner.** One shared 80 ms interval drives all working rows through a
  ref-counted signal; rows at rest never re-render.
- **Navigation.** A click calls `router.navigate({ type: "session", sessionID })`
  — the same navigation the arrow keys use.

## Limitations

- The right-hand bar inside a subagent is an overlay: it covers the right edge of
  the transcript and part of the composer (tabs and `esc` stay on the left).
- OpenCode hides the native sidebar for any session with a `parentID`
  (`session-frame.tsx` → `sidebarVisible`), so the mirrored bar exists only
  because that sidebar is not available there.

## License

MIT — see [`LICENSE`](LICENSE).
