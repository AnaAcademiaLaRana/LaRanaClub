# Court booking: eventual to-dos

Each item below is written to become its own GitHub issue.

## Security

### Stronger admin login (maybe)
- Basic protection is in place: one shared admin password, checked by the Apps Script, kept for the browser session.
- Possible upgrades: separate passwords per staff member, a log of who changed what, and locking out after repeated wrong guesses.

## Customer features

### Confirmation emails
- After a successful booking, email the customer a summary: court, date, time and name.
- This is free with Apps Script `MailApp`. The consumer Gmail quota is about 100 emails a day, which is plenty for a 6-court club.
- Only possible when the customer gives an email address.

### Customer cancellation
- Let customers cancel their own booking.
- Suggested approach: give each booking a private cancel code, emailed as a link (`/cancel?code=...`), so no accounts are needed. This depends on confirmation emails.
- Optionally, block cancellations within X hours of the start time.

### Limit bookings per person (if it becomes a problem)
- Right now nothing stops one person booking several courts or several days.
- Possible rules: one booking per person per day, or a maximum number of open bookings per phone number or email.

## Admin features

### Move a booking
- Let admins change the court, date and/or time of an existing booking, not just its details.
- Re-check for conflicts on the server before saving.
- Possible later addition: drag and drop on the grid.

### Repeating weekly bookings (maybe)
- For standing lessons and clinics. This came up while setting the admin booking window to 4 weeks.

## Branding

### Club name, colors and logo
- Replace the placeholder title ("Court booking") with the club's name.
- Choose the club's colors and add its logo and favicon.
- Use them in the page title and in confirmation emails.

## Done / decided
- Admins have no 2-hour limit. Customers keep the 2-hour maximum.
- Hours are 5:00 AM to 6:30 PM; the last slot runs 6:00–6:30 PM.
- Admins can book up to 4 weeks ahead. Customers can book 2 weeks ahead.
- Every 6 hours the schedule is backed up to a separate "Court booking backups" spreadsheet, keeping the last 56 copies (2 weeks).
- The admin password is checked by the Apps Script. Public requests never include personal info.
