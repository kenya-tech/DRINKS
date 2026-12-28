# DRINKS

Post a drinking plan, get requests to join, choose your crew. For adults 18 and above.

## Setup (free Spark plan)
1. Go to https://console.firebase.google.com and create a project. Do not add a billing account.
2. Authentication > Sign-in method > enable Email/Password.
3. Firestore Database > Create database > production mode.
4. Firestore Database > Rules: paste everything from `firestore.rules`, then Publish.
5. Project settings > Your apps > add a Web app. Copy its config into `js/firebase.js`.
6. GitHub repository > Settings > Pages > Deploy from a branch > `main`, `/ (root)`.

The site will be at https://kenya-tech.github.io/DRINKS/

## Running it
- Reports: Firestore > Data > `reports`.
- Ban someone: set `status` to `blocked` in their `users` document.
- Remove a plan: delete its document in `events`, including its `requests` and `chat` subcollections.
- Publish `firestore.rules` again whenever it changes. If you use another Firebase project, edit the address domain in the `users` rule.
