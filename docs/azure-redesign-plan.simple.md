# The redesign in plain language

Plain-language version of [azure-redesign-plan.md](azure-redesign-plan.md).

**In short:** the app gets a neutral white/gray look with one blue, a Nowted-style desktop and a Makarya-style phone. Only `apps/web` changes, and no feature is removed.

## 1. Colors and font (T2)

- **Today:** teal on green-gray, with IBM Plex Sans Hebrew downloaded from Google.
- **Change:** white or dark gray surfaces, Azure `#0B66C3` for actions, and the device's own font. Light/dark still follows the device.
- **Example:** "שמור" is an azure button with white text. In dark mode, blue *text* uses the lighter `#82BDF7`, because azure is too hard to read there.
- **Benefit:** a calmer, readable screen with no font download.

## 2. Categories and tags (T5–T7)

- **Today:** they are easy to miss, and the card and note page draw them separately.
- **Change:** one shared component shows a tinted category label with its name, plus up to 2 tags.
- **Example:** a note with 5 tags shows 2 and `+3`. The note page shows all 5.
- **Benefit:** you can spot a category without relying on color alone.

## 3. Navigation (T3, T4)

- **Today:** the phone has a "שאלה" tab, and the desktop sidebar has no recent notes.
- **Change:** the phone gets a center "+", with "שאלה" in the header. The desktop sidebar gets "אחרונים".
- **Example:** open "רשימת קניות" on desktop and it moves to the top of "אחרונים".
- **Benefit:** adding or returning to a note takes one tap.

## 4. Lists, board and note page (T5–T7)

- **Today:** the phone shows one column of cards.
- **Change:** the phone shows two columns; desktop shows flat blocks beside the open note.
- **Example:** status, done and snooze stay on every card. Only the expand arrow goes on phone cards, since tapping one opens the note.
- **Benefit:** more notes fit on screen.

## 5. Desktop filters (T8)

- **Today:** a dialog covers the list.
- **Change:** a panel opens beside the list. The phone keeps its bottom sheet.
- **Example:** tap "עבודה" and the list updates while the panel stays open. An unsaved edit is kept.
- **Benefit:** you see results as you filter.

## 6. New note, categories and other screens (T9–T11)

- **Today:** every category can be edited at once in one long screen.
- **Change:** you edit one category at a time, the recorder sits at the bottom of a new note, and chat, settings and menus get the new style.
- **Example:** on desktop, pick "בית" in the list and edit it alongside.
- **Benefit:** less clutter and fewer accidental edits.

## Build order

```mermaid
flowchart LR
  T1[T1 Stable test hooks] --> T5[T5 Note cards]
  T2[T2 New look] --> T5
  T2 --> P[T3 Sidebar, T4 Tab bar, T8 Filters, T9 New note, T10 Categories, T11 Other screens]
  T5 --> T6[T6 Board]
  T5 --> T7[T7 Note page]
  P --> T12[T12 Final pass]
  T6 --> T12
  T7 --> T12
```

## Trade-offs

- After T2, new colors appear on old layouts until the other tickets land.
- The Android splash and system-bar colors need a new APK, which is built by hand.
- Phones may show the old teal icon until the app is reinstalled.
