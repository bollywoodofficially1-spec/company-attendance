# Attendance App — Setup Guide (100% free)

You'll set up three things, in this order:
1. A Google Sheet (your database)
2. A Google Apps Script (your backend — connects the app to the Sheet)
3. The app itself, hosted somewhere your employees can open it on their phones

Total time: about 15–20 minutes. No coding experience needed — just copy/paste.

---

## Step 1 — Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a **Blank spreadsheet**.
2. Name it something like **"Company Attendance DB"**.
3. That's it for now — the script will automatically create the "Employees" tab and one attendance tab per month (e.g. `Att_2026-07`) the first time it runs.

---

## Step 2 — Add the backend script

1. In your new Sheet, click **Extensions → Apps Script**.
2. Delete any placeholder code in the editor.
3. Open the file **Code.gs** (provided alongside this guide), copy **all** of its content, and paste it into the Apps Script editor.
4. Click the **Save** icon (or Ctrl/Cmd+S).
5. **Set your admin passcode** (skip this and it defaults to `1234`, which you should still change later):
   - In the function dropdown at the top of the editor, select `setAdminPasscode`.
   - Edit the line `PropertiesService.getScriptProperties().setProperty('ADMIN_PASSCODE', 'CHANGE-ME-1234');` — replace `CHANGE-ME-1234` with your own passcode.
   - Click **Run** (▶). The first time, Google will ask you to authorize — click **Review permissions**, choose your account, click **Advanced → Go to (project name)**, then **Allow**. This is expected; it's just Google confirming the script can access your own Sheet and Drive.

## Step 3 — Deploy it as a Web App

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description**: Attendance API v1
   - **Execute as**: **Me** (your account)
   - **Who has access**: **Anyone**
4. Click **Deploy**. Authorize again if asked.
5. Copy the **Web app URL** it gives you (looks like `https://script.google.com/macros/s/XXXXXXXXX/exec`). You'll need this in Step 4.

> **If you ever edit Code.gs later**, you must do **Deploy → Manage deployments → Edit (pencil) → New version → Deploy** for the changes to go live — a plain save isn't enough.

---

## Step 4 — Connect the app to your script

1. Open **attendance-app.html** in any plain text editor (Notepad, TextEdit, VS Code, or even Google Drive's "open with Text Editor").
2. Find this line near the top of the `<script>` section:
   ```
   const API_URL = 'PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE';
   ```
3. Replace the placeholder with the URL you copied in Step 3, e.g.:
   ```
   const API_URL = 'https://script.google.com/macros/s/XXXXXXXXX/exec';
   ```
4. Save the file.

---

## Step 5 — Put the app where employees can open it (free hosting)

Camera access requires a secure (https) address — you can't just double-click the file on a phone. Easiest free options:

**Upload all six files together, in the same folder** (not just the HTML file) — they work as one unit:
`attendance-app.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `apple-touch-icon.png`.

### Option A: GitHub Pages (recommended, permanent free link)
1. Create a free account at [github.com](https://github.com) if you don't have one.
2. Create a new **public** repository, e.g. `company-attendance`.
3. Upload **all the files listed above** to it (drag and drop on the repo page, or "Add file → Upload files") — keep them all in the same top-level folder, don't put them in subfolders.
4. Go to the repo's **Settings → Pages**, set source to the `main` branch / root, and save.
5. GitHub gives you a link like `https://yourusername.github.io/company-attendance/attendance-app.html` — this is what you share with employees.

### Option B: Netlify Drop (fastest, no account needed to start)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag the whole folder containing all the files (or select all of them at once) onto the page.
3. It instantly gives you a live https link you can share. (Create a free account to keep the link permanent — otherwise it may expire.)

---

## Step 6 — Add to Home Screen (iOS + Android)

The app now installs like a real app icon — no App Store or Play Store needed.

**Once it's hosted, the app itself will show a small banner prompting installation** the first time someone opens it (skip straight to the manual steps below if they dismiss it or on browsers that don't support the prompt):

**Android (Chrome):**
- Tap the **Install** button on the in-app banner, *or*
- Tap the **⋮** menu (top right) → **Add to Home screen** / **Install app**.

**iPhone/iPad (Safari):**
- iOS doesn't allow auto-install prompts, so it's always manual: tap the **Share** icon (square with an arrow) at the bottom of Safari → scroll down → **Add to Home Screen** → **Add**.
- Note: this must be done in **Safari** specifically — Chrome on iOS can't add a home-screen icon with a standalone app look.

Once added, the app opens full-screen with its own icon and no browser address bar, like any other app.

---

## Step 6 — Add your employees

You have two ways to get employees into the system:

- **Self-registration (what the app is built for):** Tell each employee their assigned ID (01, 02, 03…). They open the app, type their ID, take a selfie, and they're registered automatically.
- **Pre-fill details before they register:** Open the Sheet, go to the "Employees" tab, and manually add a row with their ID, Name, Department, Designation, ShiftStart (24hr, e.g. `10:30`), ShiftEnd, WeeklyOff (e.g. `Sunday` or `Sunday,Saturday`), leave PhotoURL blank, Active = `TRUE`. When they later register with that same ID, their selfie fills in automatically and their name won't be overwritten if you already set one.

Use the **Admin tab** in the app (enter your passcode) any time you want to edit department, designation, shift hours, or weekly off, or deactivate/remove someone — no need to touch the Sheet directly, though you always can.

---

## How the data is organized in Sheets

- **Employees** tab — one row per employee: ID, Name, Department, Designation, ShiftStart, ShiftEnd, WeeklyOff, PhotoURL, Active, DateAdded.
- **Att_YYYY-MM** tabs — one automatically created per month (e.g. `Att_2026-07`, `Att_2026-08`), each row = one employee's one day: Date, ID, Name, CheckIn, CheckOut, Status (Present / Late / Weekly Off (Worked)), LateBy(min), and links to the selfie taken at check-in and check-out.
- Selfies are stored in a Google Drive folder called **AttendanceSelfies** and linked from the Sheet — they don't bloat the spreadsheet itself.
- "Absent" isn't written automatically (there's no row if someone never checks in) — you can spot absences in the Sheet by comparing the employee list against who has a row for a given date, or ask me to add an automatic daily "mark absent" script later if useful.

## Notes & limits to know about
- This uses **selfie-as-proof**, not face-matching verification — anyone with an employee's ID can check in with any photo. That was the choice you picked for simplicity; if you ever want real face-matching, it's a bigger step up (and no longer fully free at meaningful accuracy) and I'm happy to help then.
- The admin passcode is a simple shared code, not individual admin logins — fine for a small trusted admin team, not built for strict access control.
- Google Apps Script free tier has daily quotas (URL fetch/executions) generous enough for small-to-mid size teams; if you ever have hundreds of employees checking in at the exact same minute, let me know and we can talk about scaling.
