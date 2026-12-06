/* Name and chat filter, shared by the game page and the relay server.
   It is a baseline, not a guarantee: it normalises look-alike letters and spacing tricks and blocks common slurs and profanity.
   Add or remove entries in the two lists below. After editing, run `npm run build`, then commit and push. */

/* SEVERE: blocked anywhere inside a name or message, even glued to other letters (checked against the squashed, de-duplicated text) */
const SEVERE = [
  'fuck', 'shit', 'cunt', 'bitch', 'faggot', 'whore', 'slut', 'asshole', 'bastard', 'dickhead',
  'motherfuck', 'cocksuck', 'blowjob', 'handjob', 'wetback', 'tranny', 'kike', 'hitler', 'rapist', 'molest', 'pedo'
];
/* WORDS: blocked only as a whole word, so ordinary words and names that merely contain them are fine (Class, Cocktail, Dickson, Essex) */
const WORDS = [
  'ass', 'arse', 'dick', 'cock', 'pussy', 'tits', 'titty', 'penis', 'vagina', 'porn', 'cum', 'jizz', 'fag', 'spic', 'chink', 'gook',
  'coon', 'dyke', 'paki', 'retard', 'retarded', 'rape', 'raped', 'nazi', 'kkk', 'wank', 'twat', 'prick', 'bollocks', 'piss'
];

/* innocent words that happen to contain a blocked string */
const ALLOW = ['scunthorpe', 'therapist', 'shiitake', 'shitake', 'torpedo', 'bassett'];
const LEET = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '+': 't' };

function norm(str) {
  let t = String(str || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  t = t.replace(/[01!|345@$78+]/g, (c) => LEET[c]);
  return t;
}
/* collapse any run of the same letter to one ("fuuuck" -> "fuck", "shiit" -> "shit") */
const dedupe = (t) => t.replace(/(.)\1+/g, '$1');
const SEVERE_D = SEVERE.map(dedupe);
const ALLOW_D = ALLOW.map(dedupe);
const strip = (sq, sd) => { for (const a of ALLOW) sq = sq.split(a).join(''); for (const a of ALLOW_D) sd = sd.split(a).join(''); return [sq, sd]; };
const WORDS_D = new Set(WORDS.map(dedupe));

function tokens(t) {
  return t.split(/[^a-z]+/).filter(Boolean);
}

export function isBad(str) {
  const t = norm(str);
  if (!t) return false;
  const [squashed, sd] = strip(t.replace(/[^a-z]/g, ''), dedupe(t.replace(/[^a-z]/g, '')));
  for (const w of SEVERE_D) if (sd.includes(w)) return true;
  if (squashed.includes('nigg')) return true; /* keeps "nigeria" safe while catching the real thing */
  for (const k of tokens(t)) if (WORDS_D.has(dedupe(k))) return true;
  return false;
}

/* chat: replace only the offending words, keep the rest of the sentence */
export function mask(str) {
  const s = String(str || '');
  return s.replace(/[\p{L}\p{N}@$]+(?:[!|+][\p{L}\p{N}@$]+)*/gu, (w) => {
    const t = norm(w);
    const raw = t.replace(/[^a-z]/g, '');
    if (!raw) return w;
    const [sq, sd] = strip(raw, dedupe(raw));
    if (SEVERE_D.some((x) => sd.includes(x)) || sq.includes('nigg') || WORDS_D.has(sd)) return '*'.repeat(Math.min(w.length, 6));
    return w;
  });
}
