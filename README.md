# Frostline • The Signal

The crew of Outpost 07 died six days ago. One of their suits is calling.

**[Follow @that1aiguy on X](https://x.com/that1aiguy)** for new games and development clips.

![An infected crew member aboard Outpost 07](dead-air.webp)

Frostline is a single-player survival horror game for the browser. Follow the cables across Europa, recover three relay cores in any order and survive the evacuation. Each core lets you choose one of three perks. Your three selections last through the final fight and reset when you start another run.

The Field Manual previews all nine perks. The Armory lets you inspect and test all six weapons before you deploy. Open **Trailer** from the main menu for the 36-second *Dead Air* film, an equipment showcase and a continuous bodycam sequence.

The game and films contain flashing lights, sudden sounds and jump scares. **Settings → Steady camera** reduces camera movement.

## Run a local copy

The game runs directly from this directory. The JavaScript, fonts, sound, movies, fallback artwork and Three.js modules are included. Start a local web server from the folder containing `index.html`.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows with the Python launcher, run `py -m http.server 8000 --bind 127.0.0.1`. Open [the game](http://127.0.0.1:8000/) in a modern browser. WebGL 2 enables the full 3D renderer. A canvas fallback is available. The game saves your best score in local browser storage.

## Controls

| Action | Keyboard and mouse | Gamepad |
| --- | --- | --- |
| Move and look | WASD and mouse or arrows | Left and right sticks |
| Fire and zoom | Left and right mouse buttons | RT and LT |
| Switch equipment | 1–6 or E | Y |
| Inspect | I | X |
| Wave | Q | A |
| Choose perk | 1–3 | D-pad and A |
| Pause | Esc or P | Start |

Hold Shift to sprint. F toggles the chest light, H toggles the combat display, and Space also fires. On a phone, drag on the left to move and on the right to look. Dragging the Fire button lets you aim while firing. Tap a perk card to select it.

## Work on the game

| Files | What to change |
| --- | --- |
| `game.js`, `perks.js`, `insignia.js` | Encounters, inputs, progression and perk artwork |
| `render.js`, `world.js`, `ice.js`, `ports.js`, `light.js`, `optic.js` | Scene, lighting, surface materials and bodycam effects |
| `enemy.js`, `view.js`, `energy.js` | Creature animation, equipment and impact effects |
| `sound.js`, `creatures.js`, `choir.mp3` | Sound design and creature voices |
| `index.html`, `trailer.html`, `arsenal.html`, `motion.html` | Menus and video players |

With Node.js 22 or newer and npm, run `npm test` to check the mission, input handling, perk effects and animated geometry. Run `npm run test:perks` to simulate all 27 perk combinations at two update rates. The tests use only the included files and Node built-ins.

The repository root is the static site. For a fork on GitHub Pages, select **Settings → Pages → Deploy from a branch**, choose the branch and **/(root)**, and save. Keep the relative asset paths intact.

## License

The original game code and included original media are available under the [MIT License](LICENSE). Bundled dependencies retain their own notices.

- [Three.js r180](three-license.txt) · MIT
- [Barlow Condensed](barlow-condensed.txt) · SIL Open Font License 1.1
- [IBM Plex Mono](ibm-plex-mono.txt) · SIL Open Font License 1.1
