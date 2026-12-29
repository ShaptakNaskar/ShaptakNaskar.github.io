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
  { say: ['BUDGET BRAKES', 'STOP BY. MAYBE.'], art: 'brakes' },
  { say: ['PARACHUTE', 'FOR SALE', 'NEVER OPENED'], art: 'parachute' },
  { say: ['GHOST HOTEL', 'FRESH SHEETS'], art: 'ghost' },
  { say: ['BOOMERANGS', 'BUY ONE', 'GET IT BACK'], art: 'boomerang' },
  { say: ['GOAT YOGA', 'HIDE YOUR LUNCH'], art: 'goat' },
  { say: ['CHEESE BANK', 'GRATE INTEREST'], art: 'cheese' },
  { say: ['SOCK FINDERS', 'WE FOUND ONE'], art: 'sock' },
  { say: ['LATE PIZZA', 'SORRY. TRAFFIC.'], art: 'pizza' },
  { say: ['MOON PARKING', 'FIRST HOUR FREE'], art: 'moon' },
  { say: ['SNAIL COURIER', 'THERE BY SPRING'], art: 'snail' },
  { say: ['SHEEP HOTEL', 'COUNT ON US'], art: 'sheep' },
  { say: ['MILD SALSA', 'NOBODY PANIC'], art: 'chilli' },
  { say: ['CLOCK REPAIR', 'ABOUT TIME'], art: 'clock' },
  { say: ['CACTUS HUGS', 'ONE STAR'], art: 'cactus' },
  { say: ['DIET WATER', 'NOW WITH LESS'], art: 'glass' },
  { say: ['LEFT SHOES', 'HALF PRICE'], art: 'shoe' },
  { say: ['FOG TOURS', 'SEE NOTHING'], art: 'fog' },
  { say: ['DUCK LAWYERS', 'HUGE BILLS'], art: 'duck' },
  { say: ['SUNDIAL WATCH', 'NOT NOW, SORRY'], art: 'sundial' },
  { say: ['TINY PIANOS', 'BIG FEELINGS'], art: 'piano' },
  { say: ['CHIP INSURANCE', 'AGAINST GULLS'], art: 'chips' },
  { say: ['HAUNTED TOAST', 'IT POPS UP'], art: 'toast' },
  { say: ['QUIET DRUMS', 'LOVED NEXT DOOR'], art: 'drum' },
  { say: ['TURNIP RADIO', 'ALL THE BEETS'], art: 'turnip' },
  { say: ['WHALE CHOIR', 'DEEP VOICES'], art: 'whale' },
  { say: ['THIS SPACE', 'FOR RENT', 'SO IS SPACE'], art: 'planet' },
  // One line to a sign, some fifty metres apart.
  { row: true, say: ['MIME SCHOOL', 'ENOUGH SAID'] },
  { row: true, say: ['INVISIBLE INK', 'SEE OUR AD:', ''] }, // the last one is blank on purpose
  { row: true, say: ['NIGHT SCHOOL', 'FOR OWLS'] },
  { row: true, say: ['THE PUN SHOP', 'WE ARE SORRY'] },
  { row: true, say: ['LAZY CLUB', 'MEETS TOMORROW'] },
  { row: true, say: ['EYES ON ROAD', 'WE CAN WAIT'] },
  { row: true, say: ['NAP HOTEL', 'PARK FIRST'] },
  { row: true, say: ['DRIED WATER', 'JUST ADD WATER'] },
  { row: true, say: ['SPARE COMMAS', 'BUY, THEM, ALL'] },
  { row: true, say: ['PSYCHIC FAIR', 'YOU KNOW WHEN'] },
  { row: true, say: ['HONEST GARAGE', 'IT WAS A FUSE'] },
  { row: true, say: ['LADDER SHOP', 'STEP RIGHT UP'] },
  { row: true, say: ['GRAVITY', 'STILL FREE', 'DROP IN'] },
  { row: true, say: ['BEIGE PAINT', 'LIVE A LITTLE'] },
];

/** The drones begin every show with this, and go on with three of the others. */
export const WELCOME = ['WELCOME TO', "SAPPY'S", 'ZENDRIVE'];
export const GREETINGS = [
  ['NICE CAR'], ['TAKE THE', 'LONG WAY'], ['NO RUSH'], ['LOOK UP!', 'NO. ROAD.'], ['STILL AWAKE?'], ['GOOD EVENING', 'DRIVER'],
  ['WE CAN SEE', 'YOUR ROOF'], ['WAVE', 'IF LOST'], ['ONE MORE', 'BEND'], ['MIND', 'THE SHEEP'], ['YOU ARE HERE'], ['640 DRONES', 'ONE PILOT'],
];
