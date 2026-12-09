# TerminalOS — Bus Terminal Management & Dispatch

**Browser demo:** https://launcejared-aka.github.io/terminalos/

TerminalOS is a single-workstation browser application for registering bus trips, recording terminal tasks, and demonstrating operating-system process scheduling through a bus dispatch workflow.

## Open the application

Open `index.html` in a modern browser, or visit the live demo link above after GitHub Pages has been enabled for this repository.

The complete browser application is packaged in `index.html` as a standalone page. It does not need Node.js, a framework, a database, or external libraries.

## Main features

- Register bus trips with bus number, route, scheduled departure, bay, driver, conductor, passengers, and priority.
- Remove trip records and add replacement trips.
- Track ticket validation, passenger boarding, baggage handling, and vehicle safety inspection.
- Demonstrate process states, PCB information, threads/TCBs, system calls, user/kernel mode indicator, and kernel event log.
- Compare FCFS, SJF, Priority, and Round Robin scheduling.
- Inspect the ready queue, Gantt chart, waiting/turnaround/response metrics, and scheduling decision explanations.
- Rewind and replay simulation history.
- Use the Live Departure Board and simulated CPU/memory monitor.
- Export trip records as CSV and back up/restore local data as JSON.

## OS concepts shown

| Terminal operation | OS concept |
|---|---|
| Scheduled bus trip | Process / PCB |
| Trip ID | PID |
| Terminal task | Thread / TCB |
| Starting an external task | I/O request / WAITING |
| Completing required tasks | READY |
| Dispatch processing | CPU / RUNNING |
| Changing active trip | Context switch |
| Releasing the dispatch controller | yield() |
| Dispatch process completed | TERMINATED |

## Important limitations

This is an educational simulation. The simulated CPU and memory figures are not readings from the computer's real hardware. Scheduling units are not actual minutes or travel durations. Trip records are stored in the current browser profile on the current device using localStorage; they are not shared between users or computers. It is not a production terminal-management system.

## Enable GitHub Pages

In this repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/(root)**, then click **Save**. The public site URL is:

https://launcejared-aka.github.io/terminalos/

Because this repository is public, its source files are publicly visible.
