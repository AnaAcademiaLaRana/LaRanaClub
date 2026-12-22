# Court booking

A booking site for a 6-court tennis club. The page runs on GitHub Pages. Bookings are stored in a Google Sheet through a Google Apps Script web app.

## Files
- `index.html`: the whole front end. Set `apiUrl` in its `CONFIG` block to the Apps Script URL. If `apiUrl` is empty, the page runs in demo mode with sample data saved in the browser.
- `apps-script/Code.gs`: the backend. Paste it into the spreadsheet's Apps Script editor. It is not run by GitHub.
- `TODO.md`: planned work, written to become GitHub issues.

## How it works
- The page sends every request to the Apps Script URL.
- Public requests only get back which slots are taken. They never include names or contact info.
- The script re-checks every booking before saving it: club hours, the 30-minute grid, the 2-hour limit, the 14-day window and overlaps with existing bookings. A lock stops two people from taking the same slot at once.
- Admin actions need the `ADMIN_PASSWORD` script property. The password is never stored in this repo.
- Every 6 hours a trigger copies the Bookings tab into a separate "Court booking backups" spreadsheet in the owner's Drive, keeping the last 56 copies.

## Changing the backend
After editing `Code.gs` in the Apps Script editor, go to **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**. Without this step, the URL keeps running the old code. The URL stays the same.

## Settings
Hours, slot length and limits are set in two places, which must match: `CONFIG` in `index.html` and `CFG` in `Code.gs`.
