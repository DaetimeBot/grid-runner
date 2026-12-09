# The short names in the game code

The game uses short names to keep lines compact; this says what each one is. Search the files in `js/` for `const NAME=`, `let NAME=` or `var NAME=` to find where one is made. The number in brackets is the file it lives in (`[05]` = `js/05-reward-tables.js`). Keep this up to date when you add a new short name.

```
The world
  T        three.js (THREE)                               [01]   S     the 3D scene                                    [01]
  R        the WebGL renderer                             [01]   C     every cycle (you, AI riders); AIs = the AI ones  [01]
  P        your own cycle                                 [01]   HALF  half the arena's width (450 full, smaller later)  [01]
  MAX      light-wall length (points, ~1 per unit)        [01]   H     a cheap hash used for scenery                   [01]
  SPD/BST  cruise / boost speed (units a second)          [03]   now   the game clock (seconds)                        [04]
  run      true while riding                              [04]   remotes  other live riders, by peer id                [05]
  LIVE     true on the real website (talks to the relay)  [01]   PF/PFN  this device: 'd' PC or 'm' Mobile, and its name [01]
Settings and saving
  SET      saved settings (localStorage gr-set)           [01]   GFX   graphics settings (gr-gfx)                      [01]
  STO      whether local storage works                    [01]   SNK/SNS  sound settings key / values                  [03]
  KB/KM    key bindings (keyboard / mouse)                [04]   RNG/MK  minimap range / scale                         [04]
  MMS/MMR  minimap size / range choices                   [26]
Rider progress
  PROG     XP, level, chosen trail style, glow, burst     [05]   PRO/PROK  rider names on this device / its storage key [09]
  XPV      how much XP each thing is worth                [05]   DXP_END   end of Double XP week (dxpOn() says if on) [13]
  EXR      the exclusive rewards, in order (bits of EXS)  [05]   EXS   which exclusives you have (one bit each)          [10]
  CLD/CLN  the Claude-win milestones (5,10,25,50,100)     [05]   CWN   your wins against Claude                         [10]
  XCOL     level-up colors   PAL all colors               [05]   STY   trail styles    GLOW glows    DBR derez bursts    [05]
  TIER     tiers (Copper ... God)                         [05]   RANK  titles by level (Rookie ... )                    [05]
  NWR/NWS  rewards marked NEW / whether shown             [15]   STK   daily challenge streak {d: day, n: count}        [15]
  CHL/CHS  daily and weekly challenges (server / local)   [17]   WNG   tournament winnings and gifts                    [15]
  CR       credits: balance, pledge, pool                 [15]   SES   this month's season                              [15]
  RV...    rivals: RV per rider, RVT times, RVA/RVN       [14]   HVO   kill-streak glow strengths                       [13]
Items and effects
  ITM      the items (name, color, what it does)          [05]   itm   the item you hold (0 = none)                     [07]
  BX...    item boxes and their shapes (BXG/BXE/BXB...)   [12]   DCY   decoys    LZ... laser    SZ... slow zone          [12]
  FXN/GLT  the particle pool size / glow light             [11]   PG/PH/PR  particle geometry and lists                  [02]
  SND      the sound player                               [03]   AC    the browser's AudioContext                       [03]
People and matches
  FR       friends: code, list snapshot, sync state       [05]   FRI   small icons for the friends list                  [18]
  AL       the arena live card                            [18]   DL    Discord linking state                            [17]
  WIN      kills needed to win the round                  [07]   TN/TS tournament state (see tnRead())             [07]
  TCDV     seconds between Start and the tournament move  [21]   TSC   scheduled tournaments list and form             [22]
  BR/CM/VG Claude's duel brain, moods, and its look-ahead [08]   RP    Public Arena round prizes                         [17]
  QCP      quick-chat phrases                             [25]   PNL   how to close each panel                           [20]
  TK       tokens: balance in tenths, paid tournaments   [15]   EVS   Level Rush state from the server (evSet)          [32]
  GAR      the Garage: open, tab, what the bike shows    [33]   GX/GZ where the bike is parked in the Garage       [33]
  GAR_FOV  the Garage's close-up lens; GAR_R/GAR_Y/GAR_FILL/GAR_MAXPX frame the bike   [33]
  FD       the menu card box: card on top, the list, timers [34]   fdShow/fdGo/fdSync pick, flip and refresh it  [34]
  WHL      the wheels: id, name, line, builder             [35]   whSet put wheel style i on a bike (c.wl, c.whi)    [35]
  whNet    the wheels' index sent in presence (wh)         [35]   bdNet the body's index sent in presence (bd)        [36]
  BODY     the bike bodies: id, name, line, builder        [36]   bdSet put body i on a bike (c.bl, c.bdi)           [36]
  SHOPP    the shop's prices in casino coins, by shop id  [05]   SH  what this rider owns and has on, the shop's answer [05]
  shOwn    owned (or not for sale); shCur/shSave SH's record [05] shBuy/shWallet buy, ask for coins and what is owned [37]
  shEarly  a level reward the rider bought before its level [05]  STY_STILL trail styles that do not move          [05]
  garHow   how an item is unlocked or what it costs        [33]   garSmall the short line on a Garage card            [33]
  shCoins  this rider's casino coins (cash + bank), or -1   [37]   mcoinShow the coins line on the menu card (#mcoin)  [37]
  PFX      paints that change color as you ride, by color [37]   SHOPD/SHOPG shop items' lines and paint swatches  [37]
  SVC/svc  the service record counters of this rider    [38]   svcAdd/svcFlush count one, save them (gr-svc)    [38]
  recRender the Combat Record tab of Progress            [38]   recStats its numbers: [value, label, note]          [38]
  acctSet  the Account part of Settings (#stac)          [16]   acctBody what it holds: names, Discord, backup     [16]
  acctGo   open Settings at Account (true: at Discord)    [16]   acRefresh redraw Settings and Progress after a change [16]
  chCache  the challenge lists kept for offline play     [17]   chRebase turn a kept list into today's challenges  [17]
  chSettle pay what was earned offline, once online       [17]   chAgo  the date n days before a day                 [17]
  orwLoad/orwSave Public Arena rounds won offline, unpaid [17]   stkAt  count a past day in the daily streak         [17]
  VC/VCX   proximity voice chat (null where unsupported)  [01]   AIN/K0/W0  original AI names / HUD text, for restoring  [27]
All the js files are one <script> on the page, so a name made in one file can be used in any other (after its file has run).
```
