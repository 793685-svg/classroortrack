// ClassroomTrack - script.js
//
// This file is the program. It does three things:
// 1. Keeps the data: class lists, who is signed out right now, and the history.
// 2. Draws the screen: student cards, dashboard numbers, history table and setup page.
// 3. Handles actions: signing a student out, returning them, and the timers.
//
// How the data is saved:
// All the data lives in one object called S. Every time something changes we
// call save(), which stores S in the browser (localStorage). Nothing is sent
// over the internet, so student names stay on the device being used.
//
// How the timers keep running after a refresh:
// A timer is not a number that counts up. When a student signs out, we save the
// exact time they left. Every second we work out "time now minus time they left"
// and show that. So after a refresh the page just calculates it again and the
// timer is still right.
//
// The whole file is wrapped in (function(){ ... })(); so our variable names
// cannot clash with anything else on the page.
//
// Important: the ids used here, such as $("grid"), must match the ids in
// index.html. If you rename one, rename it in both files.
(function(){
// The name our data is saved under in the browser.
var KEY="classroomtrack.v1";
// The sign out reasons. Each one becomes a button. To add a reason, add a name to this list.
var REASONS=["Main office","Guidance","Bathroom","Other"];
// S is the whole state of the app. It looks like this:
//   classes: a list of classes, each with an id, a name and a list of students
//   cur:     the id of the class being shown
//   limit:   minutes a student can be out before their card turns red
//   start:   class start time, like "09:00" (used for the 15 minute warning)
//   end:     class end time, like "10:15"
//   sound:   1 means the alert beep is on, 0 means off
//   out:     students who are signed out right now, stored by student id
//   log:     the history, one entry for every finished trip
var S=load();
// Creates a fresh empty state. Used the first time the app opens and after Erase all data.
function def(){return {classes:[{id:"c1",name:"Period 1",students:[]}],cur:"c1",limit:10,start:"",end:"",sound:1,out:{},log:[]}}
// Gets the saved data from the browser. If there is none, or the browser blocks
// storage, it returns an empty state so the app still works.
function load(){try{var r=localStorage.getItem(KEY);if(r){var d=JSON.parse(r);if(d&&d.classes&&d.classes.length)return d}}catch(e){}return def()}
// Saves S to the browser. We call this after every change.
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
// Makes a random id for a new student or class.
function uid(){return Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3)}
// A shortcut. $("grid") means document.getElementById("grid").
function $(id){return document.getElementById(id)}
// Makes text safe to put into HTML, so a name containing symbols like < cannot break the page.
function esc(s){var d=document.createElement("div");d.textContent=s;return d.innerHTML}
// Returns the class that is currently selected.
function cls(){for(var i=0;i<S.classes.length;i++)if(S.classes[i].id===S.cur)return S.classes[i];S.cur=S.classes[0].id;return S.classes[0]}
// Turns milliseconds into a timer like 3:07, or 1:03:07 when it is over an hour.
function mmss(ms){var s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;
 return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(r).padStart(2,"0")}
// Turns a time into a time of day, like 9:42 AM.
function clock(t){return new Date(t).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}
// Turns a time into a date and time, like Nov 26 9:42 AM. Used in the History table.
function stamp(t){return new Date(t).toLocaleDateString([],{month:"short",day:"numeric"})+" "+clock(t)}
// Works out the average trip length for the current class, in milliseconds.
// It returns 0 until there are at least 3 trips, so one single trip cannot become the "average".
function avg(){var l=S.log.filter(function(e){return e.cid===S.cur});if(l.length<3)return 0;return l.reduce(function(a,e){return a+e.dur},0)/l.length}
// Checks whether right now is in the first or last 15 minutes of class.
// It returns a message to show if so, or an empty string if not.
// It always returns an empty string if the class start and end times have not been set in Setup.
function windowWarn(){
 if(!S.start||!S.end)return "";
 var n=new Date(),m=n.getHours()*60+n.getMinutes();
 function p(v){var a=v.split(":");return +a[0]*60+ +a[1]}
 var st=p(S.start),en=p(S.end);
 if(m>=st&&m<st+15)return "It is the first 15 minutes of class.";
 if(m<=en&&m>en-15)return "It is the last 15 minutes of class.";
 return "";
}
// Plays a short beep. Does nothing if the sound setting is off.
// Some browsers block sound until the person has tapped the page at least once.
function beep(){
 if(!+S.sound)return;
 try{var C=window.AudioContext||window.webkitAudioContext,c=new C(),o=c.createOscillator(),g=c.createGain();
  o.frequency.value=880;g.gain.value=.15;o.connect(g);g.connect(c.destination);o.start();setTimeout(function(){o.stop();c.close()},350)}catch(e){}
}

// SECTION: DRAWING THE SCREEN
// The render functions rebuild the page from the data in S.
// The pattern used everywhere is: change S, call save(), then call render().
// Redraws everything: the class menu, dashboard numbers, student cards, history and setup.
function render(){
 var c=cls(),sel=$("classSel");
 sel.innerHTML=S.classes.map(function(k){return '<option value="'+k.id+'"'+(k.id===S.cur?" selected":"")+">"+esc(k.name)+"</option>"}).join("");
 var out=c.students.filter(function(s){return S.out[s.id]}).length;
 $("sTotal").textContent=c.students.length;$("sIn").textContent=c.students.length-out;$("sOut").textContent=out;
 renderGrid();renderHistory();renderSetup();
}
// Draws one card for each student on the Class tab.
// - A student who is in class gets a card you can tap to sign them out.
// - A student who is signed out gets a card showing the reason, the time they left,
//   a live timer and a Return button.
// It also applies the search box, and puts signed out students at the top.
function renderGrid(){
 var c=cls(),q=$("search").value.trim().toLowerCase(),g=$("grid");
 if(!c.students.length){g.innerHTML='<div class="empty" style="grid-column:1/-1"><b>No students yet</b><p class="meta">Open Setup to add your class list, or add sample names to try it out.</p></div>';return}
 var list=c.students.filter(function(s){return s.name.toLowerCase().indexOf(q)>-1});
 list.sort(function(a,b){return (S.out[b.id]?1:0)-(S.out[a.id]?1:0)});
 if(!list.length){g.innerHTML='<div class="empty" style="grid-column:1/-1">No student matches that search.</div>';return}
 g.innerHTML=list.map(function(s){
  var o=S.out[s.id];
  if(!o)return '<button class="card in" data-act="out" data-id="'+s.id+'"><span class="name">'+esc(s.name)+'</span><span class="tag">In class</span><span class="meta">Tap to sign out</span></button>';
  return '<div class="card out" data-card="'+s.id+'"><span class="name">'+esc(s.name)+'</span><span class="tag">'+esc(o.reason)+'</span>'+
   '<span class="timer" data-timer="'+s.id+'">0:00</span><span class="meta">Left at '+clock(o.at)+'</span><span class="flag" data-flag="'+s.id+'"></span>'+
   '<button class="primary" data-act="ret" data-id="'+s.id+'">Return</button></div>';
 }).join("");
 tick(true);
}
// Remembers which students have already set off the beep, so each trip only beeps once.
var alerted={};
// Runs once every second. For each signed out student it:
// 1. Updates the timer text.
// 2. Turns the card red if they are past the time limit.
// 3. Shows "Longer than class average" if they are above the average.
// 4. Beeps once when they first pass the limit.
// It only changes text and colors and does not redraw the cards, so buttons do not flicker.
// quiet = true means do not beep (used right after the cards are redrawn).
function tick(quiet){
 var a=avg(),lim=S.limit*60000;
 Object.keys(S.out).forEach(function(id){
  var o=S.out[id],t=document.querySelector('[data-timer="'+id+'"]');
  if(!t)return;
  var d=Date.now()-o.at;t.textContent=mmss(d);
  var card=document.querySelector('[data-card="'+id+'"]'),f=document.querySelector('[data-flag="'+id+'"]');
  var over=d>lim;card.classList.toggle("over",over);
  f.textContent=over?"Over the "+S.limit+" minute limit":(a&&d>a?"Longer than class average":"");
  if(over&&!alerted[id]){alerted[id]=1;if(!quiet)beep()}
 });
}
// Fills the History table. The menu above the table sets how far back to look:
// today, the past 7 days, the past 30 days, or about a semester (182 days).
// Newest trips are shown first. Trips longer than the time limit are shown in red.
function renderHistory(){
 var now=Date.now(),r=$("range").value,cut;
 if(r==="class"){var d=new Date();d.setHours(0,0,0,0);cut=d.getTime()}
 else cut=now-({week:7,month:30,semester:182}[r])*86400000;
 var rows=S.log.filter(function(e){return e.cid===S.cur&&e.at>=cut}).sort(function(a,b){return b.at-a.at});
 var lim=S.limit*60000,tot=rows.reduce(function(a,e){return a+e.dur},0);
 $("histSummary").textContent=rows.length?rows.length+" sign outs, average "+mmss(tot/rows.length)+".":"No records for this period yet.";
 $("histBody").innerHTML=rows.map(function(e){
  return "<tr><td>"+esc(e.name)+"</td><td>"+esc(e.reason)+"</td><td>"+stamp(e.at)+"</td><td>"+clock(e.ret)+"</td><td class='"+(e.dur>lim?"long":"")+"'>"+mmss(e.dur)+"</td></tr>"}).join("");
 histRows=rows;
}
// The rows currently shown in History. Kept so Copy as CSV can copy exactly what is on screen.
var histRows=[];
// Fills in the Setup tab: the class name, the rule settings and the list of student names.
function renderSetup(){
 var c=cls();
 $("className").value=c.name;$("limit").value=S.limit;$("start").value=S.start;$("end").value=S.end;$("sound").value=String(S.sound);
 $("roster").innerHTML=c.students.map(function(s){return '<span class="chip">'+esc(s.name)+'<button data-act="rm" data-id="'+s.id+'" aria-label="Remove '+esc(s.name)+'">Remove</button></span>'}).join("");
}

// SECTION: SIGNING OUT AND RETURNING
// Opens the pop-up with the four reason buttons for one student.
// If it is the first or last 15 minutes of class, a warning is shown in the pop-up.
// The teacher can still go ahead, because the warning is only a reminder.
function openSheet(id){
 var s=cls().students.filter(function(x){return x.id===id})[0];if(!s||S.out[id])return;
 var w=windowWarn();
 $("sheet").innerHTML='<h2>'+esc(s.name)+'</h2>'+(w?'<div class="warnbox">'+w+' Sign out only if needed.</div>':'')+
  '<div class="reasons">'+REASONS.map(function(r){return '<button data-act="reason" data-id="'+id+'" data-r="'+r+'">'+r+'</button>'}).join("")+'</div><button data-act="cancel">Cancel</button>';
 $("overlay").hidden=false;
}
// Hides the reason pop-up.
function closeSheet(){$("overlay").hidden=true}
// Signs a student out.
// 1. If the student is already in S.out, stop. This is what prevents signing out the same student twice.
// 2. Otherwise, save their name, the reason and the exact time they left (Date.now()).
// 3. Save, close the pop-up and redraw the screen. The timer starts by itself.
function signOut(id,reason){
 if(S.out[id]){closeSheet();return}
 var s=cls().students.filter(function(x){return x.id===id})[0];if(!s)return;
 S.out[id]={cid:S.cur,name:s.name,reason:reason,at:Date.now()};delete alerted[id];save();closeSheet();render();
}
// Returns a student to class.
// 1. Work out how long they were gone: now minus the time they left.
// 2. Add the trip to the history (S.log) with name, reason, time left, time returned and length.
// 3. Remove them from S.out, so they show as in class again.
function ret(id){
 var o=S.out[id];if(!o)return;
 var now=Date.now();
 S.log.push({id:uid(),cid:o.cid,name:o.name,reason:o.reason,at:o.at,ret:now,dur:now-o.at});
 delete S.out[id];delete alerted[id];save();render();
}

// SECTION: BUTTONS AND SETTINGS
// These are event listeners. Each one waits for a tap or change, then updates S and redraws.
// One click listener for the whole page.
// Buttons in the HTML carry data-act and data-id attributes. For example a Return
// button has data-act="ret" and data-id="that student's id". This code reads them
// and decides what to do. Because it listens on the whole page, it still works
// after the cards are redrawn.
document.addEventListener("click",function(e){
 var t=e.target.closest("[data-act]");
 if(t){var a=t.dataset.act,id=t.dataset.id;
  if(a==="out")openSheet(id);
  else if(a==="reason")signOut(id,t.dataset.r);
  else if(a==="cancel")closeSheet();
  else if(a==="ret")ret(id);
  else if(a==="rm"){var c=cls();c.students=c.students.filter(function(s){return s.id!==id});delete S.out[id];save();render()}
  return}
 var tb=e.target.closest("[data-tab]");
 if(tb){["class","history","setup","help"].forEach(function(n){$("tab-"+n).hidden=n!==tb.dataset.tab});
  document.querySelectorAll("[data-tab]").forEach(function(b){b.setAttribute("aria-selected",b===tb)});render()}
 if(e.target===$("overlay"))closeSheet();
});
// Pressing Escape closes the sign out pop-up.
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeSheet()});
// Changing the class in the header menu switches to that class.
$("classSel").onchange=function(){S.cur=this.value;save();render()};
$("search").oninput=renderGrid;
$("range").onchange=renderHistory;
// Adds names to the current class. It skips blank lines and names already in the list, then sorts A to Z.
function addNames(list){
 var c=cls(),have={};c.students.forEach(function(s){have[s.name.toLowerCase()]=1});
 list.forEach(function(n){n=n.trim();if(n&&!have[n.toLowerCase()]){have[n.toLowerCase()]=1;c.students.push({id:uid(),name:n})}});
 c.students.sort(function(a,b){return a.name.localeCompare(b.name)});save();render();
}
// Setup tab buttons: add the typed names, add sample names for testing, rename a class, add a class.
$("addNames").onclick=function(){addNames($("names").value.split(/[\n,]+/));$("names").value=""};
$("sample").onclick=function(){addNames(["Ava Thompson","Noah Singh","Mia Roberts","Liam Chen","Zoe Martin","Ethan Park","Ivy Nguyen","Lucas Brown"])};
$("renameClass").onclick=function(){var v=$("className").value.trim();if(v){cls().name=v;save();render()}};
$("newClass").onclick=function(){var k={id:uid(),name:"Class "+(S.classes.length+1),students:[]};S.classes.push(k);S.cur=k.id;save();render()};
// Deleting a class also removes its signed out students and its history. It asks for confirmation first.
$("delClass").onclick=function(){
 if(S.classes.length<2){alert("Keep at least one class.");return}
 if(!confirm("Delete this class and its history?"))return;
 var id=S.cur;S.classes=S.classes.filter(function(k){return k.id!==id});
 Object.keys(S.out).forEach(function(k){if(S.out[k].cid===id)delete S.out[k]});
 S.log=S.log.filter(function(e){return e.cid!==id});S.cur=S.classes[0].id;save();render()};
// Rule settings: time limit, class start time, class end time and alert sound. Each is saved as soon as it changes.
$("limit").onchange=function(){S.limit=Math.max(1,+this.value||10);save();render()};
$("start").onchange=function(){S.start=this.value;save()};
$("end").onchange=function(){S.end=this.value;save()};
$("sound").onchange=function(){S.sound=+this.value;save()};
// Clear history and Erase all data both ask for confirmation first, because they cannot be undone.
$("clearLog").onclick=function(){if(confirm("Delete all history for this class?")){S.log=S.log.filter(function(e){return e.cid!==S.cur});save();render()}};
$("reset").onclick=function(){if(confirm("Erase every class, student and record?")){S=def();alerted={};save();render()}};
// Builds spreadsheet text (CSV) from the rows shown in History and copies it to the clipboard.
$("copyCsv").onclick=function(){
 var q=function(v){return '"'+String(v).replace(/"/g,'""')+'"'};
 var t="Student,Reason,Left,Returned,Minutes out\n"+histRows.map(function(e){return [q(e.name),q(e.reason),q(stamp(e.at)),q(stamp(e.ret)),(e.dur/60000).toFixed(1)].join(",")}).join("\n");
 var b=this;
 try{navigator.clipboard.writeText(t).then(function(){b.textContent="Copied";setTimeout(function(){b.textContent="Copy as CSV"},1500)},function(){b.textContent="Copy blocked"})}catch(x){b.textContent="Copy blocked"}
};
// If the page is open in two tabs, this keeps them in sync when one of them saves.
window.addEventListener("storage",function(){S=load();render()});
// Start the program: update the timers every second, then draw the screen for the first time.
setInterval(tick,1000);
render();
})();
