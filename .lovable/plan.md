

## Fix: Increase Calendar Grid Size

### Changes

**1. `src/components/calendar/CalendarGrid.tsx`**

- Change outer container from `flex-1 overflow-auto` to `flex-1` (remove overflow-auto so it fills available height)
- Change all `min-h-[80px]` to `min-h-[120px]` (lines 145 and 159 — both empty and active day cells)
- Change day cell padding from `p-1` to `p-1.5` for slightly more breathing room

**2. `src/components/calendar/TaskMiniCard.tsx`**

- Change padding from `px-1.5 py-0.5` to `px-1.5 py-1` for more vertical legibility

**3. `src/pages/CalendarPage.tsx`**

- On the calendar's scroll container (`<div className="flex-1 overflow-auto p-4">`), add `min-h-[calc(100vh-140px)]` so the grid fills the viewport

No logic changes. Sidebar untouched.

