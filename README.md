# AFTERGLOW

A cinematic 3D evening drive built with React, TypeScript, Three.js, React Three Fiber, drei, Zustand, Web Audio and Tailwind.

## Run

Requires Node.js 22.12+ or a compatible newer release.

```sh
npm install
npm run dev -- --port 3000
```

Open the local URL printed by Vite. Click **Start driving** to enable audio. **Just cruise** engages a gentle automatic throttle and maintains a relaxed cruising speed, slowing for traffic ahead in your lane. Choose GT for softer steering or RS for quicker responses, stronger brakes and more power. Paint, trim, transmission, difficulty, graphics, audio settings and your best split are saved locally.

W / Up accelerates, S / Down brakes, A D / Left Right steers, F revs, Shift with throttle boosts, C switches cameras, R resets the car, M toggles music, N skips ahead, Shift + N goes back, and Esc pauses. In Manual transmission, **9 upshifts** and **0 downshifts** through gears 1–6. You can choose Automatic or Manual before starting or in pause settings. Low gears limit speed and unsafe downshifts are refused until you slow down. Touch controls include gas, brake, steering, boost and manual gears.

## Controller and fullscreen

Connect a standard gamepad, focus the game and press a button. Use the D-pad or left stick to move through the menu, A to select and B to go back. In settings use up/down to move and left/right to adjust. Start begins a drive or toggles pause.

Steer with the left stick. RT accelerates, LT brakes, A boosts, B revs, X fires and Y changes the camera. LB/RB shift down/up in Manual. Click the right stick to reset. The D-pad changes tracks or stations with left/right and toggles music with down. Unplugging the active controller pauses the drive. Settings lets you disable impact vibration on supported controllers.

Open **Controls** to check for live stick and button input. For a Redgear USB controller (2563:0580), press a button first. If the browser does not see it, click **Connect Redgear USB** in Chrome and select the receiver. The USB option is available on HTTPS or localhost in browsers with WebHID support. Close the guide to drive.

Click the fullscreen icon in the top bar or pause menu, or press **Alt + Enter**. The button appears when the browser allows fullscreen. Some browsers require a click or a keypress to allow sound or fullscreen after a controller-only start.

## Pulse rings

Line up your car with a floating ring. Tap or hold **Space**, click the road, use **X** on a standard controller or press **Fire** on touchscreens. The roof cannon sends glowing pulses along your lane. Each ring can be hit once, restoring up to 22% boost and awarding 150 points in Challenge. Pulses interact only with the rings. Switch off **Roof pulse cannon & rings** in Settings for a scenic drive.

## Challenge

Cross the illuminated timing posts every kilometre. Gold, silver and bronze take at most 27, 34 and 42 seconds respectively, and award 1,000, 600 and 300 points. The first timer starts when you move. Each subsequent split starts immediately. A missed medal or collision always lets you carry on.

A clean pass within 4.3 m of the other lane centre gives 100 points. Below 3.05 m it gives 200. Pass again within ten seconds to build a multiplier up to ×5. Guardrail or cone contact adds one second, traffic contact adds two and resetting the car adds three. All break the streak. Boost lasts about five seconds from full and regenerates while unused. Clean passes restore additional charge in all modes. Restart drive resets the run and keeps your personal best.

## Settings and music

Pause to change weather, camera, drive mode, graphics, traffic, difficulty and each audio channel. Weather blends gradually. Automatic weather advances every three minutes of driving. The camera cycle includes an optional exterior Cinematic view. Low graphics is the default, with dynamic shadows disabled, a shorter scenery range, fewer plants and lower render resolution. Adaptive graphics adjusts render resolution according to frame time, and can be disabled in settings. Medium and High remain available.

Open **Soundtrack** or click the dashboard track title to tune Afterglow Radio. Use **M** to play or pause, **N** for next and **Shift + N** for previous. The radio pauses with the drive.

- **FM** includes Sunset Run (synthwave), Night Signal (downtempo) and Evening Frequencies (ambient). The game synthesizes these stations locally.
- **My music** plays audio files from your device in order. Files stay on the device and the queue lasts until you reload. The FM filter adds a narrower frequency range, compression and a short burst of tuning noise to station and file playback. Toggle it in the radio panel.
- **YouTube** saves videos, playlists and Mixes in this browser. Paste a link and choose **Save & play**. Allow pop-ups and keep the separate YouTube window visible next to the game. Press Play there if autoplay is blocked. The dashboard controls playback and volume. YouTube audio stays unfiltered. Some Mixes and videos restrict embedded playback. Use **Play single video** when available or **Open on YouTube**.

## World and vehicle

The local GT model has five clearcoat finishes, textured tires, alloy wheels, brake discs, calipers, a detailed cabin and glazing. Wheels, steering, brake lights, suspension and wipers animate. Exhaust and wet tire-spray effects accompany the drive.

The route blends mountain, forest, countryside, lakeside, hillside and suburban scenery. Continuous terrain, textured road surfaces, instanced trees and grass, rock formations, roadside signs, houses, stations, overlooks, bridges and covered tunnels surround the highway. The sky, cloud cover, fog, reflected environment, stars and lighting respond to weather.

The simulation models speed-dependent steering, tire grip, braking pressure, engine drag and torque through each gear. Rain reduces grip and increases stopping distance. Braking and turning move the body as the tires load up. The chase camera widens its view as speed rises. Barrier contact scrubs off speed, and the roadside boundary accounts for the full width and angle of the GT.

Collisions leave you in control. Small hits shove traffic, and harder hits launch the other vehicle toward the shoulder. Impact strength depends on how fast the cars close on each other and how heavy the struck vehicle is. Press **R** to reset your car. Ambient music, engine harmonics, gear transitions, road noise, wind and rain are synthesized locally.

## Architecture and resources

The existing simulation owns vehicle and pooled traffic state. React owns menus and a throttled HUD. Three.js updates geometry inside React Three Fiber's frame loop. Road groups recycle as they extend ahead and retire behind. Static geometry batches by material, vegetation is instanced and reduces in density at distance, and shadows are limited to nearby vegetation. Changing scenery quality preserves the loaded player model. The environment owns and disposes its scene objects.

Assets are bundled locally. Driving and the built-in soundtrack work offline after loading. The optional YouTube soundtrack requires a connection to YouTube. The detailed car is **Car Concept** by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, distributed by Khronos under **CC BY 4.0**. Paint, glazing, lighting and animation were adapted. The original licence record is in `public/assets/GT-LICENSE.md`.

The HDR reflection environment, road and terrain textures, and pine twig and bark textures are **CC0** assets from Poly Haven. Sources, creator credits and modification details are available through **Credits** in the game and in `public/assets/credits.html`. The local model is about 12 MB, so the initial load is larger than the original procedural-only version.

## Verify

Browser suites use installed Chrome or the Playwright Chromium headless shell on macOS (`npx playwright install chromium`). Set `GAME_BROWSER=chrome` to force installed Chrome. Set `GAME_URL=http://localhost:5173` when using the default Vite port.

- `npm run test:controller` checks menu navigation, driving, disconnect and reconnect with a simulated standard gamepad and toggles native fullscreen in Chrome.
- `npm run test:pulses` checks firing with keyboard, mouse, emulated touch and a simulated gamepad, plus scoring, mobile layout and the saved cannon setting.
- `npm run test:radio` checks the radio controls, FM response, local audio and saved presets with a simulated YouTube service. Run `LIVE_YOUTUBE=1 npm run test:radio` to check a live YouTube embed and play/pause controls.
- `npm run test:tour` checks trim and finish, music switching, boost, a timed split and saved preferences against the dev server on port 5173.

- `npm test` checks acceleration, steering, revving, braking, pause, sustained Cruise driving and collision behavior.
- `npm run test:driving` checks the actual 9/0 keys, transmission selection, road boundaries, traffic launches, continued driving, reset and portrait framing in Chrome against port 3000.
- `npm run build` checks TypeScript and creates `dist/`.
- `npm run preview` serves the production build.
- `node scripts/check-browser.mjs` drives the UI in an isolated installed Chrome browser. Set `GAME_URL` to test a production preview. Screenshots go to `/tmp/afterglow-qa`.
- `node scripts/check-world.mjs` checks all six zones twice against the dev server on port 3000, samples renderer resources, and checks that cached textures and geometry use settle.

Desktop browser tests cover the running game. Performance depends on GPU, screen resolution and graphics settings. Windshield droplets and tire spray are lightweight visual effects, and the wet road reflects the environment map.
