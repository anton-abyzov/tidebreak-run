# What you can reuse

[MIT](LICENSE) covers the original Tidebreak Run game code and accompanying documentation in this source edition. This includes the procedural music code. Fonts, models, images, generated content and third-party components retain the terms below. [MEDIA.tsv](MEDIA.tsv) identifies the media files by SHA-256. Keep these notices with redistributions.

## Game art

To the extent we hold the relevant rights, you may use, copy, modify, distribute and sublicense the game art in games, game source distributions and related promotional materials, including commercially. Pass this notice along. Independent third-party licenses remain in force.

The original game art includes the app icons, launch geometry, animation adjustments, procedural Idle and the independent water normal. The launch incorporates CC0 [wooden planks](https://polyhaven.com/a/wooden_planks). The normal is already bundled. To regenerate a tile optionally run `python3 tools/waves.py` with NumPy and Pillow installed. It writes `tools/water-normal.jpg`.

## Generated components

The same game-art permission applies to generated components and their adaptations with these exceptions. Do not use generated outputs or derived data to train, fine-tune, distill or transfer knowledge to AI or machine-learning systems, or to develop products competing with Higgsfield. See [Higgsfield Terms of Use](https://higgsfield.ai/terms-of-use-agreement), particularly sections 4.4, 5.1 and 5.2. No provider endorsement is implied.

- The courier body, clothing, rig and Run clip started as a Higgsfield Image to 3D output. Both couriers use that base. The game adds its own retiming, poses and facial animation. The fitted heads use CC0 MakeHuman Community assets. [Character credits and source links](public/art/runner-sources.txt) include the meshes, skin authors, brows, hair and eyes.
- The coupe shell came from a second image-to-3D conversion. The wheels, door mechanisms, shaders, panel damage and cockpit details were developed for the game.
- The cover, shop interior, coconut frond, cloud layer and water color use Higgsfield output. The district reflection and shade atlases include the rendered environment. See the [prompt archive](PROMPTS.md) for recovered inputs. Individual generated results can vary.

## Scans and fonts

[Poly Haven](https://polyhaven.com/license) and [ambientCG](https://docs.ambientcg.com/license/) materials are CC0. Download records and credits are grouped by [general materials and HDR lighting](public/art/credits.txt), [district](public/art/district/sources.txt), [masonry](public/art/masonry/credits.txt) and [bank](public/art/bank/sources.txt).

Barlow Condensed (`title.woff2`) and DM Sans (`ui.woff2`) are distributed under SIL OFL 1.1. Preserve the [Barlow](public/barlow-license.txt) and [DM Sans](public/dm-license.txt) license files.

## Software and sound

[Three.js](licenses/three.txt) and [ws](licenses/ws.txt) are MIT licensed by their respective authors. The build copies the Three.js notice with the browser modules. The source edition synthesizes its own score and effects in Web Audio. No hosted soundtrack recordings are included or needed.
