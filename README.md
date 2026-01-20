# 42 Slot Sniper 🎯

A professional Chrome Extension (Manifest V3) for monitoring 42 Intra evaluation slots with real-time notifications.

## Features

✅ **Real-time Monitoring** - Polls for available slots every 3 seconds  
✅ **Smart Notifications** - Chrome notifications + audio beep + speech synthesis  
✅ **Clean UI** - Polished 320px popup with status indicators  
✅ **Time Control** - Set watch window with "Watch until" time picker  
✅ **Persistent State** - Settings saved across browser sessions  
✅ **Visual Feedback** - Color-coded status (OFF/RUNNING/SLOT FOUND)  

## Installation

### Option 1: Quick Start (No Icons)
The extension works perfectly without custom icons - Chrome will use defaults.

1. **Clone or download** this repository
2. **Open Chrome** and navigate to `chrome://extensions/`
3. **Enable Developer Mode** (toggle in top-right)
4. **Click "Load unpacked"** and select the extension folder
5. **Pin the extension** to your toolbar for easy access

### Option 2: With Custom Icons (Optional)
If you want custom icons, first generate them:

```bash
# Requires Python 3 and Pillow
pip3 install Pillow
python3 generate_icons.py
```

Then uncomment the icon paths in [manifest.json](manifest.json):
```json
"action": {
  "default_popup": "popup.html",
  "default_icon": {
    "16": "icon16.png",
    "48": "icon48.png",
    "128": "icon128.png"
  }
},
"icons": {
  "16": "icon16.png",
  "48": "icon48.png",
  "128": "icon128.png"
}
```

## Usage

1. **Navigate** to a 42 Intra project slots page:
   ```
   https://projects.intra.42.fr/projects/{project-slug}/slots?team_id={your-team-id}
   ```

2. **Open the extension popup** by clicking the icon

3. **Set your watch time** using the "Watch until" time picker

4. **Click "Start Watching"** to begin monitoring

5. **Receive notifications** when new slots become available!

## How It Works

### Architecture

- **Background Service Worker** (`background.js`)
  - Handles polling logic every 3 seconds
  - Fetches slots from 42 Intra API
  - Filters based on availability and time window
  - Sends notifications for new slots
  - Manages persistent state

- **Popup UI** (`popup.html`, `popup.js`, `styles.css`)
  - Clean, minimal interface (320px width)
  - Real-time status display with color indicators
  - Shows up to 3 available slots
  - Time picker for setting watch window
  - Toggle button for start/stop

- **State Management**
  - Uses `chrome.storage.local` for persistence
  - Tracks: enabled status, end time, last seen slots, current slots

### Status States

- 🔴 **OFF** (Gray) - Not monitoring
- 🔵 **RUNNING** (Blue, animated) - Actively polling for slots
- 🟢 **SLOT FOUND** (Green, animated) - Available slots detected

### Notifications

When a new slot is found:
1. ✅ Chrome desktop notification
2. 🔊 Audio beep (880Hz, 300ms)
3. 🗣️ Speech synthesis announcement

## Permissions

- **storage** - Save user preferences
- **tabs** - Access active 42 Intra tab
- **notifications** - Send desktop notifications
- **host_permissions** - Fetch from `projects.intra.42.fr`

## Project Structure

```
42Sniper/
├── manifest.json       # Extension configuration (Manifest V3)
├── background.js       # Service worker with polling logic
├── popup.html          # Popup UI structure
├── popup.js            # Popup UI logic
├── styles.css          # Professional styling
├── content.js          # Legacy content script (kept for reference)
└── README.md           # This file
```

## Development

### Key Functions

**Background Worker:**
- `pollSlots()` - Main polling function
- `fetchSlots()` - API request to 42 Intra
- `filterSlots()` - Apply time and availability filters
- `sendNotification()` - Multi-channel alerts

**Popup:**
- `loadState()` - Retrieve current state
- `updateUI()` - Refresh display
- `toggleWatching()` - Start/stop monitoring
- `displaySlots()` - Render available slots

### Configuration

```javascript
// Polling interval
const POLL_INTERVAL_MS = 3000;

// Max displayed slots in popup
const MAX_DISPLAYED_SLOTS = 3;

// Audio notification settings
const BEEP_FREQ = 880;
const BEEP_DURATION = 300;
```

## Tips

- Keep the 42 Intra slots page **active in a tab** for best results
- Set realistic **end times** to avoid notifications for late slots
- The extension will **persist your settings** across browser restarts
- Notifications are **non-blocking** - no alert() popups!

## Troubleshooting

**Not receiving notifications?**
- Ensure Chrome notifications are enabled for the extension
- Check that you're on a 42 Intra slots page
- Verify the extension is "RUNNING" (blue status)

**No slots showing?**
- Confirm there are actually available slots on the page
- Check your "Watch until" time isn't too restrictive
- Make sure the team_id is in the URL

**Extension not working?**
- Reload the extension in `chrome://extensions/`
- Check the browser console for errors (F12)
- Ensure you're using a recent version of Chrome

## License

MIT

## Credits

Built for 42 students by a 42 student. Happy slot hunting! 🎯
