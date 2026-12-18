# Tutor Tracker — Project Rules

Follow these fixed rules for every stage of this project (see `docs/BRD.md` for full details):

1. **All logic lives in `src/logic`.** Keep date conversion, money calculations, phone formatting, and teaching-month rules in plain TypeScript files under `src/logic/` with Vitest unit tests. Screens must only call `src/logic` and never re-implement rules.
2. **Money is always whole santim.** Store and compute every money value as an integer in santim (`1 Birr = 100 santim`), never as floating-point Birr. Round only when formatting Birr for display.
3. **Dates come from local calendar parts.** Store dates as Gregorian `YYYY-MM-DD` strings. Always derive "today" from the device's local year, month, and day (`getFullYear()`, `getMonth()`, `getDate()`), never from `toISOString()`.
4. **Labels are Amharic first.** Every UI label shows the Amharic text first as the main label, with a small grey English hint underneath.
5. **A saved session price never changes.** `Session.pricePerHour` is captured when the session is saved (or when its date/student is edited). Changing grade prices or a student's `priceOverride` later must never alter past sessions.
6. **Never put real names or phone numbers in code.** Do not put real student names, family names, or phone numbers in source code, tests, demo data, placeholders, or labels. Always use generic placeholders such as `Demo Family`, `Student A`, `Student B`, and fake phone numbers.
7. **Store only facts in IndexedDB.** Never persist derived totals, payment statuses, or unpaid hours in the database; compute them from sessions and payments using `src/logic`.
