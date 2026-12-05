<p align="center"><img src="assets/img/logo.svg" alt="RENite" width="420"></p>

# RENite

An open source battle royale that runs in the browser.

Pre-alpha: 3D lobby, locker, daily item shop, accounts, friends, parties, text and voice chat, and playable matches with bots and other players, building, a closing storm, XP and levels.

## Controls
| Action | Keyboard and mouse |
|---|---|
| Move, jump, crouch | WASD, Space, C |
| Shoot, aim | Left click, right click |
| Reload, switch weapon | R, 1 to 4 or mouse wheel |
| Open chest | E |
| Wall | Q, then click |
| Match chat, pause | Enter, Esc |

Phones and tablets get on screen controls.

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
js/core/             storage, UI helpers, audio, performance
js/services/         Supabase, Firebase and voice
js/lobby/            lobby scene and characters
js/game/             matches: island, fighters, bots, networking and HUD
js/ui/               screens
assets/              models and images
database/            SQL, edge function and Firebase rules
docs/SETUP.md        backend setup
```

## Roadmap
- Ramps and floors, more weapons and vehicles
- Dedicated game servers with anti cheat
- Move to a game engine

## License
Code: MIT. Models: see CREDITS.md.

RENite is an independent project and is not affiliated with Epic Games or Fortnite.
