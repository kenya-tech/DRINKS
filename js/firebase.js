// DRINKS Firebase web config. These values are public by design;
// access is controlled by firestore.rules.
const firebaseConfig = {
  apiKey: "AIzaSyCoFDTVOt1-SuTmm70K7Ro2jlvgoTN4g5E",
  authDomain: "drinks-f58a0.firebaseapp.com",
  projectId: "drinks-f58a0",
  storageBucket: "drinks-f58a0.firebasestorage.app",
  messagingSenderId: "94148938659",
  appId: "1:94148938659:web:d6b4226117a2cb82d62816"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

export const configured = !firebaseConfig.apiKey.startsWith("PASTE");
export const projectId = firebaseConfig.projectId;
const app = initializeApp(firebaseConfig);
// No popup or redirect sign-in is used, so no third-party sign-in frame or script is loaded.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence]
});
export const db = getFirestore(app);
