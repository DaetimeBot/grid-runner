/* ===== ping: round trip to the game server, shown for every rider in the match ===== */
function pingMs() {
  const r = room;
  return LIVE && r && r.rtt > 0 ? Math.round(r.rtt) : 0;
}
function pgc(ms) {
  return !ms ? 0 : ms <= 60 ? 1 : ms <= 110 ? 2 : ms <= 180 ? 3 : 4;
}
function pingEl(ms, own) {
  const e = mkEl('span', 'png pg' + pgc(ms), ms ? ms + ' ms' : '-- ms');
  e.title = 'Round trip to the game server';
  if (own) e.classList.add('pngv');
  return e;
}
function pingUI() {
  const ms = pingMs();
  document.querySelectorAll('.pngv').forEach(e => {
    const t = ms ? ms + ' ms' : '-- ms';
    if (e.textContent !== t) e.textContent = t;
    e.className = 'png pngv pg' + pgc(ms);
  });
}
function applyPing() {
  document.body.classList.toggle('nopng', !SET.png);
}
/* ===== version box ===== */
function verText() {
  const b = window.GR_BUILD ? String(window.GR_BUILD).slice(0, 7) : '';
  return 'v' + VER + (b ? ' · ' + b : LIVE ? '' : ' · Claude');
}
const CHANGES = [
  [
    '2.86.1',
    'One big Play button',
    [
      'Play fills the public arena card. To host a private match or join by code, open Friends and choose Private match. Return to lobby appears on the menu while you’re in a private room.'
    ]
  ],
  [
    '2.86.0',
    'Arena & Item Overhaul',
    [
      'Three rotating public arenas, clearer tower edges and safer spawns with room to turn. The camera snaps behind your bike when you return.',
      'Mystery boxes roll faster. Try Air Brake, Blink, Second Chance, Trail Breaker and Overcharge alongside seven rebalanced favorites.',
      'Earn a little XP and boost for a Close Call, Thread the Needle or Escape Artist. These moves never change the match score.'
    ]
  ],
  [
    '2.85.2',
    'Quicker turn updates',
    [
      'Turns and crashes reach other riders sooner on high-refresh screens. A ping or game event no longer holds up your next position update.',
      'When you switch public arenas, your ping now starts with a measurement from the new arena.'
    ]
  ],
  [
    '2.85.1',
    'All three modes on your phone',
    [
      'Play, Duel and Tournament stay together above the news on upright phones. The live score and queue share a row.',
      'Tap the score for standings or Details for the selected duel difficulty. The Item guide is beside Public arena.'
    ]
  ],
  [
    '2.85.0',
    'A steadier ride menu',
    [
      'Play stays in place as the arena changes. Tap the live score to see the standings, or queue for the next match.',
      'Return to lobby takes you back to your private room. Your rider card shows the bike you have equipped.',
      'Back remembers where you were, and menu hints follow your keyboard, controller or touch controls.'
    ]
  ],
  [
    '2.84.0',
    'A new ride menu and Garage',
    [
      'Start a private match from Play with friends on the menu. Invite online friends from your lobby and find Discord in Friends.',
      'See your next reward and challenges in Progress. Preview a new unlock on your bike, or filter the Garage by New and Owned.',
      'Compare your longest ride, wins and derezzes with friends or the global leaders.',
      'Settings now has five sections. Check ping and frame timing together in Display & Performance, or manage your rider in Account.',
      'Open the version badge for release notes whenever you like.'
    ]
  ],
  [
    '2.83.0',
    'Quieter item pickups',
    [
      'Choose Item pickup pop-ups in Settings to turn pickup help off or back on. After three pickup notices you can also hide them from the ride.',
      'Your item slot, controls, Item guide and messages about using an item stay available.'
    ]
  ],
  [
    '2.82.0',
    'Next-round arena rules',
    [
      'The owner can set the score target, bots and items for the next match in each public arena. Look for the new rules on the results screen.',
      'A smaller owner panel keeps the arena in view while changing rules or helping riders.',
      'The owner can check crash reports, lag votes and performance by version on the main menu.'
    ]
  ],
  [
    '2.81.0',
    'A tougher Claude',
    [
      'Claude on Hard has a new brain. It sees tight gaps and walls up close, weighs riding straight on as well as turning, will not ride into a crossing you reach first, and races you for open floor.',
      'Hard is tough but beatable: in our tests a rider with quick, human reactions wins about 1 round in 3 against it, against about 2 in 3 before.',
      'Normal Claude now plays like the old Hard. Easy is unchanged, and so are the AI riders in the arena.',
      'Claude no longer rides beside you round the edge for ages: after a moment it boosts ahead and cuts in.'
    ]
  ],
  [
    '2.80.0',
    'Close finishes and private matches',
    [
      'The Public Arena now calls close finishes for everyone. The first rider the arena sees reach the target gets the win, the XP and the chance to collect the match prize.',
      'The menu, live scores, ride counter and leaderboard show the current target when the arena rules change.',
      'Open Friends and choose Play with friends to create a private match or join by code. You can also return to your lobby there.'
    ]
  ],
  [
    '2.78.1',
    'Waiting coins, paid fairly',
    [
      'Matches you won offline or before linking Discord are now paid even when they are older than a match already paid to your Discord account, for example wins kept on another device.',
      'If some kept wins cannot be paid (at most 40 a day, at least 2 minutes apart, for each Discord account), the game now says so instead of dropping them quietly.',
      'Each challenge pays its casino coins once per Discord account, whichever of your riders is linked.'
    ]
  ],
  [
    '2.78.0',
    'Free colors, and coins waiting for you',
    [
      'Eight colors are now free for every rider from the start: Neon Cyan, Electric Blue, Synthwave, Laser Red, Tangerine, Toxic Lime, Volt Green and Ghost White. Pick yours in the Garage, Paint.',
      'New riders start on the standard bike in one of the free colors, never with something left over from whoever rode on the same device before.',
      'Not linked to Discord yet? The Public Arena matches you win now keep their casino coins for 7 days. Link your rider in Settings, Discord role, to collect them, then spend them in the Garage shop on wheels, bodies, paint and more.',
      'The win screen, the menu and the Garage show how many coins are waiting for you.'
    ]
  ],
  [
    '2.77.2',
    'Claude Slayer role retired',
    [
      'Discord: the Claude Slayer role is retired. Grid Rider is now the one role for linked riders.',
      'Beating Claude on Hard still unlocks Claude Slayer in the game, with the Neural glow.'
    ]
  ],
  [
    '2.77.1',
    'One Discord role: Grid Rider',
    [
      'Discord: every linked rider now gets the Grid Rider role, whatever their level. The rank roles (Copper to God) are retired.',
      'Not linked yet? Link your rider in Settings, Discord role, to get it.'
    ]
  ],
  [
    '2.77.0',
    'Item guide',
    [
      "New Item guide: what's in the item boxes and how to use each item well. Open it from the button under Play, Item guide in the pause menu, or an item tip.",
      'The first few times you get each item, a short note beside it says what it does and how to use it.',
      "Holding a Mine shows a white ring where it will land, and your own Mines look white on your screen: they can't hurt you. Red Mines are other riders'.",
      'When an item derezzes you, the message says which one, like "Derezzed by Ember\'s Mine".',
      'Using an item says what it did. With a controller, the item slot shows its button: X, or Square on a PlayStation controller.'
    ]
  ],
  [
    '2.76.0',
    'Owner events: speed rounds, item storms and bounties',
    [
      'Speed round: for a few minutes everyone in the public arena rides 25% faster.',
      'Item storm: item boxes come back four times as fast.',
      'Bounty: the owner can put a bounty on a rider. Every time you derez them you get +300 bonus XP.',
      "The owner can also start an Owner's Cup tournament on the spot, with casino coins for the champion and every rider, and plan Double XP for later (Discord gets a ping when it starts)."
    ]
  ],
  [
    '2.75.0',
    'Owner tools: warnings, chat log and more',
    [
      'The owner can now send a rider a private warning. It pops up on their screen until they press OK.',
      'The owner can see the recent chat from every public arena, and can reset a rider\'s name: everyone sees them as "Rider" until they pick a new name.',
      'A ban from the owner now follows the rider to any device, not just the one they were on.',
      "The Admin panel also has live stats (riders online, today's peak, riders this week) and a card for each rider."
    ]
  ],
  [
    '2.74.1',
    'Neon Cyan',
    [
      'The light blue starting color is now called Neon Cyan. It is the same color, so if you ride it nothing changes.',
      "The Classic and Phantom bodies in the Garage, and the Glow setting, now describe the look in Grid Runner's own words."
    ]
  ],
  [
    '2.74.0',
    'Owner announcements and events',
    [
      'The owner can now post announcements: a gold message pops up for every rider, in every arena and on the menus.',
      'The owner can also switch on Double XP at any time, for 30 minutes to a few hours. It adds to prime time and Double XP week.',
      'Some nights the public arena may have special rules: first to 10 or 50, no bots, or no items. Tournaments, private matches and duels always keep their own rules.'
    ]
  ],
  [
    '2.73.0',
    'The Owner tag',
    [
      "Cook, the game's owner, now has a gold Owner tag: on the leaderboards, on the board during a match, and on the name tag over the bike (a gold star and OWNER).",
      'When the owner joins or leaves the server, everyone riding sees a gold banner saying so.',
      'Nobody else can wear it: the server only gives it to the owner after checking.'
    ]
  ],
  [
    '2.72.0',
    'Daily Tournament',
    [
      'A tournament every day at 6 PM Alaska time (7 PM Pacific, 10 PM Eastern). It shows up in Upcoming on the Tournament menu in the morning, and Discord pings everyone in #tournaments when it is posted and 10 minutes before the start.',
      'The prize is real casino coins: 10,000 to the champion and 2,500 to every other rider who plays. They land in your Discord casino a moment after the final, and the champion screen says what you got.',
      'Sign up like any scheduled tournament (it needs an account and a linked Discord). It needs at least 2 riders by 6 PM, or it is called off for that day. One of the riders who signed up hosts it, and their game opens the lobby at the start. Nobody can cancel it.'
    ]
  ],
  [
    '2.71.12',
    'No XP strip',
    [
      "The thin orange strip along the bottom of the screen while riding is gone. Your level and XP are still at the top left (LV · XP), and the full bar is on the menu's profile card."
    ]
  ],
  [
    '2.71.11',
    'Fullscreen button on Android',
    [
      'Android phones and tablets now have the Fullscreen button on the main menu too, beside the sound button. Tap it to fill the screen, tap again to leave.',
      'iPhones do not show it: Safari on an iPhone does not let a page go fullscreen. Add to Home Screen (Install app) is the closest there.',
      'Held upright, the two buttons sit at the top right with the connection status under them, so the title keeps its line. Held sideways, the two buttons stay in view, and Report a bug moves to the end of the column, under the version.'
    ]
  ],
  [
    '2.71.10',
    'Fuller light walls',
    [
      'Light walls are solid bands of light again, the full height of the wall, as they were before 2.68. Since 2.68 the top half faded out and a thin white line ran low along them, so a wall looked like a thin line across the floor.',
      'They keep the slow shimmer and the glow where they meet the floor, and now have a bright top edge, so you can see how tall a wall is from far away.'
    ]
  ],
  [
    '2.71.9',
    'Fullscreen on PC',
    [
      'The main menu on a computer has a Fullscreen button beside the sound button, and Settings has a Fullscreen switch on computers too, so you can change it mid-ride.',
      'In Chrome and Edge, Esc still pauses in fullscreen, and holding Esc leaves it (the game stays paused while you hold). In other browsers Esc leaves fullscreen, and during a ride the pause menu opens.',
      'Holding Esc closes one thing, not one panel after another.'
    ]
  ],
  [
    '2.71.8',
    'Slow phones lose the floor reflection',
    [
      'On a phone that keeps running slowly, the game tries switching the floor reflection off. If that makes it clearly smoother, it stays off for the visit, with a note. Settings, Graphics brings it back.',
      'Phones that keep up, and phones the system itself holds at 30 frames a second (such as an iPhone in Low Power Mode), keep their reflection.'
    ]
  ],
  [
    '2.71.7',
    'Smoother on Android',
    [
      'Android phones get the same lighter drawing as iPhones, and the game now works out where everything in the scene is once a frame instead of twice, which matters most on phones with slower processors.',
      'The minimap leaves far less throwaway memory behind.'
    ]
  ],
  [
    '2.71.6',
    'Smoother on iPhone',
    [
      'Phones run smoother: with the glow on (the default), the game no longer draws a full-sharpness picture behind the glow that nobody could see. It looks the same and does a lot less work every frame.',
      'The minimap no longer creates throwaway memory on every redraw, which could cause small hitches.'
    ]
  ],
  [
    '2.71.5',
    'A harder Normal Claude',
    [
      'Claude on Normal in the 1v1 duel is a bit harder: it reads the board more often and reacts to your moves sooner. Easy and Hard are unchanged.'
    ]
  ],
  [
    '2.71.4',
    'Tidier menus',
    [
      'Messages on the main menu (like a newly unlocked reward) no longer cover your rider card or the news: they appear between the news and the ride cards.',
      'On phones and tablets, menu boxes like Progress and Settings stay between the title and the tab bar instead of covering them.',
      'The smallest text in the menus and on the riding screen is a size bigger and easier to read.'
    ]
  ],
  [
    '2.71.3',
    'Fixes from a full play-through',
    [
      'On laptops with a short screen, the pause menu now scrolls instead of squeezing the rider list and cutting off its bottom.',
      'With a controller, every button in the pause menu and other panels can be reached now.',
      'The main menu no longer lists you as riding for 20 seconds after you leave a ride.',
      "On phones, the Global leaderboard, menu banners and the tab bar's labels fit the screen, including small phones.",
      'On a computer, your name on the menu card shrinks to fit instead of being cut short.'
    ]
  ],
  [
    '2.71.2',
    'Bigger name tags on phones',
    ["On phones, riders' name tags are a quarter bigger, so names are easier to read on a small screen."]
  ],
  [
    '2.71.1',
    'Bigger far dots on phones',
    [
      'On phones the colored dots over far-away riders are bigger, so they are easier to spot on a small screen.',
      'Far dots no longer sink into the floor when a rider is very far away, on phones and computers.'
    ]
  ],
  [
    '2.71.0',
    'Mystery boxes are back',
    [
      'Mystery boxes are back: every box is a rainbow "?" again and can give any of the seven items. The red, blue and green boxes are gone.',
      "Name tags show each rider's name in their own color, with a dot in that color like their dot on the minimap, so you can tell who is who.",
      "Riders far away keep a colored dot over them once their name fades, so they are easy to spot. The streak leader's dot has a gold ring, as on the minimap.",
      'On a computer the minimap now grows with your screen: the new Auto size in Settings. Small, Medium, Large and Huge are still there.',
      'On the minimap, boxes are small white outlines, and on small maps (phones too) riders and boxes are drawn bigger.'
    ]
  ],
  [
    '2.70.0',
    'Colored item boxes',
    [
      'Item boxes come in three colors now: red for Attack (Mine, Pulse, Laser), blue for Defense (Shield, Trail Wipe) and green for Movement (Turbo, Phase). You still get a surprise, but you choose what kind.',
      'Every group of three boxes has one of each color, and the minimap shows the boxes near you in their colors.',
      'Fewer, clearer items: the Slow Zone is now part of the Pulse, which leaves a slowing field where it goes off for 5 seconds. The Decoy is gone.',
      'The bots pick up boxes and use items too. They leave new riders alone.'
    ]
  ],
  [
    '2.69.0',
    'One hand on the keys',
    [
      'The down arrow and S use your item now, as well as F, so you can do everything with one hand on the arrow keys or on W A S D.',
      'Menus work from the keyboard: the arrow keys or W A S D move between buttons, and Enter or Space presses the one that is lit.',
      'On a controller, D-pad down uses your item too.',
      'Changed your keys in Settings? Yours stay. S and the down arrow are only added where you are not already using them.'
    ]
  ],
  [
    '2.68.0',
    'A new look',
    [
      'Your bike: a glowing tail light and head light, and light under it on the floor. The Classic body is sleeker and Light Rings wheels have glowing hubs. Every Garage body gets the tail light and underglow.',
      'The sky: a glowing horizon, twinkling stars, neon mountains all the way round and distant cities.',
      'The floor is glossy and reflects light walls, bikes and towers, and the grid stays sharp all the way to the horizon. Boosts and derezzes send a ring of light across it.',
      'Light walls have a white-hot core, a top edge that fades out and a shimmer that flows along them.',
      'The arena edge is a glowing barrier that gets brighter as you get close.',
      'Towers have lit windows, glowing bands and light where they meet the floor.',
      'A derez flashes white and breaks the bike into glowing shards that tumble and fade.',
      'Speed streaks rush past while you boost.',
      'Floor reflections and Speed streaks can be turned off in Graphics settings. If your device struggles, the game drops the reflection by itself.'
    ]
  ],
  [
    '2.67.0',
    'Sharper graphics',
    [
      'Smooth edges: with Glow on, the arena used to be drawn without anti-aliasing, so tower edges, wall outlines and bike outlines came out jagged and broken into dots. They are now drawn with 4 samples a pixel, on computers and phones.',
      "On 4K and other high-resolution screens the game is now drawn at the screen's full sharpness. Before, the glow drew the scene at three quarters of a 4K screen and stretched it."
    ]
  ],
  [
    '2.66.7',
    'One tap on Play after a ride',
    ['After a ride, the Rewards earned box no longer swallows your first tap on Play: one tap closes it and starts the next ride.']
  ],
  [
    '2.66.6',
    'Your mic starts muted',
    [
      'Your mic now starts muted, and the game does not ask for your microphone until you turn it on. A box by the mic button says how: tap it on a phone, or press V or click Mic muted on a computer. You still hear riders near you, and your choice is kept for next time.',
      'Fixed: the Shield item could show 9 seconds left for a moment when it lasts 8.'
    ]
  ],
  [
    '2.66.5',
    'Messages clear of the phone Menu',
    [
      'On phones, messages such as "Voice chat is on" now sit clear below the Menu button instead of touching it, and on a landscape phone they wrap instead of running over your score. While the Menu is open they wait, so its buttons can be read.'
    ]
  ],
  [
    '2.66.4',
    'An easier start for new riders',
    [
      'Until level 3, the bots in the public arena go easy on you: they do not hunt you or boost at you, they steer away instead of cutting across your path, and you get 3 seconds of protection after every respawn (your bike blinks). From level 3 they ride at full strength. Private matches, tournaments and Claude duels are unchanged.'
    ]
  ],
  [
    '2.66.3',
    'A cleaner screen while you ride on PC',
    [
      'The Leaderboard, Settings, Tournament and Chat buttons at top left fade away while you ride and come back as soon as you move the mouse, or when you are derezzed. Their keys work as always.',
      'The perk list shows the perks you have and the next one to earn, with the kills still to go, instead of all four from the start.',
      'Your level reads LV 1 · 0 / 150 XP, so it no longer looks like level 10.'
    ]
  ],
  [
    '2.66.2',
    'Discord to ride in tournaments',
    [
      'Riding in a tournament now needs your Discord linked too, not only signing up for a scheduled one: hosting, joining with a code or a link, and signing up. Without it you can still watch, and the tournament panel has a Link Discord button.'
    ]
  ],
  [
    '2.66.1',
    'Game alerts move to #gr-updates',
    [
      "Who's riding right now, derez streaks, prime time, Call riders and the live riders-online board now post in #gr-updates in Daetimeboy's Club, so #grid-runner-chat is just for talking",
      'The Discord box in the game now says to link your rider from Settings, Account (it still said Progress)'
    ]
  ],
  [
    '2.66.0',
    'Ride first, account later',
    [
      'New riders start riding straight away as a guest, with no account screen first. After a ride, a Save your rider box offers to make an account (Not now if you would rather wait, and it asks at most once a day), and the Guest button on your menu card opens it any time. Your level and rewards come with you when you do.',
      'Tournaments are for riders with an account: a guest who presses Tournament is asked to make one first, and a guest in a tournament lobby watches instead of riding.',
      'Signing up for a scheduled tournament, or scheduling one, now also needs your Discord linked (Settings, Link Discord). Riders already signed up stay on the list.'
    ]
  ],
  [
    '2.65.2',
    'Messages you can see on the menu',
    [
      "Messages that come while you're on the main menu now show there in their own box: Welcome, Logged in, Level Rush rewards, friend requests, tournament winnings and more. Before, they were hidden until you started riding."
    ]
  ],
  [
    '2.65.1',
    'A smoother first minute',
    [
      'One click on Play now starts your ride when the Level Rush box has popped up (it used to only close the box)',
      'The Level Rush box no longer pops up before your first ride',
      'Messages on the main menu, like a new unlock, now sit on their own dark box instead of being printed over the menu',
      '"Controller connected" now shows on the main menu'
    ]
  ],
  [
    '2.65.0',
    'Controller support',
    [
      'Play with an Xbox, PlayStation or other controller on a computer: the D-pad, bumpers or left stick turn, A or the triggers boost, X uses your item, Y watches a rider, hold View for the leaderboard, Menu pauses. Menus work too: move with the D-pad, A to press, B to go back. Press any button on the controller to start; Settings lists every button.',
      'Controllers rumble when you are derezzed and buzz for each derez of yours. Turn it off with Controller rumble in Settings.'
    ]
  ],
  [
    '2.64.4',
    'Respawn fix on phones, a harder Hard',
    [
      'Fixed: on phones, after tapping Watch a rider you could get stuck watching. BOOST now brings you back, Respawn is a big button of its own, and Watch a rider no longer pops up the moment you crash, where your thumb is still tapping.',
      'Claude on Hard now reads the whole arena on every move. Before, it only did on 6 moves in 10, and a sharp rider could lead it into a dead end. Expect a real fight.'
    ]
  ],
  [
    '2.64.3',
    'No more random Overkill',
    [
      'Fixed: the announcer could call out Double Kill, Triple Kill or Overkill out of nowhere, for derezzes that came in while the game was in the background or paused. Medals now only count while you are riding with the game on screen. Those derezzes still count.'
    ]
  ],
  [
    '2.64.2',
    'Name editor in the Leaderboard too',
    [
      'The Leaderboard panel (Tab or the pause menu) now shows Your name with a Change button that opens the same tidy editor as the menu. Before, it was a bare text box with a long note, and every letter you typed was sent to the other riders straight away.'
    ]
  ],
  [
    '2.64.1',
    'A proper name editor',
    [
      'The pencil next to your name now opens a tidy name editor under it, with Save and Cancel, on PC and phones. Before, its note got squeezed beside your color or ran under the pencil.'
    ]
  ],
  [
    '2.64.0',
    'One account on PC and phone',
    [
      'Riders who had one rider on PC and another on their phone now have one account: XP, derezzes, wins, medals and friends were added together. The phone switches to the account by itself the next time it opens the game.',
      'Playing on more than one device? Log in with the same name and password on each, and everything you earn counts for one account.'
    ]
  ],
  [
    '2.63.0',
    'Moving emblems and cards, and a leaderboard fix',
    [
      "Global leaderboard: some names showed as ... (ranks 3 and 4 on Kills, and on other tabs), and everyone showed the starting emblem. Fixed: names show, each rider's own emblem shows, and on phones the friend button is a small icon to make room.",
      "Every emblem and calling card now moves, each in its own way, and so does Claude's sigil.",
      'Tap or point at any emblem or calling card for an info box: how it is earned, and for your own, how you unlocked it or how far you are, with a progress bar.'
    ]
  ],
  [
    '2.62.0',
    'Matches, not rounds',
    [
      'A Public Arena game (first to 30 derezzes) is now called a match everywhere: the win screen, the arena queue, the Match prize, profile cards, challenges, tips and the Discord casino info.',
      'Duels against Claude still have rounds inside a match: first to 5 rounds wins.'
    ]
  ],
  [
    '2.61.0',
    'Kill cards, and a new Claude every duel',
    [
      'When a real rider derezzes you, their calling card and emblem pop up. Derez one and you see theirs. Bots have none. Turn them off in Settings, Kill cards.',
      'Claude now gets his own emblem and calling card, drawn new for every duel: a unique sigil, a neural-net card and a title like The Patient Architect. No two duels look alike.'
    ]
  ],
  [
    '2.60.0',
    'Emblems and calling cards',
    [
      'Every rider now has an emblem next to their name and a calling card banner on their profile. Earn 19 more emblems and 15 more cards by reaching goals: derezzes, real riders derezzed, arena wins, beating Claude on Hard, streaks, tournaments and levels.',
      'Pick yours in Progress, Record. Others see them on the leaderboard, in Friends, on your profile and in the arena.'
    ]
  ],
  [
    '2.59.0',
    'The Combat Record',
    [
      'Progress opens on your Combat Record: your dog tag with name, rank and level, and your service record in numbers: derezzes, real riders derezzed, Public Arena wins, longest ride, Claude duels won, tournaments won, daily streak, best derez streak, challenges done and medals.',
      'Real riders derezzed, best derez streak, challenges done and Claude wins on Hard are counted from this version on.',
      'Your medals (exclusive rewards) and next promotions are on the record too; the full list of level rewards folds away at the bottom.'
    ]
  ],
  [
    '2.58.0',
    'Account moves to Settings',
    [
      'Your rider names, the Discord link, your password and the backup code for your name are now in Settings, under Account, instead of at the bottom of Progress.',
      'Every Link Discord button takes you straight there.'
    ]
  ],
  [
    '2.57.0',
    'Nothing earned offline is lost',
    [
      'Challenges you finish while offline now pay their XP and casino coins once you are back online, even after the day or week has ended (up to 7 days for daily challenges, last week for weekly ones).',
      'Public Arena matches you win offline pay their 500 casino coins once you are back online (with Discord linked).',
      'Your daily challenge streak keeps counting the days you played offline.',
      "The game remembers the coming week's challenges, so you can see and finish them without a connection.",
      'Finished challenges now send their coins by themselves whenever you are online.'
    ]
  ],
  [
    '2.56.1',
    'Panels close when you click outside them',
    [
      'The Discord box, the Rewards earned box and the Tournament screen now close when you click or tap outside them, or press Esc, like the other panels. They also have the x in the corner',
      'Fixed: the Discord box stayed open behind Settings, Friends, the Garage, Progress and the leaderboard'
    ]
  ],
  [
    '2.56.0',
    'Your casino coins, always in view',
    [
      'Your casino coin balance now shows on your profile card in the menu (only you can see it). Tap it to open the Garage',
      'The Garage shows your balance under your name, in every tab'
    ]
  ],
  [
    '2.55.0',
    'Everything in the Garage for coins',
    [
      '24 new items for casino coins: six paints (Chrome, Gold Rush, Siren, Cosmic and more), six trails (Sunset to Borealis), six glows (Fireflies, Snowfall, Thundercloud, Orbit and more) and six derez bursts (Blossom, Voxels, Tornado, Disco, Lightning and Meteor)',
      'Level rewards can now be bought early with coins: every level color, trail, glow and burst. You still get them free when you reach their level',
      'Exclusives stay earned: the Garage still shows them, and how to unlock them'
    ]
  ],
  [
    '2.54.0',
    'The Garage shop: bodies, paint, trails, glows and bursts',
    [
      'New Body tab in the Garage: six bike bodies, from the Wedge and Arrow to the Phantom and Crystal (5,000 to 50,000 casino coins)',
      'Nine new paints (1,000 to 5,000 coins); six of them change color as you ride: Pearl, Ember, Deep Sea, Prism, Glitch and Storm',
      'Also for coins: the Duotone, Magma and Nebula trails, the Sonar, Prism Wake and Galaxy glows, and the Fireworks, Upload and Warp derez bursts (2,500 to 20,000)',
      'What you buy stays with your linked Discord, and other riders see it all',
      'Fixed: exclusive trails, glows and bursts (like Holo) no longer switch off when you reload the page'
    ]
  ],
  [
    '2.53.0',
    'Wheels for your bike, bought with casino coins',
    [
      'New in the Garage: a Wheels tab with 9 new wheels for your bike, from Hex Rims and Spokes to Star Rims and Plasma',
      "Buy them with the casino coins you earn in Daetimeboy's Club (2,500 to 20,000 coins), once your Discord is linked",
      'Wheels spin as you ride, and other riders see them',
      "Fixed: the computer riders' bikes no longer show through yours in the Garage"
    ]
  ],
  [
    '2.52.0',
    'Look around your bike in the Garage',
    [
      'Drag in the Garage to look around your bike from any side, and zoom with the mouse wheel or a pinch; double-click or double-tap for the first view again',
      'Your bike now fills the open part of the screen, on phones too, with a close-up camera',
      'On phones the Garage panel is lower, and its handle folds it down so your bike gets most of the screen'
    ]
  ],
  [
    '2.51.0',
    'One box for the menu news',
    [
      'Level Rush, Double XP, prime time, Discord, new rewards and tips now share one box on the main menu and show one at a time',
      'Flip through them with the dots and arrows, or swipe on a phone; they also turn slowly on their own, and stop while you point at them',
      'The ride buttons are back on the first screen, on computers and phones'
    ]
  ],
  [
    '2.50.1',
    'Play stays in view on phones',
    ['On phones the Level Rush banner is shorter, so the Play button no longer sits under the bottom bar']
  ],
  [
    '2.50.0',
    'The Garage',
    [
      "New Garage button: customize your bike's paint, trail, glow and derez burst on your own bike as it turns on its stand",
      'Tap anything to see it on your bike first, even rewards you have not unlocked yet, then Equip to keep it',
      'New rewards are marked in the Garage, and the Garage button counts them'
    ]
  ],
  [
    '2.49.1',
    'Grid Runner has its own Discord category',
    [
      "Daetimeboy's Club now has a Grid Runner category: #grid-runner for chat, #gr-updates for new versions and events, #gr-tournaments for tournaments, and #gr-leaderboard for the weekly top 5 and Claude ladder milestones",
      'The bot now posts each of those in its own channel, so #grid-runner stays for talking'
    ]
  ],
  [
    '2.49.0',
    'LEVEL RUSH: a 3-day event',
    [
      'Level Rush is live for 3 days: every 15 levels you gain earns a reward',
      'Redeem each reward for 2.0 tokens or 80 credits, from the banner on the main menu',
      'Tokens are a new balance, shown in Winnings. Tournament hosts can add a token prize of 1.0 to 28.0 for the winner'
    ]
  ],
  [
    '2.48.0',
    'Rider profiles on the leaderboard',
    [
      'Every rider on the Global leaderboard now shows their level',
      'Tap the name of a rider with an account to see their profile: level, member since, badges, derezzes, match and tourney wins, and Claude wins',
      'The leaderboard has a fresh look to match the menu, with gold, silver and bronze for the top three'
    ]
  ],
  [
    '2.47.0',
    'What each duel difficulty means',
    ['The 1v1 duel vs Claude card now explains Easy, Normal and Hard: how Claude rides on each, and which rewards a win counts toward.']
  ],
  [
    '2.46.0',
    'Tips on the main menu',
    [
      'The main menu shows a tip: tricks for riding and items, how XP works, prime time, linking Discord and more. A new one every 15 seconds, or press Next tip.'
    ]
  ],
  [
    '2.45.1',
    'Update message fix',
    [
      'The New update is live message now keeps checking after you press Later, so a newer update still shows up, and its title keeps the + sign.'
    ]
  ],
  [
    '2.45.0',
    '+10 levels for linking Discord',
    [
      'Link your rider to Discord and you jump up 10 levels right away, once per rider.',
      'Riders who already linked get their 10 levels too: they arrive the next time you open the game.'
    ]
  ],
  [
    '2.44.0',
    '500 casino coins for every match you win',
    [
      "Reminder for every rider: each Public Arena match you win (first to 30 derezzes) pays 500 casino coins into your balance in Daetimeboy's Club. There is no daily limit, so the more matches you win, the more you stack.",
      'To get paid, link your rider once: open Progress in the game, press Link Discord, then type /gridlink in Discord with the code. Collect the coins on the win screen, or they are collected for you when the next match starts.',
      'Spend them on /blackjack, /roulette, the shop and VIP roles. The main menu now shows the match prize up front.'
    ]
  ],
  [
    '2.43.0',
    'Join the Discord',
    [
      "A Discord button on the main menu, always there: what you can do in Daetimeboy's Club and a link to join.",
      "New riders who came in on a friend's link get a welcome card with the Discord invite.",
      'On phones, the Nightly Prime Time card now spans the full width of the menu.'
    ]
  ],
  [
    '2.42.1',
    'Prizes when you schedule',
    [
      'When you schedule a tournament you can now set the prize and what it is worth in credits. It shows in the list and on Discord, and the lobby starts with it filled in.',
      'Prize and tournament names can use currency signs, like $300.'
    ]
  ],
  [
    '2.42.0',
    'Tournaments that keep going',
    [
      'If the host drops out in the middle of a tournament, another rider takes over and it carries on. The rider who set the prize still owes it.',
      'A rider who leaves a match for more than 30 seconds loses their spot and goes out at the end of that match. If only one rider is left, they win.',
      'The Discord channel now hears how a tournament is going: who went through and who is out after each match.',
      'The reigning champion wears a gold crown on their name tag, on the leaderboard and on their profile. The crown moves to each new tournament winner.'
    ]
  ],
  [
    '2.41.2',
    'Bigger tournaments',
    [
      'Tournaments really have no rider limit now: before, only the first 12 riders in the lobby got to play, and the rest could only watch. Up to 64 riders can ride in one tournament.'
    ]
  ],
  [
    '2.41.1',
    'Earlier tournament wins count',
    [
      'Est x 99 and XIM won a tournament before the game kept track of wins. That win now counts: a trophy badge with 1 tournament win on their profile and on the leaderboard, and a place on the Tourney wins board.'
    ]
  ],
  [
    '2.41.0',
    'Top graphics and a steadier leaderboard',
    [
      'Everyone now starts on the best graphics (Ultra). You can still pick a lighter setting in Settings, and the game keeps your choice. On phones, Ultra draws only as sharp as the screen itself and no finer, so phones stay smooth.',
      'The Global leaderboard keeps one layout on every tab: the same header and 15 places on Kills, Game time, Wins and Tourney wins, so nothing jumps when you switch. Your own place shows at the bottom if you are further down.',
      'Tournament wins show as a small trophy next to the name, and Recent tournament wins and prizes open with one tap.'
    ]
  ],
  [
    '2.40.0',
    'Tell us how it rides',
    [
      'Now and then, after a match, the game asks how that ride felt: Smooth, Laggy or Buggy. One tap helps us find what to fix (no names are sent).',
      'Report a bug: a new button in the pause menu and on the main menu. Say what happened, and the game adds its version, your device and how smoothly it ran.'
    ]
  ],
  [
    '2.39.1',
    'Season tab removed',
    ['The Season tab is gone from the Global leaderboard: the Kills tab already counts every derez since the start.']
  ],
  [
    '2.39.0',
    'Snappier turns',
    [
      'Quick double taps turn faster: the shortest time between two turns is now 35 ms (it was 50), so tight U-turns feel snappier.',
      'The game now notes how smoothly it runs (frame rate and ping, no names) so we can see what to make faster.'
    ]
  ],
  [
    '2.38.3',
    'Signing in on a new device',
    ['Fixed: signing in on a second device could mark the Founder rewards (Holo trail) as NEW again. Your progress now arrives first.']
  ],
  [
    '2.38.2',
    'Lonely tournaments are called off',
    [
      'A scheduled tournament that nobody else signs up for is called off at its start time: it does not start and nothing more is posted. The host is told.'
    ]
  ],
  [
    '2.38.1',
    'Big groups on one network',
    ['Up to 20 riders on the same Wi-Fi (a home, school or LAN party) can now join the same private match or tournament. It was 6.']
  ],
  [
    '2.38.0',
    'Tournaments with no rider limit',
    [
      'Tournaments no longer stop at 8 riders: everyone who joins the lobby can play. Up to 8 riders the bracket works as before. With 9 or more, match 1 halves the field, match 2 leaves 6, and those 6 ride the final.',
      'Scheduled tournaments start with No limit on sign-ups (you can still pick 8, 16 or 32).'
    ]
  ],
  [
    '2.37.0',
    'Nightly prime time',
    [
      'Every day at 5 PM Alaska time (6 PM Pacific, 9 PM Eastern) it is prime time: Double XP for everyone for an hour. The main menu shows when it starts in your own time, and Discord gets a heads-up 15 minutes before.',
      'Riding alone in the arena? Open the menu and press Call riders on Discord to let everyone know you are on and want company (once an hour).'
    ]
  ],
  [
    '2.36.0',
    'Crash reports',
    [
      'Behind the scenes: if the game hits an error on your device, it now quietly tells us (just the error and your device type, never your name), so we can fix problems on phones and browsers we have not tested.'
    ]
  ],
  [
    '2.35.0',
    'Profile badges',
    [
      'Your profile card and your friends in the Friends list now show badges: tournament wins, Season Champion or Podium, your daily challenge streak, and Claude Slayer.',
      'Finish at least one daily challenge every day to keep your streak going. It glows hotter at 7, 30 and 100 days.'
    ]
  ],
  [
    '2.34.0',
    'Tournament badge on your profile',
    [
      'Win a tournament and a trophy badge appears on your profile card in the main menu: 1 tournament win, then 2, and so on.',
      'Gifted prizes do not count as wins.'
    ]
  ],
  [
    '2.33.1',
    'Tournament badge shows wins only',
    [
      'The trophy badge under a name on the Global leaderboard now shows just how many tournaments the rider has won.',
      'Gifted prizes, like the 1G Cart, no longer count as a tournament win.'
    ]
  ],
  [
    '2.33.0',
    'Rewards earned',
    [
      'Rewards earned: when you go back to the main menu after riding, a box shows what the ride paid: XP, derezzes, level ups, the challenges you finished and anything new you unlocked.',
      'Challenge coins are paid right away: when you get back to the menu, every challenge you have finished today or this week and not claimed yet is claimed for you, and the box shows each one as it is sent to your Discord balance. No more trips to Progress, Challenges.',
      'Challenge XP you had not been paid yet is paid at the same moment.'
    ]
  ],
  [
    '2.32.1',
    'Bot derezzes count as bots',
    [
      'Fix: derezzing a bot in a Public Arena where another rider is the host counted as derezzing a real rider. It now gives bot XP (25, not 60) and no longer counts toward the challenges for real riders.'
    ]
  ],
  [
    '2.32.0',
    'Challenges give XP to everyone',
    [
      'Every daily and weekly challenge now gives XP the moment you finish it: 150 for a daily, 600 for a weekly (doubled during Double XP). No Discord link needed; linked riders still claim their casino coins too.',
      'A challenge you already finished today or this week pays its XP the next time you open the game.',
      'Your profile card shows what your next level unlocks, like Next at level 5: Toxic Lime color, the Sprite title.'
    ]
  ],
  [
    '2.31.0',
    'Monthly seasons',
    [
      'Seasons: the Global leaderboard has a new Season tab. It ranks everyone by derezzes this month, so a new rider can win too. It resets on the 1st of every month (Alaska time).',
      'When a month ends, 1st place earns Season Champion and the Season Gold color, and the top 3 earn Season Podium and the Podium Bronze color. Past winners stay listed on the Season tab.',
      'Your score this month starts from your next derez after you open this version.'
    ]
  ],
  [
    '2.30.0',
    'Rivals: your record against every rider',
    [
      'Rivals: the game now keeps your head-to-head record against every real rider you meet, like 5-3 (how often you derezzed them, then how often they derezzed you). It shows next to each rider in the Tab leaderboard and next to each friend in Friends.',
      'Friends has a new Rivals list: the riders you have met most, with your record and an Add friend button.',
      'Nemesis: when a rider derezzes you 3 times tonight and is 2 or more ahead, they become your nemesis. Derez them back for a Revenge call and +40 XP.',
      'Bots and Claude duels do not count. Your record is saved for each rider name on this device.'
    ]
  ],
  [
    '2.29.0',
    'Win a Public Arena match, win casino coins',
    [
      "Every Public Arena match you win (first to 30 derezzes) now pays 500 casino coins into your balance in Daetimeboy's Club. Collect it on the win screen before the next match starts; if you do not, it is collected for you when the match starts. Your rider needs to be linked to Discord (Progress, Link Discord).",
      'Only the rider the server saw reach 30 first gets the prize, once per match, so it cannot be claimed twice or by somebody else.',
      'The casino channel in Discord now has a pinned message on how to earn coins on Grid Runner.'
    ]
  ],
  [
    '2.28.0',
    'Your Claude progress follows you, and Discord keeps up',
    [
      'Exclusive rewards and your wins against Claude now follow your account. Sign in on a new phone or browser and your Sparring Partner, Debugger, Red Teamer and the rest are already there, with your win count. Nothing is ever taken away: a device only adds to what you have.',
      'Discord: when a rider passes 5, 10, 25, 50 or 100 wins against Claude, the feed says so. If you beat Claude on Hard before you linked Discord, or on another device, you now get the Claude Slayer role as soon as you link.',
      'Scheduled tournaments in Discord: the post has a sign-up link that opens the schedule with that tournament highlighted, there is a reminder 10 minutes before (on time now, even when nobody has the menu open), a post when it starts, and a post with a join link when the host opens the lobby.'
    ]
  ],
  [
    '2.27.0',
    'Claude, rebuilt: it reads space, has moods, and pays out',
    [
      'Claude now maps the arena. It works out how much floor it can reach before you can, and rides to take that floor from you: cutting across in front of you, shutting you into corners, staying out of dead ends. Hard does this all the time and boosts to win the race to a crossing; Normal does it most of the time; Easy rides as before.',
      'Claude has moods. Each round it picks Hunter (chasing your predicted line), Architect (building boxes) or Balanced, hunting more when it is behind and building when it is ahead, and says so. The scoreboard shows the current mood.',
      'In a duel Claude looks like Claude: an orange rider with the Neural glow, the new Synapse trail and the new Segfault burst.',
      'New exclusive rewards for beating Claude on Normal or Hard: 5 wins, Sparring Partner (Clay and Kraft colors); 10, Debugger (Synapse trail); 25, Red Teamer (Segfault derez burst); 50, Grandmaster (Token Stream glow); 100, Singularity (Singularity derez burst and the Parchment color). Your first win at any difficulty still gives Claude Orange. Your count is on the Progress panel.',
      'Fixed: other riders saw the Scanline, Circuit and Holo trails as the God trail. They now see what you picked.'
    ]
  ],
  [
    '2.26.0',
    'Scheduled tournaments',
    [
      'Schedule a tournament for later: in 10, 15 or 30 minutes, in an hour, or on any date and time up to 14 days ahead. Open Tournament on the main menu to schedule one, give it a name and pick how many riders.',
      'Sign up for as many upcoming tournaments as you like. The ones you signed up for show on the main menu with a countdown, and when one starts the game pulls you into its lobby (or tells you, if you are riding).',
      'When the start time comes the host gets the lobby. If the host does not show up within 3 minutes, anyone who signed up can host it.',
      "New scheduled tournaments are announced in Discord with the start time in everyone's own time zone, and again 10 minutes before they start.",
      'Global leaderboard: the Winners tab is gone. Tourney wins now shows the ranking and, under it, every recent tournament win with its prize. Wins counts Public Arena matches.'
    ]
  ],
  [
    '2.25.0',
    'A new rider color palette',
    [
      'Every rider color has been remade into a new neon palette with real names: Electric Blue, Synthwave, Toxic Lime, Plasma Violet, Solar Flare, Blood Moon, Royal Amethyst, Molten Gold, Sakura and more.',
      'Each color is now easy to tell apart on the grid and on the minimap, and the high-level colors look the part.',
      'Nothing to redo: your saved color becomes the new color in the same slot, and colors unlock at the same levels as before.'
    ]
  ],
  [
    '2.24.3',
    'New reward alerts',
    [
      'When a level-up or an exclusive unlocks something new, the main menu now shows a NEW REWARDS UNLOCKED alert with what you got, and the Progress button gets a count and a gold dot.',
      'In Progress, new trails, glows, bursts and colors are marked NEW until you close it.'
    ]
  ],
  [
    '2.24.2',
    'See your Discord link on the main menu',
    [
      'Your rider card on the main menu now shows whether this rider is linked to Discord, and the Discord name it is linked to. Tap it to link or see the details.',
      'No more refreshing: after you run /gridlink, the game notices within a few seconds, shows "Discord linked" and unlocks the Blurple color and your challenge payouts.'
    ]
  ],
  [
    '2.24.1',
    'Discord linking fixed',
    [
      'Linking a rider to Discord now uses /gridlink (and /gridunlink), because Birthday Bot also has a /link command and Discord picked that one first. In Progress, press Link Discord, then in Discord type /gridlink, pick the Grid Runner command and paste your code.'
    ]
  ],
  [
    '2.24.0',
    'Live arena on the menu, arena Wins board, and a Claude that learns',
    [
      'The main menu shows the Public Arena live: how many are riding, who, and their match scores. When a match ends it counts down to the next one, and Queue for the next match drops you in right as it starts.',
      'Every Public Arena match you win now counts on the Global leaderboard: the Wins tab ranks human riders by matches won (bots do not count). Tournament wins moved to their own Tourney wins tab.',
      "Claude rides differently now. It learns how humans ride from everyone's games, then studies you during the duel (which way you turn, how close to a wall you wait) to predict your next move and cut you off. It tells you what it noticed between rounds. Easy, Normal and Hard set how much it trusts what it learned and how fast it reacts. Hard is a real challenge.",
      'Beat Claude on Hard for a reward nobody can level into: the Neural glow (orange synapses firing around your rider) and, if you are linked, the Claude Slayer role in Discord.'
    ]
  ],
  [
    '2.23.0',
    'Daily and weekly challenges that pay casino coins',
    [
      'Challenges: 3 new daily challenges every day and 3 weekly ones every Monday (Alaska time), like derezzing riders, winning matches, grabbing item boxes or getting a streak. Open them from Progress, Challenges.',
      "Each finished challenge pays casino coins in Daetimeboy's Club on Discord: 200 to 300 for a daily, 1,500 to 2,500 for a weekly. Press Claim and the coins land in your casino balance for /blackjack, /roulette and the shop.",
      'Link your Discord to get paid: the main menu now shows what linking gives you (your level role, the Blurple color and the coins). Once you are linked it shows how many challenges are ready to claim.'
    ]
  ],
  [
    '2.22.0',
    'Tournament Wins leaderboard',
    [
      'The Global leaderboard has a new Wins tab: riders ranked by how many tournaments they have won, with the last prize each one took. Winners (the list of every past win) is still there.'
    ]
  ],
  [
    '2.21.0',
    'Glow, new rewards and Discord level roles',
    [
      'Glow: walls, riders and effects now give off a soft halo of light, the full neon look. Settings, Graphics, Glow: Off, Soft or Strong (Strong on computers, Off on phones to start; turn it on if your phone keeps up).',
      'Exclusive rewards you cannot level into: Founder (play before the end of December 21) gets the Holo trail, Champion (win a tournament) the Crown glow and Champion color, Linked (link Discord) the Blurple color, Unstoppable (a 15-derez streak) the Inferno derez burst, and Duelist (beat Claude in a duel) the Claude Orange color.',
      'More to unlock as you level: Scanline trail at 45, Circuit trail at 85, Vortex glow at 88, Prism burst at 56, Black Hole burst at 92, and eight new colors (Cyan 7, Peach 22, Neon 30, Indigo 36, Sunset 44, Aqua 55, Magenta 72, Blossom 90).',
      'Leveling up now fires a pillar of light and rings around your rider. Progress shows your next three rewards and your exclusives.',
      "Discord level role: in Progress, press Link Discord and type the command it shows in Daetimeboy's Club. You get Grid Rider, then Copper at 10, Silver 25, Gold 40, Platinum 60, Diamond 80 and God at 100, and it moves up by itself as you level."
    ]
  ],
  [
    '2.20.0',
    'A slimmer Friends list, tidier leaderboard, tournament posts on your terms',
    [
      'The Friends list is redone and much smaller: one tight line per friend with their colour, name, level and whether they are online or in a match. Tap a friend to message them. A Join button shows up only when they are in a game.',
      'Friend requests sit at the top with a tick and a cross. Remove friend is behind the three dots on each row. Add friend and your friend code live in a small bar at the bottom, next to a switch for showing yourself as online.',
      'Messages open with a back arrow at the top instead of a Back button at the bottom, and the corner x closes everything.',
      'The Global leaderboard lines up in clean columns: the rank, the rider, the kills or game time and the friend button each keep their own place on every row.',
      'Hosting a tournament no longer posts to Discord by itself. Set the prize, then press Announce in Discord (it posts the prize and the join code), or Start tournament, which posts that it is underway if you have not announced it.'
    ]
  ],
  [
    '2.19.1',
    'Easier to close panels',
    [
      'Leaderboard, Global leaderboard, Settings, Friends and Progress now close when you click or tap outside them. The click only closes the panel, it does not press whatever was under it.',
      'Each panel has an x in its top corner that stays in view while you scroll (Settings has Done at the top on every device), and Esc closes the leaderboards too. The Close button at the bottom is still there.'
    ]
  ],
  [
    '2.19.0',
    'Voice chat on for everyone, tournament news in Discord',
    [
      'Voice chat is on by default. You hear riders near you as soon as you ride, louder the closer they are. The browser asks for your microphone the first time. If you block it or have none, you still hear everybody.',
      'Your mic starts open. The Mic button shows "Mic open" or "Mic muted" and mutes or opens it with one tap or click (V on a keyboard). On phones it is a round button at the top of the screen that is always there, no need to open the Menu.',
      'Anybody who had turned voice off keeps it off. You can still switch it off in Settings.',
      'Discord: when someone opens a tournament the server posts it with the prize and the code to join, and when it ends it announces the champion and how many riders they won out of.'
    ]
  ],
  [
    '2.18.0',
    'New main menu',
    [
      'The main menu is new. Your name, level and progress are in a panel on the left with Leaderboard, Progress, Friends and Settings under it. On the right you pick how to ride: Start riding (the public arena), a 1v1 duel vs Claude with Easy, Normal and Hard buttons right on it, or a Tournament.',
      'On phones the menu is a stack of cards with a bar of tabs at the bottom, so every button is easy to reach with your thumb.',
      'Missions are gone: the Missions button, the Progress tab, the line over the game and the bonus XP. Nobody was using them.',
      'Derezzes give a little more XP: 60 for a rider (was 50) and 25 for a bot (was 20).',
      'The Tournament button now says Open lobby, and shows the queue size once you are in a queue.'
    ]
  ],
  [
    '2.17.0',
    'Mobile pass',
    [
      'On phones the six buttons over the game are now one Menu button at top left. Tap it for Leaderboard, Global leaderboard, Settings, Tournament, Chat and Quick chat as big, easy buttons. They no longer cover the view.',
      'The killstreak unlock list on the right is now one small line showing your next perk, so it stops blocking your view.',
      'Phones with a notch or rounded corners (landscape): the minimap, boost buttons, kill feed and top buttons now stay clear of the notch.',
      'Settings has a Done button that stays at the top while you scroll, and its On/Off buttons are bigger.',
      'The BOOST buttons and speed readout no longer show through the main menu.',
      'Your phone gives a short buzz when you derez a rider (Settings, Vibration).',
      'Settings has a Fullscreen switch on phones and tablets that support it, for more room on screen.',
      'Fixed: if you let go of BOOST while the game was in the background (a call, a notification, switching apps), the boost could get stuck on. It now resets.',
      'Pulling down on the menu no longer refreshes the page on Android.'
    ]
  ],
  [
    '2.16.0',
    'Tournament winners',
    [
      'The leaderboard has a new Winners tab: the winners of past tournaments and what they won, newest first.',
      'A rider who has won a tournament gets a small trophy badge under their name on the Kills and Game time boards, with their number of wins and their latest prize.',
      'Est x 99 and XIM each get a 1G Cart for the tournaments they won before. It appears in Winnings (Progress menu) the next time they open the game, and can be cashed in for credits to put in the next tournament.'
    ]
  ],
  [
    '2.15.0',
    'Accounts: username and password',
    [
      'Every rider name is now an account with a password. Nobody else can use your name or take your progress. New riders pick a name and a password; if you already ride, you will see an URGENT screen asking you to add a password before you can ride.',
      'Names that look the same count as the same name: "Est x 99" and "EST X99" are one name, and so are look-alike letters such as i, l and 1.',
      'Log in on any device with your name and password. Your leaderboard row, level and friends come with you.',
      'Forgot your password? Use your recovery code (Progress, then Back up this name). You can change your password and log out under Progress, Account.',
      'Only one rider can have a name on the leaderboard now. If someone else already uses yours, you are asked to pick another and keep your level.'
    ]
  ],
  [
    '2.14.1',
    'Double XP week',
    [
      'Double XP week: all XP is doubled for early beta testers until the end of December 21. A big banner on the main menu counts down the time left.',
      'Winning a tournament now pays 3x a match win with 2 riders, 4x with 3 or 4, and 5x with 5 or more.',
      'Every rider who survives a cut and moves on to the next match gets a bonus: 2x a match win in a small tournament, 3x with 5 or more riders.'
    ]
  ],
  [
    '2.14.0',
    'Credits and the prize pool',
    [
      'Credits: play money with no cash value. You can only earn them two ways: win a tournament (the winner takes the whole prize pool) or cash in a prize from your Winnings list. Your balance is at the top of the Winnings tab.',
      'Prize pool: before the host presses Start, every rider in the tournament lobby, and the host, can put credits into the pool. The winner takes it all. You can take your credits back until the host starts the tournament.',
      'The host can say what the prize is worth in credits, so the winner can cash it in for credits and use them in the next tournament.'
    ]
  ],
  [
    '2.13.0',
    'Tournament winnings',
    [
      "Winnings: the prize a tournament host types now goes on the winner's Winnings list (Progress menu, Winnings tab). The host gets the same prize on their list as something they owe, so nobody forgets.",
      'Each entry has a tick for collected or paid, and a Remove button. The list is kept on your device.',
      'The champion screen says when a prize was added to your Winnings.'
    ]
  ],
  [
    '2.12.0',
    'Four new items and a deadly Pulse',
    [
      'Pulse now derezzes every rider within 30 units of you, on top of slowing everyone within 75. A Shield soaks it up, Phase protects you from the derez, and you get the kill.',
      'Laser: a beam straight ahead that derezzes the first rider it touches within 130 units. A Shield blocks it.',
      'Trail Wipe erases your own light wall, so you can get out of a box-in. Slow Zone drops a patch that slows every other rider who crosses it for 8 seconds, and it does not slow you.',
      'Decoy sends a fake copy of your bike riding off to the side for 5 seconds, with a harmless glowing trail, to throw off riders who are chasing you. All four come from the same item boxes. Lasers and Zones work on bots only in games you host.',
      'The speedometer now reads in miles per hour (mph) instead of km/h.'
    ]
  ],
  [
    '2.11.1',
    'Fairer cut-offs',
    [
      "Other riders' bikes and walls reach your screen sooner. They now catch up with the network twice as fast (a glide of about 0.03 s, it was 0.07 s), so a rider you cut in front of is drawn closer to where he really is and his wall appears for him about 55 ms earlier. Fewer cut-offs look like a hit and then let the rider live."
    ]
  ],
  [
    '2.11.0',
    'Less lag, more accurate turns',
    [
      'Other riders see your turns sooner. A turn or a crash is now sent the moment it happens, and the relay no longer holds updates back for up to 126 ms (it was 66 ms in your browser plus 60 ms on the relay). Position updates also go out 30 times a second in arenas with up to 6 riders.',
      'Your turns are placed where the bike really was when you pressed the key, not at the start of the frame, so tight gaps and corner trails are more accurate and no longer depend on your frame rate.',
      'Low latency display: Chrome and Edge can skip the browser screen sync for the game canvas, which saves about a frame of delay. It is off by default; you can turn it on in Settings (the page needs a reload to apply it).',
      'The public arenas now run in Western North America, close to most of our riders, instead of wherever the first rider happened to be. Turn on the FPS counter in Settings to see your ping, how much it varies, and how many updates you send per second.'
    ]
  ],
  [
    '2.10.0',
    'Tournament queue and brackets',
    [
      'Queue for a tournament and keep playing the main arena while you wait. Open Tournament (on the menu or in a ride), join with a code, and a Tournament queue button shows who is waiting.',
      'When the host presses Start, queued riders get a 10 second countdown and are then pulled out of the main arena and into the tournament together. Riders the host benched stay where they are.',
      'Tournaments now work with 2 to 8 riders, and the bracket fits the number: 2 riders play one match, 3 play two, 4 play three, and 5 play three with the bottom two cut after match 2 so the final is head to head. 6 to 8 riders play the usual three, with last place out after matches 1 and 2.',
      'Riders who are out, and everyone after the champion screen, get a Back to the main arena button.',
      'Fixed a rare glitch on the very first frame of a ride that could leave the item slot blank for a moment.'
    ]
  ],
  [
    '2.9.0',
    'Tournaments',
    [
      'Host a tournament from the menu. Riders join your lobby with a code or link, and you press Start when everyone is in. You need at least 4 riders to start.',
      'Three matches. Match 1 is the full arena, first to 30 derezzes, and the rider in last place is out. Match 2 is a smaller arena, first to 15, and last place is out again. Match 3 is the smallest arena and winner takes all, first to 10 derezzes unless the host picks another target.',
      'You press Start for each next match, so take as long as you need between them. Riders who are out keep watching. The host can type a prize, and the winner gets a champion screen with it. Item boxes and bots are off in tournaments.',
      'The Shield item now runs out after 8 seconds (a countdown shows and the bubble blinks at the end), so you cannot sit behind it. The shield from a 12 kill streak still stays until it blocks a hit. On PC the minimap can now be bigger: Settings has four sizes, four ranges and a left or right corner.',
      'Update notices for everyone online: before an update goes live, a large countdown ("New update in 4:32") shows at the top of the screen, and when it is live a large banner tells you to refresh. Both open from the next update on.'
    ]
  ],
  [
    '2.8.0',
    'Item boxes',
    [
      'Rainbow item boxes now sit around the arena, in the same places on every screen. Drive through one and an item rolls. Riders who are behind in kills tend to get the strong ones, so there is always a way back in.',
      'Five items: Turbo (2.5 seconds of free boost), Shield (blocks one hit), Phase (3 seconds where light walls cannot touch you), Mine (lobbed ahead of you, and it derezzes whoever rides over it) and Pulse (slows every rider close to you for 2 seconds). A taken box is gone for everyone for 10 seconds.',
      'Use your item with F, or tap the item button on a phone. You can change the key in Settings. Mines and Pulses work on bots only in games you host.'
    ]
  ],
  [
    '2.7.0',
    'Glows and bursts',
    [
      'New rewards as you level up: seven glows for your rider (Underglow at level 6, then Flame, Electric, Frost, Stardust, Plasma and Aurora at 76) and four derez bursts (Confetti, Shatter, Glitch and Supernova). Pick them in Progress. Everyone in the match sees your glow and burst. Rider effects in Settings turns them off.'
    ]
  ],
  [
    '2.6.0',
    'Lightning and spectating',
    [
      "From a streak of 5, a rider's wall crackles with lightning that everyone can see: two bolts at 5, three at 8, five at 12, each tier in its own colour. Bots get it too. Rider effects in Settings turns it off.",
      'After you derez, press E or tap Watch a rider to follow someone else. Friends come first. Left and right (or a tap on either side of the screen) switch rider, and boost or Respawn puts you back in the ride. The key can be changed in Settings.'
    ]
  ],
  [
    '2.5.0',
    'Streak calls',
    [
      'Everyone in the arena now sees a message when a rider reaches a kill streak of 3, 5, 7, 8, 9, 10 and every kill after that. You see your own too.',
      'Bots only show up from a streak of 5, so a busy arena does not fill with bot messages.'
    ]
  ],
  [
    '2.4.0',
    'Fairer crossings',
    [
      "Fixed riders going through each other's tails. When you cut someone off and they turn the same way, their wall can reach your screen a moment after you rode through the spot. The game now looks back over the last moments of your ride when a wall appears: if you were already inside it, you derez. The rider who got through first is never hit by this.",
      "It works from both riders' connection speed, so it only applies in live games. Bots, duels and solo rides are not affected."
    ]
  ],
  [
    '2.3.0',
    'Friends and messages',
    [
      'Add friends straight from the Global leaderboard: every other rider on it has an Add friend button.',
      'Direct messages: open Friends and press Message next to any friend, online or offline. Messages wait for them, and a big box tells them about unread messages as soon as they log in.',
      'The Friends list always shows all your friends, online or offline, and keeps your last saved list on this device if the connection drops.'
    ]
  ],
  ['2.2.1', 'Menu cleanup', ['Private match is no longer on the main menu. Invites from friends and shared match links still work.']],
  [
    '2.2.0',
    'Streak effects for everyone',
    [
      'Other riders can now see your killstreak: a pulsing ring in your streak color, embers from a streak of 5, a pulse each time your streak grows, and your shield bubble while it is ready. You see the same on them. Rider effects in Settings turns it all off.',
      'Phone fix: the 3D view now always fills the whole screen. It used to stop about a third short on some iPhones, leaving a black band at the bottom.'
    ]
  ],
  [
    '2.1.0',
    'Missions, rematch, quick chat and streak effects',
    [
      'Hourly missions: three goals every hour, the same for every rider, each paying bonus XP, plus a bonus for finishing all three. Open them from the main menu and follow the current one in the corner of your screen.',
      'Colors are earned. The color row is gone from the menus: pick your color in Progress. Three starter colors are free and the rest unlock as you level up.',
      'Duel rematch: when a duel ends, press Rematch (or R) to start the next match right away. The series score carries over.',
      'Quick chat: press Q (or the Quick chat button), then 1 to 8 to send a phrase. Chat messages also pop up over the rider who sent them.',
      'Killstreak effects: the screen edge glows in your streak color and pulses on every derez, embers fly off you from a streak of 5, every derez sends out a shockwave, and a ready shield shows as a bubble. Switch them off with Rider effects in Settings.'
    ]
  ],
  [
    '2.0.0',
    'Levels, rewards, friends and ping',
    [
      'Levels 1 to 100. Earn XP for every derez, for staying alive, and for winning matches and duels.',
      'Rewards along the way: new rider colors, trail styles (Gradient, Pulse, Rainbow, God), name tag tiers and titles.',
      'Tier effects: the higher your level, the cooler your rider looks. A glow ring from level 10, then pulse rings, orbiting sparks, a spinning halo and bigger derez explosions. Level 100 is God Tier: a golden halo, a light beam everyone can see, a crown on your name tag and a divine burst. Switch effects off in Settings.',
      'Your level shows on your name tag and in the leaderboard for the other riders.',
      'Each rider name is its own account: level, unlocks, friends and leaderboard record are saved per name. Back a name up with its recovery code in Progress.',
      'Friends list: share your friend code, accept requests, see who is online and jump into their arena or match.',
      'Ping: your round trip to the server is shown on screen, and every rider in the match has their ping in the leaderboard.',
      'The version number is in the corner of the main menu. Tap it to see this list.'
    ]
  ],
  [
    '1.x',
    'Earlier updates',
    [
      'Global leaderboard with a record for each rider name, name tags with an arrow on real riders, boost refill on every derez, square turns and longer trails.',
      'Proximity voice chat, private matches, host controls for AI riders and phone controls.'
    ]
  ]
];
function wnShow(on) {
  const L = $('wn');
  L.style.display = on ? 'block' : 'none';
  if (!on) return;
  $('ver').classList.remove('nw');
  sv('gr-notes', VER);
  L.textContent = '';
  L.append(mkEl('h2', '', 'Grid Runner ' + verText()));
  if (PROG.seedAmt > 0)
    L.append(
      mkEl(
        'p',
        'nx',
        'Welcome to levels. Your ' +
          ((PROG.seedAmt / SEEDK) | 0) +
          ' career derezzes on this name earned ' +
          PROG.seedAmt.toLocaleString() +
          ' XP, so you start at level ' +
          PROG.lv +
          '.'
      )
    );
  for (const [v, t, items] of CHANGES) {
    L.append(mkEl('h2', 'sub', (v === '1.x' ? '' : 'Version ') + v + ' - ' + t));
    const u = mkEl('ul');
    items.forEach(x => u.append(mkEl('li', '', x)));
    L.append(u);
  }
  const x = mkEl('button', 'lbtn go', 'Got it');
  x.type = 'button';
  x.onclick = () => wnShow(false);
  L.append(x);
}
setInterval(() => {
  if (run && $('dmn').style.display === 'block') dmnShow(false);
}, 400);
setInterval(() => {
  if (!run) dmNotify();
}, 1500);
