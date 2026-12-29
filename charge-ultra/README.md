# Ring I · Room for One

From the game directory run `npm run charge`. Open [the charge](http://127.0.0.1:5177/charge.html). Choose **Enter the charge** to start under fire, or **Watch opening** to play the existing film first. Both lead to the same 90 seconds. The opening uses the existing cinematic player and voice selection. The 3D battle begins after the title.

## Play

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Steer | A / D or left / right arrows | Left / right buttons on touch |
| Switch marked targets | Q | Point or drag toward a target |
| Quick arrow | J | Left click or Quick |
| Heavy arrow | L | Right click or Heavy |
| Deflect | K | Deflect |
| Dodge | Space | Dodge |
| Arrow burst | U at full focus | Burst |
| Timed action | Press the displayed key | Click or tap the circle |
| Pause and resume | Escape or P | Pause button |
| Sound | M | Sound button |

The circle over a distant enemy marks your current target. A diamond marks an alternative. Hold a shot to draw the bow and release to fire. Deflect when the incoming attack warning turns gold. Land hits and timed actions to build focus. A green steering cue means the horses are clear of the wreck.

During a struggle, the camera moves in and the archery controls disappear. Act before the gold ring empties. A wrong key gives you another chance within the same window. An early success earns extra focus. Open **Controls** or pause to enable **Complete timed actions automatically**. This setting is saved in the current browser. It leaves steering, shooting, and regular defense with the player.

## The ride

| Seconds | What happens | What the player controls |
| --- | --- | --- |
| 0–19 | Red standards mark enemy bowmen. Broken chariots cut across the road. | Steer around wrecks, interrupt volleys or deflect them. |
| 19–24 | The Captain locks wheels. The viewpoint drops to the axle. | K catches the rail. A miss throws Abhimanyu against it and costs ten health. |
| 24–31 | The carts separate. The Captain draws back his spear. | Land two quick shots, steer right and deflect. |
| 31–40 | The Captain thrusts across the rail. | K catches the shaft. Hold J for about 0.83 seconds or tap it four times. L breaks the spear. A successful break contributes one of the two hits needed to open the choice. |
| 40–46 | The reserve closes behind the Captain. | Finish pinning him with J if needed. Use L against him for a narrow opening or switch to the reserve and shoot to make room for Bhima. |
| 46–56 | The Captain vaults aboard. | Space ducks, K traps his wrist, J strikes, L throws him out. Repel at least two of these attacks after shooting the reserve to earn the wide breach. |
| 56–70 | Sumitra takes the opening. The camera swings around the back rail. | Steer left. Shoot the pursuer. On the wide route Bhima's archers cover the turn. |
| 70–90 | The white parasol appears. Three files of guards close around the king. | Steer through the last wrecks and break the escort before the clock expires. |

Missed prompts cost health and lead to recovery movements. A failed opening leaves room for Abhimanyu alone. This version keeps the sequence at 90 seconds by giving Sumitra a narrow fallback instead of repeating the Captain encounter. Running out of health ends the ride early. The wider breach, Captain and timed actions are game adaptations. See [the seven-ring plan](../CHAKRAVYUHA-SEVEN-RING-PLAN.md) for the story background.

## Reference study

The [GameFAQs walkthrough](https://gamefaqs.gamespot.com/ps4/439853-god-of-war-ragnarok-valhalla/faqs/81756/chapter-1-surviving-fimbulwinter) describes how the opening sled ride in *God of War Ragnarök* alternates steering with prompted defense, a sustained struggle and changing inputs. [Push Square](https://www.pushsquare.com/guides/god-of-war-ragnarok-surviving-fimbulwinter-walkthrough) documents how collisions cost health between encounters. [PlayStation’s accessibility guide](https://www.playstation.com/en-us/games/god-of-war-ragnarok/accessibility/) explains the option to hold a button for repeated actions.

Here the player faces an active battle from the first frame. Each return to the road introduces a decision. After the collision, pin the Captain. After the spear, choose whose path to open. After the boarding, look back to see who made it through. The handoffs run on one clock, with no separate movies during the ride.

## Verification

With the development server running, `npm run check:charge` runs the simulation at three update rates and checks the browser controls in Chrome. The development-only `?test` hooks support scripted poses and inputs. `CHARGE_URL` can point to a different development port. Use `npm run build` to generate the production pages.
