# RENite

An open source battle royale that runs in the browser.

Pre-alpha: loading screen, 3D lobby, locker, daily item shop, accounts, friends, parties, text and voice chat. Matches are not playable yet.

## Run it
3D models need a web server. Either host the folder (Netlify, GitHub Pages) or run:

```
python -m http.server 8000
```

and open `http://localhost:8000`.

## Layout

```
index.html
css/                 styles
js/config/           backend keys and game data
js/core/             storage, UI helpers, audio
js/services/         Supabase, Firebase and voice
js/lobby/            3D scene
js/ui/               screens
assets/              models and images
database/            SQL, edge function and Firebase rules
docs/SETUP.md        backend setup
```

## Roadmap
- Third person movement and first island
- Weapons, building and storm
- Matchmaking and game servers
- Move to a game engine

## License
Code: MIT. Models: see CREDITS.md.

RENite is an independent project and is not affiliated with Epic Games or Fortnite.
