# Responsive QA: Tender Management App

**Step 9.1 · 21 October 2026**

## What was checked

Every page was opened at four screen sizes, signed out and signed in as an admin, together with the main dialogs and menus.

| Size | Width | Stands for |
|---|---|---|
| Phone | 375 px | iPhone SE / mini, small Android |
| Tablet | 768 px | iPad portrait |
| Laptop | 1024 px | small laptop, iPad landscape |
| Desktop | 1440 px | normal desktop screen |

**Pages:**
- Sign in, Forgot password, Privacy notice
- Dashboard, Tenders (Open / All), New tender, Edit tender
- Tender detail, with all 5 tabs
- My tasks, Search, Activity, Notifications, Profile
- Admin: Users, Settings and Audit log

**Dialogs and menus:**
- Tenders list: Filters, Export
- Tender: Change status, Export, Add task, Upload document
- Header: notification bell, account menu
- Users: Invite, Deactivate

**Each check looks for:**
1. The page scrolling sideways.
2. Anything sticking out of the screen.
3. Boxes that hide content off to the right, for example table columns.
4. A sideways-scrolling tab row whose **active** tab is out of view.
5. Phone tap targets: at least 24 × 24 px, or far enough apart (WCAG 2.2, rule 2.5.8).
6. Dialogs and menus that are wider or taller than the screen without scrolling.
7. JavaScript errors and Content-Security-Policy errors.

## Result

**140 checks, 0 problems** after the fixes below.

## Problems found and fixed

| # | Problem | Fix |
|---|---|---|
| 1 | **Tablet (768 px):** the 240 px sidebar left only about 530 px for content. Page titles broke into one word per line, and on the Tenders and Users tables the last columns (value, owner, Deactivate) were hidden off to the right. | The sidebar now starts at **1024 px**. Tablets get the full width plus the bottom bar, like phones. |
| 2 | **Laptop (1024 px):** the Tenders table hid its Value and Owner columns off to the right (228 px hidden). | The Tender column takes the space that's left and shortens long titles with "…". Below 1280 px the Owner column shows initials only; hover them to see the full name. |
| 3 | **Phone:** opening a tender on the Comments or Activity tab, or the list on "All", scrolled the active tab out of view, so you couldn't tell which section you were in. | Tab rows keep the active tab in view (`components/layout/scroll-strip.tsx`). |
| 4 | **Phone:** the Tenders search box was squeezed to about 140 px ("Search tend…"). | The search box gets its own row; Filters and Export sit below it. |
| 5 | **Phone:** several small tap targets. Task tick boxes were 16 px. Reply / Edit / Delete under comments were 16 px tall. Other small ones: the version badges (v1, v2…), the × on saved-filter pills and filter chips, and the Chart / Table switch. | Tick boxes now have a 40 px tap area, and Reply / Edit / Delete are 32 px tall. Version badges are at least 24 px, and the pills, chips and Chart / Table switch are 28 px tall. |

## Still to check by hand on real devices

- **iPhone Safari:** the bottom bar must sit above the home indicator. This is handled by `env(safe-area-inset-bottom)`.
- **Android Chrome:** the date and time pickers on New tender and Change status open the phone's own picker.
- **iPad landscape (1024 px):** the sidebar layout.
- **Printing** the dashboard from Chrome and Safari.
