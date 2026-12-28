import { auth, db, configured, projectId } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { bubbles } from "./party.js";
bubbles();

const $ = id => document.getElementById(id);
let mode = "register"; // register, login, or finish (account without details)
let busy = false;

function say(text, good) {
  $("message").textContent = text;
  $("message").className = good ? "message good" : "message";
}

function setMode(next) {
  mode = next;
  const login = mode === "login";
  const finish = mode === "finish";
  $("registerTab").setAttribute("aria-selected", mode === "register");
  $("loginTab").setAttribute("aria-selected", login);
  $("registerFields").hidden = login;
  $("passwordField").hidden = $("confirmField").hidden = $("resetNote").hidden = finish;
  $("password").required = !finish;
  $("username").readOnly = finish;
  $("password").autocomplete = login ? "current-password" : "new-password";
  $("password").minLength = login ? 1 : 8;
  $("heading").textContent = login ? "Welcome back" : finish ? "Finish signing up" : "Join the party";
  $("submit").textContent = login ? "Log in" : finish ? "Finish" : "Create account";
  say("");
}

// Usernames become addresses nobody can receive mail on.
const emailFor = username => `${username}@users.${projectId}.firebaseapp.com`;

function detailsProblem() {
  if (!$("gender").value) return "Choose male or female.";
  if (!$("adult").checked) return "You must be 18 or above to join.";
  if (!$("terms").checked) return "Accept the terms and conditions to continue.";
  return "";
}

const saveDetails = (uid, username) => setDoc(doc(db, "users", uid), {
  username, gender: $("gender").value, adult: true, acceptedTerms: true,
  status: "active", createdAt: serverTimestamp()
});

$("registerTab").addEventListener("click", () => setMode("register"));
$("loginTab").addEventListener("click", () => setMode("login"));

$("form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!configured) return say("The database isn't connected yet.");
  const username = $("username").value.trim().toLowerCase();
  const password = $("password").value;
  if (!/^[a-z0-9_]{4,20}$/.test(username)) return say("Use 4 to 20 letters, numbers or underscores.");
  if (mode !== "login") {
    if (mode === "register" && password !== $("confirm").value) return say("The passwords don't match.");
    if (detailsProblem()) return say(detailsProblem());
  }
  busy = true;
  $("submit").disabled = true;
  try {
    if (mode === "finish") {
      await saveDetails(auth.currentUser.uid, username);
    } else if (mode === "register") {
      const { user } = await createUserWithEmailAndPassword(auth, emailFor(username), password);
      await saveDetails(user.uid, username);
    } else {
      const { user } = await signInWithEmailAndPassword(auth, emailFor(username), password);
      if (!(await getDoc(doc(db, "users", user.uid))).exists()) {
        setMode("finish");
        say("Add your details to finish.");
        return;
      }
    }
    window.location.replace("dashboard.html");
  } catch (error) {
    console.error(error);
    say({
      "auth/email-already-in-use": "That username is taken. If it's yours, log in.",
      "auth/invalid-credential": "Wrong username or password.",
      "auth/too-many-requests": "Too many tries. Wait a moment and try again.",
      "auth/operation-not-allowed": "Email/Password sign-in isn't switched on in Firebase.",
      "auth/configuration-not-found": "Firebase Authentication isn't set up yet. Open it in the console and enable Email/Password.",
      "auth/network-request-failed": "Couldn't reach Firebase. Check your connection and try again.",
      "auth/weak-password": "Choose a longer password.",
      "permission-denied": "The database refused to save your details. Publish the security rules in Firestore.",
      "not-found": "The Firestore database hasn't been created yet.",
      "unavailable": "Couldn't reach the database. Check your connection and that Firestore has been created."
    }[error.code] || `That didn't work. Error: ${error.code || error.message}`);
    // The account exists but its details weren't saved: let them retry just that part.
    if (mode === "register" && auth.currentUser) {
      const message = $("message").textContent;
      setMode("finish");
      say(message);
    }
  } finally {
    busy = false;
    $("submit").disabled = false;
  }
});

if (location.hash === "#login") setMode("login");
if (!configured) $("setup").hidden = false;

onAuthStateChanged(auth, async user => {
  if (!user || busy || !configured) return;
  try {
    if ((await getDoc(doc(db, "users", user.uid))).exists()) {
      window.location.replace("dashboard.html");
    } else {
      setMode("finish");
      $("username").value = user.email.split("@")[0];
      say("Add your details to finish.");
    }
  } catch (error) {
    console.error(error);
  }
});
