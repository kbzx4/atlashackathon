# Crewcast

**See the storm before it hits your team.**

Crewcast is an AI workload manager for school project teams. You enter who is in the crew, what each person is good at and how much free time they have. It splits the tasks fairly, lays them onto real days, and then forecasts every teammate's week like the weather: clear, busy, tight or storm. Storms are overload days, found days ahead, each with a one-tap fix. Ask Crewcast is the AI workload manager you can talk to: ask in your own words ("Who's got the most breathing room?", "Which of our tasks needs attention most?", "If Diya can't make it on Tuesday, then what?"). A 23 MB on-device language model (all-MiniLM-L6-v2, run in a background thread with Transformers.js) reads the question in any wording, and the planning engine answers it from the live plan, so every number is exact. On 20 new questions worded differently from anything it was set up with, it picked the right answer for 16, and when it isn't sure it offers the closest questions instead of guessing. It makes changes when asked, with Undo, and your questions never leave the device.

Built for the ATLAS Hackathon 2026, topic MG4: Team Workload Balancer.

**Live site:** https://kbzx4.github.io/crewcast/ (also viewable at https://htmlpreview.github.io/?https://github.com/kbzx4/crewcast/blob/main/index.html)

## What it does

- **Storm forecast (the hook).** For every person and every day, Crewcast replays the plan 300 times with realistic overruns and measures the pressure: hours still to do on tasks due in the next three days, divided by free hours in those days. The share of replays where that pressure is above 1 is the storm chance. Tap a storm and Crewcast searches every task move for the one that clears it best.
- **Fair assignment.** A greedy first pass, then a local search of task moves and swaps. Each plan is scored on lateness, skill fit and how evenly the load is spread (a fairness score from the Gini coefficient of everyone's load).
- **Real-day scheduling.** Tasks are laid onto each person's weekday and weekend hours, around busy days (exams, trips), in dependency order.
- **Deadline risk forecast.** The plan is replayed 400 times with realistic overruns (log-normal, median ×1.4, based on the planning-fallacy research of Buehler, Griffin and Ross, 1994). Each task gets an on-time chance.
- **Warnings and explanations.** Overload, late tasks, skill gaps and risky tasks are flagged in plain words, and every task says why it went to that person.
- **What-if re-planning.** Mark someone as dropped out, add a busy day, or move a deadline, and the plan is redone in milliseconds.
- **Learning goals.** Members can name a skill they want to learn, and Crewcast gives them a safe task in it when the plan allows.
- **Paste a to-do list.** Plain lines like "Make the poster 3h by Monday" become tasks. Hours and dates are read with rules, and the skill is guessed by a small Naive Bayes model trained on 594 example school tasks (34 of 35 unseen test tasks right).
- **Day plan and team message.** Each person's tasks for any day, plus a ready message for the group chat.
- **Proof tab.** Generates random school teams in your browser and compares Crewcast with "best person for each task" and "whoever volunteers first".
- **Plan styles.** A pill toggle re-plans the same crew four ways: Balanced, Even load, Experts first, or Grow skills (people get tasks in the skill they want to learn).
- **Sliders for real life.** Free hours on school days and weekends, a pace (velocity) slider for people who usually take longer or work faster than estimates, weekly busy days (tuition every Tuesday), and a progress slider plus To do / Doing / Done pills on every task.
- **Clear all storms.** One tap tries every task move on the re-planned forecast and keeps only moves that cut storm days without making any task late, then shows what moved, with Undo.
- **What-if deadlines.** Drag every deadline up to five days earlier or later and watch the forecast change before you commit.
- **Undo and redo** for every change (Ctrl+Z, Ctrl+Shift+Z), and keyboard shortcuts (press ?).
- **Share by link.** "Copy share link" packs the whole plan into the link itself (compressed, nothing uploaded); opening it offers to load a copy.
- **Calendar view.** A two-week calendar with every work session, deadline and likely storm, filtered by person with sliding pills. Tap a day to open its plan, or download it all as an .ics file for Google Calendar, Apple Calendar or Outlook.
- **Why not the expert?** Whenever a task does not go to the strongest person for its skill, Crewcast says who that was and why not ("Meera is strong at writing, but they are booked up before the deadline, so this task would finish late"), and offers "Give it to Meera anyway" with Undo.
- **Three modes.** A switch above the planner:
  - **Planner**: build the crew, tasks and plan.
  - **Manager**: the whole team at a glance: a card per person with load, status and their week, a "Needs you" list (requests, storms, late tasks, tasks nobody has started, expert notes, and the single move that would even out the load most) with one-tap actions (including moving a swamped teammate's work off today), an activity feed, a copyable status report and daily stand-up, and a "Who did what so far" table (hours logged, share of the work, tasks done, notes, tasks taken over) for the contribution note many teachers ask for.
  - **Crew** (collaboration): pick your name to see only your tasks and your week, with a ten-second daily check-in (Ready to work, A bit busy, Swamped, plus one line for the team), today's sessions and a focus timer that logs the time when you stop. Tap a day in your week you can't work and the plan moves around it. Update progress, leave notes on tasks, and ask the team: "I'm stuck", "Hand it off" (to anyone or one person) or "I need more time". Teammates can take a task over; the manager approves hand-offs and new deadlines. Requests, notes, check-ins and the activity feed are part of the plan, so signed-in teams share them live.
- **Rest-day guard:** anyone planned to work more than a week straight gets a warning, and one tap gives them a day off that makes no task late.
- **Command menu, tour and wide view.** Press Ctrl+K (or /) to jump to any view, mode, sample or action by typing a few letters. A 30-second guided tour spotlights the main features. Press W for a wide view that gives the plan the whole width. "Download CSV" saves who does what, when, as a spreadsheet. On phones the calendar becomes an agenda list and "Needs you" moves to the top of Manager mode.
- **Drag a task to someone else.** Under "Everyone's load", each person's tasks sit as chips. Drag one onto another person, or tap it to pick who does it, and Crewcast says what that did to fairness and storms, with Undo.
- **Big crews stay quick.** With 20 or more people the planner takes each helpful move as soon as it finds it and stops at a time budget, so 40 people and 120 tasks plan in about 1.5 seconds.
- **A look of its own.** A paper-and-ink "weather almanac" style: Fraunces headlines, Schibsted Grotesk text, mono numbers, flat print-colour weather icons and a weather-map hero. A night edition is one tap away (or press T).
- **Small fun touches.** Buttons press down like keys, pill highlights squish as they slide, a rubber stamp says "Clear skies" when the last storm goes and "Done" when you finish a task, toasts slide up like tickets, and the work-left chart shows each day on hover or with the arrow keys. All motion turns off when the device asks for reduced motion.
- **Seasons that follow the schedule.** The page's weather comes from the plan: a light, even week is spring with drifting petals, a busy but healthy one is summer, a crowded week is autumn with falling leaves, and an overloaded or late plan is winter with snow. Rain falls on tight days and gets heavier with storm days, with the odd lightning flash. In Crew mode it follows your own week. Tap the season chip to turn the effects off; they also stay off when the device asks for reduced motion.
- **A friendlier start.** An empty plan shows two steps (add your crew, add your tasks) that tick off as you go, or loads a sample crew in one tap.
- Save and open project files (JSON), print view, keyboard and screen-reader friendly, reduced-motion support, phone layout.

Everything runs in the browser. Signing in is optional: it only turns on live team sharing (below). Signed out, nothing about your team leaves the device.

## Results (1,000 simulated teams, seeded)

| Method | Fairness score | Projects with a late task | Overloaded people per team |
|---|---|---|---|
| Best person for each task | 51.5 | 68% | 0.60 |
| Whoever volunteers first | 55.5 | 66% | 0.55 |
| **Crewcast** | **87.5** | **25%** | **0.12** |

Run it yourself: `node tests/experiment.js 1000`.

Storm days per team on the same kind of teams (100 replays per plan): best person for each task 6.04, whoever volunteers first 5.79, **Crewcast 2.12** (about 65% fewer). Teams with at least one storm: 75%, 73%, **41%**. Run: `node tests/storm_experiment.js 1000`.

## Plan together (optional sign-in)

Crewcast works signed out. With the Firebase web config in `firebase-config.js` (the live site has one), a team bar appears in the planner:

- **Sign in with Google**, then **Share this plan** to make a team. You get an 8-character code and an invite link (`?join=CODE`).
- Teammates sign in and **Join** with the code. Every change to the crew, tasks or dates reaches everyone in the team within a second, with a note saying who changed it.
- **Leave team** keeps the plan on your device. The owner's **Stop sharing** deletes the team and its code.
- Offline or signed out, the planner keeps working from this device's storage.

Data lives in Firestore: `teams/{id}` (name, owner, members, names, code, plan, revision) and `codes/{code}` (team id). `firestore.rules` lets only team members read or change a team, lets someone with the code add only themselves, stops members from taking ownership or removing others, and blocks listing teams or codes. `tests/sync_emulator.mjs` checks all of this against the Firebase emulator (36 checks), and `tests/test_sync_ui.js` runs the team bar and live sync in two pages (27 checks).

## Files

- `index.html`, `app.js`: the page.
- `modes.js`: Manager and Crew modes. `motion.js`: sliding highlights and other motion. `extras.js`: command menu, guided tour, wide view, theme (follows the device until you pick one) and CSV export. `seasons.js`: seasons and weather effects that follow the plan. `tools/tokenize_css.py`: the one-time pass that turned the colours into theme tokens.
- `engine.js`: planning engine (pure functions, also runs in Node).
- `chat.js`: Ask Crewcast: the question rules, the router that combines them with the model, engine answers, and actions with Undo. `ai.js` and `ai-worker.js`: load the on-device language model when the chat opens and score each question against example questions in a background thread.
- `skill_model.js`, `model/train_skill_model.py`: the task classifier and its training script.
- `templates.js`: starter task lists for common school projects.
- `sync-core.js`, `sync-ui.js`, `sync.js`, `firebase-config.js`: optional Google sign-in and live team sync (Firebase Auth and Firestore, loaded only when a config is present).
- `firestore.rules`, `firebase.json`: the security rules and the emulator setup used by the sync tests.
- `tests/`: engine tests, page and feature tests (jsdom), team sync tests, classifier accuracy test, and the simulation experiments.

## Run the tests

```bash
node tests/test_engine.js
node tests/test_engine2.js
node tests/test_model.js
npm install jsdom && node tests/test_page.js
node tests/storm_experiment.js 200
node tests/test_engine3.js
node tests/test_features.js
node tests/test_modes.js
node tests/test_extras.js
node tests/test_sync_ui.js
node tests/test_chat.js
node tests/test_theme.js
# Needs Java and the Firebase emulator:
npm install firebase firebase-tools@14
npx firebase emulators:exec --only firestore,auth --project demo-crewcast "node tests/sync_emulator.mjs"
```
