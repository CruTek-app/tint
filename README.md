<p align="center"><img src="pictures/crutek-logo.png" alt="CruTek" width="120"></p>

# Tint by CruTek

A free mod (a kind of plugin) for Claude Code **on a Mac**. The terminal's background turns green, yellow or red by how full your chat is, and small bars under the prompt show the chat, your plan limits, and this chat's tokens and cost.

Website: [crutek.app/tape](https://crutek.app/tape/)

> **Mac only.**
> - Seen working in Apple's **Terminal** app.
> - The terminal panel inside the Claude desktop app keeps its own background. The bars still show there.
> - Other Mac terminals have not been tried.
> - **Windows is not supported.** Regular [Tape](https://github.com/CruTek-app/tape) works on Windows.
> - The gray band behind the messages you sent stays gray.

![Three terminal windows with green, yellow and red backgrounds, each with bars under the prompt](pictures/colors.png)

The pictures here are stand-ins: the mod's own bars with made-up numbers, on the mod's background colors, drawn outside Terminal.

## Install

You need Claude Code already working in Terminal. Paste this one line, then start a new Claude Code chat:

```
claude plugin install tint --marketplace CruTek-app/tint
```

Or download this repository, name the folder `tint`, put it in your home folder, and keep it there:

```
claude plugin install tint --marketplace ~/tint
```

Its tests, and an install from a folder, were run with Claude Code 2.1.347.

## What you see

| Background | Chat size |
| --- | --- |
| **Green** `#0A2211` | under 300,000 tokens |
| **Yellow** `#2C2300` | 300,000 to 400,000 |
| **Red** `#1A0707` | over 400,000. Time to compact (type `/compact`) |

Under the prompt, below your own status line if you have one:

- **Chat:** how full the chat is, and its size. `152k` means 152,000 tokens.
- **5h** and **Week:** how much of your 5-hour and weekly limits you have **used**. A bar turns yellow at 70% and red above 85%. If your account reports no limits, these are not shown.
- **Tokens** in, out and cache, counted per finished turn, and a **cost estimate** from Claude Code's own figure. With plan limits it says "at API prices": it is not a bill.

`/clear` goes back to green. After a compact the color stays until the next reply. When the chat ends, your own background color comes back.

In a narrow window the bars get shorter, then drop to percentages, and the second line is cut off:

![A narrow terminal window with shorter bars](pictures/narrow.png)

## Off switches

| Type | What it does |
| --- | --- |
| `/tint off` | Gives your own background color back. Remembered for every chat; other open chats follow at their next reply |
| `/tint on` | Color on again |
| `/tint bars off` | Hides the bars in this chat and in chats you start later |
| `/tint bars on` | Bars on again |
| `/tint` | Says whether the color is on |

## Settings

In Claude Code, type `/plugin configure tint@crutek-tint`.

| Setting | Starts at | What it does |
| --- | --- | --- |
| Chat bar is full at (`chatFull`) | 500,000 | The chat size that reads 100% |
| Red above (`redAbove`) | 400,000 | Above this it is red |
| Yellow from (`yellowFrom`) | 300,000 | From this it is yellow. Below it, green |

If your model holds less than the full mark, the model's own size is used, and yellow and red move down too when red would no longer fit.

## Update

In Terminal, outside Claude Code:

```
claude plugin marketplace update crutek-tint
claude plugin update tint@crutek-tint
```

Then restart Claude Code.

## Remove

First type `/tint off`, or close your Claude Code chats, so your tabs get their own color back. Then:

```
claude plugin uninstall tint@crutek-tint
claude plugin marketplace remove crutek-tint
```

If a tab is still tinted (a chat that was cut off can leave it so), close that tab.

## What it reads, what it keeps, what it sends

- **Reads:** the figures Claude Code already has about the chat (size, the model's window, your limits, the cost estimate, each finished turn's token counts, the chat's id), the `TERM_PROGRAM` and `OS` environment variables, and the name of this tab's terminal device (it runs `ps` for that). It does not look at what you or Claude wrote, or at your files.
- **Changes:** this tab's background color. In Terminal it uses AppleScript (`osascript`), and macOS may ask you to allow that. If that fails, it writes a standard color code to this tab instead.
- **Keeps,** in Claude Code's storage for plugins on your computer: your on/off choices, token totals for your last 40 chats, and each tinted tab's own color so it can be put back.
- **Sends:** nothing. It opens no connection and asks no model.

It leaves `-p` runs, the desktop app's chat view and editor extensions alone.

## Also from CruTek

[Tape](https://github.com/CruTek-app/tape) is the slim strip above the prompt. [Tape with tint](https://github.com/CruTek-app/tape-tint) is Tape and the background color in one. Tint and Tape with tint both color the background, so use one of those two, not both.

## Check your own copy

In this folder:

```
claude plugin validate .
claude plugin test .
python3 tests/pty_test.py
```

The last one checks the color codes against a stand-in terminal that the test makes itself.

## License

[MIT](LICENSE). You can use it, change it and share it. Keep the license with it.

Tint is independent. It is not made by Anthropic, the company that makes Claude Code.
