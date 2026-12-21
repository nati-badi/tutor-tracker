# Tutor Tracker: Business Requirements (BRD)

Dec 17, 2026 · @Nati

## 1. What we are building

Tutor Tracker is a phone app that replaces your Excel sheet: after each lesson you tap a few buttons, and the app works out who owes what.

Think of the spreadsheet as a notebook with a calculator. The app is a shop till: you press the buttons, and it does the sums for you.

It will be a PWA. That is a website you install on your Android home screen. It looks and feels like a normal app, works without internet, and keeps all data on your phone. There is no server and no login in version 1.

**The app must let you:**

- Log a lesson in about three taps.
- See how much each student, and each family, still owes.
- Know when a student reaches their monthly expected hours (default 3 hours/week × 4 weeks = 12 unpaid hours).
- Copy a ready Amharic message to send to the parent.
- Back up your data, so a lost phone does not mean lost records.

## 2. Decisions we made together

These are your answers. The rest of this document follows them.

| Topic | Decision |
| --- | --- |
| Who uses it | Only you |
| Device | Your Android phone only. Data stays on the phone. |
| App name | Tutor Tracker |
| Language | Amharic main label, small English hint under it |
| Dates | You pick an Ethiopian date |
| Quick logging | Both: a “repeat last session” button and the full three-tap form |
| Cancelled lessons | Not recorded |
| Who pays | One parent pays for both students together (a family) |
| Payments | One entry per payment. The oldest sessions are paid first. Partial payments work. |
| Price | Set per grade. A student can have an optional special price that is used instead. You can change any grade price. |
| Default grade prices | Grade 9 = 425, Grade 10 = 450, Grade 11 = 475, Grade 12 = 500 (Birr per hour) |
| Payment due | When every active student of a family has reached their expected hours (`hoursPerWeek × 4`, default 12 unpaid hours), because you ask for payment only after you finish all of them. Days may move, so hours decide, not dates. |
| Reminder | A banner and a red badge when you open the app. Real phone notifications come later. |
| Look | Teal like the spreadsheet, plain, with big buttons |
| Extras in version 1 | Session notes and a parent message |
| Backup | Share a backup file to Telegram, Google Drive or WhatsApp |
| Lock | Simple 4-digit PIN, with a security question to reset it |
| Your experience | Used Cursor a little, never published a website. The build steps in section 11 are written for that. |
| Teaching month | Each student has a 4-week (28-day) month that starts automatically on their first lesson (and is editable in their profile). You set one number, `hoursPerWeek` (default 3, steps of 0.5), and the app calculates `expectedHours = hoursPerWeek × 4` (12 by default). After a month ends, the app says “N hours late” or “N hours early”. |
| Parent contact | The mother is the family contact. Her number is saved with Call, Telegram and WhatsApp buttons. The parent message can open her chat. |
| Profiles | You can open and edit any family or student profile. |
| Theme | Light, Dark or Auto, chosen with a switch in Settings. Auto is the default. |
| Forgot PIN | A security question you pick from a list or write yourself. |

## 3. Words we use

The same word always means the same thing, in this document and in the app.

| Word | Meaning |
| --- | --- |
| Family | The household whose parent pays. It has a name, the mother’s phone number (the family contact) and one or more students. Daniel and Dagmawit are one family. |
| Student | A child you teach: name, grade, family, optional own phone, start date of their 4-week (28-day) month, `hoursPerWeek` (default 3, steps of 0.5). |
| Grade price | Birr per hour for one grade. It has a history, so old prices are never lost. |
| Session | One lesson for one student: date, subject, hours, optional notes. The price is saved on the session at that moment and never changes later. |
| Payment | Money a parent gave you: date, family, amount, optional note. |
| Unpaid hours | Hours of sessions that payments have not covered yet. A half-covered session counts as half. |
| Cycle | A student’s `expectedHours` (`hoursPerWeek × 4`, default 12 unpaid hours). A family is due for payment when every active student in it has reached their `expectedHours`. |
| Balance owed | Money still owed, in Birr. |
| Credit | Money paid in advance, more than the sessions so far. |
| Teaching month | A 4-week (28-day) period for one student starting from their month start date (set automatically from their first lesson and editable in their profile). Expected hours = `hoursPerWeek × 4`. |
| Late and early | Worked out when a 28-day teaching month has ended, for one student: `hours done − expectedHours`. Fewer than `expectedHours` is “N hours late”; more is “N hours early”. |

## 4. What version 1 does

Version 1 has 19 features. “Must” means the app is not finished without it.

| # | Feature | What it does | Priority |
| --- | --- | --- | --- |
| F1 | Log a session | Pick student, subject, hours (default 1, steps of 0.5) and an Ethiopian date (default today). Save. | Must |
| F2 | Repeat last session | One button per student that copies the last subject and hours for today. | Must |
| F3 | Add a payment | Pick family, date and amount. The app settles the oldest sessions first. | Must |
| F4 | Dashboard | For each family and student: balance owed, money received, unpaid hours, cycle progress such as 7 / 12 hours. | Must |
| F5 | Payment due alert | A banner and a red badge when every active student of a family has reached their `expectedHours` (`hoursPerWeek × 4`, default 12 unpaid hours). Until then, Home shows a calm line such as Daniel is ready, waiting for Dagmawit (6 / 12). | Must |
| F6 | Families and students | Add families and students. Open any profile to edit it: names, grades, phone numbers, the mother’s number and the month start date. Each student has a grade and a family. | Must |
| F7 | Grade price list | One price per grade, with history. Change a price from a date; old sessions keep their old price. | Must |
| F8 | Subjects list | Add, rename or hide subjects. | Must |
| F9 | Session notes | Optional per session: topic, understanding 1 to 5, homework (done, partly, not done), next lesson plan. | Must |
| F10 | Parent message | One tap writes an Amharic summary for a family: hours, amount, balance. Copy it, or open the mother’s Telegram or WhatsApp chat with the message ready. | Must |
| F11 | Backup and restore | Share one backup file through the Android share menu. Restore by choosing that file. | Must |
| F12 | PIN lock | A 4-digit PIN asks for itself when the app opens. If you forget it, a security question lets you set a new one. | Must |
| F13 | Install and offline | Installs on the home screen and works with no internet. | Must |
| F14 | Edit or delete past entries | Fix a wrong session or payment. This was not on your list. I added it because without it one typo stays forever. | Should |
| F15 | Dark theme | Light, Dark or Auto, chosen with a switch in Settings. Auto is the default and follows the phone. | Must |
| F16 | Teaching month | Each student has a 4-week (28-day) month starting automatically from their first lesson (editable in their profile), with `expectedHours = hoursPerWeek × 4`. Home shows hours done and days left. After it ends it says N hours late or N hours early. | Must |
| F17 | Contact buttons | Call, Telegram and WhatsApp buttons next to the mother’s number and each student’s number. | Must |
| F18 | Backup reminder | A calm banner on Home suggests a backup when the last one is older than the number of days you set (default 7). One tap opens the share menu. Dismissing it hides it until tomorrow. | Must |
| F19 | Settings you can change | Nothing important is fixed in the code. Default hours per week (`defaultHoursPerWeek`, default 3), price per grade, optional price per student, backup days and month start date are all values you change in the app. Each student has one `hoursPerWeek` setting (steps of 0.5) and the app derives the 28-day month and `expectedHours = hoursPerWeek × 4` (which is also the payment cycle). | Must |

## 5. Money rules

These rules are the heart of the app. Cursor must follow them exactly.

1. **Price of a session.** It is the student’s special price (priceOverride) if one is set. Otherwise it is the grade price on the session date, for the grade the student had on that date. The price is saved on the session, so later price changes never touch it.
2. **Earned.** Earned = hours × saved price. Store all money as whole santim (1 birr = 100 santim), never as decimal numbers, so no rounding drift can appear. Round only when showing birr on screen.
3. **Payments belong to a family.** A payment covers all sessions of all students in that family.
4. **Oldest first.** Pool all of the family’s payments together, whatever their dates, so an advance payment dated before a session still covers it. Sort the family’s sessions by date, then by the time they were entered, then by id, so the order is always the same. Fill them with the payments, oldest first, until the money runs out.
5. **Session status.** Paid, partly paid, or unpaid. A partly paid session has money still owed on it.
6. **Unpaid hours of a session** = hours × (amount still owed ÷ earned). When comparing unpaid hours with the cycle, allow a tiny tolerance (11.9999999 counts as 12), because fractions such as 175 ÷ 450 are never exact.
7. **Credit.** If payments are more than everything earned, the extra is credit. New sessions use up the credit automatically.
8. **Cycle.** Add up a student’s unpaid hours. Each student’s cycle equals their `expectedHours = hoursPerWeek × 4` (default 3 × 4 = 12 hours). At `expectedHours` or more, that student has finished a cycle. Show it as, for example, “1 cycle + 2.5 hours”.
9. **Family due.** Payment is due when every active student in the family has reached their `expectedHours` (`hoursPerWeek × 4`). An inactive student with unpaid hours still counts until paid. A family is never due unless at least one student counts, so a new family with no active students shows no banner.
10. **Editing.** Changing a session’s hours changes its earned amount. Changing its date or student looks up the price again for the new date.

### The teaching month: late and early

This tracks your teaching, not the money. It is separate from payments.

- Each student has a month start date (set automatically from their first lesson, and editable in their profile). A month is always 4 weeks (28 days) long, and the next month starts the day after.
- Each student has one setting: `hoursPerWeek` (steps of 0.5, default 3). The app calculates `expectedHours = hoursPerWeek × 4` (12 hours by default).
- While the month runs, Home shows hours done and days left, for example 8 / 12 hours, 7 days left.
- When a 28-day month has ended, late and early are `hours done − expectedHours`. With 10 hours taught out of 12, Home shows 2 hours late.
- With more than `expectedHours` taught, Home shows N hours early. With 14 taught out of 12, it shows 2 hours early.
- Only sessions dated inside the 28 days count for that month.
- Late and early are worked out for each student on their own.
- **Exact dates and saved results.** A month runs from its start date to start date + 27 days, both days included (28 days). Starting on 26 Nov 2026, day 28 is 23 Dec 2026 and the next month starts on 24 Dec 2026. Exactly `expectedHours` shows as On track; fewer is late, more is early. Sessions dated before a student’s first month start are ignored here but still count for money. When a month ends, the app saves a MonthResult record that freezes the dates and `expectedHours`, so changing `hoursPerWeek` later never rewrites old months. Saved MonthResults from earlier versions keep their old dates and numbers; only months that are not finished yet use the 28-day length. The hours done are recalculated from the sessions whenever a session in that month is added, edited or deleted, so a late entry is never missed. On every app start, the app steps forward in 28-day chunks for unfinished months and saves a MonthResult for every finished month that has none yet, so skipping the app for a month loses nothing. (studentId, monthStart) must be unique, so a double run in development never creates duplicates. Home shows the current month and, below it, the last ended month as a small line until you tap OK.

### Worked example (use it as a test)

Daniel is in Grade 11 (475 per hour). Dagmawit is in Grade 10 (450 per hour). The thirteen sessions below are your real ones from the spreadsheet, each 1 hour, in this order.

| # | Date | Student | Subject | Price |
| --- | --- | --- | --- | --- |
| 1 | 26 Nov 2026 | Daniel | Chemistry | 475 |
| 2 | 28 Nov 2026 | Daniel | Math | 475 |
| 3 | 28 Nov 2026 | Dagmawit | Math | 450 |
| 4 | 29 Nov 2026 | Daniel | Math | 475 |
| 5 | 29 Nov 2026 | Dagmawit | Chemistry | 450 |
| 6 | 5 Dec 2026 | Dagmawit | Physics | 450 |
| 7 | 5 Dec 2026 | Daniel | Chemistry | 475 |
| 8 | 7 Dec 2026 | Daniel | Math | 475 |
| 9 | 7 Dec 2026 | Dagmawit | Math | 450 |
| 10 | 11 Dec 2026 | Daniel | Math | 475 |
| 11 | 11 Dec 2026 | Dagmawit | Chemistry | 450 |
| 12 | 13 Dec 2026 | Daniel | Math | 475 |
| 13 | 13 Dec 2026 | Dagmawit | Economics | 450 |

**Before any payment:** Daniel has 7 unpaid hours and owes 3,325. Dagmawit has 6 unpaid hours and owes 2,700. The family owes 6,025. Nobody is due yet, because 7 and 6 are both below 12.

**After one payment of 4,000 Birr:** the running total of the sessions is 475, 950, 1,400, 1,875, 2,325, 2,775, 3,250, 3,725, 4,175, and so on. So 4,000 pays sessions 1 to 8 in full and 275 of the 450 for session 9.

| Student | Unpaid hours | Still owes |
| --- | --- | --- |
| Daniel | 2.0 (sessions 10 and 12) | 950 |
| Dagmawit | about 2.4 (part of 9, then 11 and 13) | 1,075 |
| Family | about 4.4 | 2,025 |

## 6. Screens

The app has six screens and a bottom bar with four tabs: Home, History, My students and Settings. A big round plus button on Home opens “Log a session”.

| Screen | What you see and do |
| --- | --- |
| Lock | A number pad. Enter your 4-digit PIN to open the app. |
| Home | A red banner when a family is due for payment (both students finished their 12 hours). A card per family with balance owed, money received and a “Message parent” button. Under it, a row per student with a progress bar such as 7 / 12 hours, a month line (hours left, late or early), and a “Repeat last session” button. |
| Log a session | Big student buttons, then subject chips, then hours with minus and plus buttons (steps of 0.5, default 1). The date shows today in Ethiopian form; tap it to pick another. A “More details” section opens topic, understanding 1 to 5, homework and next lesson plan. One big Save button. |
| Add a payment | Pick the family, the date, and the amount. A preview line says what it will settle, for example “Pays 8 sessions in full and part of the 9th”. Save. |
| History | Sessions and payments, newest first. Filter by student. Tap an entry to edit or delete it. |
| My students | Families and students. Add a family, add students to it, set each student’s grade and hours per week (with a live preview line such as “That is 12 hours in a 4-week month.”). A student’s grade can change from a date. Tap any family or student to open and edit their profile: names, grades, phone numbers, the mother’s number, hours per week and the start date of the student’s month. Each number has Call, Telegram and WhatsApp buttons. |
| Settings | Grade prices, subjects, theme (Light, Dark or Auto), PIN and security question, backup and restore. |

### The parent message

Tapping “Message parent” on a family card shows this text in Amharic, with a Copy button. The period runs from the first unpaid session to today.

> ሰላም! የ{family} ቤተሰብ የትምህርት ማጠቃለያ ({from} – {to})፦ {student list, for example Student A: 4 ሰዓት}። ጠቅላላ ዋጋ፦ {earned} ብር። የተከፈለ፦ {paid} ብር። ቀሪ ሂሳብ፦ {balance} ብር። እናመሰግናለን!

The period starts at the first session that still has money owed and ends today. Earned, paid and the hours list include only sessions that still have money owed (unpaid or partly paid), even when a fully paid session has the same date as the first one. Earned is the full cost of those sessions. Paid is the part of the payments applied to them. Balance is earned minus paid, and the hours list shows only that period. If nothing is owed there is no period, so the message has no dates and no hours: it only says "ምንም ቀሪ ሂሳብ የለም።" and, if the family has credit, adds "ተጨማሪ የተከፈለ፦ {credit} ብር።" It never shows a negative number. The student list is built for one, two or more students. Dates in the message are Ethiopian. Next to Copy there are WhatsApp and Telegram buttons. WhatsApp opens the mother’s chat with the message filled in. Telegram cannot fill in a message on a phone-number link, so it first copies the message, shows “Copied. Paste it in Telegram.”, then opens her chat. If you saved her Telegram @username, it opens that chat with the message already filled in.

## 7. Data the app stores

**Money units.** Every money column stores whole santim, not birr. So 475 birr is stored as 47500. This covers GradePrice.pricePerHour, Student.priceOverride, Session.pricePerHour and Payment.amount. The birr numbers in this document are for reading only, and the screens show birr.

Everything lives in the phone’s browser database (IndexedDB). Use the Dexie library to keep it simple. Ask the browser for “persistent storage” so Android does not clear it when space runs low.

Only store facts. Never store totals, statuses or unpaid hours. Work those out each time from the sessions and payments, using the rules in section 5. That way they can never go out of date.

| Table | Fields | Notes |
| --- | --- | --- |
| Family | id, name, parentName, parentPhone, parentTelegramUsername (optional), dueRule (all students done, any student done, or family hours), familyDueHours (used only by the family hours rule) | The mother is the family contact; her name is optional. Example: “Daniel and Dagmawit” |
| Student | id, familyId, name, phone (optional), monthStart, hoursPerWeek, priceOverride (optional), telegramUsername (optional), active | Phone is text, so a leading 0 stays. monthStart is the first day of the student’s 4-week (28-day) teaching month (set automatically from their first lesson and editable in the profile). hoursPerWeek (steps of 0.5, default 3) starts from Settings.defaultHoursPerWeek; expectedHours and payment cycle are calculated as hoursPerWeek × 4. If priceOverride is empty, the grade price is used. |
| StudentGrade | id, studentId, grade, fromDate | Grade history. The latest row on or before a date is the grade on that date. |
| GradePrice | id, grade, fromDate, pricePerHour | Price history per grade. |
| Subject | id, name, active | Hide instead of delete, so old sessions keep their subject. |
| Session | id, studentId, date, subjectId, hours, pricePerHour, topic, understanding, homework, nextPlan, createdAt | Date is stored as a normal date (YYYY-MM-DD). pricePerHour is saved here. The last four notes fields are optional. |
| Payment | id, familyId, date, amount, note, createdAt |  |
| Settings | id (one row, “default”), pinHash, pinSalt, failedPinAttempts, pinLockedUntil, lockAfterMinutes (5), securityQuestion, securityAnswerHash, securityAnswerSalt, theme (light, dark or auto), backupEveryDays (7), backupReminderDismissedUntil, defaultHoursPerWeek (3), defaultDueRule (all), lastBackupAt | The PIN and the security answer are stored as hashes (scrambled), never as plain text. |
| MonthResult | id, studentId, monthStart, monthEnd, expectedHours, doneHours, dismissed | Saved when a teaching month ends. Late or early = doneHours minus expectedHours. dismissed is set when you tap OK on Home. It is included in the backup file. |

### Starting data (seed)

The app is a public web page, so real names and phone numbers must never be written in the code. On first run the app is empty. A Settings button “Load demo data” fills fake data for testing:

- One demo family “Demo Family” with two demo students, Student A (Grade 11) and Student B (Grade 10), both with `hoursPerWeek` 3 (12 hours in a 4-week month), made-up phone numbers and a month start date for each.
- Grade prices from 1 Jan 2026: Grade 9 = 425, Grade 10 = 450, Grade 11 = 475, Grade 12 = 500.
- Subjects: Math, Chemistry, Physics, Biology, English, Economics (Amharic names: ማትስ, ኬሚስትሪ, ፊዚክስ, ባዮሎጂ, እንግሊዝኛ, ኢኮኖሚክስ).
- The 13 sessions in the table in section 5, each 1 hour, price saved from the grade price.
- No payments yet.
- Your real data (families, phone numbers, the 13 sessions) is never in the code or on the website. You load it once from a private backup file with Restore (section 10).

## 8. Ethiopian dates

This is the part most likely to go wrong, so it is spelled out.

**The rule:** store every date as a normal (Gregorian) date like 2026-12-13. Only show and pick dates in Ethiopian form. Sorting and math then stay simple.

**The date picker** has three parts: day, month (13 names) and year. It starts on today. Pagume has 5 days, or 6 in a leap year.

Month names in order: መስከረም, ጥቅምት, ኅዳር, ታኅሣሥ, ጥር, የካቲት, መጋቢት, ሚያዝያ, ግንቦት, ሰኔ, ሐምሌ, ነሐሴ, ጳጉሜ.

Weekday names, Monday first: ሰኞ, ማክሰኞ, ረቡዕ, ሐሙስ, ዓርብ, ቅዳሜ, እሑድ.

**Use your own conversion function, with unit tests.** Phone browsers differ in how well they handle the Ethiopian calendar, so do not rely on them. The formulas below were already used in the v4 spreadsheet and match the Ethiopian dates in your v3 sheet.

**Gregorian to Ethiopian** (`unixDays` = whole days since 1 Jan 1970, in UTC):

```text
d     = unixDays + 716732
r     = d mod 1461
n     = (r mod 365) + 365 * floor(r / 1460)
year  = 4 * floor(d / 1461) + floor(r / 365) - floor(r / 1460)
month = floor(n / 30) + 1
day   = (n mod 30) + 1
```

**Ethiopian to Gregorian:**

```text
jdn      = 1723856 + 365 + 365 * (year - 1) + floor(year / 4) + 30 * month + day - 31
unixDays = jdn - 2440588
```

**Today.** Never take today from toISOString(), because it uses UTC and a lesson logged between midnight and 3 AM in Ethiopia would be dated yesterday. Take the phone’s local year, month and day, then unixDays = floor(Date.UTC(y, m - 1, d) / 86400000). In the date picker, when the year changes, cut the day back to the last valid day (Pagume has 5 days, or 6 in a leap year).

**Tests the function must pass:**

| Gregorian date | Ethiopian date |
| --- | --- |
| 2026-09-11 | 1 መስከረም 2019 |
| 2026-11-26 | 17 ኅዳር 2019 (a Thursday, ሐሙስ) |
| 2026-12-13 | 4 ታኅሣሥ 2019 (a Sunday, እሑድ) |
| 2026-12-15 | 6 ታኅሣሥ 2019 |
| 2027-09-11 | 6 ጳጉሜ 2019 (2019 is a leap year) |
| 2027-09-12 | 1 መስከረም 2020 |

## 9. Look, language and feel

The app is calm, plain and easy to use with one thumb. Primary buttons sit at the bottom of the screen.

- **Language:** every label has the Amharic text first (18 px) and a small grey English hint under it (12 px), like your spreadsheet.
- **Font:** Noto Sans Ethiopic, saved inside the app so it works offline.
- **Buttons:** at least 48 px tall, text at least 16 px, one main action per screen.
- **Orientation:** portrait only. The theme is Light, Dark or Auto, chosen in Settings (dark colours are listed below).
- **Icon:** a plain dark teal square with a simple white book or clock shape.

| Use | Colour |
| --- | --- |
| Top bar, main buttons | Dark teal #1F3A3D |
| Secondary buttons, headings | Teal #2C5357 |
| Page background | Pale teal #EBF3F3 |
| Cards, light lines | White with #D1E5E6 borders |
| Money numbers, highlights | Amber background #FEF3C7, text #92400E |
| Paid | Green text #065F46 on #D1FAE5 |
| Due or unpaid | Red text #991B1B on #FEE2E2 |
| Body text | Dark slate #1E293B |

### Dark theme colours

These are my suggestion, so check them on your phone. Text must stay easy to read: light text on a dark background, with strong contrast.

| Use | Dark colour |
| --- | --- |
| Page background | Very dark teal #0F1B1D |
| Cards | Dark teal #1A2E31 with #2C5357 borders |
| Top bar, main buttons | Teal #3E7A80 with white text |
| Body text | Soft white #E6F0F0 |
| Money numbers | Amber text #FCD34D on #3A2E0B |
| Paid | Green text #86EFAC on #12372A |
| Due or unpaid | Red text #FCA5A5 on #3F1A1A |

## 10. Backup, PIN lock and reminders

Your records live only on your phone, so backup and restore are not optional.

### Backup and restore

- **Back up now** (Settings) makes one file named `tutor-tracker-backup-2026-12-17.txt` with everything in it. It is a plain text file that holds JSON. Android Chrome shares text files reliably but may refuse .json files, so the file type is text/plain. It opens the Android share menu, so you choose Telegram (Saved Messages), Google Drive or WhatsApp. If sharing is not possible, it saves the file to the phone.
- **Restore** lets you choose a backup file (.txt or .json). The app checks the whole file first: appId is tutor-tracker, schemaVersion is known and every record has the right shape. It shows what is inside (for example “2 students, 13 sessions, 0 payments”) and asks you to confirm. Restoring replaces everything on the phone in one database transaction, so a crash in the middle cannot leave half the data. If anything fails, the old data stays untouched.
- **Reminder:** Home shows a calm note when the last backup is older than the days set in Settings (default 7).
- The backup does not contain the PIN or the security question. Restoring on the same phone keeps your current PIN and question. Restoring on a new phone asks you to set a new PIN and security question.
- The file holds student names and phone numbers, so send it only to yourself.
- Every backup file starts with appId, schemaVersion (1) and exportedAt, so a later version of the app can still read old files. lastBackupAt is saved only after the share really went through; if you cancel the share menu, it is not saved.

### PIN lock

- You set a 4-digit PIN on first start. You can change it in Settings. At the same time you set a security question: pick one from a short list (for example your mother’s first name, your first school, a favourite teacher) or write your own. The answer is stored scrambled, and capital letters and extra spaces are ignored.
- In Settings you choose when to lock the app: After 1 minute, After 5 minutes (default), After 15 minutes, or Never. The app saves `lastActiveAt` in `localStorage` and updates it while you use the app. When the app opens or comes back to the foreground, it locks only if more time than the chosen limit has passed since `lastActiveAt`. Refreshing the page never locks the app, and closing and reopening the app inside that time does not ask for the PIN.
- Five wrong tries make the app wait 30 seconds, then longer each time. The count and the wait time are saved in the database (failedPinAttempts, pinLockedUntil), so closing and reopening the app does not reset them. The PIN and the security answer are stored with PBKDF2 and a random salt, which the phone browser already has built in (no extra library).
- **Forgot PIN:** a correct answer to your security question lets you set a new PIN, and your data stays. A “Forgot PIN” button asks the question. If you forget that answer too, the last way out is to erase the data on the phone and restore from a backup. This is why backups matter.
- Be honest about what it is: the PIN keeps other people out of the app screen. It is not strong encryption.

### Reminders

**Backup reminder.** Think of it like a spare key: you hope you never need it, but you want it before the door locks. When the last backup is older than the days set in Settings (default 7), Home shows a calm banner. If the app has never been backed up, it says “You haven’t backed up yet. Back up now?” and shows only once at least one session or payment exists. Otherwise it says: “The last backup was N days ago. Back up now?” (Amharic first, English hint small). One tap opens the Android share menu. After a successful share the banner disappears and `lastBackupAt` is saved. “Later” hides it until the next day. It never blocks the app and never plays a sound. Setting the days to 0 turns it off.

- Every time the app opens, it works out which families are due, using each family’s due rule (section 5).
- A red banner shows at the top of Home when a family is due, for example: ክፍያ ደርሷል! የ{family} ቤተሰብ: ሁለቱም 12 ሰዓት ደርሰዋል. The words follow the rule: both reached 12, or one student reached 12, or the family reached N hours.
- A red number badge shows on the Home tab. On the app icon too, where the phone allows it. The banner is required; the icon badge is a bonus and often does not show on Android Chrome, so do not spend time on it. If only one student has finished, there is no banner yet. Home shows a calm line instead, for example Daniel is ready, waiting for Dagmawit (6 / 12 hours). Each student’s month line also shows hours late or early (section 5).
- Real phone notifications that arrive while the app is closed need a small server. They are left for version 2.

## 11. How to build it in Cursor

This section is written for someone who has used Cursor a little and has never published a website.

### The tools to use

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | Cursor writes it well and it catches mistakes early. |
| App framework | React with Vite | The most common setup, so Cursor knows it best. |
| Makes it installable | vite-plugin-pwa | Adds the install button and offline mode. |
| Database on the phone | Dexie (IndexedDB) | Simple storage inside the browser. |
| Styling | Tailwind CSS | Quick to make big buttons and the teal look. |
| Tests | Vitest | Checks the date and money rules automatically. |
| Keeping the code | GitHub (private repository) | Free, and it is how you publish. |
| Publishing | Netlify, Cloudflare Pages or GitHub Pages | Free, and gives the secure https address an installable app needs. |

### The one rule that saves you

Keep the **rules separate from the screens**. Put dates and money in plain files (`src/logic/dates.ts` and `src/logic/money.ts`) that know nothing about buttons. Write their tests first. Screens only call them. This is how the numbers stay right while Cursor changes the screens.

### Build in these stages, one at a time

| Stage | What to ask Cursor | Done when |
| --- | --- | --- |
| 1. Setup | Create the React, Vite, TypeScript project with the PWA plugin, Tailwind and Dexie. Also create a file AGENTS.md (or .cursorrules) with the fixed rules: all logic lives in src/logic, money is whole santim, dates come from local calendar parts, labels are Amharic first, a saved session price never changes, and real names or phone numbers never go in the code, placeholders or labels (use Student A and Student B). | It runs on your laptop and shows “Tutor Tracker”. |
| 2. Dates | Write `dates.ts` with the formulas in section 8, plus tests. Also write phone.ts, which turns 0927…, +251927… or 251927… (with or without spaces and hyphens; both 09… Ethio Telecom and 07… Safaricom numbers must work, each with a test) into +251… for calls and Telegram and 251… without a plus for WhatsApp, with tests. | All 6 date tests pass. |
| 3. Money | Write `money.ts` with the rules in section 5, plus the worked example as a test. Also write teachingMonth.ts with tests: 10 hours is late, 12 is on track, 14 is early, and the 28-day rollover. All money is whole santim. In tests use Student A and Student B instead of the real names. | The example gives 6,025 owed, then 2,025 after a 4,000 payment. |
| 4. Database | Create the tables in section 7 and a “Load demo data” button (fake data only). | The demo sessions appear after one tap. |
| 5. Core screens | Build Log a session, then Home, then Add a payment. Repeat last session is off for a student with no sessions, ignores double taps and shows a 5-second Undo message. | You can log a lesson and see the dashboard change. |
| 6. Extras | Session notes, parent message, History with edit and delete. | The message text matches section 6. |
| 7. Settings | Grade prices, subjects, My students. A family, a student or the last price of a grade that sessions or payments use is hidden, never deleted. Deleting a session or payment asks to confirm. | Changing a price does not change old sessions. |
| 8. Safety | PIN lock, backup and restore. First start order: set PIN, set security question, then Restore a backup or add the first family. | Back up, clear the data, restore: same numbers. |
| 9. Polish | Icon, offline mode, big buttons, Amharic font. Install the font with npm (@fontsource/noto-sans-ethiopic). The bottom tab bar uses 12px Amharic and 10px English so four tabs fit on a 360px phone. App updates show a “New version ready, Reload” banner (registerType prompt). | Works in airplane mode. |
| 10. Publish | Follow the steps below. Rename the Netlify site to a clean permanent name before installing the app on your phone. | You install it on your phone from the web address. |

### Your first message to Cursor

Save this document in the project as `docs/BRD.md`, then paste:

```text
Read docs/BRD.md fully. We are building Tutor Tracker, a PWA, in stages.
Start with Stage 1 only. Do not build screens yet.
Keep the money and date rules in src/logic with tests.
Explain in simple words what you did, then wait for me to say "next stage".
```

### Working with Cursor without getting lost

- Do one stage per conversation. Say “next stage” only when the “done when” test passes.
- After each working stage, save it in git (a “commit”). If Cursor breaks something later, you can go back.
- If a number looks wrong, do not fix the screen. Ask Cursor to show the failing test.
- Ask “explain this in simple words” whenever you do not follow.

### Publishing for the first time (Stage 10)

1. Create a free GitHub account and a private repository. Ask Cursor to push the project there.
2. Create a free Netlify account and choose “Import from GitHub”. Pick the repository. Netlify builds and gives you an https address.
3. On your phone, open that address in Chrome. Open the three-dot menu and tap **Install app**.
4. Every time you push new code, Netlify updates the app. Your data stays on the phone.
5. **Do not change the web address after you start using it.** The phone ties your data to the address. A new address looks empty, and you would have to restore from a backup.

## 12. Test checklist

Version 1 is finished when every line below works on your real phone.

**Numbers**

- [ ] The 6 date tests in section 8 pass.
- [ ] With the 13 seed sessions: the family owes 6,025. Daniel has 7 unpaid hours and owes 3,325. Dagmawit has 6 unpaid hours and owes 2,700. No banner shows.
- [ ] After a 4,000 payment: the family owes 2,025. Daniel has 2.0 unpaid hours and owes 950. Dagmawit has about 2.4 and owes 1,075. Session 9 shows “partly paid”.
- [ ] A payment bigger than everything earned shows credit, and a new session uses that credit.
- [ ] A 0.5 hour session for Daniel earns 237.5 Birr.
- [ ] Set Grade 11 to 500 from 14 Dec. Sessions before that date still show 475. Sessions after show 500.
- [ ] Move a student from Grade 10 to Grade 11 from a date. The price changes from that date only.
- [ ] Give Daniel 12 unpaid hours: no banner yet, and Home says he is waiting for Dagmawit. Give Dagmawit 12 too: the red banner and badge appear. A payment makes them go away.
- [ ] Edit a session’s hours, then delete a payment. Every total updates correctly.

**Phone and safety**

- [ ] Back up, erase the app data, restore. All numbers are the same.
- [ ] A wrong PIN is refused. Refreshing never locks the app, and it locks only after the chosen inactivity time in Settings (default 5 minutes).
- [ ] In airplane mode the app opens and you can log a session.
- [ ] “Install app” works from Chrome, and the app opens full screen with its icon.
- [ ] Amharic shows correctly on every screen, with no empty boxes.
- [ ] Logging a lesson takes one tap with “Repeat last session”, and three to five taps with the full form.

**Teaching month, profiles, PIN and theme**

- [ ] Daniel’s month starts on 26 Nov (28-day month, 3 hours/week = 12 expected hours). If only 10 hours were taught in those 28 days, Home shows 2 hours late. With 14 taught, it shows 2 hours early.
- [ ] Editing a profile works: change a phone number, the mother’s number and a month start date. The change shows everywhere.
- [ ] The Call, Telegram and WhatsApp buttons use the right number, and Message parent opens the mother’s chat with the text ready.
- [ ] Forgot PIN: the right security answer sets a new PIN and keeps the data. A wrong answer does not.
- [ ] Light, Dark and Auto all work, and Amharic text stays easy to read in dark mode.

## 13. Not in version 1

These are good ideas. They wait so version 1 stays small and gets finished.

- Using the app on phone and laptop with the same data (needs a server and login).
- Parents logging in to see their own page.
- Real phone notifications while the app is closed.
- The progress page: understanding by subject, and prep for the next lesson.
- Cancelled or missed lessons.
- More than one tutor.
- A printable statement.
- A Play Store version, and iPhone testing.

## 14. Assumptions to check

I filled these gaps myself. Please read them and tell me what is wrong.

1. The payment cycle is counted **per student** as `expectedHours = hoursPerWeek × 4` (default 3 × 4 = 12 hours). A family is due for payment only when every active student in it has reached their `expectedHours`, because you ask for payment after all students’ hours are done.
2. Each student has a 4-week (28-day) teaching month that starts automatically on their first lesson (and is editable in their profile), with `expectedHours = hoursPerWeek × 4` expected in it.
3. Late and early are judged when a 28-day month ends, for each student on their own: `hours done − expectedHours` (with 12 expected, 10 hours is 2 hours late, 14 hours is 2 hours early). **Please check:** they do not carry into the next month, and every new 28-day month expects `hoursPerWeek × 4` again.
4. Hours go in steps of 0.5, from 0.5 to 8. A session or a payment cannot be dated in the future.
5. A student’s grade is changed by you. It does not move up by itself at the new school year.
6. Seed grade prices start on 1 Jan 2026, so every existing session gets the right price.
7. The family name starts as “Daniel and Dagmawit”. You can rename it. The mother’s name stays empty until you add it.
8. Real names and phone numbers are not in the app code or on the website, because the website is public. The code has fake demo data only. Your real data comes in through a private backup file, which you restore once on your phone.
9. In your private backup file, each student’s month start is the date of their first lesson (26 Nov 2026 and 28 Nov 2026). You can change them in the profile.
10. Edit and delete (F14) is included, although you did not choose it. Profile editing needs the same edit screens.
11. The parent message is in Amharic only, with Ethiopian dates. Numbers starting with 0 are treated as Ethiopian (+251) by a small phone.ts helper (wa.me needs 251… without a plus). Call and WhatsApp open reliably. Telegram copies the message first, then opens her chat. Please check the Amharic credit wording.
12. The backup file is plain text (JSON) and not encrypted. Send it only to yourself.
13. Your data belongs to the web address of the app. If that address changes, the app looks empty until you restore a backup.
14. The security question resets a forgotten PIN and keeps your data. Pick an answer other people cannot guess. If you forget the answer too, you erase the app data and restore a backup.
15. The theme switch has Light, Dark and Auto (the default). The dark colours in section 9 are my suggestion.
16. Everything you listed as scalable is a changeable value, not fixed in the code: `hoursPerWeek` per student (steps of 0.5, default 3, from which the app derives `expectedHours = hoursPerWeek × 4` and the 28-day teaching month), start dates, price per grade, an optional price per student, and whether a family is one student or several. Settings holds `defaultHoursPerWeek` (3). Changing a default affects only new students and new sessions. Old sessions keep their saved price. **Please check:** priceOverride and `hoursPerWeek` apply going forward only. Saved session prices and saved month results never change. Grade prices and grades have their own start dates.
17. The build rules that were listed here (phone.ts, hide instead of delete, Undo on Repeat last session, first start order, font, tab bar sizes, update banner, Netlify name) now sit in the stages of section 11.
