// TerminalOS Operations Edition
// Real terminal tasks are manually started/completed; I/O is not simulated by a generic countdown.
const $ = id => document.getElementById(id);
const copy = v => JSON.parse(JSON.stringify(v));
const STORAGE_KEY = "terminalos.operations.v2";
let selectedPid = null, timer = null, toastTimer = null;

const DEFAULT_TASKS = [
  ["Ticket validation","Confirm passenger tickets and booking details.","ticket"],
  ["Passenger boarding","Record boarding completion and passenger count.","boarding"],
  ["Baggage handling","Confirm baggage loading and tagging.","baggage"],
  ["Vehicle safety inspection","Record the pre-departure vehicle check.","inspection"]
];

class TerminalModel {
  constructor(){
    this.processes=[];this.gantt=[];this.logs=[];this.history=[];this.nextPid=1;this.time=0;this.readySequence=0;this.contextSwitches=0;this.cpuBusy=0;this.currentPid=null;this.lastPid=null;this.mode="USER MODE";this.algorithm="FCFS";this.quantum=2;this.lastDecision="Register a trip and complete its terminal tasks to begin.";this.load();
    if(!this.logs.length)this.log("TerminalOS operations workstation initialized.");
    if(!this.history.length)this.saveSnapshot();
  }
  log(message){this.logs.push(`[SIM ${this.time}] ${message}`);if(this.logs.length>600)this.logs.shift();}
  find(pid){return this.processes.find(p=>p.pid===pid);}
  saveLocal(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(this.exportData()));}catch(e){console.warn("Local save unavailable",e);}}
  exportData(){return {version:2,processes:this.processes,gantt:this.gantt,logs:this.logs,history:this.history,nextPid:this.nextPid,time:this.time,readySequence:this.readySequence,contextSwitches:this.contextSwitches,cpuBusy:this.cpuBusy,currentPid:this.currentPid,lastPid:this.lastPid,algorithm:this.algorithm,quantum:this.quantum,lastDecision:this.lastDecision};}
  load(){try{const d=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");if(!d||d.version!==2)return;Object.assign(this,d);this.mode="USER MODE";}catch(e){console.warn("Could not restore local data",e);}}
  saveSnapshot(){this.history.push({time:this.time,processes:copy(this.processes),gantt:copy(this.gantt),logs:[...this.logs],currentPid:this.currentPid,lastPid:this.lastPid,contextSwitches:this.contextSwitches,cpuBusy:this.cpuBusy,readySequence:this.readySequence,lastDecision:this.lastDecision});if(this.history.length>1200)this.history.shift();this.saveLocal();}
  call(name,fn){this.mode="KERNEL MODE";this.log(`USER MODE -> KERNEL MODE: ${name}`);try{fn();}finally{this.mode="USER MODE";this.log("KERNEL MODE -> USER MODE.");this.saveSnapshot();}}
  resetTimeline(note="Scheduler timeline reset. Existing trip details and completed terminal checks were kept."){
    this.currentPid=null;this.lastPid=null;this.time=0;this.readySequence=0;this.contextSwitches=0;this.cpuBusy=0;this.gantt=[];
    this.processes.forEach(p=>{p.remaining=p.cpu;p.completion=-1;p.firstStart=-1;p.readyOrder=0;p.quantumRemaining=0;p.blockedUnits=0;p.regs={pc:0,ax:p.cpu,bx:p.priority};p.state=this.initialState(p);});
    this.history=[];this.lastDecision=note;this.log(note);this.saveSnapshot();
  }
  initialState(p){if(p.cancelled)return "TERMINATED";return "NEW";}
  makeThread(pid,name,kind="custom",work=1,n=1){return {id:`${pid}-TH${String(n).padStart(2,"0")}`,name,kind,state:"WAITING",workRemaining:work,programCounter:0,joinRequested:false,waitingFor:null,status:"PENDING"};}
  createProcess(data,parent="ROOT"){
    if(!data.bus||!data.route)throw Error("Bus number and destination are required.");
    if(this.processes.some(p=>p.bus.toLowerCase()===data.bus.toLowerCase()&&p.departure===data.departure&&p.state!=="TERMINATED"))throw Error("That bus already has an active trip at this departure time.");
    if(!parent||parent==="ROOT"||!this.find(parent))parent="ROOT";
    const pid=`P${String(this.nextPid++).padStart(3,"0")}`;
    const tasks=DEFAULT_TASKS.map((a,i)=>({id:`${pid}-TASK${i+1}`,name:a[0],description:a[1],kind:a[2],status:"PENDING",startedAt:null,completedAt:null}));
    const p={pid,parent,bus:data.bus,route:data.route,departure:data.departure,bay:data.bay,driver:data.driver,conductor:data.conductor,passengers:data.passengers,priority:data.priority,releaseAt:data.releaseAt,cpu:data.cpu,remaining:data.cpu,completion:-1,firstStart:-1,readyOrder:0,quantumRemaining:0,blockedUnits:0,cancelled:false,state:"NEW",regs:{pc:0,ax:data.cpu,bx:data.priority},tasks,threads:tasks.map((t,i)=>this.makeThread(pid,t.name,t.kind,1,i+1)),nextThread:tasks.length+1};
    this.call("create_process()",()=>{this.processes.push(p);p.state=this.initialState(p);this.log(`Registered ${p.bus} to ${p.route}, departure ${p.departure}, bay ${p.bay}. Created process ${pid}.`);});
    if(this.time>0||this.gantt.length)this.resetTimeline("Trip list changed. Scheduler timeline reset; terminal checklist records were preserved.");
    return p;
  }
  remove(pid){const p=this.find(pid);if(!p)return false;this.processes.forEach(c=>{if(c.parent===pid)c.parent="ROOT";});this.processes=this.processes.filter(x=>x.pid!==pid);if(this.currentPid===pid)this.currentPid=null;this.resetTimeline(`Removed ${p.bus} (${p.route}) and deleted process ${pid} and its task threads.`);return true;}
  terminate(pid){const p=this.find(pid);if(!p||p.state==="TERMINATED")return;this.call("terminate_process()",()=>{p.cancelled=true;p.state="TERMINATED";p.remaining=0;p.completion=this.time;p.tasks.forEach(t=>{if(t.status!=="COMPLETED")t.status="CANCELLED";});p.threads.forEach(t=>t.state="TERMINATED");if(this.currentPid===pid)this.currentPid=null;this.log(`Trip ${p.bus} was ended/cancelled. Process ${pid} remains in the register.`);});}
  createThread(pid,name){const p=this.find(pid);if(!p||p.state==="TERMINATED")throw Error("Select an active trip first.");if(!name.trim())throw Error("Enter a task name.");this.call("create_thread()",()=>{const t=this.makeThread(pid,name.trim(),"custom",1,p.nextThread++);p.threads.push(t);p.tasks.push({id:t.id,name:t.name,description:"Additional staff-defined terminal task.",kind:"custom",status:"PENDING",startedAt:null,completedAt:null});p.state="WAITING";if(this.currentPid===pid)this.currentPid=null;this.log(`Created task thread ${t.id}: ${t.name}.`);});}
  joinThread(pid,tid){const p=this.find(pid),target=p?.threads.find(t=>t.id===tid);if(!p||!target)throw Error("Select a valid thread.");this.call("join_thread()",()=>{if(target.state==="TERMINATED"){this.log(`${tid} has already completed; no join wait was needed.`);return;}p.threads.filter(t=>t.id!==tid&&t.state!=="TERMINATED").forEach(t=>{t.state="WAITING";t.waitingFor=tid;t.joinRequested=true;});target.joinRequested=true;p.state="WAITING";if(this.currentPid===pid)this.currentPid=null;this.log(`join_thread(): related threads in ${pid} are waiting for ${tid}.`);});}
  startTask(pid,taskId){const p=this.find(pid),task=p?.tasks.find(t=>t.id===taskId);if(!p||!task)throw Error("Select a valid terminal task.");if(p.state==="TERMINATED")throw Error("This trip has already been ended.");if(task.status==="COMPLETED")throw Error("This task is already complete.");if(task.status==="IN PROGRESS")throw Error("This task is already in progress.");const linkedThread=p.threads.find(t=>t.id===task.id);if(linkedThread?.waitingFor)throw Error(`This task is joined to ${linkedThread.waitingFor}. Complete that task first.`);this.call("io_request()",()=>{task.status="IN PROGRESS";task.startedAt=this.time;const thread=p.threads.find(t=>t.id===task.id);if(thread)thread.state="RUNNING";p.state="WAITING";if(this.currentPid===pid)this.currentPid=null;this.log(`${p.bus}: started external terminal operation "${task.name}". Process ${pid} is WAITING for the operation.`);});}
  completeTask(pid,taskId){const p=this.find(pid),task=p?.tasks.find(t=>t.id===taskId);if(!p||!task)throw Error("Select a valid terminal task.");if(task.status==="COMPLETED")throw Error("This task is already complete.");if(task.status==="CANCELLED")throw Error("This task belongs to a cancelled trip.");this.call("complete_io()",()=>{task.status="COMPLETED";task.completedAt=this.time;const thread=p.threads.find(t=>t.id===task.id);if(thread){thread.state="TERMINATED";thread.status="COMPLETED";thread.workRemaining=0;thread.programCounter++;}p.threads.forEach(t=>{if(t.waitingFor===task.id){t.state="READY";t.waitingFor=null;t.joinRequested=false;}});this.log(`${p.bus}: completed "${task.name}".`);this.refreshReadiness(p);});}
  completeAllThreads(pid){const p=this.find(pid);if(!p)throw Error("Select a valid trip first.");if(p.state==="TERMINATED")throw Error("This trip has already been ended.");const pending=p.tasks.filter(t=>t.status!=="COMPLETED"&&t.status!=="CANCELLED");if(!pending.length){this.log(`${p.bus}: all terminal tasks are already complete.`);this.saveSnapshot();return 0;}this.call("complete_all_threads()",()=>{pending.forEach(task=>{task.status="COMPLETED";task.completedAt=this.time;if(task.startedAt===null)task.startedAt=this.time;const thread=p.threads.find(t=>t.id===task.id);if(thread){thread.state="TERMINATED";thread.status="COMPLETED";thread.workRemaining=0;thread.programCounter++;thread.waitingFor=null;thread.joinRequested=false;}});p.threads.forEach(t=>{if(t.waitingFor&&p.threads.some(target=>target.id===t.waitingFor&&target.state==="TERMINATED")){t.waitingFor=null;t.joinRequested=false;if(t.state!=="TERMINATED")t.state="READY";}});this.log(`${p.bus}: marked all ${pending.length} unfinished terminal tasks/threads as complete.`);this.refreshReadiness(p);});return pending.length;}
  refreshReadiness(p){if(p.state==="TERMINATED")return;if(p.releaseAt>this.time){p.state="NEW";return;}if(p.tasks.every(t=>t.status==="COMPLETED")){p.state="READY";p.readyOrder=this.readySequence++;this.log(`${p.pid} has cleared all terminal checks and entered READY.`);}else{p.state="WAITING";}}
  yield(){this.call("yield()",()=>{const p=this.currentPid?this.find(this.currentPid):null;if(p&&p.state==="RUNNING"){p.state="READY";p.readyOrder=this.readySequence++;p.quantumRemaining=0;this.log(`${p.pid} yielded the dispatch controller and returned to READY.`);this.currentPid=null;}else this.log("yield(): no trip was currently using the dispatch controller.");});}
  ready(){const list=this.processes.filter(p=>p.state==="READY");list.sort((a,b)=>this.algorithm==="SJF"?a.remaining-b.remaining||a.readyOrder-b.readyOrder:this.algorithm==="PRIORITY"?a.priority-b.priority||a.readyOrder-b.readyOrder:a.readyOrder-b.readyOrder);return list;}
  choose(){const p=this.ready()[0];if(!p)return null;const ready=this.ready();let reason="";if(this.algorithm==="FCFS")reason="FCFS chose the trip that entered the dispatch-ready queue first.";else if(this.algorithm==="SJF")reason="SJF chose the trip with the smallest remaining dispatch workload.";else if(this.algorithm==="PRIORITY")reason="Priority chose the trip with the highest priority (the lowest priority number).";else reason="Round Robin chose the first trip in the ready queue and gives it the configured time quantum.";this.lastDecision=`${p.bus} (${p.pid}) selected. ${reason}`;this.lastDecisionDetail=`Algorithm: ${this.algorithm}. READY processes considered: ${ready.map(x=>`${x.pid} (${x.bus}) — ${x.remaining} CPU units remaining, priority ${x.priority}`).join("; ")}. ${p.bus} was selected because it best matched the ${this.algorithm} selection rule.`;return p;}
  step(){
    if(!this.processes.length||this.done())return false;
    this.processes.forEach(p=>{if(p.state==="NEW"&&p.releaseAt<=this.time)this.refreshReadiness(p);if(p.state==="WAITING")p.blockedUnits++;});
    let running=this.currentPid?this.find(this.currentPid):null;if(!running||running.state!=="RUNNING"){this.currentPid=null;running=this.choose();}
    if(!running){this.gantt.push({start:this.time,end:this.time+1,pid:"IDLE",bus:"No cleared trip",reason:"No trip is READY. Complete its terminal checklist or wait for its release time.",decisionDetail:"The CPU has no eligible process to run. A process must reach its release time and finish all required terminal/I/O tasks before it can enter the READY queue."});this.log("Dispatch controller idle: no trip has cleared all required terminal operations.");this.time++;this.saveSnapshot();return !this.done();}
    if(running.pid!==this.lastPid){if(this.lastPid){this.contextSwitches++;this.log(`Context switch: ${this.lastPid} -> ${running.pid}.`);}else this.log(`Dispatch controller assigned to ${running.pid}.`);this.lastPid=running.pid;}
    running.state="RUNNING";if(running.firstStart<0)running.firstStart=this.time;if(this.algorithm==="ROUND_ROBIN"&&running.quantumRemaining<=0)running.quantumRemaining=this.quantum;
    const reason=this.lastDecision;running.remaining--;running.regs.pc++;running.regs.ax=running.remaining;running.regs.bx=running.priority;this.cpuBusy++;if(this.algorithm==="ROUND_ROBIN")running.quantumRemaining--;
    if(running.remaining<=0){running.remaining=0;running.state="TERMINATED";running.completion=this.time+1;running.threads.forEach(t=>{if(t.state!=="TERMINATED")t.state="TERMINATED";});this.log(`${running.bus} departure dispatch completed. Process ${running.pid} TERMINATED.`);this.currentPid=null;}
    else if(this.algorithm==="ROUND_ROBIN"&&running.quantumRemaining<=0){running.state="READY";running.readyOrder=this.readySequence++;this.log(`${running.pid} used its time quantum and returned to READY.`);this.currentPid=null;}
    else{running.state="RUNNING";this.currentPid=running.pid;}
    this.gantt.push({start:this.time,end:this.time+1,pid:running.pid,bus:running.bus,reason,decisionDetail:this.lastDecisionDetail||reason,algorithm:this.algorithm});this.time++;this.saveSnapshot();return !this.done();
  }
  done(){return this.processes.length>0&&this.processes.every(p=>p.state==="TERMINATED"||p.cancelled);}
  waitingTime(p){return p.completion<0?0:Math.max(0,p.completion-p.releaseAt-p.cpu-p.blockedUnits);}
  turnaround(p){return p.completion<0?0:p.completion-p.releaseAt;}
  response(p){return p.firstStart<0?0:p.firstStart-p.releaseAt;}
  average(fn){const done=this.processes.filter(p=>p.completion>=0&&!p.cancelled);return done.length?done.reduce((s,p)=>s+fn(p),0)/done.length:0;}
  rewind(index){const s=this.history[index];if(!s)return;this.time=s.time;this.processes=copy(s.processes);this.gantt=copy(s.gantt);this.logs=[...s.logs];this.currentPid=s.currentPid;this.lastPid=s.lastPid;this.contextSwitches=s.contextSwitches;this.cpuBusy=s.cpuBusy;this.readySequence=s.readySequence;this.lastDecision=`Restored simulation to time unit ${this.time}. Replay from this point to continue.`;this.mode="USER MODE";this.history=this.history.slice(0,index+1);this.saveLocal();}
  loadSamples(){
    this.processes=[];this.nextPid=1;
    // Five sample trip slots, each with three possible data variations.
    // One option is selected randomly from each slot every time Load a Sample is used.
    const sampleSets=[
      [
        ["BUS-101","Manila – PITX","08:00","Bay 1","D. Santos",42,1,0,4],
        ["BUS-118","Quezon City","08:15","Bay 1","R. Mendoza",38,2,0,3],
        ["BUS-126","Makati – One Ayala","08:20","Bay 1","L. Flores",45,1,1,5]
      ],
      [
        ["BUS-202","Tagaytay","08:30","Bay 2","M. Reyes",35,2,0,3],
        ["BUS-214","Nasugbu","08:45","Bay 2","C. Villanueva",31,1,0,4],
        ["BUS-229","Silang","09:00","Bay 2","P. Ramos",40,3,1,2]
      ],
      [
        ["BUS-303","Batangas","09:00","Bay 3","A. Cruz",48,3,0,5],
        ["BUS-317","Lipa City","09:15","Bay 3","E. Navarro",44,2,0,4],
        ["BUS-325","Lucena","09:30","Bay 3","T. Mendoza",52,1,1,3]
      ],
      [
        ["BUS-404","Baguio","09:30","Bay 4","J. Garcia",40,2,1,3],
        ["BUS-416","Dagupan","09:45","Bay 4","N. Castillo",36,3,0,5],
        ["BUS-428","La Union","10:00","Bay 4","F. Bautista",46,1,1,4]
      ],
      [
        ["BUS-505","Cavite City","10:00","Bay 5","S. Aquino",33,1,0,2],
        ["BUS-519","Dasmariñas","10:15","Bay 5","B. Torres",39,2,0,4],
        ["BUS-527","Trece Martires","10:30","Bay 5","G. Dela Cruz",41,3,1,3]
      ]
    ];
    const samples=sampleSets.map(options=>options[Math.floor(Math.random()*options.length)]);
    samples.forEach(s=>this.createProcess({bus:s[0],route:s[1],departure:s[2],bay:s[3],driver:s[4],conductor:"Terminal Staff",passengers:s[5],priority:s[6],releaseAt:s[7],cpu:s[8]}));
    this.resetTimeline("Five randomized demo trips loaded. Each sample slot randomly selected one of three trip variations. Complete their terminal tasks to make them dispatch-ready.");
  }
}
const model=new TerminalModel();
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function notify(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3000);}
function stop(){if(timer){clearInterval(timer);timer=null;}}
function run(fn){try{fn();render();}catch(e){notify(e.message);}}
function selected(){return model.find(selectedPid);}
function go(page){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.page===page));document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===page));}
function stateText(s){return ({NEW:"Registered",READY:"Ready to dispatch",RUNNING:"Dispatch processing",WAITING:"Needs terminal tasks",TERMINATED:"Departed / ended"})[s]||s;}
function render(){
  $("modeBadge").textContent=model.mode;$("modeBadge").classList.toggle("kernel",model.mode==="KERNEL MODE");$("timeValue").textContent=model.time;
  $("metricTotal").textContent=model.processes.length;$("metricWaiting").textContent=model.processes.filter(p=>p.state==="WAITING"||p.state==="NEW").length;$("metricReady").textContent=model.processes.filter(p=>p.state==="READY"||p.state==="RUNNING").length;$("metricDone").textContent=model.processes.filter(p=>p.state==="TERMINATED").length;
  renderDashboard();renderLiveWidgets();renderTrips();renderOperations();renderThreads();renderScheduler();
  $("kernelLog").textContent=model.logs.join("\n");$("kernelLog").scrollTop=$("kernelLog").scrollHeight;
}
function formatDeparture(departure){
  if(!/^\\d{2}:\\d{2}$/.test(departure||""))return "—";
  const [h,m]=departure.split(":").map(Number);
  const now=new Date();
  const target=new Date(now.getFullYear(),now.getMonth(),now.getDate(),h,m,0,0);
  let diff=Math.round((target-now)/60000);
  if(diff < -720) diff += 1440;
  if(diff > 720) diff -= 1440;
  if(diff>1)return `In ${diff} min`;
  if(diff===1)return "In 1 min";
  if(diff===0)return "Due now";
  return `${Math.abs(diff)} min past`;
}
function departureStatus(p){
  if(p.cancelled)return ["Cancelled / ended","status-WAITING"];
  if(p.state==="TERMINATED")return ["Departed","status-TERMINATED"];
  if(p.state==="RUNNING")return ["Dispatching","status-RUNNING"];
  if(p.state==="READY")return ["Ready to depart","status-READY"];
  if(p.state==="WAITING")return ["Preparing","status-WAITING"];
  return ["Scheduled","status-NEW"];
}
function renderLiveWidgets(){
  const now=new Date();
  $("boardClock").textContent=`LOCAL ${now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
  const departures=[...model.processes].sort((a,b)=>(a.departure||"").localeCompare(b.departure||""));
  $("departureBoard").innerHTML=departures.length?departures.map(p=>{
    const [label,cls]=departureStatus(p);
    const schedule=p.state==="TERMINATED"||p.cancelled?label:formatDeparture(p.departure);
    return `<tr><td><b>${esc(p.departure||"—")}</b></td><td><b>${esc(p.bus)}</b><br><small>${esc(p.route)}</small></td><td>${esc(p.bay||"Unassigned")}</td><td><span class="status-label ${cls}">${label}</span></td><td>${esc(schedule)}</td></tr>`;
  }).join(""):'<tr><td colspan="5" class="empty-cell">No departures registered. Add a bus trip to populate this board.</td></tr>';
  const elapsed=Math.max(0,model.time);
  const cpuPct=elapsed?Math.min(100,Math.round((model.cpuBusy/elapsed)*100)):0;
  const processes=model.processes.length;
  const threads=model.processes.reduce((n,p)=>n+(p.threads?.length||0),0);
  const tasks=model.processes.reduce((n,p)=>n+(p.tasks?.length||0),0);
  // Educational allocation model: fixed process overhead plus small per-thread and per-task allocations.
  const memoryMb=processes*4+threads*0.5+tasks*0.25;
  const memoryPct=Math.min(100,(memoryMb/256)*100);
  const active=model.currentPid?model.find(model.currentPid):null;
  $("cpuPercent").textContent=`${cpuPct}%`;
  $("cpuBar").style.width=`${cpuPct}%`;
  $("cpuState").textContent=active?`Running ${active.bus} (${active.pid})`:"CPU idle / no active process";
  $("cpuTicks").textContent=`${model.cpuBusy} / ${elapsed} busy units`;
  $("memoryValue").textContent=`${memoryMb.toFixed(1)} / 256 MB`;
  $("memoryBar").style.width=`${memoryPct}%`;
  $("memoryParts").textContent=`${processes} processes · ${threads} threads · ${tasks} tasks`;
}
function renderDashboard(){
  const bays=["Bay 1","Bay 2","Bay 3","Bay 4","Bay 5"];
  $("bayGrid").innerHTML=bays.map(b=>{const p=model.processes.find(x=>x.bay===b&&x.state!=="TERMINATED");return `<div class="bay-card ${p?"occupied":""}"><span class="bay-name">${b.toUpperCase()}</span>${p?`<strong>${esc(p.bus)}</strong><small>${esc(p.route)}</small><div class="bay-state">${esc(stateText(p.state))}</div>`:`<strong>AVAILABLE</strong><small>No trip assigned</small>`}</div>`;}).join("");
  const active=[...model.processes].filter(p=>p.state!=="TERMINATED").sort((a,b)=>a.departure.localeCompare(b.departure));
  $("activityList").innerHTML=active.length?active.slice(0,7).map(p=>`<div class="activity-item"><span class="activity-time">${esc(p.departure)}</span><div><b>${esc(p.bus)} · ${esc(p.route)}</b><small>${esc(p.bay)} · ${p.tasks.filter(t=>t.status==="COMPLETED").length}/${p.tasks.length} checks complete</small></div><span class="status-label status-${p.state}">${esc(stateText(p.state))}</span></div>`).join(""):'<p class="hint">No trips registered. Add a trip to start using the terminal desk.</p>';
  const counts=["NEW","READY","RUNNING","WAITING","TERMINATED"].map(s=>[s,model.processes.filter(p=>p.state===s).length]);
  $("osCards").innerHTML=counts.map(([s,n])=>`<div class="os-state-card"><span>${s}</span><b>${n}</b></div>`).join("");
  $("dashboardQueue").innerHTML=model.ready().map(p=>`<span class="queue-chip">${p.pid} · ${esc(p.bus)}</span>`).join("")||'<span class="hint">No cleared trips in the ready queue.</span>';
  $("stateSummary").innerHTML=counts.map(([s,n])=>`<div><span class="state-pill state-${s}">${s}</span><b>${n}</b></div>`).join("");
}
function renderTrips(){
  const q=$("tripSearch").value.trim().toLowerCase();
  const rows=model.processes.filter(p=>[p.pid,p.bus,p.route,p.driver,p.bay].join(" ").toLowerCase().includes(q));
  $("tripRows").innerHTML=rows.map(p=>`<tr data-pid="${p.pid}" class="${p.pid===selectedPid?"selected":""}"><td><b class="pid">${p.pid}</b><br><small>${p.parent==="ROOT"?"Main trip":`Parent: ${p.parent}`}</small></td><td>${esc(p.bus)}</td><td>${esc(p.route)}</td><td>${esc(p.departure)}</td><td>${esc(p.bay)}</td><td>${esc(p.driver||"—")}</td><td>${p.passengers}</td><td>${p.priority}</td><td>${p.releaseAt}</td><td>${p.cpu}</td><td>${p.remaining}</td><td>${p.regs.pc}</td><td>${p.regs.ax}</td><td>${p.regs.bx}</td><td><span class="state-pill state-${p.state}">${esc(p.state)}</span></td></tr>`).join("")||'<tr><td colspan="10" class="empty-cell">No matching trips found.</td></tr>';
  const p=selected();$("selectedTripHint").textContent=p?`Selected: ${p.pid} · ${p.bus} · ${p.route}`:"No trip selected.";
  $("parent").innerHTML='<option value="ROOT">No parent / Main trip</option>'+model.processes.filter(p=>p.state!=="TERMINATED").map(p=>`<option value="${p.pid}">${p.pid} — ${esc(p.bus)}</option>`).join("");
}
function renderOperations(){
  const select=$("operationTrip"),old=select.value;select.innerHTML=model.processes.map(p=>`<option value="${p.pid}">${p.pid} — ${esc(p.bus)} / ${esc(p.route)}</option>`).join("")||'<option value="">No trips registered</option>';if(model.find(old))select.value=old;else if(selectedPid&&model.find(selectedPid))select.value=selectedPid;
  const p=model.find(select.value);if(!p){$("operationSummary").textContent="Register a trip first.";$("operationCards").innerHTML='<p class="hint">No terminal operations to show.</p>';return;}
  $("operationSummary").textContent=`${p.bus} · ${p.route} · Departure ${p.departure} · ${p.bay} · ${p.tasks.filter(t=>t.status==="COMPLETED").length}/${p.tasks.length} tasks completed`;
  $("operationCards").innerHTML=p.tasks.map(t=>`<article class="operation-card ${t.status==="COMPLETED"?"done":t.status==="IN PROGRESS"?"inprogress":""}"><div class="operation-head"><div><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p></div><span class="status-label ${t.status==="COMPLETED"?"status-READY":t.status==="IN PROGRESS"?"status-WAITING":""}">${esc(t.status)}</span></div><div class="operation-actions">${t.status==="PENDING"?`<button class="xp-btn" data-task-action="start" data-task="${t.id}">Start task</button>`:""}${t.status!=="COMPLETED"&&t.status!=="CANCELLED"?`<button class="xp-btn primary" data-task-action="complete" data-task="${t.id}">Mark complete</button>`:""}${t.status==="COMPLETED"?`<button class="xp-btn" data-task-action="reopen" data-task="${t.id}">Reopen task</button>`:""}</div></article>`).join("");
}
function renderThreads(){
  const select=$("threadTrip"),old=select.value;select.innerHTML=model.processes.map(p=>`<option value="${p.pid}">${p.pid} — ${esc(p.bus)}</option>`).join("")||'<option value="">No trips</option>';if(model.find(old))select.value=old;else if(selectedPid&&model.find(selectedPid))select.value=selectedPid;
  const p=model.find(select.value);$("threadRows").innerHTML=p?p.threads.map(t=>`<tr><td>${p.pid}</td><td>${t.id}</td><td>${esc(t.name)}</td><td><span class="state-pill state-${t.state}">${t.state}</span></td><td>${t.workRemaining}</td><td>${t.programCounter}</td><td>${t.joinRequested?"YES":"NO"}</td></tr>`).join(""):'<tr><td colspan="7">Select or register a trip.</td></tr>';
  $("joinTarget").innerHTML=p?p.threads.map(t=>`<option value="${t.id}">${t.id} — ${esc(t.name)}</option>`).join(""):"";
}
function renderScheduler(){
  $("gantt").innerHTML=model.gantt.map((g,i)=>`<button class="gantt-block ${g.pid==="IDLE"?"idle":""}" data-gantt="${i}" title="${esc(g.reason)}" aria-label="Time ${g.start}: ${esc(g.bus||g.pid)}. ${esc(g.reason)}"><b>${esc(g.bus||g.pid)}</b><span>${g.start}–${g.end}</span></button>`).join("")||'<span class="hint">No dispatch activity yet. Complete terminal tasks, then press Start or Step.</span>';
  const ready=model.ready();
  const waiting=model.processes.filter(p=>p.state==="WAITING"||p.state==="NEW").sort((a,b)=>(a.state==="WAITING"?0:1)-(b.state==="WAITING"?0:1)||a.releaseAt-b.releaseAt);
  $("readyCount").textContent=`${ready.length} READY`;
  $("readyQueue").innerHTML=ready.map(p=>{
    const done=p.tasks.filter(t=>t.status==="COMPLETED").length;
    return `<article class="queue-card ready-card"><div class="queue-card-top"><b>${esc(p.pid)} · ${esc(p.bus)}</b><span class="state-pill state-READY">READY</span></div><div class="queue-route">${esc(p.route)}</div><div class="queue-meta"><span>CPU remaining: <b>${p.remaining}</b></span><span>Priority: <b>${p.priority}</b></span><span>Checks: <b>${done}/${p.tasks.length}</b></span></div></article>`;
  }).join("")||'<div class="queue-empty">No trips are ready yet. Finish all required terminal tasks and reach the release time.</div>';
  $("waitingCount").textContent=`${waiting.length} IN QUEUE`;
  $("waitingQueue").innerHTML=waiting.map(p=>{
    const done=p.tasks.filter(t=>t.status==="COMPLETED").length;
    const pending=p.tasks.filter(t=>t.status!=="COMPLETED"&&t.status!=="CANCELLED");
    const scheduled=p.state==="NEW";
    const detail=scheduled?`Release at simulation time ${p.releaseAt}`:pending.length?`Pending: ${pending.map(t=>t.name).join(", ")}`:"Waiting for terminal operation";
    return `<article class="queue-card waiting-card"><div class="queue-card-top"><b>${esc(p.pid)} · ${esc(p.bus)}</b><span class="state-pill state-${p.state}">${scheduled?"SCHEDULED":"WAITING"}</span></div><div class="queue-route">${esc(p.route)}</div><div class="queue-detail">${esc(detail)}</div><div class="queue-meta"><span>Checks: <b>${done}/${p.tasks.length}</b></span><span>Release: <b>${p.releaseAt}</b></span><span>CPU: <b>${p.remaining}</b></span></div></article>`;
  }).join("")||'<div class="queue-empty">No trips are waiting. New trips will appear here if terminal tasks are pending or their release time has not arrived.</div>';
  $("switchCount").textContent=`Context switches: ${model.contextSwitches}`;$("decision").textContent=model.lastDecision;$("decisionDetails").textContent=model.lastDecisionDetail||"A trip enters the ready queue only after its terminal checklist is complete.";
  $("avgWaiting").textContent=model.average(p=>model.waitingTime(p)).toFixed(2);$("avgTurnaround").textContent=model.average(p=>model.turnaround(p)).toFixed(2);$("avgResponse").textContent=model.average(p=>model.response(p)).toFixed(2);
  $("cpuStatus").textContent=model.currentPid?`Processing ${model.currentPid}`:model.done()?"All trips processed":"Dispatch controller available";
  $("historySlider").max=Math.max(0,model.history.length-1);$("historySlider").value=Math.max(0,model.history.length-1);$("historyLabel").textContent=`Time ${model.time} · ${model.history.length} saved states`;
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
$("viewToggle").addEventListener("click",()=>{const story=!$("storyDashboard").classList.contains("hidden");$("storyDashboard").classList.toggle("hidden",story);$("osDashboard").classList.toggle("hidden",!story);$("viewToggle").textContent=story?"Switch to Story View":"Switch to OS View";});
$("tripForm").addEventListener("submit",e=>{e.preventDefault();stop();try{const p=model.createProcess({bus:$("busNo").value.trim(),route:$("route").value.trim(),departure:$("departure").value,bay:$("bay").value,driver:$("driver").value.trim(),conductor:$("conductor").value.trim(),passengers:Number($("passengers").value),priority:Number($("priority").value),releaseAt:Number($("arrival").value),cpu:Number($("cpuBurst").value)},$("parent").value);selectedPid=p.pid;e.target.reset();$("departure").value="08:30";$("passengers").value="0";$("priority").value="2";$("arrival").value="0";$("cpuBurst").value="3";render();notify(`${p.bus} registered as ${p.pid}. Complete the terminal checklist before dispatch.`);}catch(err){notify(err.message);}});
$("sampleTrips").addEventListener("click",()=>{if(model.processes.length&&!confirm("Load demo trips? This replaces all currently registered trips."))return;stop();model.loadSamples();selectedPid=null;render();notify("5 randomized demo trips loaded. Each trip was selected from 3 possible variations.");});
$("tripRows").addEventListener("click",e=>{const tr=e.target.closest("tr[data-pid]");if(!tr)return;selectedPid=tr.dataset.pid;renderTrips();});
$("tripSearch").addEventListener("input",renderTrips);
$("removeTrip").addEventListener("click",()=>{const p=selected();if(!p)return notify("Select a trip first.");if(!confirm(`Permanently remove ${p.bus} (${p.pid}) and its task records?`))return;stop();model.remove(p.pid);selectedPid=null;render();notify("Trip record removed.");});
$("endTrip").addEventListener("click",()=>{const p=selected();if(!p)return notify("Select a trip first.");if(!confirm(`End or cancel ${p.bus}? Its record will remain in the register.`))return;stop();run(()=>model.terminate(p.pid));});
$("makeChild").addEventListener("click",()=>{const p=selected();if(!p)return notify("Select a parent trip first.");$("parent").value=p.pid;$("busNo").focus();go("trips");notify(`Parent trip set to ${p.pid}. Enter the child trip details above.`);});
$("operationTrip").addEventListener("change",renderOperations);
$("operationCards").addEventListener("click",e=>{const btn=e.target.closest("[data-task-action]");if(!btn)return;stop();const p=model.find($("operationTrip").value),task=p?.tasks.find(t=>t.id===btn.dataset.task);if(!p||!task)return;run(()=>{if(btn.dataset.taskAction==="start")model.startTask(p.pid,task.id);else if(btn.dataset.taskAction==="complete")model.completeTask(p.pid,task.id);else if(btn.dataset.taskAction==="reopen"){task.status="PENDING";task.startedAt=null;task.completedAt=null;const th=p.threads.find(t=>t.id===task.id);if(th){th.state="WAITING";th.status="PENDING";th.workRemaining=1;}p.state="WAITING";model.log(`${p.bus}: reopened terminal task "${task.name}". Trip returned to WAITING.`);model.saveSnapshot();}});});
$("threadTrip").addEventListener("change",renderThreads);
$("addThread").addEventListener("click",()=>{const pid=$("threadTrip").value,name=$("newThreadName").value.trim();if(!pid)return notify("Register a trip first.");run(()=>model.createThread(pid,name));$("newThreadName").value="";});
$("joinThread").addEventListener("click",()=>{const pid=$("threadTrip").value,tid=$("joinTarget").value;if(!pid||!tid)return notify("Select a trip and thread.");stop();run(()=>model.joinThread(pid,tid));});
$("completeAllThreads").addEventListener("click",()=>{const pid=$("threadTrip").value,p=model.find(pid);if(!p)return notify("Select a trip first.");if(p.state==="TERMINATED")return notify("This trip has already been ended.");const count=p.tasks.filter(t=>t.status!=="COMPLETED"&&t.status!=="CANCELLED").length;if(!count)return notify("All terminal tasks are already complete.");if(!confirm(`Mark all ${count} unfinished tasks for ${p.bus} as complete?`))return;stop();run(()=>{const completed=model.completeAllThreads(pid);notify(`${completed} tasks/threads marked complete. Trip readiness has been checked.`);});});
$("algorithm").addEventListener("change",()=>{if(timer)return;model.algorithm=$("algorithm").value;model.saveLocal();});
function settings(){const q=Number($("quantum").value);if(!Number.isInteger(q)||q<1){notify("Round Robin quantum must be a positive whole number.");return false;}model.algorithm=$("algorithm").value;model.quantum=q;model.saveLocal();return true;}
$("start").addEventListener("click",()=>{if(!settings())return;if(!model.processes.length)return notify("Register or load trips first.");if(model.done())return notify("All trips are processed. Press Reset to run the schedule again.");if(!model.ready().length&&!model.processes.some(p=>p.state==="NEW"&&p.releaseAt>model.time))return notify("No trip is ready for dispatch. Complete the required terminal checklist tasks first.");if(timer)return;timer=setInterval(()=>{const more=model.step();render();if(!more)stop();},850);});
$("pause").addEventListener("click",stop);
$("step").addEventListener("click",()=>{stop();if(!settings())return;model.step();render();});
$("yieldCPU").addEventListener("click",()=>{stop();run(()=>model.yield());});
$("reset").addEventListener("click",()=>{stop();model.resetTimeline();render();});
$("historySlider").addEventListener("input",()=>{const s=model.history[+$("historySlider").value];if(s)$("historyLabel").textContent=`Selected time ${s.time} — press Rewind to restore`;});
$("rewind").addEventListener("click",()=>{stop();model.rewind(+$("historySlider").value);render();});
$("replay").addEventListener("click",()=>$("start").click());
$("gantt").addEventListener("click",e=>{const btn=e.target.closest("[data-gantt]");if(!btn)return;const g=model.gantt[+btn.dataset.gantt];$("decision").textContent=g.pid==="IDLE"?`At time ${g.start}, the CPU was idle.`:`At time ${g.start}, ${g.bus||g.pid} used the CPU.`; $("decisionDetails").textContent=`${g.reason} ${g.decisionDetail||""}`;});
$("clearLog").addEventListener("click",()=>{if(!confirm("Clear the visible system log?"))return;model.logs=[];model.log("Log display cleared by operator.");model.saveSnapshot();render();});
$("exportCsv").addEventListener("click",()=>{const cols=["PID","Bus","Destination","Departure","Bay","Driver","Conductor","Passengers","Priority","State","Parent"];const rows=model.processes.map(p=>[p.pid,p.bus,p.route,p.departure,p.bay,p.driver,p.conductor,p.passengers,p.priority,p.state,p.parent]);const csv=[cols,...rows].map(r=>r.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");download("terminalos-trips.csv",csv,"text/csv");});
$("backupJson").addEventListener("click",()=>download("terminalos-backup.json",JSON.stringify(model.exportData(),null,2),"application/json"));
$("restoreJson").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;try{const d=JSON.parse(await file.text());if(d.version!==2||!Array.isArray(d.processes))throw Error("This is not a TerminalOS v2 backup.");if(!confirm("Restore this backup? It will replace the records currently saved in this browser."))return;Object.assign(model,d);model.mode="USER MODE";model.saveLocal();selectedPid=null;stop();render();notify("Backup restored.");}catch(err){notify(`Restore failed: ${err.message}`);}e.target.value="";});
$("clearAll").addEventListener("click",()=>{if(!confirm("Permanently clear all trips, logs, and saved simulation history from this browser?"))return;stop();localStorage.removeItem(STORAGE_KEY);model.processes=[];model.gantt=[];model.logs=[];model.history=[];model.nextPid=1;model.time=0;model.readySequence=0;model.contextSwitches=0;model.cpuBusy=0;model.currentPid=null;model.lastPid=null;model.log("TerminalOS workstation cleared and reinitialized.");model.saveSnapshot();selectedPid=null;render();notify("Local workstation records cleared.");});
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
render();
setInterval(renderLiveWidgets,30000);
