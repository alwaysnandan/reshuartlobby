// What a page can be made of: section types, starting points, and what a freshly added item looks like.
const SECTION_NAMES = {
  columns: 'Text & photos', facts: 'Quick facts', cards: 'Cards', numbers: 'Numbers', features: 'Highlights', prices: 'Price list',
  timeline: 'Dates', awards: 'Achievements', gallery: 'Photo gallery', quote: 'Quote', cta: 'Closing banner', notice: 'Notice', marquee: 'Moving words'
};

// the list inside each section type
const LIST_OF = { columns: 'blocks', facts: 'facts', cards: 'cards', numbers: 'numbers', features: 'features', prices: 'prices', timeline: 'timeline', awards: 'awards', gallery: 'gallery', marquee: 'words' };

const NEW_ITEM = {
  blocks: () => ({ heading: 'New heading', body: 'Write your text here.' }),
  cards: () => ({ title: 'New card', text: 'A short description.' }),
  prices: () => ({ title: 'New item', note: 'Details', amount: '$0' }),
  facts: () => ({ label: 'Label', value: 'Detail' }),
  schedule: () => ({ label: 'Place', text: 'Days and times' }),
  list: () => ({ text: 'New line' }),
  chips: () => 'New',
  words: () => 'New word',
  stats: () => ({ number: '100', label: 'Label' }),
  numbers: () => ({ number: '1', title: 'New title', text: 'A short description.' }),
  features: () => ({ title: 'New title', text: 'A short description.' }),
  timeline: () => ({ date: 'Date', title: 'New title', text: 'A short description.' }),
  awards: () => ({ year: String(new Date().getFullYear()), title: 'New achievement', text: 'A short description.' }),
  gallery: () => ({ title: 'New picture', category: 'Gallery', art: 'abstract' }),
  buttons: () => ({ label: 'Button', link: 'contact' })
};

const DRAWINGS = [['abstract', 'Abstract'], ['watercolor', 'Watercolour'], ['landscape', 'Landscape'], ['still', 'Flowers'], ['mandala', 'Mandala'], ['madhubani', 'Madhubani'], ['lippan', 'Lippan'], ['texture', 'Texture'], ['diya', 'Diyas'], ['ganesha', 'Ganesha']];

// little line drawings for the "add a section" window
const T = (x, y, w, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="#6f6168" opacity="${o * .45}"/>`;
const H = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="8" rx="2" fill="#8c3550"/>`;
const P = (x, y, w, hh) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="#ecd3d3" stroke="#a98450"/><path d="M${x + 5} ${y + hh - 6}l${w * .28} -${hh * .38} ${w * .2} ${hh * .2} ${w * .14} -${hh * .14} ${w * .24} ${hh * .32}z" fill="#a98450" opacity=".55"/>`;
const pic = inner => `<svg viewBox="0 0 160 90" aria-hidden="true">${inner}</svg>`;
const lines = (x, y, w, n) => Array.from({ length: n }, (_, k) => T(x, y + k * 9, k === n - 1 ? w * .6 : w)).join('');

const TEXT = 'Write your text here. Click any words to change them.';
const SECTIONS = [
  { name: 'Text', pic: pic(H(35, 16, 60) + lines(35, 34, 90, 4)), make: () => ({ layout: 'columns', blocks: [{ heading: 'New heading', body: TEXT }] }) },
  { name: 'Text with a photo', pic: pic(H(14, 18, 50) + lines(14, 36, 62, 4) + P(90, 10, 56, 70)), make: () => ({ layout: 'columns', blocks: [{ heading: 'New heading', body: TEXT }, { art: 'watercolor', art_seed: 2 }] }) },
  { name: 'Photo with text', pic: pic(P(14, 10, 56, 70) + H(84, 18, 50) + lines(84, 36, 62, 4)), make: () => ({ layout: 'columns', blocks: [{ art: 'still', art_seed: 3 }, { heading: 'New heading', body: TEXT }] }) },
  { name: 'One big photo', pic: pic(P(24, 10, 112, 70)), make: () => ({ layout: 'columns', space: 'small', blocks: [{ art: 'landscape', art_seed: 1, shape: 'wide' }] }) },
  { name: 'Two columns of text', pic: pic(H(14, 18, 44) + lines(14, 36, 58, 4) + H(88, 18, 44) + lines(88, 36, 58, 4)), make: () => ({ layout: 'columns', blocks: [{ heading: 'First heading', body: TEXT }, { heading: 'Second heading', body: TEXT }] }) },
  { name: 'Photo gallery', pic: pic(P(12, 8, 42, 34) + P(59, 8, 42, 34) + P(106, 8, 42, 34) + P(12, 48, 42, 34) + P(59, 48, 42, 34) + P(106, 48, 42, 34)), make: () => ({ layout: 'gallery', heading: 'Our *gallery*', gallery: [{ title: 'Picture one', category: 'Gallery', art: 'abstract', art_seed: 3 }, { title: 'Picture two', category: 'Gallery', art: 'landscape', art_seed: 4 }, { title: 'Picture three', category: 'Gallery', art: 'still', art_seed: 5 }] }) },
  { name: 'Price list', pic: pic(H(30, 10, 50) + [30, 48, 66].map(y => T(30, y, 54) + `<rect x="112" y="${y - 2}" width="18" height="8" rx="2" fill="#8c3550"/>` + `<path d="M30 ${y + 11}h100" stroke="#a98450" opacity=".5"/>`).join('')), make: () => ({ layout: 'prices', heading: 'Prices', prices: [{ title: 'First item', note: 'Details', amount: '$0' }, { title: 'Second item', note: 'Details', amount: '$0' }] }) },
  { name: 'Quick facts (date, time, place)', pic: pic([12, 58, 104].map(x => `<rect x="${x}" y="26" width="44" height="38" fill="#fffafa" stroke="#a98450"/>` + T(x + 7, 34, 18) + H(x + 7, 46, 28)).join('')), make: () => ({ layout: 'facts', facts: [{ label: 'Date', value: 'Saturday, May 2' }, { label: 'Time', value: '2 – 4 PM' }, { label: 'Place', value: 'Chantilly studio' }, { label: 'Price', value: '$45' }] }) },
  { name: 'Cards', pic: pic([12, 59, 106].map(x => `<rect x="${x}" y="10" width="42" height="70" fill="#fffafa" stroke="#a98450" opacity=".9"/>` + P(x, 10, 42, 30) + H(x + 6, 47, 26) + T(x + 6, 61, 30) + T(x + 6, 69, 20)).join('')), make: () => ({ layout: 'cards', heading: 'New heading', cards: [1, 2, 3].map(n => ({ title: 'Card ' + n, text: 'A short description.', art: ['watercolor', 'mandala', 'texture'][n - 1], art_seed: n })) }) },
  { name: 'Highlights', pic: pic([12, 48, 84, 120].map(x => `<path d="M${x + 14} 22l6 6-6 6-6-6z" fill="#a98450"/>` + H(x, 44, 26) + T(x, 58, 28) + T(x, 66, 18)).join('')), make: () => ({ layout: 'features', heading: 'Why you will *love it*', features: [1, 2, 3, 4].map(n => ({ title: 'Reason ' + n, text: 'A short description.' })) }) },
  { name: 'Numbers', pic: pic([12, 48, 84, 120].map((x, k) => `<text x="${x}" y="36" font-family="Georgia" font-size="24" fill="#a98450">${k + 1}</text>` + H(x, 46, 26) + T(x, 60, 28) + T(x, 68, 18)).join('')), make: () => ({ layout: 'numbers', heading: 'How it *works*', numbers: ['Choose', 'Register', 'Create', 'Enjoy'].map((t, k) => ({ number: String(k + 1), title: t, text: 'A short description.' })) }) },
  { name: 'Dates', pic: pic('<path d="M40 10v70" stroke="#a98450"/>' + [14, 38, 62].map(y => `<path d="M40 ${y - 1}l5 5-5 5-5-5z" fill="#fff" stroke="#a98450"/>` + H(54, y, 40) + T(54, y + 12, 70)).join('')), make: () => ({ layout: 'timeline', heading: 'Important *dates*', timeline: [{ date: 'May 2', title: 'First date', text: 'A short description.' }, { date: 'June 6', title: 'Second date', text: 'A short description.' }] }) },
  { name: 'Achievements', pic: pic([14, 50].map(y => `<text x="22" y="${y + 18}" font-family="Georgia" font-size="16" fill="#a98450">2026</text>` + H(72, y + 2, 46) + T(72, y + 16, 64)).join('')), make: () => ({ layout: 'awards', heading: 'Achievements', awards: [NEW_ITEM.awards()] }) },
  { name: 'Quote', pic: pic('<rect width="160" height="90" fill="#231a24"/><text x="70" y="38" font-family="Georgia" font-size="40" fill="#a98450">“</text>' + '<rect x="35" y="44" width="90" height="5" rx="2" fill="#f1e7dd"/><rect x="50" y="55" width="60" height="5" rx="2" fill="#f1e7dd"/>'), make: () => ({ layout: 'quote', text: 'Write a quote here.', cite: 'Name' }) },
  { name: 'Notice', pic: pic('<rect x="20" y="26" width="120" height="38" fill="#f6ecdd" stroke="#a98450"/>' + T(32, 38, 96) + T(32, 48, 60)), make: () => ({ layout: 'notice', space: 'small', text: '**Please note:** write your notice here.' }) },
  { name: 'Closing banner with button', pic: pic('<rect width="160" height="90" fill="#f6e3e3"/>' + H(45, 20, 70) + T(35, 38, 90) + '<rect x="56" y="54" width="48" height="16" fill="#8c3550"/>'), make: () => ({ layout: 'cta', heading: 'Ready to *join us*?', body: 'Write one inviting sentence here.', buttons: [{ label: 'Contact us', link: 'contact' }] }) },
  { name: 'Contact form', pic: pic(H(35, 10, 50) + [30, 46].map(y => `<path d="M35 ${y}h40M85 ${y}h40" stroke="#6f6168"/>`).join('') + '<path d="M35 64h90" stroke="#6f6168"/><rect x="35" y="70" width="34" height="12" fill="#8c3550"/>'), make: () => ({ layout: 'columns', blocks: [{ heading: 'Write to *us*', form: 'contact' }] }) },
  { name: 'Moving words', pic: pic('<path d="M0 30h160M0 60h160" stroke="#a98450"/>' + [6, 62, 118].map(x => H(x, 41, 34) + `<path d="M${x + 45} 41l4 4-4 4-4-4z" fill="#a98450"/>`).join('')), make: () => ({ layout: 'marquee', words: ['Painting', 'Drawing', 'Mandala', 'Clay'] }) }
];
const section = name => SECTIONS.find(s => s.name === name).make();

const signupButton = site => ({ label: 'Register', link: (site.register_button && site.register_button.link) || 'contact' });
const PAGE_STARTS = {
  blank: ['Empty page', () => [section('Text')]],
  workshop: ['Class, workshop or event', site => [
    section('Quick facts (date, time, place)'),
    { layout: 'columns', blocks: [{ heading: 'What you will *make*', body: TEXT, list: [{ text: 'All materials included' }, { text: 'No experience needed' }] }, { art: 'watercolor', art_seed: 4 }] },
    section('Price list'),
    { layout: 'cta', heading: 'Save *your seat*', body: 'Write one inviting sentence here.', buttons: [signupButton(site)] }]],
  gallery: ['Photo gallery', () => [section('Photo gallery')]]
};
