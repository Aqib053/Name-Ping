# Name Ping for Meet

**Get an alert the moment someone says your name in a Google Meet.**

## What is it?

Name Ping is a Chrome extension. You join a meeting, mute your mic and let your attention drift. Then someone says, "Aqib, what do you think?" and you didn't hear it.

Name Ping listens for you. When your name comes up, your laptop beeps three times and shows a notification with what was just said, so you can jump back in.

It works on **live Google Meet calls only**. It doesn't record anything.

## How it hears your name

| Source | When it works | How |
|---|---|---|
| **Captions** | Meet captions are on | Reads the caption text on the page |
| **Meeting audio** | Captions are off | Takes the Meet tab's sound and turns it into text with Chrome's speech recognition |

Both run together. Each piece of text is checked against your name and the spellings you saved. A name of 5 or more letters can be one letter off, which covers most caption mistakes.

## Setup

**You need:** Google Chrome 139 or newer, and Git or the repo's ZIP file.

1. **Get the code.** Either:
   - `git clone https://github.com/Aqib053/Name-Ping.git`, or
   - click **Code → Download ZIP** on GitHub and unzip it.
2. **Open the extensions page.** Go to `chrome://extensions` in Chrome.
3. **Turn on Developer mode.** The switch is at the top right.
4. **Load the extension.** Click **Load unpacked** and select the `Name-Ping` folder (the one containing `manifest.json`).
5. **Pin it** (optional). Click the puzzle-piece icon in Chrome's toolbar and pin **Name Ping for Meet**.
6. **Allow notifications.** If Chrome or your computer asks, say yes. Check that Chrome isn't blocked in your system notification settings.

## How to use it

1. Open a Google Meet and join the call. If Meet was already open before you installed the extension, reload that tab.
2. A **"Meeting started"** notification appears, and the extension icon shows **ON?**.
3. Click the extension icon.
4. Type your name and any spellings you want caught, separated by commas, for example `Aqib, Akib, Aaqib`. Your names save automatically.
5. Click **Test ping** once to check that you hear the beep and see the notification.
6. Click **Start listening**. A small listener window opens. Keep it open; you can minimise it. The status at the top of the popup shows **Listening**. Click **Stop listening** to end it.
7. Carry on with your work. When someone says your name, you'll get the alert.
8. When you leave the call or close the Meet tab, the listener stops by itself.

Turning on Meet captions as well makes detection more reliable.

> Chrome only lets an extension capture tab audio after you click, so audio listening can't start on its own.

## Troubleshooting

| Problem | Try this |
|---|---|
| No "Meeting started" reminder | Reload the Meet tab. Join detection looks for the English "Leave call" button, so a non-English Meet may not trigger it. |
| No beep or notification | Click **Test ping**. If that fails, check Chrome's and your computer's notification settings. |
| Listener window shows an error | Make sure you saved a name first, and that you clicked from the Meet tab. Check you're on Chrome 139 or newer. |
| Audio mode hears nothing | Confirm the call has sound. Keep the listener window open. |
| Captions mode does nothing | Turn captions on in Meet. Meet's page layout can change and break caption detection; please open an issue. |
| Name isn't recognised | Add other spellings to your list, such as how captions usually write it. |

## Privacy

- Your names are stored in your browser only. There's no server and no account.
- **Audio mode uses Chrome's built-in speech recognition, which may send meeting audio to Google.** Check your organisation's meeting and data rules before using it in work calls.
- Name Ping doesn't record or save audio or transcripts.

## Project files

| File | What it does |
|---|---|
| `manifest.json` | Extension settings and permissions |
| `content.js` | Reads captions and detects joining and leaving a call |
| `listener.html`, `listener.js` | Turn the tab's audio into text |
| `matcher.js` | Finds your name in text |
| `background.js` | Sends alerts, the join reminder, and stops the listener |
| `sound.html`, `sound.js` | Play the beep |
| `popup.html`, `popup.js` | The popup where you save names and start listening |

## Status and limits

Early version (v0.2.2), not yet tested in many live calls.

- Google Meet only (no Zoom or Teams yet).
- Alerts ring on the computer only, not on your phone.
- Caption detection depends on Meet's page layout.

## Roadmap

- Show the last 30–60 seconds of conversation when you're pinged
- Ring only when you're being asked something
- Phone alerts
- Zoom and Teams support

## Contributing

Each change goes on its own branch and is merged through a pull request into `main`.
