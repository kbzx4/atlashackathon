# Crewcast

**See the storm before it hits your team.**

Crewcast is a planner and workload forecast for school project teams. You enter who is in the crew, what each person is good at and how much free time they have. It splits the tasks fairly, lays them onto real days, and then forecasts every teammate's week like the weather: clear, busy, tight or storm. Storms are overload days, found days ahead, each with a one-tap fix.

Built for the ATLAS Hackathon 2026, topic MG4: Team Workload Balancer.

**Live site:** https://kbzx4.github.io/atlashackathon/ (also viewable at https://htmlpreview.github.io/?https://github.com/kbzx4/atlashackathon/blob/main/index.html)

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
- Save and open project files (JSON), keyboard and screen-reader friendly, reduced-motion support, phone layout.

Everything runs in the browser. There is no server, no login and no data leaves the device.

## Results (1,000 simulated teams, seeded)

| Method | Fairness score | Projects with a late task | Overloaded people per team |
|---|---|---|---|
| Best person for each task | 51.5 | 68% | 0.60 |
| Whoever volunteers first | 55.5 | 66% | 0.55 |
| **Crewcast** | **87.5** | **25%** | **0.12** |

Run it yourself: `node tests/experiment.js 1000`.

Storm days per team on the same kind of teams (100 replays per plan): best person for each task 6.04, whoever volunteers first 5.79, **Crewcast 2.12** (about 65% fewer). Teams with at least one storm: 75%, 73%, **41%**. Run: `node tests/storm_experiment.js 1000`.

## Plan together (optional sign-in)

Crewcast works with no account. If `firebase-config.js` holds a Firebase web config, a team bar appears:

- **Sign in with Google**, then **Share this plan** to make a team. You get an 8-character code and an invite link (`?join=CODE`).
- Teammates sign in and **Join** with the code. Every change to the crew, tasks or dates reaches everyone in the team within a second, with a note saying who changed it.
- **Leave team** keeps the plan on your device. The owner's **Stop sharing** deletes the team and its code.
- Offline or signed out, the planner keeps working from this device's storage.

Data lives in Firestore: `teams/{id}` (name, owner, members, names, code, plan, revision) and `codes/{code}` (team id). `firestore.rules` lets only team members read or change a team, lets someone with the code add only themselves, stops members from taking ownership or removing others, and blocks listing teams or codes. `tests/sync_emulator.mjs` checks all of this against the Firebase emulator (36 checks), and `tests/test_sync_ui.js` runs the team bar and live sync in two pages (27 checks).

## Files

- `index.html`, `app.js`: the page.
- `engine.js`: planning engine (pure functions, also runs in Node).
- `skill_model.js`, `model/train_skill_model.py`: the task classifier and its training script.
- `templates.js`: starter task lists for common school projects.
- `tests/`: engine tests, page tests (jsdom), classifier accuracy test, and the simulation experiment.

## Run the tests

```bash
node tests/test_engine.js
node tests/test_engine2.js
node tests/test_model.js
npm install jsdom && node tests/test_page.js
node tests/storm_experiment.js 200
```
