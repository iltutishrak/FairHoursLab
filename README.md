# Fair Hours Lab

**Who always takes the early call?** Compare a fixed meeting time with a four-week rotation for two to six cities. See the local times, check who gives up an evening, and export the plan to your calendar.

**[Open the planner](https://fair-hours-lab.comelystarfish32.chatgpt.site/)** · [Download the source ZIP](https://fair-hours-lab.comelystarfish32.chatgpt.site/FairHoursLab.zip) · [Try an algorithm change](#improve-the-search) · [Check your results](#did-it-help)

<img src="./horizon.svg" width="400" alt="A city skyline from sunrise to moonlight">

## Run it

**In your browser** — Open the [live planner](https://fair-hours-lab.comelystarfish32.chatgpt.site/). No sign-in, calendar access or setup.

**Offline** — [Download the ZIP](https://fair-hours-lab.comelystarfish32.chatgpt.site/FairHoursLab.zip), extract it, and double-click **index.html**. Keep the other files beside it. The planner and calendar export work offline. Sharing a link requires the hosted version.

**From GitHub** — If you have Git, clone the repository and enter its folder. Skip these two commands if you already extracted the ZIP.

```sh
git clone https://github.com/iltutishrak/FairHoursLab.git
cd FairHoursLab
```

Open **index.html** in a modern browser. The app needs no build, local server, package installation or API key. After editing the code, save your changes and reload the page.

### Run the developer checks

You only need [Node.js](https://nodejs.org/) 20 or newer for the commands below. In a terminal, open the folder containing **planner.js** and **index.html**.

```sh
node --version
node --test
node compare.cjs
node benchmark.cjs
```

| Command              | Question it answers                                                        | Expected result on the original release                                    |
| -------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `node --test`        | Do the planner, calendar and comparison checks pass?                       | Three test files pass, zero fail.                                          |
| `node compare.cjs`   | How do **fixed** and **rotating** schedules affect the same team?          | The highest score falls from 25 to 18. The team total rises from 41 to 43. |
| `node benchmark.cjs` | Does the **same search** with early exit on do less work than with it off? | Six identical results, 414,433 fewer city checks.                          |

If a command says it cannot find a file, check that your terminal is in the extracted folder containing **planner.js**. If `node` is missing, install Node.js and reopen your terminal. There is no `npm install` step.

## Try a real scheduling decision

1. Select **Reset example**. Set **First date** to December 23, 2026, **Duration** to **30 min**, and leave **Keep calls between 6 AM and 10 PM** checked.
2. Switch between **Fixed time** and **Rotation**. Each cell shows the local start time. Amber means some of the meeting falls outside that city’s preferred hours. A second date means the local day differs from the UTC date.
3. Select the comparison below the schedule to see the score for each city. Lower means less disruption.

| City                   | Preferred local hours |  Fixed | Rotation |
| ---------------------- | --------------------- | -----: | -------: |
| New York               | 08:00–17:00           |     16 |        8 |
| London                 | 09:00–19:00           |      0 |       18 |
| Tokyo                  | 08:00–18:00           |     25 |       17 |
| **Highest city score** |                       | **25** |   **18** |
| **Total**              |                       | **41** |   **43** |

The fixed schedule starts at 11:00 UTC every week. Tokyo gets four 8 PM calls. Rotation moves the last two calls to 21:30 UTC. They start at 6:30 AM the following day in Tokyo and 9:30 PM in London.

**Would your team take that trade-off?** The highest city score falls 28%, but London picks up two late calls. The largest single adjustment grows from 150 to 180 minutes. These are results for an illustrative team.

To try your own team, select a city to edit its preferred local hours, or choose **Add city**. An end time earlier than the start means an overnight window. Use one city per time zone. If there is no daytime slot, try a shorter meeting or split the group. Turn off night protection only if overnight calls are acceptable.

**Copy plan link** includes the cities, dates, hours and settings in the URL. Anyone with the link can read them. **Download calendar** saves four events in an `.ics` file. Import that file to preserve the exact UTC times. No invitations are sent.

## Improve the search

The planner searches up to 48 half-hour UTC starts per week. Across four dates that gives **5,308,416** possible rotations. Start by making the search do less work while preserving the answer.

### 1. Save a baseline before editing

Run the following in the project folder. The first command writes a local snapshot of the six scenarios, settings, outputs, runtime versions, work counts and planner hash. It refuses to overwrite an existing file. Pick a fresh filename for each experiment and keep it out of your commit.

```sh
node benchmark.cjs --save baseline.json
node benchmark.cjs --compare baseline.json
```

The second command should report identical results with zero savings. Use the same Node version, time-zone data and scenario inputs throughout the experiment.

### 2. Change one decision in the algorithm

In [planner.js](planner.js), find the inner city loop inside `visit`. The existing early exit stops when the lowest possible peak score for a partial plan is already worse than the best complete plan. Find this line.

```js
if (earlyExit && worst > best[0]) break;
```

Replace just that line with the following condition. Leave the check **after** the loop in place. It discards the losing candidate.

```js
if (earlyExit && (worst > best[0] || (worst === best[0] && lower > best[1]))) break;
```

**Why this works** — `best[0]` is the smallest peak found so far. `best[1]` is its team total. The running maximum `worst` can only increase. When the peak already ties, `lower` is the cheapest possible remaining outcome for the total, including the cost so far. If even that total loses, the remaining cities cannot rescue this candidate. Keep strict `>` comparisons. Equal scores can still win on a later tie-break.

### 3. Test the change against the saved version

```sh
node --test
node benchmark.cjs --compare baseline.json
```

The built-in demo without arguments toggles a setting in your **current** code. Use the saved snapshot to compare two **different versions** of the code.

## Did it help?

For the edit above, all six cases returned identical results. The numbers below count how often the search checked the lower bound for one city.

| Case                       |    Original |      Edited | Checks saved |
| -------------------------- | ----------: | ----------: | -----------: |
| Protected hours            |         694 |         680 |           14 |
| Pacific time zones         |      14,553 |      14,549 |            4 |
| Daylight-saving transition |      13,145 |      13,123 |           22 |
| Six cities                 |     309,602 |     307,970 |        1,632 |
| Overnight shift            |          36 |          36 |            0 |
| Shared working hours       |           0 |           0 |            0 |
| **Total**                  | **338,030** | **336,358** |    **1,672** |

For a search optimization, require all of the following.

- All tests pass. Every `identical` value is `true`. The comparison checks UTC starts, local dates and times, adjustments, city scores, peak and total for both plans.
- At least one row saves work, with no negative savings. The comparison returns a nonzero exit status if output changes or any case requires more checks. Zero savings is a tie.
- Explain why skipping work is safe, and try a new edge case outside these six examples. Add that case before saving the next baseline.

Fewer checks measure less work inside this loop. To claim faster execution, measure elapsed time separately over repeated runs on the same machine. To claim a fairer outcome, check the actual schedule with the people affected.

### Changing the fairness rule

A different scoring rule can intentionally change the answer. Decide on a success criterion before editing, such as fewer meetings outside preferred hours with no increase in the largest single shift. Save both sets of UTC starts on the same test cases. Score both with the **same** rule. Report every city that loses, even if the team average improves. Never treat an output difference as a successful speed optimization.

Use [compare.cjs](compare.cjs) to explore one team. It accepts a date, duration, a flag to allow overnight calls, and JSON output. To test another team, edit its `people` array. Times are minutes after local midnight, so 08:00 is 480.

```sh
node compare.cjs --duration 60
node compare.cjs --date 2026-03-06 --overnight --json
```

With the example team, increasing the duration to 60 minutes raises the rotating peak from 18 to 26. Changing the duration changes the problem. Hold it fixed for a code comparison.

## How it works

A city’s adjustment is the smallest shift needed to fit the entire meeting inside its preferred hours. A 20:00–20:30 meeting with preferred hours of 08:00–18:00 needs to move 150 minutes earlier. Its cost is (150 / 60)² = 6.25 points. Four such calls cost 25 points. Squaring gives larger disruptions more weight.

The solver minimizes the largest four-week city score first, then the team total. Ties favor a smaller worst single adjustment, fewer changes in UTC start, times nearer the centers of preferred windows and finally earlier UTC starts. Each city has equal weight. Disruption scores are modeling choices, not measurements of wellbeing.

| File                                                                        | Where to start                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [planner.js](planner.js)                                                    | `clock` converts local windows, `choices` builds candidate times, and `plan` ranks them. `visit` searches rotations using branch and bound.                                                                                                      |
| [planner.test.cjs](planner.test.cjs)                                        | Checks time zones, overnight windows, dates, night protection and six-city plans. A separate exhaustive search verifies peak and total across all 5,308,416 rotations for each of two three-city scenarios. It shares the clock conversion code. |
| [benchmark.cjs](benchmark.cjs) and [benchmark.test.cjs](benchmark.test.cjs) | Define the six comparison cases and check that the comparison detects changed schedules, inputs and runtime versions.                                                                                                                            |
| [calendar.js](calendar.js) and [calendar.test.cjs](calendar.test.cjs)       | Export four UTC events and check identifiers, durations, line endings and date rollover.                                                                                                                                                         |
| [app.js](app.js), [index.html](index.html) and [style.css](style.css)       | Handle city editing, plan links and the browser interface.                                                                                                                                                                                       |

Fixed time uses the same UTC start every week. Rotation can also reuse that plan. Whenever a fixed plan is feasible, an optimal rotation cannot have a higher peak. The solver drops a candidate if another start that week costs no city more and strictly helps at least one. It then uses lower bounds to skip combinations that cannot win.

### Limits and contributions

- Dates are seven days apart in UTC. The planner includes weekends and holidays. It cannot see anyone’s calendar. Time-zone changes depend on the browser’s IANA data. The solver samples offsets every six hours and locates changes to the minute.
- Preferred windows repeat daily. Equal weighting may be inappropriate for teams with different head counts or caregiving responsibilities. Confirm the proposed times with your team.
- [Report a case](https://github.com/iltutishrak/FairHoursLab/issues/new) with fictional cities or time zones, preferred hours, first UTC date, duration, night setting, expected outcome and actual result. Leave out personal schedules and identifying details.
- For a pull request, include a test, the exact change, before and after results, and any regressions. Keep local snapshots and calendar files out of the commit.

[MIT license](LICENSE)
