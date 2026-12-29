# Chakravyuha · One fight through seven rings

**Combat design proposal · Ring I first**  
This plan leaves the [published prototype](https://chakravyuha-ring-i.suyashsingh.chatgpt.site) and the opening cinematic unchanged. The seven rings, their encounter order, controls and timings are game design choices. The linked passages are from K. M. Ganguli's translation of the *Mahabharata*, Book 7, *Drona Parva*.

**The objective is to punch a hole through a living army.** Every technique is available from the first input with its corresponding weapon. Practice offers every weapon and the full move list immediately. In the campaign, Abhimanyu's equipment changes with the story. Checkpoints save progress without awarding moves, upgrades or skill points.

**The unanswered question is how to get back.** A fighter can break the rank in front of him. Who keeps the ranks behind him apart? Let the player understand why Bhima's promise matters before they feel its absence in the final ring.

## The first decision

Abhimanyu cuts twice. The Captain lifts his shield. The player can drive a shoulder into it, wait for him to peek out and cut low, or abandon the attack as his spear glints. All three decisions start from the same pose. The opponent's response tells the player which one to take.

The current Rush mode counts hits and powers up Heavy. Tactical has its own counter window. Battlefield supplies extra opponents. Bring those systems into a single campaign. Keep the nine combinations in a separate testing screen. Let the main menu offer **Continue**, **New game**, and **Practice**.

## The combat loop

**Read the line → force an opening → drive through → turn to face the next threat.**

| Scale | What the player does | What changes |
| --- | --- | --- |
| One exchange | Read the enemy's shoulders, step into range, land a cut and choose a follow-up. | The opponent braces, flinches, loses balance or commits to a counter. |
| One encounter | Open the guard, exploit the opening, then adapt to a new attack pattern. | A broken shield stays broken. A downed soldier opens a route through the ranks. |
| Crossing a line | Steer the final hit left or right, then carry the same movement through the opening. | The next rank shifts to intercept. Allies and enemy standards remain visible through the gap behind you. |
| One ring | Cross the line or overcome its named defender. | Save a checkpoint in motion. The next threat is already in view. |
| After the chapter | Replay a chosen encounter, practise a technique or try a harder enemy pattern. | Record personal bests for clean deflections, damage avoided and longest varied chain. |

Advancing takes one or two strides, a dash or a surge of the chariot. There is no exploration phase, route puzzle, supply search or compulsory obstacle. Give the player a breath when a rank recoils and the dust settles.

## Make the formation fight back

**Give each combo a direction.** On a shield ram, steer left to push the Captain into the next shield or right to leave his spear arm exposed. A perfect deflection turns him across the line. A low cut pins him in place long enough to slip past. The player chooses between pressing an advantage and taking the gap. In an ordinary rank, crossing the line wins even if soldiers are still standing. A named encounter can require a disarm or defeat.

**Make the opening legible.** Two soldiers step apart, their spearheads separate, and the standard beyond them comes into view. Test a two-second opening with a forgiving check for a dash already in progress. If the line reforms, keep all damage and allow another attempt immediately. A defeated Captain leaves a permanent way through. Never reset a cleared duel because the player missed a dash.

**Let the player hear who is behind them.** [Section XXXIII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xxxiii) describes Yudhishthira and Bhima promising to follow. [Section XLI](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xli) describes Jayadratha's silver boar standard and how he closes the passage. In Ring I, Bhima answers Abhimanyu's call and allied banners surge forward. Repeat the call at the next breach. This time the silver boar crosses the gap, arrows interrupt the reply and the allied banners disappear. Show the separation in the player's view even with sound muted. The player succeeded in breaking through. The separation is a story event.

**Give Abhimanyu a signature action.** In [Section XLIII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xliii), the Gandharva weapon and Abhimanyu's chariot manoeuvres make him appear as many warriors. In the proposed chariot sequence, spend a full meter with U to send two fleeting images along your recent paths. Two enemy groups turn to aim at the false targets. For the next two beats, steer through the exposed centre or turn and fire at a vulnerable flank. The images draw attention and deal no damage. Keep the real chariot solid with a clear saffron standard. A reduced-effects setting uses two faint dust trails. This technique is available as soon as the chariot sequence begins.

**Change the enemy's intent.** After Lakshmana falls, Duryodhana calls for Abhimanyu's death and six warriors surround him in [Section XLIV](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xliv). In the game, the first coordinated attack interrupts the safe pause the player has learned to expect after a duel. One opponent keeps the shield busy, a second aims for the bow and another moves to close the gap. Show the attackers taking position. Limit simultaneous strikes so a skilled player always has a response. The shift from orderly duels to overlapping attacks is our dramatic staging.

**Carry the player's skill across weapon losses.** In [Sections XLVI](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xlvi) and [XLVII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xlvii), Abhimanyu loses his bow and chariot, fights with sword and shield, takes up a wheel and ultimately fights with a mace. Preserve the player's rhythm as the reach, weight and consequences change.

| Same input | Bow on chariot | Sword and shield | Chariot wheel | Mace |
| --- | --- | --- | --- | --- |
| J → J → L | Two quick shots and a shot to the enemy bow | Two cuts and a shield ram | Two rim strikes and a driving shove | Two short blows and an overhead strike |
| Side dodge → J | Swerve and fire | Cut past the spear arm | Roll the rim sideways into a guard | Pivot into a short body blow |
| Timed K → L | Intercept a shot and return fire | Catch the spear and counter | Brace the wheel and drive forward | Deflect with the haft and swing back |

The sword duel remains a practical first combat test. For a campaign opening closer to the text, begin with Abhimanyu holding the bow and Sumitra driving, as in [Section XXXIII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xxxiii) and [Section XXXIV](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xxxiv). Sumitra cautions Abhimanyu, who laughs and urges him on. Let that exchange play as the player draws the first arrow. Give the player aim and lateral steering while Sumitra handles forward motion. Move the full sword duel to the on-foot portion.

## Sword and shield

**J** or left click attacks lightly. **L** or right click attacks heavily. **K** raises the shield. **Space** evades in the movement direction. **U** spends a full gold meter. **E** performs a contextual disarm or finisher. The touch layout keeps Strike, Heavy, Deflect, Dodge and Burst, with the contextual action appearing only when available.

### From the same two cuts

~~~text
J  Opening cut
├─ L  Rising cut
│  ├─ J  Step through and pursue
│  └─ L  Drive a lifted soldier into the ground
└─ J  Returning cut
   ├─ J  Thrust at an exposed opponent
   ├─ L  Shield ram against a braced opponent
   ├─ wait for the blade to settle, then J  Low cut under a high guard
   └─ K or Dodge  Break off to answer a counter
~~~

Each branch needs its own animation, contact point and enemy reaction. A heavy enemy can stumble or expose an arm under a rising cut. Only an unbraced light soldier can be lifted. A missed opener can still flow into the next swing, but a lift or knockdown follow-up requires a successful hit.

| Input | Move | Best use and risk |
| --- | --- | --- |
| J → J → J | Three cuts | Fast damage to exposed targets. The final thrust glances off a raised shield and leaves the player extended. |
| J → J → L | Shield ram | Abhimanyu plants his foot and drives his own shield forward. High guard damage, little health damage, long recovery on a miss. |
| J → J → wait → J | Low feint | When the Captain raises his shield, slip a cut beneath the rim. Waiting is dangerous against a quick thrust. |
| J → L → J | Rising pursuit | Lift a light opponent or force a larger enemy back, then step in to keep pressure. |
| J → L → L | Ground strike | Bring an airborne soldier down. Nearby enemies recoil. A braced Captain stays grounded and can punish the attempt. |
| Hold L, then release | Committed cleave | A planted two-handed cut that cracks guard. Side-step it and Abhimanyu is briefly exposed. |
| Forward dodge → J | Closing cut | Get inside the spear tip. A mistimed approach runs straight into the point. |
| Side dodge → L | Flank cut | Pass a charge and pivot into the enemy's exposed side. A direct backward dodge stays out of reach. |
| Timed K → J | Quick reply | Deflect and immediately cut the weapon arm. Short recovery leaves room to defend again. |
| Timed K → L | Heavy reply | Trap the spear against the shield and drive upward. Strong stagger, but another enemy can interrupt. |
| K held → J | Shield bash | Check a light enemy and make breathing room. A successful timed deflection takes priority over the bash. |
| U at full charge | Heroic Burst | Sweep surrounding soldiers away or force a duelist back. Spending it for an opening leaves no emergency escape. |

**An example exchange.** Close with a forward dodge and J. That closing cut counts as the opener. The Captain braces. Follow with J → L to finish the shield ram. His spear flashes gold. Deflect with K, choose L to lever the spear aside, then use E while he is off balance to wrench away the damaged shield. He changes grip and comes back with a two-handed sweep. The next decision belongs to the player.

**Use the ranks.** A ram in open space buys distance. Drive one soldier into a second and both lose balance. The front rank has to choose between covering its fallen men and blocking the breach.

## What makes it feel responsive

- **Branch on input.** Tap for each swing. Hold-to-repeat remains an optional accessibility setting. The game remembers the last move, its result and the direction of the dodge. A hit counter alone never chooses a move.
- **Give the player a beat.** Start with a 145 ms input buffer. After the second light hit, a prompt third press gives the thrust. When the wrist settles, a second window gives the feint. Test roughly 100–300 ms and 330–550 ms after contact respectively. Freeze those timers during impact pauses.
- **Let defence interrupt recovery.** Light recovery can flow into guard or dodge after contact. A heavy swing commits once the front foot plants. A well-timed deflection earns a reply for about 0.8 seconds. Ordinary blocking drains stamina. A red charge breaks through a held shield.
- **Reward decisions.** Light attacks stay available at low stamina. Heavy attacks, blocking and repeated dodges spend stamina. Varied hits, last-moment dodges and deflections build Burst. Repeating one attack fills it more slowly.
- **Separate guard and stagger.** Guard belongs to equipment. Cracks and splinters persist. Stagger belongs to balance and recovers over time. At full stagger, take the contextual action or keep attacking. The first Captain event strips his shield. His final event disarms him and opens the breach. Missing the opportunity never locks progress.
- **Sell contact.** Use separate reactions for steel on shield, a clean cut, a missed swing and a break. Start with 45 ms of impact pause on a light hit, 75 ms on a heavy, 90 ms on a deflection and 130 ms on a shatter. Keep the blade, contact sparks, sound and defender recoil on the same frame.

## Camera, battlefield and interface

Keep a close shoulder view while advancing. Ease wider for a sweep, red charge or second opponent. Keep both feet and the spear tip in frame during a duel. Let movement steer the next attack between enemies. Preserve the selected target during a committed swing. Provide a manual lock toggle and a reduced-shake option.

Gold glints accompany a short metallic ring. A red lane and raised spear signal a charge. Give threats outside the frame a directional warning. In groups, one soldier commits first while the others move to cut off escapes. Later opponents can coordinate after the player has learned the warnings.

Show health, stamina, Burst, enemy health and guard. Show the stagger opportunity on the enemy. During the first duel only, display a short branching input hint after two cuts. Put the full move list, a replayable demonstration and an input history in Practice. Keep damage numbers and combo scoring optional.

## Ring I · Sword prototype · Target first playthrough of 60–90 seconds

The times describe an example run. Enemy health, shield damage and movement trigger transitions. Skilled players can clear it faster.

| Time | Action | What the player learns |
| --- | --- | --- |
| 0–8 s | The cinematic ends. The Captain lowers his spear. Bhima calls from behind and Abhimanyu answers. | Close the distance and see who is following. |
| 8–22 s | The Captain takes a cut, then braces. A repeated thrust visibly bounces off his shield. | Choose between a thrust, ram and delayed low cut. |
| 22–38 s | He probes with a gold thrust and follows with a red charge. | Deflect and reply, or sidestep and strike from the flank. |
| 38–52 s | His shield cracks. A contextual disarm or another heavy blow tears it away. | A successful combo changes the rest of the encounter. |
| 52–70 s | The Captain grips his spear with both hands, sweeps low and retreats for a running thrust. | Read a new rhythm. Spend Burst or save it and counter. |
| 70–85 s | Disarm or defeat him. Carry the last attack through the breach. The camera catches Bhima's banner behind Abhimanyu as Jayadratha cuts across the opening. | The player broke the line. The others cannot follow. |

Checkpoint at the start of each ring. Restart directly in the encounter after defeat. Allow a replay of the opening from the menu.

## Seven rings, one control scheme · Proposed campaign order

| Ring | Encounter | New demand |
| --- | --- | --- |
| I · The Breach | Spear Captain | Shoot the Captain's guard aside and drive Sumitra's chariot through the ranks. Bhima answers from behind. |
| II · The Gate Closes | Elephant Guard | Evade a charge and fire into the exposed flank. See Jayadratha seal the exit. |
| III · A Familiar Bow | Kritavarma | Interrupt a volley or use the Gandharva illusion to split the archers' aim. |
| IV · The Prince | Lakshmana and the encirclement | After Lakshmana falls, archers interrupt the familiar rhythm. Break off a combo to evade the second attack. |
| V · On Foot | Kripacharya and flankers | Lose the bow and chariot in play. Switch targets between cuts and use the shield to control space. |
| VI · The Wheel | Karna and the surrounding ranks | The sword and shield break. Lift a wheel, use it to cover an advance, bash with Light or commit to a throw with Heavy. |
| VII · The Last Duel | Dushasana's son | The wheel breaks. A familiar opening appears toward Bhima. Choose where to spend the next strike, then face the mace duel. |

The player's mastery carries the progression. First they can turn an entire line. Later they have to create enough room for a single step. In the last duel, let the player earn the double knockdown. Mark the encounter complete before the story's final reversal. Never ask the player to win an impossible recovery prompt.

## Ring VII · The way back

### What Abhimanyu knows

In [Drona Parva XXXIII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xxxiii), Abhimanyu warns the Pandavas before entering that, if danger overtakes him, he cannot get back out. They promise to follow. [Section XLI](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xli) describes Jayadratha blocking them. [Sections XLVI](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xlvi) and [XLVII](https://sacred-texts.com/book/the-mahabharata-book-7-drona-parva/section-xlvii) describe a coordinated attack, the loss of his weapons and the fatal exchange after both mace fighters fall. He keeps fighting with extraordinary skill. The account gives us no particular seventh-ring manoeuvre he forgot.

The following choice, battlefield layout and dialogue are inventions for the adaptation. The player is deciding what to do with a moment of uncertainty. The campaign has one ending.

### Teach the player to expect an answer

1. **Entry.** On the first clean breach, allied shields hold the opening for a moment. Bhima calls from behind. Let his banner and his voice occupy the same side of the screen. Give the player time to turn and see him.
2. **Separation.** At the second breach, repeat the exact camera movement. Jayadratha's silver boar standard crosses the player's old path. Bhima's reply cuts off. Keep the player moving and keep the controls responsive.
3. **Recognition.** In later fights, leave broken chariot wheels, torn standards and fallen shields where the player remembers them. Returning to a familiar landmark reveals a fresh rank occupying the path. The old route still exists in the player's memory.

### One opening, one strike

After the wheel splinters and Abhimanyu takes up the mace, his first successful counter separates two shields. The familiar banner is just visible beyond a second rank. Dushasana's son is closing from the other side. Let the camera widen enough to see both. Leave the moment open until the player commits a direction. Keep the ordinary combat controls and use the existing opening cue. No dialogue menu, countdown, exit marker or move unlock.

| Player action | Immediate payoff | Cost in the duel |
| --- | --- | --- |
| Drive the mace toward Bhima's banner | Break the near rank and gain a wide patch of ground. For a moment the player sees Jayadratha's line between them and the Pandavas. | The opponent keeps his balance and takes the initiative. His first swing has room to dodge. |
| Turn into the incoming mace | Counter the advance. The opponent starts the duel on one knee, vulnerable to a follow-up. | The opening behind Abhimanyu closes. His next dodge must fit inside the tighter circle. |

Let both choices pay off on the first exchange. Keep the extra space or stagger until the player spends it. A player who looks back should understand what the second rank is doing. Never teleport them to the centre or penalise them for trying to reach their allies.

**Optional original dialogue.** When the shields part, Abhimanyu calls, “Bhima?” The returning sound is the knock of shields meeting. Put the call in subtitles and let the silver boar obscure the allied banner so the scene reads without sound.

### End the duel honestly

The objective is to bring the other mace fighter down. The player must earn the final opening and land that blow. On contact, both warriors fall. Save completion, fade the combat HUD and let the camera remain at ground level. Dushasana's son rises first and strikes as Abhimanyu tries to rise. Return to Sanjaya's existing closing line in [story.js](story.js). No failed-input sound, game-over screen, forced health drain or unwinnable button prompt. An ordinary defeat before the mutual blow still restarts the duel.

**Test in silence.** Ask the player what they saw through the shields, what they hoped their next strike would achieve and why they could not get back. If they thought they missed an unlock, took a wrong turn or failed a recovery input, revise the staging.

## First playable milestone

Build a single Spear Captain with a shielded and unshielded moveset. Give him two neighbouring shield bearers who respond to his movement without attacking during the duel. Prioritise the three endings after J → J, the two deflection replies, the flank cut and the live shield removal. Include a practice soldier to test the rising cut. Test a second version of the breach in which the player can pass the Captain while he is still standing. Compare which version makes the formation itself feel more important.

**Playtest question.** After two cuts, can a new player explain why they chose the next button? Watch whether they recognise a raised shield, change their response to a red charge and notice that the Captain fights differently after losing his shield. Check the same decisions with touch controls, muted audio and reduced camera motion.
