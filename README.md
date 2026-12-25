# line-sinker

A small web app for syncing song lyrics by word or by line.

Songs stay on your computer. Only searches and the lyrics you publish are sent to [LRCLIB](https://lrclib.net).

## Running

You can open `index.html` directly, without a server. Everything except publishing works.

The server runs on [Bun](https://bun.sh). With Bun installed you can also run `bun server.ts`.

Then open http://localhost:8765. To use another port, add it at the end: `bun server.ts 9000`.

Linux and macOS: run `start.sh`

Windows: run `start.bat`.

## Using it

1. Open a song, then import lyrics, paste them in the **Text** tab or find them on LRCLIB.
2. In the **Sync** tab, choose **By word** or **By line**. Press `Space` to start the song, then again as each word or line is sung.
3. Check the timing in the **Preview** tab.
4. Save a file or publish to LRCLIB.

| Key | In the Sync tab |
|---|---|
| `Space` | Time the selected word or line |
| `E` | End the line, for a pause before the next one |
| `Backspace` | Undo |
| `,` `.` | Move the time 0.05 s earlier or later |
| `P` | Play or pause |
| `←` `→` | Skip 3 seconds |
| `↑` `↓` | Select another line |
| `Enter` or click | Play from just before the selected word or line |

## License

[MIT License](LICENSE)
