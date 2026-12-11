# Name Ping for Meet

A Chrome extension that pings you when someone says your name in a **live Google Meet**, so you don't get caught off guard while muted or distracted.

> **Status:** early version (v0.2.0). Not yet tested in many live calls. Expect rough edges.

## How it works

1. You save your name and spelling variants (e.g. `Aqib, Akib, Aaqib`).
2. When you join a Meet, the extension reminds you to start listening.
3. Two sources are checked for your name:
   - **Captions:** reads Meet's caption text (works only when captions are on).
   - **Meeting audio:** captures the Meet tab's audio and runs Chrome's speech recognition on it (works with captions off).
4. On a match you get three beeps and a notification showing what was heard. Alerts are limited to one every 8 seconds.
5. When you leave the call or close the tab, the audio listener stops.

Names of 5+ letters tolerate one wrong letter, so small caption mistakes still match. Shorter names must match exactly.

## Install (developer mode)

1. Clone or download this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Open a Google Meet tab (reload it if it was already open).

Requires Chrome 139 or newer.

## Use

1. Join a Meet call. You'll get a "Meeting started" notification and the icon shows **ON?**.
2. Click the extension icon, enter your names, and press **Save**.
3. Press **Listen to audio**. A small listener window opens; keep it open (minimising is fine).
4. Use **Test ping** to check that the sound and notification work.

Chrome requires a click before an extension can capture tab audio, so listening can't start silently.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Extension config and permissions |
| `content.js` | Reads captions; detects join and leave |
| `listener.html` / `listener.js` | Turns tab audio into text |
| `matcher.js` | Finds your name in text |
| `background.js` | Alerts, join reminder, auto-stop |
| `sound.html` / `sound.js` | Plays the beep |
| `popup.html` / `popup.js` | Save names, start listening |

## Privacy

- Your names are stored locally in the browser. No server and no account.
- Audio mode uses Chrome's built-in speech recognition, which **may send meeting audio to Google**. Check your organisation's meeting and data rules before using it in work calls.
- Nothing is recorded or saved.

## Known limits

- Google Meet only (no Zoom or Teams yet).
- Caption detection depends on Meet's page layout and may break if it changes.
- Join detection looks for the English "Leave call" button.
- Alerts ring on the laptop only (no phone alerts yet).

## Roadmap

- Show the last 30-60 seconds of conversation when you're pinged
- Ring only when you're being asked something
- Phone alerts
- Zoom and Teams support
