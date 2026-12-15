# Name Ping for Meet

A Chrome extension that beeps and shows a notification when someone says your name in a live Google Meet. Use it when you are muted or not paying attention and want to know the moment you are called.

> Early version (v0.12.0). It has not been tested in many live calls yet.

## Download

Pick one way.

**Option 1: ZIP (easiest)**
1. On this page, click the green **Code** button, then **Download ZIP**.
2. Unzip the file. You get a folder called `Name-Ping-main`.

**Option 2: Git**
```
git clone https://github.com/Aqib053/Name-Ping.git
```

You need Google Chrome 139 or newer.

## Install in Chrome

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the unzipped folder. Choose the folder that contains `manifest.json`.
5. Name Ping now appears in the list. Click the puzzle-piece icon in the toolbar and pin it.

After this, Name Ping shows in the list, and its icon appears in the top right corner of Chrome (circled in red below).

<img src="docs/images/extensions-window.png" alt="The Chrome extensions page with the Name Ping icon circled in the top right corner of the toolbar" width="800">

## Updating

Name Ping does not update itself. When a new version is released:

1. Download the new ZIP, or run `git pull` in your folder.
2. Open `chrome://extensions` and click the reload icon on Name Ping.
3. Refresh your Meet tab.

To get an email for each release, open the repo on GitHub and choose **Watch → Custom → Releases**.

## First time setup

A small window opens by itself right after install.

1. Type your name and any spellings captions might use, for example `Aqib, Akib`.
2. Click **Save and close**.

<img src="docs/images/setup-window.png" alt="The setup window with a box to type your names" width="360">

You can change the names later in the extension popup.

## Use it in a meeting

Name Ping lives in the top right corner of Chrome, next to the address bar. Click its icon to open the popup. You can see your names there and change them any time.

<img src="docs/images/popup-corner.png" alt="The Name Ping icon in the Chrome toolbar and its popup with a box for your names and a Start listening button" width="360">

1. Open Google Meet and join your call. If Meet was already open, reload the tab first.
2. Click the Name Ping icon in the top right corner of Chrome.
3. Check your names in the box. Click **Start listening**. A small listener window opens. Keep it open. You can minimise it.
4. Carry on with your work. When someone says your name, you hear three beeps and see a notification with what was said.
5. Click **Send a test ping** any time to check that sound and notifications work.

When you leave the call or close the Meet tab, listening stops by itself.

Chrome only allows tab audio to be captured after you click, so listening can never start on its own.

## How it hears your name

- **Captions:** if Meet captions are on, Name Ping reads the caption text.
- **Meeting audio:** if captions are off, it takes the sound of the Meet tab and turns it into text with Chrome's speech recognition.

Both run together. Matching is fuzzy: spelling slips (names of 4+ letters can be one or two letters off), sound-alikes (Aqib, Akeep, Aqeeb) and names split across words ("a keep") all match. It looks at up to 5 guesses per phrase from speech recognition. Alerts are limited to one every 8 seconds.

## Privacy

**Stays on your computer**
- Your names are saved in your browser only.
- No account, no server, no tracking, no ads.
- Nothing is recorded. Audio and text are not saved anywhere.

**Check before using at work**
- Audio mode uses Chrome's built-in speech recognition. Chrome may send the meeting audio to Google to turn it into text.
- If your meetings are confidential, ask your company first, or leave audio mode off and use captions only.
- Other people in the call are not told that you are using it.

**Why each permission is needed**

| Permission | Reason |
|---|---|
| `meet.google.com` pages | Read captions and notice when you join or leave a call |
| `tabCapture` | Take the sound of the Meet tab for audio mode |
| `notifications` | Show the alert |
| `storage` | Remember your names |
| `offscreen` | Play the beep |
| `activeTab` | Work on the tab you click from |

## Folder layout

```
Name-Ping/
├── manifest.json          Extension settings and permissions
├── icons/                 Toolbar and notification icons
├── docs/images/           Screenshots used in this README
└── src/
    ├── background/        Alerts, join reminder, first-run window
    ├── content/           Reads Meet captions, detects join and leave
    ├── lib/               Name matching
    ├── listener/          Turns meeting audio into text
    ├── popup/             The toolbar popup
    ├── setup/             First-run setup page
    ├── sound/             Plays the beep
    └── shared/            Styles used by the popup and setup page
```

## Known limits

- Google Meet only. No Zoom or Teams yet.
- Caption reading depends on how Meet's page is built, so a Meet update can break it.
- Join detection looks for the English "Leave call" button.
- Alerts ring on the computer only, not on your phone.

## Roadmap

- Show the last 30 to 60 seconds of the conversation when you are pinged
- Ring only when you are asked a question
- Phone alerts
- Zoom and Teams
