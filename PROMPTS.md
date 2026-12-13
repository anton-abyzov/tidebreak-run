# Recreate Tidebreak Run

The master and stages below were reconstructed from the working game. They are a new implementation brief, not a chat transcript. A new build can vary. For the exact game, download the tagged source.

## Master prompt

Build an original playable third-person browser game called Tidebreak Run. Create a new project with Node.js 22, ES modules, Three.js, WebGL 2 and ws. Give me working files, package-lock.json, tests and exact local commands. The game should be free, require no account or external service, and start directly in a sunlit Miami-inspired waterfront district with one player and no follower.

Build an authoritative 30 Hz server, room codes, two-player invites, reconnectable seats and a smooth interpolated client. Keep the arcade action fictional and non-graphic. Give me walking, running, jump and landing, an orbit camera, portrait and rear views, an aligned map, a help overlay, keyboard, touch and remappable gamepad controls. Build the scene at metre scale with collision geometry matching the road, sidewalks, walls and railings. Use spaced towers, Art Deco storefronts, palms moving in the wind, wet asphalt with tire spray, guardrails, dropped curb crossings, layered sky, ocean swells, foam and physically based lighting. Detail the faces, eyes, hands and clothing. Use original or redistributable assets, include provenance, and provide working alternatives when a source is unavailable.

In Free Roam let the player approach an occupied red coupe. Animate a synchronized door reach, driver stepping out and recovering, player ducking into the seat, door closing and the car leaving. Preserve free steering, brake, reverse, straighten, panel-specific damage, repairs and getting out. Give both seats the same server-simulated impacts. Transfer momentum between the coupe, cruiser and parked cars. Dent both vehicles locally. Let the amber marina gate break at 45 km/h of forward speed through the gate. Float in waves, then offer a free tow with damage retained. Add eight walkers who avoid obstacles, an officer who responds to serious player-caused patrol contact, and a sparring coach. Animate gaze, hands, feet, weight transfer and recovery. Let players reach with X or Circle to spar, move a cart or cooler or open a kiosk door. Keep all effects non-graphic. Give an optional Neon Circuit practice round three drone beacons and two pulse patterns. Let players aim, cycle between visible beacons, throw an energy orb and recharge for free. Award 250 CR per contributor for a win. Never target teammates or pedestrians. Offer Last Light as an optional film job. Start only with a stopped car and all players seated. Drive through two arches, cue a movie police escort, and brake in a marked finish zone within 45 seconds. Grade the run, award 400 to 1,200 fictional credits per player based on condition, and show the math. Let players spend earned credits on repairs, wristband colors or an instant energy refill. Never sell credits. Free recharge, retry and ordinary driving must always work.

Also offer a scripted Tide Bank heist with a solo AI partner or a private co-op crew. Let the crew choose either of two fictional door puzzles. Give everyone a safe start, rechargeable arcade pulse bands and two synchronized floor rings. Escape by coupe, then speedboat through four gates. Swap the pilot in co-op and keep the human in control in solo. Add an original synth score, motion-sensitive vehicle sounds, alerts and mute. Show source, ZIP and prompts in the game.

Build a walkable ocean park beyond the promenade. Walking must stop short of solid geometry. Face a low rail and press J or Cross to vault either way when the path and landing are clear. Keep the host in charge of contacts, landings and recovery.

Verify with repeatable tests, two browser sessions and saved gameplay evidence. Include a low-cost render path. Deliver a clean repository with no private configuration, user data, credentials or restricted music. Document how to start, build, test, host and customize it.

## 01   /   A playable block

Start with a complete Node HTTP and WebSocket server and a Three.js client. Serve dependencies locally. Use metres, Y up, and a route distance s that increases toward negative Z. Block out a plaza, a curving 200 m boulevard and a marina. Let a runner move relative to a free orbit camera. Give every barrier a matching collision surface. Hold the camera clear of buildings and retain its aim when the boom retracts. Make both ends look deliberate.

## 02   /   Rooms and controllers

Make the server advance at 30 Hz and broadcast at 15 Hz. Give each run an ID, each player a private seat and each room a shareable six-character code. Keep private handles out of state. Support keyboard, touch and hot-plug gamepads. Test both directions on each axis, diagonals, neutral, remapping, held keys, short taps and reconnect. Clear stale input at every pause. Preserve solo Free Roam on the bare URL.

## 03   /   The people and coupe

Model a courier, a second outfit and an original coupe at consistent scale. Use a skinned skeleton, blinking eyes, gaze, foot planting and separate idle and run cycles. Drive both doors and hands from one hinge timeline. Walk around bumpers before reaching. Allow 3.7 seconds for the occupied transfer and 1.7 for an ordinary entry or exit. Animate the former driver stepping out, bracing, regaining balance and leaving. Keep the passenger camera independent.

## 04   /   Streets and water

Replace the blockout with instanced hotels, shop windows, curved masonry and a skyline with gaps. Tile brick and concrete every two metres using diffuse, normal, occlusion, roughness and height. Keep detail at grazing angles. Use shared driveway profiles, rails and dropped curbs for wheels, feet and collision. Sample the same water depth in the road shader and at each tire. Throw spray and expanding rings only where a moving wheel touches water. Animate fronds, clouds, ripples, foam and reflected sky. Add two walkable finger piers beyond the gate, capped piles and fenders. Recess parking stalls and leave a pedestrian bypass. Batch street props and parked cars. Retiming strides from measured displacement and anchoring hands to handles should keep contact on sloped boarding surfaces. Add measured surface grip, suspension, debris reactions and localized dents. Check both road ends at driving speed, in reverse and from the sidewalk. Use oriented footprints, mass, yaw inertia and friction at the contact point. Test a 1510 kg coupe against a 1840 kg patrol and 1580 kg parked cars. Mirror an offset impact to check spin direction. Project impulse into local axes to drive belt restraint, chassis lean and panel deformation. Let the cruiser coast before it rejoins the route. Keep the side barriers solid. At the centre gate require a clear footprint and at least 12.5 m/s normal velocity. Animate broken rail fragments, gravity, four buoyancy samples, water drag, displaced waves, spray and foam. Pause the room for reconnect. Allow a free tow with R or Square, or after eight seconds. Block underwater repairs and exits. Test both seats after recovery, dry repairs, replay and the heist boat transfer.

Sweep a padded walker against every fence chord, post, prop, tree, car and wall. Slide along oblique contacts. Reject tall obstacles and occupied paths. Reserve the landing for both players and pedestrians. Animate a planted approach, a fixed support hand, hips and feet over the obstacle, then a soft landing into stride. Reuse the mesh elevations for the lawn, path and sand. Test a 16 m coupe reading at the south corner, a second crossing on a bend and a midair reconnect.

## 05   /   Last Light

On a shared 30 Hz clock, check hand reach and occlusion at the start and again at palm contact about 0.3 seconds later. Plant the feet, shift the torso and recover before a new input. A cooler glides farther than a cart. A swinging door waits for clearance. Only the coach counters. Give walkers room to step back from a shock wave. Prevent knocked cars from trapping walkers. When the driver hits a cruiser hard outside a film take, show a warning, pursuit, stop, officer approach and short detention. Release both seats without a fine. Leave idle drivers alone. Test the same sequence after a reconnect. Mara needs a final reel at Pier Cinema. Stage the stopped crew at s=52 when the driver opts in. Put Ocean Court at 88 m and Coral Arcade at 147 m. Give a studio patrol a marked bay, a lights-off circuit and a temporary response to significant impacts. Cue the escort at the first arch. Yield to pedestrians, avoid collisions and return to the bay without targeting idle players. Mark the finish at 209 m. The player can steer manually or follow the lane by holding gas. Allow 45 seconds. Resolve only after stopping in the marked zone. Clear the escort on every exit, timeout and delivery. Give the crew an explicit replay action.

## 06   /   The optional heist

Add two scripted routes. The west gallery takes one uninterrupted hold, the east atrium takes two separated by release. Mark both on the map. Begin the timer inside. Use a fictional band puzzle with rechargeable energy, friendly recovery and a joint two-ring objective. Assign the AI to the other ring in solo. Take both players into the coupe, then put the co-op passenger at the helm for four water gates. Verify both routes, disconnect recovery and replay.

## 07   /   Credit ledger

In solo and co-op, let N or L2 plus D-pad Up start or end a shared 48-second beacon drill. Aim with Shift or L2, cycle with T or L2 plus R3, switch with 1 and 2 or L1 and R1, project with F or R2, throw an orb with B or L2 plus Circle and refill with R or Square. Telegraph incoming light, animate the throw and arc, a ring of light and fading sparks. Give a defeated runner three seconds to recover, then offer a replay. Verify opposing input edges, held buttons, an in-flight disconnect and one award per contributor. Start at zero. Keep vacant solo rooms short-lived. Hand off the wallet on same-tab navigation and avoid storing untouched zero balances. Calculate every award and purchase on the host. Itemize Last Light as 400 CR plus an 800 CR condition bonus minus panel deductions, never less than 400 on success. Give each heist finisher 12,000 CR for the vault plus 4,000 for the gates. Show grade, balance and a damage-based repair quote. Offer two cosmetic band finishes and instant charge. Keep retry and recharge free. Test two seats, reconnect, insufficient credit, repeated orders, stale run IDs and a server restart.

## 08   /   Make it portable

Include the actual materials, GLBs, browser fonts and licenses. Generate new music with Web Audio. Lock dependencies. Supply npm ci, npm run build, npm start and focused tests. Extract a fresh archive outside the project and exercise solo and co-op using its server. Check the GPU console, narrow screens, camera transitions and a complete paid-out run. Label simulated and physical controller evidence separately.

## Recorded art prompts

These are original recorded art requests, separated from the reconstruction above. The asphalt and paving studies were superseded by scanned materials. The courier and coupe references informed later 3D work. The cover required those two images. No original game-wide prompt, café prompt or music prompt is asserted here.

### Courier reference before helmet removal

One original adult athletic parkour courier, full figure front view perfectly symmetrical relaxed A pose arms extended diagonally 45 degrees away from body, separated fingers together, feet shoulder width. Gloss dark navy retro motorsport full face helmet broad mirrored gold visor and white racing stripe, oversized bright coral zip-up windbreaker with white chevron and two white sleeve stripes, black gloves, dark navy tapered cargo pants with kneepads, chunky white coral sneakers. Premium stylized 3D arcade video game art, sculpted fabric creases, appealing heroic silhouette, adult proportions. Plain white studio background no shadow no text no logos no accessories. Entire body centered head to toe for 3d reconstruction.

### Coupe reference before repaint

One original fictional retrofuturist Miami sports coupe, pearl ivory paint with twin offset aquamarine racing stripes extending from hood to rear, thin vermilion trim, black panoramic smoked glass, low wide wedge, angular pop-up lights closed, slim amber running lights, black louvered rear deck, small integrated ducktail, deep dish silver five spoke rims and black tires. Front three quarter view slightly elevated, complete vehicle in frame, stylized premium 3D arcade game asset. Plain white studio, no shadow no branding no text.

### Early asphalt study

Seamless tileable square game texture, straight down orthographic flat scan of charcoal asphalt worn aggregate subtle patches fine cracks no lines. Even neutral diffuse lighting, no directional shadows, no objects, edge to edge repeating material albedo, physically detailed stylized game art.

### Early paving study

Seamless tileable square game texture, straight down orthographic flat scan of Miami promenade staggered rectangular pale warm pink limestone paving tiles narrow joints shell and coral flecks. Even neutral diffuse lighting, no directional shadows, no objects, edge to edge repeating material albedo, physically detailed stylized game art.

### Water color study

Seamless tileable square game texture, straight down orthographic flat scan of turquoise bay water with dark teal ripples and thin mint wavelets, no land or foam. Even neutral diffuse lighting, no directional shadows, no objects, edge to edge repeating material albedo, physically detailed stylized game art.

### Cover with courier and coupe reference images in that order

Create a gorgeous edge-to-edge cinematic 16:9 painterly title-screen illustration for an original Miami co-op driving adventure, premium screenprinted gouache travel poster, bold graphic shadow shapes, dry brush grain, warm sunset orange and flamingo pink against deep petrol teal. STRICT COMPOSITION: the entire LEFT 50% is quiet dark deep navy-teal atmospheric negative space for title overlay, a softly shaded dark leafy palm silhouette and shadowed asphalt, no focal details, no light sources here. Frame the action exclusively on the RIGHT HALF. On the lower RIGHT, a low rear three-quarter view of the retro sports coupe from reference 2, repaint body vivid glossy coral red with turquoise racing stripes and glowing tail lamps, parked diagonally on a wet coastal causeway. On the RIGHT behind it, two cool adult couriers matching reference 1, one coral jacket and one turquoise jacket, helmets on, backs turned, overlooking the bay. Beautiful slender palms lean into frame, luminous apricot sun near right third silhouettes a distant art deco Miami waterfront skyline, long magenta reflections on ocean, pink streaks of cloud. Moody dusk. Wide film still, beautifully composed, cohesive hand painted key art. NO text, NO lettering, NO graphic overlays, no logos or brands, no borders.

### Coconut frond

high · 2k · 21:9 · transparent · png

One single real fresh coconut palm frond botanical cutout on transparent RGBA. Wide image for a physically based game foliage texture. Orthographic perfectly straight above the entire flattened leaf. The thin pale green midrib runs exactly horizontally at 50 percent height from its short stalk BASE at extreme LEFT to its sole narrow pointed TIP at extreme RIGHT. Fill the frame with its entire silhouette, centered with a tiny transparent margin. 80 to 100 very slender separate sword-shaped tapering deep green pinnae on EACH side, irregular gaps and some overlapping pairs, parallel veins, a few dry golden sun-faded tips. Photorealistic Florida coconut palm frond with diffuse flat studio light, clean unpremultiplied edges. No drop shadows. No tree, no trunk, no text, no extra fronds, no border. No perspective or sideways curve.

### Panoramic sky

high · 4k · 21:9 · jpeg

Photoreal, very wide panoramic sky-only texture, natural Florida Atlantic maritime sky at late afternoon, camera tilted slightly upward. Entire frame is full of sky, NO ground or ocean, NO horizon. Far lower fifth shows small distant banks of scattered tropical cumulus clouds softly glowing peach and ivory, pale aquamarine atmospheric haze underneath. Huge detailed three dimensional cumulus congestus drifting in the middle right with luminous cream left edges, lavender blue shadow, feathery trails and negative space for deep rich natural blue. Upper third very deep azure blue with fine thin cirrus streaks. Authentic 70mm polarizer photography, detailed cloud texture and cotton micro-shadows without clipping. Invisible sun beyond left edge. No sun disk, no stars, no borders, no birds, no buildings, no text, no trees. Match left and right margins with clear pale blue at bottom and medium blue at top, wraparound seamless horizontal texture.
