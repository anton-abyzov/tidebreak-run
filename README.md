# Tidebreak Run

Explore the waterfront on foot, take the coupe through a film shoot or run a two-route bank heist with a friend. The game starts in solo Free Roam. You can play without an account.

[Download source ZIP](https://github.com/anton-abyzov/tidebreak-run/archive/refs/heads/main.zip) · [Rebuild from prompts](PROMPTS.md) · [Art and licenses](ASSETS.md)

![The waterfront district](public/art/cover.jpg)

*Illustrated cover. The game renders in WebGL 2.*

## Run your own copy

Install Node.js 22 with npm. Unzip the download, open a terminal in the folder containing `package.json` and run these commands. The lockfile pins Three.js 0.187.0 and ws 8.23.2. Only the install step needs the npm registry.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Open [the street](http://127.0.0.1:4387/) in a WebGL 2 browser. Click or press a key to enable sound. Use [Game modes](http://127.0.0.1:4387/?menu) to choose a heist or co-op. Stop the server with Ctrl+C.

The Node server reads `public/` and the installed Three.js modules directly. The build assembles `dist/` for the optional Worker host. Serving that folder alone will leave the game without its WebSocket simulation. The package is marked private to prevent accidental npm publishing. No cloud account or paid tool is required for local play.

## Walk to Tide Bank

Start in Free Roam or invite someone to Co-op Roam. Open the map with M or D-pad down. Run south along either sidewalk to the low fence at the bank. Face the fence and tap J or Cross. The central vehicle gate stays closed.

- **West Gallery**  Hold E or Triangle on the lit ring.
- **East Atrium**  Hold the same control, release it, then hold again.

In co-op, meet on the same ring. One player operates the door. In solo, Rio meets you inside and takes the second pad. Use the wristband to clear the drones, sync the two pads, then take the coupe to the dock and pass all four sea gates. Each person earns 16,000 CR. Replay returns the crew to Ocean Drive. The menu still offers a plaza start.

People turn, sidestep or make room when you approach. A parked officer can notice nearby activity without starting a chase. The source edition plays three original synthesized themes. Press a key or tap the game to activate audio.

## First drive

| Action | Keyboard or mouse | Standard gamepad |
| --- | --- | --- |
| Move or steer | W A S D | Left stick |
| Orbit | Drag or arrow keys | Right stick |
| Unlock a bank door | Hold E | Hold Triangle |
| Jump or vault | J | Cross |
| Reach, spar with the coach, open a kiosk door or push a prop | X | Circle |
| Start or stop Neon Circuit on foot | N | L2 + D-pad Up |
| Aim and cycle between beacons | Shift and T | L2 and L2 + R3 |
| Select Pulse or Scatter | 1 or 2 | L1 or R1 |
| Project energy | F or Space | R2 |
| Toss an energy orb | B | L2 + Circle |
| Free recharge | R | Square |
| Enter or exit at rest | E | Triangle |
| Accelerate or brake | W or S | R2 or L2 |
| Start or retry Last Light at rest | 2 | R1 |
| Straighten on land or call a free tow in water | R | Square |
| Garage | G | L3 |
| Map | M | D-pad down or Share |
| Controls and modes | H | Options |

**Beach access.** Walk toward the low blue railing on the ocean side until the vault hint appears. Press J or Cross once. On the grass, turn back toward the railing and repeat. Move along the rail if a sign, car or pedestrian blocks the landing. Jumping in open space still works.

**Practice on foot.** Open the map to find the coach and the kiosk near the starting block. Face the coach, cart, cooler or door and wait for the hand prompt. Press once, then let the movement finish. Step back to avoid the coach’s reply. The heavier cart rolls less than the cooler. The door stops if a person is in its way.

**Neon Circuit.** Start the optional 48-second round on foot. Turn the camera toward a beacon, aim and use the wristband. Switch targets if the path is blocked. Move or jump to dodge incoming light. Clear all three beacons to earn 250 CR per player who landed a hit. Players automatically stand up after a three-second recovery. Retry for free. Other people are never targets.

**Patrol.** A serious driver-caused collision with the cruiser outside the film shoot can prompt a stop. Brake near the cruiser and stay still as the officer approaches. A brief detention ends automatically. There is no fine. This uses scripted reactions and animated poses.

Approach the red coupe, get in and stop with everyone aboard. Start **Last Light**, hold gas through both arches and brake in the gold zone at Pier Cinema. Steering overrides the film route assist. Keep the panels intact for up to 1,200 CR each. Drive freely without a timer by skipping the job.

Drive through lowered gaps to reach the paved shoulders. The side bays leave a walking lane. Park before the marina gate, step out and walk along either timber pier. The movie cruiser runs a circuit and checks significant impacts. During Last Light it signals at the first arch and returns to patrol when the take ends.

**Collisions and water.** Strike a parked car or the moving cruiser at an angle to see both cars spin and crumple. In Free Roam, line up with the amber center of the marina gate. Cross at 45 km/h or more straight through the gate. A glancing blow may stop you even if the speedometer reads higher. The sides stay solid. Use the free tow or wait eight seconds. Damage survives the tow. Repair on land with earned credits or start a fresh film take.

One host computes contact impulses, friction, inertia and localized damage for both seats. This is a driving game. It approximates cars as rigid footprints, softens body panels visually and samples waves under four parts of the chassis. It does not model structural failure or human biomechanics.

Credits start at zero and come only from playing. Park to see the repair quote. The garage also offers cosmetic wristband finishes and an optional instant charge. Recharging, replaying and driving stay free. Each host keeps its own balances. Clearing site data loses access to your saved wallet. A second simultaneous session using that wallet plays as a guest with a room-only balance.

## Play together

Choose **Co-op Roam** or **Host heist**, then share the invite with a second player. For a local two-seat test, open the invite in a different browser profile. A loopback link only works on the host machine.

For a trusted LAN, start the server as follows on macOS or Linux.

```sh
HOST=0.0.0.0 PORT=4387 npm start
```

Open the host computer's LAN address on port 4387 before creating the room. Both players must use the same host. For internet hosting, put the Node service behind HTTPS with WebSocket upgrades on `/ws` and preserve the public Host and Origin. Use one process per data directory. The server stores room and wallet data under `.data/` by default. Set `DATA_DIR` to a private writable directory for persistence. Never share it. This is a small-session game with no account recovery or cross-host currency.

An optional Cloudflare Workers example is included in `worker.mjs` and `wrangler.toml`. After the build, choose a unique Worker name and use Wrangler 4 with your own account if you want to host there. It uses a SQLite-backed Durable Object for the shared arcade. Check provider limits and pricing before publishing a hosted instance.

## Rebuild and check

Read the [master prompt, eight stages and original art requests](PROMPTS.md) or open the [copyable prompt cards](http://127.0.0.1:4387/prompts.html) on your running server. Use the source for an exact copy. Regenerating art is optional. This edition uses a synthesized score and a procedural wave normal.

With the server running, execute in a second terminal from the same folder.

```sh
node verify-room.mjs http://127.0.0.1:4387
node wallet-play.mjs http://127.0.0.1:4387
node garage-check.mjs
node crossing-check.mjs
node patrol-check.mjs
node impact-check.mjs
node water-check.mjs
node collision-play.mjs http://127.0.0.1:4387 solo
node collision-play.mjs http://127.0.0.1:4387 pair
node collision-play.mjs http://127.0.0.1:4387 pair patrol.json patrol
node collision-play.mjs http://127.0.0.1:4387 pair parked.json parked
node citizen-check.mjs
node officer-check.mjs
node traffic-rescue-check.mjs
node hand-check.mjs
node encounter-check.mjs
node traverse-check.mjs
node encounter-play.mjs http://127.0.0.1:4387
node circuit-play.mjs http://127.0.0.1:4387
node spray-check.mjs
node churn-check.mjs
```

The socket tests create local test rooms and exercise real-time simulation. The other checks use deterministic simulation steps. [MIT](LICENSE) covers original code. [Separate permissions](ASSETS.md) apply to art and fonts.


## Check the street route

With the local server running, use a second terminal. These commands use the same controls and room protocol as a player. The paired route interrupts a connection while the door opens.

```sh
node bank-check.mjs
node awareness-check.mjs
node bank-play.mjs http://127.0.0.1:4387 "" solo gallery
node bank-play.mjs http://127.0.0.1:4387 "" pair atrium
```
