# Task views plan, in plain language

Companion to [task-views-plan.md](task-views-plan.md).

## The problem

- **Today:** a phone screen fits 5–6 notes. The Today screen skips to-dos that have no due date.
  Finished notes take as much room as open ones. The only ways to look at notes are the list and
  Today.
- **After:** more tasks fit on a screen, none are hidden, and there is a board by status.

## 1. Today lists to-dos with no date

- **Today:** "Buy a gift" with status To do and no date never appears in Today.
- **Change:** Today ends with a closed row "To do, no date (4)". Tap it to open the four notes.
- **Benefit:** Today really is everything you could do, without burying what is due.

## 2. A number on the Today button

- **Today:** you must open Today to learn whether anything is due.
- **Change:** the Today tab (phone) and the Today row in the sidebar (desktop) show a number:
  overdue plus due today, for the current workspace.
- **Example:** 2 overdue and 1 due today shows "3". Nothing due shows no number.
- **Benefit:** you see what is waiting from any screen.

## 3. Done notes fold away

- **Today:** 27 finished notes are 27 full cards at the bottom of the list.
- **Change:** they sit behind one row, "Done (27)". Searching, or filtering by status, shows the
  plain list as before, so a search result is never hidden.
- **Example:** mark "Call the bank" done; it leaves the list and the row reads "Done (28)".
- **Benefit:** the list is the open work.

## 4. Compact list

- **Today:** every note is a tall card.
- **Change:** a "Comfortable / Compact" choice next to the sort. Compact shows each note as one
  line: a status mark you can tap, the title, checklist progress, the due date and a category
  dot. The choice is remembered on that device and works offline. The note page gains a Snooze
  button, because the row has no room for one.
- **Example:** "○ Call the bank about the mortgage… 12/11 ●" is one 44px row.
- **Benefit:** about twice as many tasks on a screen.

## 5. Board

- **Today:** there is no view by status.
- **Change:** a "List / Board" switch on the notes screen. The board shows the same notes
  (search and filters still apply) under To do, In progress and Done.
  - Phone: one column, with a switch between the three statuses, each showing its count.
  - Desktop: the three columns side by side across the whole width. Opening a note brings the
    usual two panes back.
- **Example:** tap the mark on "Tax report" in To do; it moves to In progress and both counts
  change.
- **Benefit:** you see where all the work stands at a glance.

## Why compact is a separate row saved on the device

Ten options were compared. A separate one-line row leaves the existing card untouched and the
board reuses it. Saving the choice on the device, not on the server, fits how it is used (compact
on the phone, cards on the desktop), needs no database change, and works offline. The runner-up
was a server setting; it lost because it adds a migration to sync a choice that differs per
device.

## Order of work

```mermaid
flowchart LR
  T1["1. Today: to-dos with no date"] --> T2["2. Due count on Today"]
  T1 --> T3["3. Done notes fold"]
  T3 --> T4["4. Compact list"]
  T4 --> T5["5. Board"]
```

Tickets 2 and 3 can run at the same time. No server or database change in any ticket.
