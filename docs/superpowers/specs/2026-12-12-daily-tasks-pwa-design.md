# Daily Tasks — iPhone Home Screen web app (design)

Date: 2026-12-12
Status: approved by the owner on 2026-12-12

## 1. Intent

A personal to-do app for the owner's iPhone. They set up their daily routine **once**
(the "original" list) and it appears automatically every day. When a day is
different (a meeting, a doctor visit), they can make a **custom day**: add, skip or
change tasks for that date only. The next day the app goes back to the original
list on its own.

They also want to see their **history**, so they can check they're staying
consistent "and be happy with it". Motivation is part of the point, not an extra.

It's a web page saved to the iPhone Home Screen, so it opens like an app. It runs
**fully offline**, and all data stays **on the phone**.

## 2. Goals, non-goals, anti-goals

**Goals**
- Set up the original list once. Each task repeats on the weekdays chosen for it
  (default: every day).
- Check a task by **double-tapping** the small circle next to it.
- Custom day for today or any future date: add one-off tasks, skip original
  tasks, rename an original task for that day. "Back to original" removes all
  changes for that date.
- History: a calendar showing how much was done each day, plus current streak,
  best streak and this month's completion %.
- **Tags** (School, Workout, Wash…): each task can have one tag, and History shows
  how consistent the owner is **per tag**.
- Every change saves instantly. There is no save button.
- Backup: a "Back up now" button exports a file to Files or iCloud Drive. Restore
  imports that file. A reminder banner appears when the last backup is more than
  7 days old.
- Works with no internet after the first install.

**Non-goals**
- No accounts, sync, server, multiple users or devices.
- No notifications or push reminders (iOS web push needs a server).
- No task times, due-time alarms, priorities or notes.
- No automatic silent backup. iOS doesn't allow web apps to write files
  without a tap.

**Anti-goals** (a failure even if it "works")
- Losing the owner's data or history.
- Needing the internet to open or use the app.
- Checking a task by accident. This is why it's a double-tap, not a single tap.
- Feeling like a chore: slow, cluttered, or too many taps for the daily check-off.

## 3. Constraints

- **Platform:** iPhone Safari, installed via Share → Add to Home Screen, running
  in standalone mode. Target current iOS (17+).
- **First install needs HTTPS once.** Hosted on **GitHub Pages** from the owner's
  GitHub account. The code is public. The data never leaves the phone.
- **Offline:** a service worker caches every app file on first load. Every
  version bump must update the cache.
- **Storage:** IndexedDB. iOS does not apply its 7-day storage eviction to Home
  Screen apps. Deleting the Home Screen icon deletes the data, which is why
  backup matters.
- **No third-party code or CDNs.** Everything is in the repo, so nothing can break
  offline.

## 4. Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **Plain HTML/CSS/JS + manifest + service worker + IndexedDB, no build step** | Smallest and fastest. Nothing to update or break, easy to change later. Slightly more hand-written UI code. | **Chosen** (Claude's call; the owner handed over the "how") |
| Same, with a framework (React/Vue/Preact) and a build step | Nicer component structure, but adds tooling and a deploy step for a 4-screen app | Rejected |
| Native App Store app | Needs a Mac and a $99/year developer account | Ruled out |
| Hosting as a Claude artifact | Can't be set up as an offline Home Screen app | Ruled out |

Hosting: **GitHub Pages**, chosen by the owner (who has a GitHub account).
Netlify drag-and-drop was the alternative.

## 5. What the owner decided

### Look: style "C" (dark, progress ring)
Dark theme, green accent (`#34a26b`), orange for "custom" tags, red for
"skipped". iOS system font. Bottom tab bar with four tabs:
**Today · Plan · History · Settings**. The approved mockups are kept at
`.superpowers/brainstorm/*/content/today-layout.html` (option C),
`plan-history.html` and `tags.html`.

### Today tab
- Header: date, a large progress ring "3/6", and "🔥 N-day streak" inside it.
- List of today's tasks. Each has a circle on the left. **Double-tap the circle**
  to toggle done or not done.
- Unfinished tasks are listed first. Finished tasks move to the bottom with a
  check mark and strikethrough.
- One-off tasks for today show a "Today only" label.
- Each task shows its tag (if it has one) as a small colored label on the right.
- Today's list can be changed on the spot (it's a custom day for today). See the
  builder's calls below for the control.

### Plan tab
A segmented control switches between **Daily list** and **Custom days**.
- **Daily list:** the original tasks, each showing its repeat days ("Every day",
  "Mon Wed Fri", "Mon–Fri"). Tap a task to open the edit sheet. "+ Add daily task"
  opens the same sheet, empty.
- **Edit sheet:** a name field, seven weekday buttons M T W T F S S (all on by
  default), a **Tag** row (None, each existing tag as a colored chip, and
  "+ New tag", which asks for a name and gets a color automatically), Save, and
  Delete task.
- **Custom days:** a list of upcoming dates that have changes ("Thu, 17 Dec · 2
  changes"), plus a way to pick any date from today onward. Opening a date shows
  that day's list:
  - original tasks for that weekday, each of which can be **skipped** (shown
    struck through with a red "Skipped" tag) or **renamed for that day only**
  - one-off tasks, shown with an orange "Added" label. These can have a tag too.
  - "+ Add task for this day"
  - "↺ Back to original", which clears every change for that date

### History tab
- Three stats: current streak, best streak, completion % this month.
- A month calendar grid. The more done that day, the brighter the green. Days
  before the app was first used, and future days, are grey. Today is outlined.
  Swipe or arrows move between months.
- Tap a day to open its list. **Past days can be fixed** (the owner chose
  "honest and forgiving"): the circles work the same way, by double-tap, so a
  task the owner did but forgot to tick can be ticked later. A past day's task
  can also be **renamed**, which changes only that day. Past days' tasks can't
  be added or removed.
- Streak definition: consecutive days where **every** task was done. Streaks and
  percentages are **always recalculated** from the stored days, never saved
  once, so fixing a past day repairs the streak.
- **"This month %"** = tasks done ÷ tasks planned, over the days of this month
  that are already over. Today isn't counted until it ends. *(Claude's call.)*
- Today counts toward the current streak only once all of today's tasks are
  done. Until then the streak shown is the one up to yesterday. *(Claude's
  call.)*
- **By tag · this month:** below the stats, one row per tag: the colored tag
  label, a bar and this month's % (tasks with that tag done ÷ planned, same rule
  as above). Sorted best first. Tags with no tasks planned this month are hidden.
- **One tag's history:** tap a tag row to open a screen with that tag's own
  streak, best streak, % and month calendar, shaded in the tag's color. Only days
  that had at least one task with that tag count. Other days are skipped (grey),
  so Workout rest days never break the Workout streak.
- Untagged tasks count in the overall stats only.

### Settings tab
- **Back up now:** builds a JSON file named `daily-tasks-backup-YYYY-MM-DD.json`
  and opens the iOS share sheet (Web Share API with a file). The owner saves it to
  Files or iCloud Drive. If file sharing isn't available, fall back to a download
  link. Record the time of the last backup.
- **Restore from backup:** pick a file, show what it contains (date, number of
  tasks and days), confirm, then **replace** all data.
- "Last backup: N days ago" text.
- **Tags:** list of tags, where each can be renamed, recolored (from a fixed
  palette of about 8 colors that read well on dark) or deleted. Deleting a tag
  removes it from tasks going forward. Past days keep the tag they had.
- **Reminder:** when the last backup is more than 7 days old (or there has never
  been one), a slim banner appears on the Today tab: "Back up your tasks · last
  backup 9 days ago". It has a button that runs the backup. It can be dismissed
  for the day.

## 6. Data and behaviour rules (Claude's calls, which the owner can correct)

**Data model (IndexedDB stores)**
- `tags`: `{id, name, color, deletedAt?}`. *(One tag per task is Claude's call: it
  keeps each tag's % clean, since no task counts twice.)*
- `tasks`: the original list. `{id, title, weekdays: [0..6], tagId?, order, createdAt, deletedAt?}`.
  Deleting is a soft delete, so history still shows the old name.
- `overrides`: one record per custom date.
  `{date: "YYYY-MM-DD", skipped: [taskId], renamed: {taskId: title}, added: [{id, title, tagId?}]}`.
  It stores **only the changes**. That way a daily task added to the original
  later still shows up on custom days planned in advance.
- `days`: a snapshot of each day that has started.
  `{date, items: [{id, title, tagId?, tagName?, tagColor?, source: "original"|"added", done: bool}]}`.
  Once a day has a snapshot, its list never changes when the original list or
  tags are edited later. Per-tag history groups by `tagId`, and shows the
  current tag name or the snapshot name if the tag was deleted. Only `done` and
  per-day renames change on past days.
- `meta`: `lastBackupAt`, `bannerDismissedOn`, `schemaVersion`.

**How a day's list is worked out**
- **Future day:** original tasks whose `weekdays` include that weekday, minus
  skipped, with renames applied, plus added tasks. Computed live, not stored.
- **Today:** on the first open of a day, build its snapshot from that rule.
  Editing the original list or today's custom changes during the day updates
  today's snapshot. Done states are kept for tasks that are still there.
- **Days the app wasn't opened:** on open, fill any missing past days since the
  last snapshot with nothing done, using the plan rule (original + that date's
  custom changes). They show as missed until the owner ticks what they did in
  History. *(Claude's call. Past days can be fixed, so this stays honest without
  being harsh.)*
- **Past days:** only `done` and per-day renames can change (see History). The
  list itself is frozen.
- A day with **zero planned tasks** counts as neither done nor missed. It doesn't
  break the streak and it's left out of the month %. *(Claude's call.)*
- **The day changes at 3:00 am local time, not midnight**, so ticking "Plan
  tomorrow" at 12:30 am still counts for the evening it belongs to. One function,
  `dayKey(now)`, gives the date key (`YYYY-MM-DD` of `now − 3h`), and everything
  uses it. *(Claude's call. The owner didn't pick a time, so they can change it.)*
  If the app is open across the cutoff, it rolls over the next time it becomes
  visible.
- Weekdays are numbered 0 = Monday … 6 = Sunday, to match the M T W T F S S
  buttons.

**Backup file**: `{app: "daily-tasks", schemaVersion, exportedAt, tags, tasks, overrides, days, meta}`.
Restore checks `app` and `schemaVersion` before replacing anything.

## 7. Left to the builder

- File and module structure, and how screens are drawn (plain DOM).
- The exact control for changing today from the Today tab. Suggestion: an
  "Edit today" button in the header that opens today's custom-day view (the
  same view as Plan → Custom days).
- How to recognise a double-tap: two taps on the circle within ~350 ms. Make sure
  iOS double-tap-to-zoom is turned off (`touch-action: manipulation`, viewport
  settings). A short animation or haptic-style feedback on toggle is welcome.
- How to reorder original tasks. Drag handles are optional; up/down in the edit
  sheet is enough.
- Icons (`apple-touch-icon`), splash or theme colour, and the manifest details.
  Use simple generated icons, with no outside assets.
- Service-worker cache versioning, and how a new version takes over.
- Safe-area handling for the notch and home bar in standalone mode.
- A short `README` explaining how to publish on GitHub Pages and add the app to
  the Home Screen.
- Tests for the day-list rules, streak and % maths, and backup round-trip
  (pure functions, runnable in a browser or Node).
