// The party floor. Everything here is also enforced by firestore.rules.
import { auth, db, configured } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot,
  query, where, orderBy, limit, serverTimestamp, writeBatch, arrayUnion, arrayRemove, Timestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { bubbles, DRINKS } from "./party.js";
bubbles();

const $ = id => document.getElementById(id);
const AUDIENCE = { everyone: "Everyone invited", ladies: "Ladies only", gents: "Gents only" };

let me = null;          // { uid, username, gender }
let events = [];
let tab = "all";
let loaded = false;
const requests = new Map();   // eventId -> host: all requests; guest: own request or null
const listeners = new Map();  // eventId -> unsubscribe
const blocked = new Set();
const shown = new Set();      // so only new cards animate
let stopChat = null;

for (let i = 0; i < 22; i++) {
  const bar = document.createElement("i");
  bar.style.animationDelay = `-${Math.random()}s`;
  bar.style.animationDuration = `${0.5 + Math.random() * 0.8}s`;
  $("eq").appendChild(bar);
}
Object.entries(DRINKS).forEach(([key, d]) => {
  $("drink").add(new Option(d.name, key));
  $("drinkFilter").add(new Option(d.name, key));
});

function say(text, good) {
  $("message").textContent = text;
  $("message").className = good ? "message good" : "message";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, task, className = "btn small") {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", async () => {
    node.disabled = true;
    say("");
    try {
      await task();
    } catch (error) {
      console.error(error);
      say(error.code === "permission-denied"
        ? "That isn't possible any more, or the host isn't accepting it."
        : "That didn't work. Try again.");
    }
    node.disabled = false;
  });
  return node;
}

const eventRef = id => doc(db, "events", id);
const requestRef = (id, uid) => doc(db, "events", id, "requests", uid);
const starts = e => e.startsAt.toMillis();

function countdown(ms) {
  const left = ms - Date.now();
  if (left <= 0) return "Happening now";
  const d = Math.floor(left / 86400000), h = Math.floor(left / 3600000) % 24;
  const m = Math.floor(left / 60000) % 60, s = Math.floor(left / 1000) % 60;
  return d ? `Starts in ${d}d ${h}h ${m}m` : `Starts in ${h}h ${m}m ${s}s`;
}
setInterval(() => document.querySelectorAll("[data-starts]").forEach(node => {
  node.textContent = countdown(Number(node.dataset.starts));
}), 1000);

// ---------- safety ----------

async function block(uid, name) {
  if (!confirm(`Block ${name}? You won't see each other's requests, and they leave your plans.`)) return;
  await setDoc(doc(db, "blocks", `${me.uid}_${uid}`), {
    blockerId: me.uid, blockedId: uid, createdAt: serverTimestamp()
  });
  blocked.add(uid);
  for (const e of events) {
    if (e.hostId === me.uid && e.guests.includes(uid)) {
      await removeGuest(e.id, uid);
    } else if (e.hostId === uid && e.guests.includes(me.uid)) {
      await updateDoc(eventRef(e.id), { guests: arrayRemove(me.uid) });
    }
    if (e.hostId === uid && requests.get(e.id)?.status === "pending") {
      await deleteDoc(requestRef(e.id, me.uid));
    }
  }
  render();
}

async function report(uid, name) {
  const reason = prompt(`What did ${name} do? Your report goes to the site owner.`);
  if (!reason || !reason.trim()) return;
  try {
    await setDoc(doc(db, "reports", `${me.uid}_${uid}`), {
      reporterId: me.uid, reportedId: uid,
      reason: reason.trim().slice(0, 500), createdAt: serverTimestamp()
    });
    say("Report sent.", true);
  } catch (error) {
    if (error.code !== "permission-denied") throw error;
    say("You have already reported this person.");
  }
}

function safety(uid, name) {
  const row = el("div", "links");
  row.append(button("Block", () => block(uid, name), ""), button("Report", () => report(uid, name), ""));
  return row;
}

function removeGuest(id, uid) {
  const batch = writeBatch(db);
  batch.update(eventRef(id), { guests: arrayRemove(uid) });
  batch.update(requestRef(id, uid), { status: "declined" });
  return batch.commit();
}

// ---------- cards ----------

function ask(e) {
  const dialog = $("askDialog");
  $("askTitle").textContent = `Join "${e.title}"`;
  $("askText").value = "";
  dialog.returnValue = "";
  dialog.onclose = async () => {
    if (dialog.returnValue !== "send") return;
    try {
      await setDoc(requestRef(e.id, me.uid), {
        userId: me.uid, name: me.username, message: $("askText").value.trim(),
        status: "pending", createdAt: serverTimestamp()
      });
      say("Request sent. The host will decide.", true);
    } catch (error) {
      console.error(error);
      say("The request couldn't be sent. The plan may be full or closed to you.");
    }
  };
  dialog.showModal();
}

function hostSection(e, box, actions) {
  for (const r of requests.get(e.id) || []) {
    if (r.status === "declined" || blocked.has(r.userId)) continue;
    const going = e.guests.includes(r.userId);
    const row = el("div", "person");
    const who = el("div");
    who.append(el("strong", "", r.name + (going ? " is going" : "")));
    if (r.message) who.append(el("p", "muted", r.message));
    const choice = el("div", "actions");
    if (going) {
      choice.append(button("Remove", () => removeGuest(e.id, r.userId), "btn line small"));
    } else {
      const accept = button("Accept", () => updateDoc(eventRef(e.id), { guests: arrayUnion(r.userId) }));
      accept.disabled = e.guests.length >= e.spots;
      choice.append(accept, button("Decline",
        () => updateDoc(requestRef(e.id, r.userId), { status: "declined" }), "btn line small"));
    }
    row.append(who, choice, safety(r.userId, r.name));
    box.append(row);
  }
  actions.append(
    button("Party chat", async () => openChat(e)),
    button("Cancel plan", async () => {
      if (confirm("Cancel this plan for everyone?")) await updateDoc(eventRef(e.id), { cancelled: true });
    }, "btn line small"));
}

function guestSection(e, box, actions) {
  const mine = requests.get(e.id);
  const fits = e.audience === "everyone" ||
    (e.audience === "ladies" ? me.gender === "female" : me.gender === "male");
  if (e.guests.includes(me.uid)) {
    actions.append(el("strong", "", "You're in!"),
      button("Party chat", async () => openChat(e)),
      button("I can't make it", async () => {
        await updateDoc(eventRef(e.id), { guests: arrayRemove(me.uid) });
        await deleteDoc(requestRef(e.id, me.uid));
      }, "btn line small"));
  } else if (mine?.status === "declined") {
    actions.append(el("span", "muted", "The host couldn't take you this time."));
  } else if (mine) {
    actions.append(el("span", "muted", "Waiting for the host."),
      button("Withdraw", () => deleteDoc(requestRef(e.id, me.uid)), "btn line small"));
  } else if (!fits) {
    actions.append(el("span", "muted", AUDIENCE[e.audience]));
  } else {
    const join = button(e.guests.length >= e.spots ? "Full" : "Ask to join", async () => ask(e));
    join.disabled = e.guests.length >= e.spots;
    actions.append(join);
  }
  box.append(safety(e.hostId, e.hostName));
}

function card(e) {
  const d = DRINKS[e.drink] || DRINKS.mixed;
  const ticket = el("article", shown.has(e.id) ? "ticket" : "ticket new");
  shown.add(e.id);
  ticket.style.setProperty("--tone", d.tone);
  const box = el("div");
  const chips = el("div", "chips");
  chips.append(el("span", "chip tone", d.name),
    el("span", "chip", e.funding === "sponsored" ? "Fully sponsored" : `KSh ${e.amount.toLocaleString()} each`),
    el("span", "chip", AUDIENCE[e.audience]));
  const timer = el("p", "countdown", countdown(starts(e)));
  timer.dataset.starts = starts(e);
  const meter = el("div", "meter");
  const fill = el("i");
  fill.style.width = `${Math.min(100, (e.guests.length / e.spots) * 100)}%`;
  meter.append(fill);
  box.append(chips, el("h3", "", e.title),
    el("p", "", `${e.startsAt.toDate().toLocaleString([], { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, ${e.venue}`),
    el("p", "muted", e.hostId === me.uid ? "Hosted by you" : `Hosted by ${e.hostName}`),
    timer);
  if (e.note) box.append(el("p", "", e.note));
  box.append(meter, el("p", "muted", `${e.guests.length} of ${e.spots} spots taken`));
  const actions = el("div", "actions");
  box.append(actions);
  if (e.hostId === me.uid) hostSection(e, box, actions);
  else guestSection(e, box, actions);
  ticket.append(box);
  return ticket;
}

function render() {
  const visible = events.filter(e => !blocked.has(e.hostId));
  $("statPlans").textContent = visible.length;
  $("statSpots").textContent = visible.reduce((n, e) => n + Math.max(0, e.spots - e.guests.length), 0);
  $("statGoing").textContent = visible.filter(e => e.guests.includes(me.uid)).length;
  const pending = visible.filter(e => e.hostId === me.uid).reduce((n, e) =>
    n + (requests.get(e.id) || []).filter(r =>
      r.status === "pending" && !e.guests.includes(r.userId) && !blocked.has(r.userId)).length, 0);
  $("pending").textContent = pending || "";

  const drink = $("drinkFilter").value, fund = $("fundFilter").value, days = Number($("timeFilter").value);
  const list = visible.filter(e =>
    tab === "mine" ? e.hostId === me.uid :
    tab === "joined" ? e.hostId !== me.uid && (requests.get(e.id) || e.guests.includes(me.uid)) :
    (!drink || e.drink === drink) && (!fund || e.funding === fund) &&
    (!days || starts(e) < Date.now() + days * 86400000));
  $("filters").hidden = tab !== "all";
  const empty = {
    all: "No plans match. Be the one who starts the night.",
    mine: "You haven't planned anything yet.",
    joined: "You haven't asked to join anything yet."
  }[tab];
  $("grid").replaceChildren(...(list.length ? list.map(card) : [el("div", "panel empty", empty || "")]));
}

// ---------- live data ----------

function watch(e) {
  if (listeners.has(e.id)) return;
  const failed = error => console.error("Request listener:", error);
  listeners.set(e.id, e.hostId === me.uid
    ? onSnapshot(collection(db, "events", e.id, "requests"), snap => {
        requests.set(e.id, snap.docs.map(d => d.data()));
        render();
      }, failed)
    : onSnapshot(requestRef(e.id, me.uid), snap => {
        requests.set(e.id, snap.exists() ? snap.data() : null);
        render();
      }, failed));
}

function listen() {
  // Plans stay up until six hours after they start.
  onSnapshot(query(collection(db, "events"),
    where("startsAt", ">", Timestamp.fromDate(new Date(Date.now() - 6 * 3600 * 1000))),
    orderBy("startsAt", "asc"), limit(60)), snap => {
      events = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => !e.cancelled);
      const ids = new Set(events.map(e => e.id));
      for (const [id, stop] of listeners) {
        if (!ids.has(id)) { stop(); listeners.delete(id); requests.delete(id); }
      }
      events.forEach(watch);
      if (!loaded) { loaded = true; say(""); }
      render();
    }, error => {
      console.error(error);
      say("Couldn't load plans. Refresh the page.");
    });
}

// ---------- chat ----------

function openChat(e) {
  stopChat?.();
  const log = $("chatLog");
  log.replaceChildren(el("span", "muted", "Loading..."));
  $("chatTitle").textContent = e.title;
  $("chatForm").dataset.event = e.id;
  $("chatDialog").showModal();
  stopChat = onSnapshot(query(collection(db, "events", e.id, "chat"),
    orderBy("createdAt", "desc"), limit(100)), snap => {
      const lines = [...snap.docs].reverse().map(d => d.data())
        .filter(m => !blocked.has(m.senderId))
        .map(m => {
          const line = el("p", m.senderId === me.uid ? "mine" : "");
          line.append(el("b", "", m.name), document.createTextNode(m.text));
          return line;
        });
      log.replaceChildren(...(lines.length ? lines : [el("span", "muted", "No messages yet. Say hi.")]));
      log.scrollTop = log.scrollHeight;
    }, error => {
      console.error(error);
      log.replaceChildren(el("span", "muted", "This chat is only for the host and accepted guests."));
    });
}

$("chatClose").addEventListener("click", () => $("chatDialog").close());
$("chatDialog").addEventListener("close", () => { stopChat?.(); stopChat = null; });
$("chatForm").addEventListener("submit", async event => {
  event.preventDefault();
  const text = $("chatText").value.trim();
  if (!text) return;
  $("chatText").value = "";
  try {
    await addDoc(collection(db, "events", $("chatForm").dataset.event, "chat"), {
      senderId: me.uid, name: me.username, text, createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error(error);
    $("chatText").value = text;
    alert("Message not sent. You may no longer be in this party.");
  }
});

// ---------- tabs, filters, new plan ----------

function showTab(name) {
  tab = name;
  $("tabs").querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === name));
  $("createForm").hidden = name !== "create";
  $("browse").hidden = name === "create";
  say("");
  if (me && name !== "create") render();
}
$("tabs").querySelectorAll("button").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
["drinkFilter", "fundFilter", "timeFilter"].forEach(id => $(id).addEventListener("change", () => me && render()));
$("funding").addEventListener("change", () => {
  const pay = $("funding").value === "contribute";
  $("amountField").hidden = !pay;
  $("amount").required = pay;
});

$("createForm").addEventListener("submit", async event => {
  event.preventDefault();
  const when = new Date($("startsAt").value);
  const days = (when - Date.now()) / 86400000;
  if (!(days > 0 && days <= 60)) return say("Pick a time within the next 60 days.");
  const title = $("title").value.trim(), venue = $("venue").value.trim();
  if (title.length < 3 || venue.length < 2) return say("Add a title and a venue.");
  const funding = $("funding").value;
  const amount = funding === "contribute" ? Math.round(Number($("amount").value)) : 0;
  if (funding === "contribute" && !(amount >= 1)) return say("Enter how much each person contributes.");
  $("postButton").disabled = true;
  try {
    await addDoc(collection(db, "events"), {
      hostId: me.uid, hostName: me.username, title, venue,
      startsAt: Timestamp.fromDate(when), drink: $("drink").value,
      audience: $("audience").value, spots: Number($("spots").value),
      funding, amount, note: $("note").value.trim(), guests: [], createdAt: serverTimestamp()
    });
    $("createForm").reset();
    $("amountField").hidden = true;
    showTab("mine");
    say("Your plan is live.", true);
  } catch (error) {
    console.error(error);
    say("Couldn't post your plan. Try again.");
  }
  $("postButton").disabled = false;
});

$("logout").addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});

onAuthStateChanged(auth, async user => {
  if (!user || !configured) return window.location.replace("auth.html#login");
  try {
    const account = await getDoc(doc(db, "users", user.uid));
    if (!account.exists()) return window.location.replace("auth.html");
    const data = account.data();
    if (data.status === "blocked") return say("This account has been blocked.");
    me = { uid: user.uid, username: data.username, gender: data.gender };
    $("who").textContent = me.username;
    const own = me.gender === "female" ? ["ladies", "Ladies only"] : ["gents", "Gents only"];
    $("audience").append(new Option("Everyone", "everyone"), new Option(own[1], own[0]));
    const snap = await getDocs(query(collection(db, "blocks"), where("blockerId", "==", me.uid)));
    snap.docs.forEach(d => blocked.add(d.data().blockedId));
    listen();
  } catch (error) {
    console.error(error);
    say("Couldn't open your account. Refresh the page.");
  }
});
