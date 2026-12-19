# Court booking

A booking site for a 6-court tennis club. It runs on GitHub Pages and will use a Google Sheet to store bookings, through Google Apps Script.

## Status
- **Now:** a working front end. Bookings are saved only in each visitor's own browser, starting from made-up sample data.
- **Next:** connect the Google Sheet through an Apps Script web app and add a schedule backup every 6 hours.

## Files
- `index.html`: the whole app, with its HTML, CSS and JS in one file.
- `TODO.md`: planned work, written to become GitHub issues.

## Settings
Opening hours, slot length, the 2-hour limit and the booking windows (14 days for customers, 28 for admins) are in the `CONFIG` block at the top of the script in `index.html`.
