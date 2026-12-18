// The only three things this mod runs on the computer. tests/pty_test.py reads them from here.

/** The device of the tab this chat runs in: claude is the shell's parent. Prints `ttys003`, `pts/3` or nothing. */
export const FIND_TTY = String.raw`
p=$PPID
for i in 1 2 3; do
  t=$(ps -o tty= -p "$p" 2>/dev/null | tr -d ' ')
  case $t in
    ''|'?'|'??') p=$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ') ;;
    *) printf '%s' "$t"; exit 0 ;;
  esac
done
`

/** $1 is the device, $2 is `rr/gg/bb` to tint or `reset` for the terminal's own color (OSC 11 / OSC 111). */
export const WRITE_OSC = String.raw`
case $2 in
  reset) printf '\033]111\007' > "$1" ;;
  *) printf '\033]11;rgb:%s\007' "$2" > "$1" ;;
esac
`

/**
 * Terminal.app, by its own scripting dictionary, on the one tab whose tty matches.
 * argv: device, r, g, b (0 to 65535). Prints the color the tab had, then the color
 * it reads back now, as six numbers. Prints `none` when no tab has that tty.
 */
export const TERMINAL_APP = String.raw`
on run argv
  set dev to item 1 of argv
  if application "Terminal" is not running then return "none"
  tell application "Terminal"
    repeat with w from 1 to count of windows
      repeat with t from 1 to count of tabs of window w
        if tty of tab t of window w is dev then
          set was to background color of tab t of window w
          set background color of tab t of window w to {(item 2 of argv) as integer, (item 3 of argv) as integer, (item 4 of argv) as integer}
          set isNow to background color of tab t of window w
          return ((item 1 of was) as text) & " " & ((item 2 of was) as text) & " " & ((item 3 of was) as text) & " " & ((item 1 of isNow) as text) & " " & ((item 2 of isNow) as text) & " " & ((item 3 of isNow) as text)
        end if
      end repeat
    end repeat
  end tell
  return "none"
end run
`
