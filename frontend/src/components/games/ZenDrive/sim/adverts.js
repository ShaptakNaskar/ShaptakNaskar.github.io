// Everything that is written in this world: the boards beside the road, and what the drones say. This file is the only
// place to change it.
//
// A real sponsor takes one line. Replace any advert below, for example with
//   { say: ['YOUR NAME', 'YOUR LINE'], colours: ['#ffffff', '#101820', '#d6002a'] },   (board, letters, second colour)
// `say`: the last line is the punch line, whatever is before it the headline. Two or three lines of at most 15 characters
// and 7 words in all, or nobody can read it in passing. Letters, figures and . , ! ? ' & - : %
// `art`: a picture from gfx/boardArt.js, if one fits. `row`: not one big board but small signs, one line on each, so that
// the joke arrives as one drives by. `colours` may be left out: then a set is chosen. The tests check all of this.
//
// Everything here is made up. No real firms, no real people.

export const ADVERTS = [
  { say: ['CHECK ENGINE', 'PUT TAPE ON IT'], art: 'engine', colours: ['#14161a', '#f5efe2', '#ff9e1b'] },
  { say: ['SPEED CAMERA', 'TOO LATE. SMILE'], art: 'camera' },
  { say: ['TRUST YOUR GPS', 'TURN RIGHT NOW'], art: 'cliff' },
  { say: ['USED PARACHUTE', 'NEVER OPENED', 'SLIGHT DENT'], art: 'parachute' },
  { say: ['SEAGULL MAFIA', 'NICE CHIPS, PAL'], art: 'seagull' },
  { say: ['TRAFFIC CONES', 'HAVE FAMILIES', 'YOU MONSTER'], art: 'cone' },
  { say: ['UFO RIDESHARE', '5-STAR RATING', 'ZERO PROBING'], art: 'ufo', colours: ['#0d1326', '#eef6ff', '#4ef0a8'] },
  { say: ['DISCOUNT BRAKES', 'PRAY AT BENDS'], art: 'brakes' },
  { say: ['9-SHOT ESPRESSO', 'HEAR COLOURS'], art: 'coffee' },
  { say: ['HAUNTED B&B', 'WALLS BLEED', 'GREAT WAFFLES!'], art: 'ghost' },
  { say: ['LEARN TO SWIM', '4-SECOND COURSE', 'LIVE SHARK'], art: 'shark' },
  { say: ['WITNESS REHAB', 'YOU SAW NOTHING'], colours: ['#ffd400', '#111111', '#8a0014'] },
  { say: ['FREE GOAT', 'VERY ANGRY', 'NO QUESTIONS'], art: 'goat' },
  { say: ['UNAGED CHEESE', "IT'S JUST MILK"], art: 'cheese' },
  { say: ['WANTED: SNAIL', 'ARMED & SLIMY', "DON'T CHASE"], art: 'snail' },
  { say: ['CURSED', 'BOOMERANG', 'PLEASE TAKE IT'], art: 'boomerang' },
  { say: ['WITNESS SHEEP', 'SAW YOUR DRIFT', '0 STARS'], art: 'sheep' },
  { say: ['FLOOR PIZZA', '5-SECOND RULE', '80% OFF'], art: 'pizza' },
  { say: ['3 A.M. RADIO', 'REPLAYING 2014'], art: 'moon' },
  { say: ['UNLICENSED DUCK', 'HE HAS A KNIFE'], art: 'duck' },
  { say: ['CLIENT LOGO', 'GOES HERE', 'ASK DAVE FIRST'], colours: ['#ffffff', '#111827', '#b91c1c'] },
  { say: ['REGRET SAUCE', 'SIGN A WAIVER'], art: 'chilli' },
  { say: ['TIME MACHINE', 'WORKSHOP', 'MET YESTERDAY'], art: 'clock' },
  { say: ['CACTUS SITTER', 'DOES NOTHING', '40 AN HOUR'], art: 'cactus' },
  { say: ['ARTISAN WATER', 'VINTAGE 2026', "FROM DAVE'S TAP"], art: 'glass' },
  { say: ['LOST: ONE SOCK', 'ANSWERS TO GREG'], art: 'sock' },
  { say: ['SCENIC OVERLOOK', 'IMAGINE A VIEW'], art: 'fog' },
  { say: ['WEIRD ENGINE', 'NOISE?', 'TURN RADIO UP'], colours: ['#0f2942', '#f8fafc', '#fbbf24'] },
  { say: ['KIDS DRUM KITS', 'ANNOY YOUR EX'], art: 'drum' },
  { say: ['FALLING PIANOS', 'MOVING CO.', 'LOOK UP!'], art: 'piano' },
  { say: ['BURNT TOAST', 'ARTISANAL CHAR', '19.99'], art: 'toast' },
  { say: ['WHALE WATCHING', 'THEY WATCH BACK'], art: 'whale' },
  { say: ['PLANET EARTH', 'ONE-STAR REVIEW', 'TOO MANY GEESE'], art: 'planet' },
  { say: ['LINE 7 TRANSIT', 'YES, THE BUS', 'DRIFTS'], colours: ['#e7efe9', '#123a35', '#b8431c'] },
  { say: ['REVENUE AGENCY', 'NICE V12, PAL'], colours: ['#18181b', '#f4f4f5', '#f87171'] },
  { say: ['MUM BOUGHT THIS', 'RETURN MY BOWLS'], colours: ['#fce7f3', '#1f1224', '#9d174d'] },
  // One line to a sign, some fifty metres apart.
  { row: true, say: ['SHARP BEND', 'JUST AHEAD', 'KEEP READING'] },
  { row: true, say: ['INVISIBLE INK', 'SEE OUR AD:', ''] }, // the last one is blank on purpose
  { row: true, say: ['DEJA VU?', 'DEJA VU?', 'CALL OUR CLINIC'] },
  { row: true, say: ['SPEED TRAP!', 'JUST KIDDING', 'OR AM I?'] },
  { row: true, say: ['READING SIGNS', 'AT THIS SPEED?', 'BOLD CHOICE'] },
  { row: true, say: ['GUARDRAIL CO.', 'LOVING YOUR', 'WORK TODAY'] },
  { row: true, say: ['LAZY SOCIETY', 'FIRST MEETING', 'POSTPONED'] },
  { row: true, say: ['AMNESIA CLINIC', 'WAIT...', 'WHAT DO WE DO?'] },
  { row: true, say: ['FINE PRINT CO.', 'TERMS APPLY:', 'TOO LATE'] },
  { row: true, say: ['ARE WE THERE?', 'NO.', 'KEEP DRIVING.'] },
  { row: true, say: ['OVERTHINKING?', 'WAIT. ARE YOU?', 'PROBABLY.'] },
  { row: true, say: ['WRONG WAY!', 'WAIT, NO,', "YOU'RE FINE"] },
  { row: true, say: ['HONEST GARAGE', 'YES, WE CHARGE', 'FOR LOOKING'] },
  { row: true, say: ['COUPLE THERAPY', 'YES, YOU MISSED', 'THE TURN'] },
  { row: true, say: ['THIRD SIGN', 'IS LYING', "NO I'M NOT"] },
  { row: true, say: ['BUDGET PSYCHIC', 'I KNEW YOU', 'WOULD SPEED'] },
  { row: true, say: ['CLIFF FENCING', 'COMING SOON', 'MIND THE DROP'] },
  { row: true, say: ['BUY 2 SIGNS', 'GET THE 3RD', 'WASTED'] },
];

/** The drones begin every show with this, and go on with three of the others. */
export const WELCOME = ['WELCOME TO', "SAPPY'S", 'ZENDRIVE'];
export const GREETINGS = [
  ['NICE DRIFT.', 'DO IT AGAIN.'], ['TAKE THE', 'LONG WAY'], ['LOOK UP!', 'NO. ROAD.'], ['640 DRONES', 'ONE INTERN'],
  ['BATTERY AT 4%', 'BYE SOON'], ['WE SAW THAT', 'CORNER'], ['STILL AWAKE?'], ['BLINK TWICE', 'IF LOST'],
  ['NICE ROOF.', 'WASH IT.'], ['MIND', 'THE SHEEP'], ['NO COPS', 'FOR 10 KM'], ['EYES ON', 'THE CLIFF'],
  ['YOUR HIGH BEAMS', 'ARE FINE'], ['ONE MORE', 'BEND'],
];
