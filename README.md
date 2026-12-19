# StudySprint — Smart Study Planner

A study tracker that tells you what to revise next. Built with vanilla HTML, CSS, and JavaScript for **IAIB 2026**—no login, no backend, and all your data stays privately in your browser.

---

## Core Features (F1–F6)

* **F1 — Add & Validate Entries:** Log date, subject (including custom subjects), topic, minutes studied, and a 1–5 confidence rating. Rejects blanks, future dates, dates before 2020, and invalid or >1440-minute entries.
* **F2 — Saved History:** Sessions are sorted newest-first and persist across page refreshes using `localStorage`.
* **F3 — Edit & Delete:** Update or remove any logged session; charts, alerts, streaks, XP, and weakest-subject analysis recalculate immediately.
* **F4 — Search & Filter:** Filter sessions by keyword (subject, topic, or date), subject dropdown, or date range (Last 7 / 14 / 30 days, or a custom From/To range).
* **F5 — Weekly Goal & Dashboard:** Tracks 7-day study totals, weekly goal progress bar, weakest subject by average confidence, exam countdown, a subject hours bar chart, and a 7-day daily trend line chart via Chart.js.
* **F6 — Smart Alerts:** Automatically flags neglected subjects (3+ days unstudied or not yet logged), remaining hours short of your weekly target, and upcoming exam countdowns.

---

## Extra Features

* **Study Coach & Chat:** Works offline from your study logs with tailored tips for both students and parents, plus a Deep Learning Mode toggle. Optionally connect a **Groq API key** (`openai/gpt-oss-20b` or `openai/gpt-oss-120b`) stored only on your device for AI coaching.
* **XP, Levels, Daily Quests & Badges:** Earn XP (`minutes + 10` per session), level up, complete daily quests targeting your weakest subject, and unlock 6 achievement badges.
* **Books & Video Hub:** Generates study guides for NCERT Textbooks, ePathshala, and YouTube revision cards (One-shots, Full Lectures, Practice Qs, Concepts) with a one-tap **Log it** button.
* **Focus Sprint Timer:** 25, 45, or 60-minute focus sprints with a **Log Elapsed** shortcut to pre-fill the session form.
* **Timed 5-Minute Break Corner:** Unlocks a 5-minute reset with 20-20-20 eye resets and quick brain teasers, then auto-locks back to study mode when time runs out.
* **Parent Progress View:** Read-only overview of 7-day hours, weekly target completion, weakest subject, streak, and guidance for parents.
* **Mind Reset & Wellness:** Guided 4-4-4-4 box breathing cycle and a Tele-MANAS support note (`14416` / `1800-891-4416`).
* **Quick Sticky Notes & CSV Export:** Pin color-coded revision reminders and export all study sessions as `studysprint-sessions.csv`.

---

## Project Structure

Make sure your files are named exactly as linked in `index.html`:

```text
studysprint/
├── index.html   # Main HTML markup (rename from studysprint_smart_study_planner.html)
├── style.css    # Styling & responsive dark theme (rename from style_2.css)
├── app.js       # App logic, localStorage, Chart.js & Groq integration (rename from app_2.js)
└── README.md    # This file