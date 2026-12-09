# TerminalOS — Bus Terminal Management & Dispatch (Operations Edition)

## What this application does
TerminalOS is a single-workstation browser application for managing bus trip registrations, terminal task checklists, and dispatch scheduling. It keeps the operating-system concepts visible for the academic project while presenting terminal language to everyday operators.

## Run
1. Extract `TerminalOS_Operations.zip`.
2. Open the folder.
3. Double-click `index.html` in Chrome, Edge, Firefox, or Safari.
4. No installation, database, Node.js, framework, or external library is required.

Optional local web server:
```bash
python -m http.server 8000
```
Then visit `http://localhost:8000`.

## Files
- `index.html` — pages, trip form, task board, tables, controls
- `style.css` — Responsive application styling
- `app.js` — process model, terminal operations, threads, scheduler, system calls, Time Machine, local persistence
- `README.md` — setup and operational guide

## Real-life workflow
1. Register a bus trip with bus number, destination, departure time, bay, driver, conductor, passenger count, and priority.
2. Open Terminal Operations and start/complete each task:
   - Ticket validation
   - Passenger boarding
   - Baggage handling
   - Vehicle safety inspection
3. A trip is READY only after all required terminal tasks are completed and its simulation release time is reached.
4. Choose FCFS, SJF, Priority, or Round Robin.
5. Use Start, Pause, Step, Reset, Gantt chart, metrics, and Time Machine to demonstrate dispatch scheduling.
6. The trip process reaches TERMINATED when its dispatch workload is complete.

## Real-life / OS mapping
- One scheduled departure = Process / PCB
- Trip ID = PID
- Ticket validation, boarding, baggage, inspection = Threads / TCBs
- Starting an external terminal task = `io_request()` and WAITING
- Completing all required tasks = READY
- Dispatch controller processing = CPU / RUNNING
- Switching the controller to another ready trip = Context switch
- Temporarily releasing the controller = `yield()`
- Departure dispatch completed = TERMINATED
- Bus, route, departure, bay, passenger and staff data = shared process resources
- Individual task status, thread ID, program counter and join relation = private thread resources

## Scheduling details
- FCFS: first trip to enter READY is selected first.
- SJF: READY trip with the shortest remaining dispatch workload is selected.
- Priority: lower priority number means higher priority.
- Round Robin: READY trips share the dispatch controller using the configured quantum.
- The Gantt chart displays one block per simulated CPU unit.
- CPU units and release times are educational simulation values, not actual minutes or real departure durations.
- Average waiting time is computed as turnaround minus dispatch CPU units minus time spent blocked in WAITING; turnaround is completion minus release; response is first dispatch start minus release.

## Extra features added
- Search/filter trips.
- Export trip register as CSV.
- Download and restore a JSON backup.
- Automatic local browser saving using localStorage.
- Bay occupancy overview.
- Trip checklist with start, complete, and reopen actions.
- Cancel/end trip while retaining its record; separately remove a record.
- Delay/attention view through pending operational checklists.

## Important deployment limitation
This version is a functional local browser application. Records are stored only in the current browser profile on the current device. It does not include user accounts, shared multi-terminal access, server-side database, role permissions, or live integration with ticketing, payment, GPS, or vehicle systems. Do not use it as the sole record system for a real public terminal. A production deployment needs a secured backend, database, authentication, backups, and operational validation.

## Browser storage
Data is saved under the localStorage key `terminalos.operations.v2`. Use System Log → Download Backup (JSON) to keep a backup before clearing browser data.


## Live Departure Board
The Overview page includes a departure board showing registered buses, destination, departure time, assigned bay, process/terminal status, and a schedule countdown based on the device's local clock. A passed scheduled time is shown as a reminder to confirm the actual departure; it is not automatically treated as a delay.

## CPU & Memory Monitor
The monitor displays simulated CPU utilization based on busy scheduler units divided by elapsed simulation units. Memory is an educational estimate using a simple per-process, per-thread, and per-task allocation model against a 256 MB simulated capacity. These values are not readings of the computer's actual CPU or RAM.
