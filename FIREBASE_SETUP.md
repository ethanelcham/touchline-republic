# Firebase setup (cloud rooms) - Touchline Republic v2

The game works without this (PeerJS + local saves). The cloud adapter (`src/cloud.js`) stays off until a config exists.

1. Go to https://console.firebase.google.com, create a project (Analytics not needed).
2. Build > Authentication > Get started > Sign-in method > enable **Anonymous**.
3. Build > Realtime Database > Create database (pick a region; start in locked mode).
4. Realtime Database > Rules: paste the contents of `database.rules.json` and Publish.
5. Project settings > General > Your apps > add a Web app. Copy `apiKey` and the database URL (`https://<project>-default-rtdb.<region>.firebasedatabase.app`).
6. Authentication > Settings > Authorized domains: add `ethanelcham.github.io`.
7. In Google Cloud console > APIs & Services > Credentials, restrict the API key to HTTP referrers `https://ethanelcham.github.io/*` and to the Identity Toolkit API (the web apiKey is public by design; the rules and referrer limit protect the data).
8. Add before the game script in index.html (or a `firebase-config.js`):
   `<script>window.TR_FIREBASE_CONFIG={apiKey:"...",databaseURL:"https://...firebasedatabase.app"};</script>`
9. Reload: `TR.Cloud.enabled()` becomes true.

Data layout: `rooms/<CODE>/{meta, state (career JSON string, <900 KB), members/<uid>/{name,clubId}, updated}` and `users/<uid>/rooms/<CODE>=true`. Only members can read/write a room; the creator must list themselves as a member.
Free Spark plan limits (1 GB stored, 10 GB/month) are ample. Never put a service-account key or password in the repo.
