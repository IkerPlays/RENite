# Backend setup

The game runs without any of this (guest mode, local shop). Each backend turns on when its keys are filled in `js/config/keys.js`.

## 1. Supabase: accounts project
1. Create a project.
2. SQL Editor: run `database/accounts.sql`.
3. Authentication > URL Configuration: set the Site URL to where the game is hosted.
4. Edge Functions: create a function named `buy-item` and paste `database/functions/buy-item/index.ts`.
5. Edge Functions > Secrets: add `LIVE_URL` and `LIVE_ANON_KEY` with the values of the live project.
6. Copy the project URL and the anon (publishable) key into `accounts` in `keys.js`.

## 2. Supabase: live project
1. Create a second project.
2. SQL Editor: run `database/live.sql`.
3. Copy URL and anon key into `live` in `keys.js`.

Add news from the Table Editor (`news`). Change shop prices in `shop_pool`.

## 3. Firebase
1. Create a project with a Realtime Database.
2. Authentication > Sign-in method: enable **Anonymous**.
3. Realtime Database > Rules: paste `database/firebase-rules.json` and publish.
4. Realtime Database > Data: import `database/firebase-seed.json` at the root **only on an empty database** (import replaces everything).
5. Project settings > Your apps > Web: copy the config into `firebase` in `keys.js`.
6. Authentication > Settings > Authorized domains: add your game domain.

### LiveOps
Edit values under `liveops` in the Firebase console and every open client updates:
- `modes/<id>/enabled`: open or close a mode.
- `event`: banner on the main menu. `endsAt` is a time in milliseconds.
- `maintenance/active`: blocks the Play button.

## Security notes
- Only public keys belong in the repository. Never commit a `service_role` or secret key.
- Firebase users are anonymous and separate from Supabase accounts, so party names are not verified.
- Match tables are read-only for clients. Results need a trusted game server.
- Voice is peer to peer with a public STUN server. Some networks will also need TURN.
- Anyone can create anonymous users and rooms. Consider Firebase App Check before a public launch.
