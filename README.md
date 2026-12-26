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
2. Click **Calibrate** for visualization and input latency compensation
3. In the **Sync** tab, choose **By word** or **By line**. Press `Space` to start the song, then again as each word or line is sung.
4. Check the timing in the **Preview** tab.
5. Save a file or publish to LRCLIB.

| Key | In the Sync tab |
|---|---|
| `Space` | Time the selected word, line or empty line |
| `N` | New empty line, which ends the line before it. While playing it is timed right away, while paused you time it with `Space` later |
| `Backspace` | Undo |
| `,` `.` | Move the time 0.05 s earlier or later |
| `P` | Play or pause |
| `←` `→` | Skip 3 seconds |
| `↑` `↓` | Select another line |
| `Enter` or click | Play from just before the selected word or line |
| `+` `-` or Ctrl+scroll | Zoom the spectrogram |
| `H` or the arrow tab | Hide or show the bottom bar |

The spectrogram shows which pitches sound when, so words are easier to spot. Normal click plays from clicked location, double-click stamps the selected word or line there. It is also possible to drag a marker.

## License

[MIT License](LICENSE)
