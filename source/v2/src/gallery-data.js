// Photographs of the yacht from the owner's gallery, grouped by deck. Files live in img/g/ (1800px) and
// img/g/th/ (720px thumbnails, also used by the marquee).
import { DIMS } from './gallery-dims.js'

const base = import.meta.env.BASE_URL

export const full = id => `${base}img/g/${id}.webp`
export const thumb = id => `${base}img/g/th/${id}.webp`

const RAW = [
  { key: 'exterior', title: 'At sea', note: 'Benetti Oasis 40M, 40.8 metres', items: [
    ['exterior-01', 'CO from above, underway on deep blue water'],
    ['exterior-02', 'CO at speed, bow on'],
    ['exterior-03', 'CO running ahead of her wake'],
    ['exterior-04', 'CO at anchor at dusk'],
    ['exterior-05', 'CO lit at night, underwater lights glowing'],
    ['exterior-06', 'CO at anchor, seen from high above'],
  ] },
  { key: 'sun', title: 'Sun deck', note: 'The highest deck, open to the horizon', items: [
    ['sun-01', 'Sun deck lounge under the hardtop'],
    ['sun-02', 'Sun deck dining table with sea views'],
    ['sun-03', 'Sun deck lounge looking over the bow'],
    ['sun-04', 'Sun deck sofas and armchairs'],
    ['sun-05', 'Sun deck bar in the late sun'],
    ['sun-06', 'Sun deck lounge at sunset'],
    ['sun-07', 'Sun deck sofa with flowers on the table'],
    ['sun-08', 'Cushions and a side table on the sun deck'],
  ] },
  { key: 'upper', title: 'Upper deck', note: 'Foredeck lounge, aft terrace and the upper salon', items: [
    ['upper-01', 'Foredeck lounge on the upper deck'],
    ['upper-02', 'Upper deck terrace sofa'],
    ['upper-03', 'Upper deck aft terrace'],
    ['upper-04', 'The upper salon'],
    ['upper-05', 'The upper salon, looking aft'],
    ['upper-06', 'Armchair in the upper salon'],
    ['upper-07', 'Upper foredeck lounge facing the bow'],
    ['upper-08', 'Table laid for lunch on the upper deck'],
    ['upper-09', 'Upper deck aft dining under the overhang'],
  ] },
  { key: 'main', title: 'Main deck', note: 'Salon, dining, aft deck pool and wellness', items: [
    ['main-01', 'The main salon'],
    ['main-02', 'The main salon, looking toward dining'],
    ['main-03', 'Main deck dining room'],
    ['main-04', 'Dining table for twelve'],
    ['main-05', 'Aft deck sunpad'],
    ['main-06', 'Aft deck pool'],
    ['main-07', 'Aft deck lounge in the sun'],
    ['main-08', 'Wellness room and gym'],
    ['main-09', 'Main salon dining chairs and mirror'],
    ['main-10', 'Marble and brass coffee table in the main salon'],
    ['main-11', 'Dining chairs in the main salon'],
    ['main-12', 'Aft deck lounger at sunset'],
  ] },
  { key: 'master', title: 'Master suite', note: 'Full beam, forward on the main deck', items: [
    ['master-01', 'Master suite bed with sea-view window'],
    ['master-02', 'Master suite from the entrance'],
    ['master-03', 'Master suite bed beside the hull window'],
    ['master-04', 'Master suite bed and cushions'],
    ['master-05', 'Master suite desk by the window'],
    ['master-06', 'Blue armchair in the master suite'],
  ] },
  { key: 'cabins', title: 'Guest cabins', note: 'VIP and twin cabins on the lower deck', items: [
    ['cabins-01', 'VIP cabin'],
    ['cabins-02', 'VIP cabin bed'],
    ['cabins-03', 'Twin cabin'],
    ['cabins-04', 'Twin cabin, looking aft'],
  ] },
  { key: 'baths', title: 'Bathrooms', note: 'Marble, glass and soft light', items: [
    ['baths-01', 'Day head with stone vanity'],
    ['baths-02', 'Guest bathroom vanity and shower'],
    ['baths-03', 'Guest bathroom with marble shower'],
    ['baths-04', 'Guest bathroom vanity'],
    ['baths-05', 'Master bathroom vanity and blue marble'],
    ['baths-06', 'Master bathroom double vanity'],
    ['baths-07', 'Master bathroom walk-in shower'],
    ['baths-08', 'VIP bathroom with glass shower'],
    ['baths-09', 'Master bathroom blue marble shower'],
    ['baths-10', 'Master bathroom vanity in blue marble'],
  ] },
]

// Spread the tall photos through each group (2nd, 5th, 8th…) so the masonry columns stagger from the first row.
const tall = (id) => { const [w, h] = DIMS[id] || [3, 2]; return h > w }
const spread = (items) => {
  const t = items.filter(([id]) => tall(id)), w = items.filter(([id]) => !tall(id)), out = []
  while (t.length || w.length) {
    if (w.length) out.push(w.shift())
    if (t.length && out.length % 3 === 1) out.push(t.shift())
    else if (!w.length && t.length) out.push(t.shift())
  }
  return out
}
export const GALLERY = RAW.map((g) => ({ ...g, items: spread(g.items) }))

// The marquee rows on the home page: one row of decks, one of rooms, one of bathrooms and details.
export const MARQUEE_ROWS = [
  ['exterior-01', 'sun-01', 'upper-01', 'main-06', 'sun-06', 'exterior-04', 'upper-03', 'main-07'],
  ['main-01', 'master-01', 'cabins-01', 'upper-04', 'main-03', 'master-03', 'cabins-03', 'main-02'],
  ['baths-05', 'baths-02', 'sun-04', 'baths-07', 'upper-06', 'baths-03', 'main-08', 'baths-06'],
]
