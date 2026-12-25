// ── Countries Emir has visited, with a first trivia question each ─────────
// The list is Emir's (33 countries, 2026-12-08; Turkey = home). `region` only groups the
// ledger. The trivia is general knowledge about the country, not about Emir's trips.
// `options[0]` is always the right answer; the page shuffles the order. The other questions are
// in src/data/trivia/<ISO>.json as [question, right, wrong, wrong, fact].
export type Region = 'Europe' | 'Asia' | 'Middle East';
export interface Country {
  iso: string;
  name: string;
  region: Region;
  home?: boolean;
  q: string;
  options: [string, string, string];
  fact: string;
}

export const COUNTRIES: Country[] = [
  { iso: 'TR', name: 'Turkey', region: 'Europe', home: true, q: 'Which flower gave an Ottoman era its name, long before the Dutch made it theirs?', options: ['Tulip', 'Rose', 'Carnation'], fact: 'The early 1700s in Istanbul are known as the Tulip Era, Lale Devri.' },
  { iso: 'AL', name: 'Albania', region: 'Europe', q: 'What did Albania build by the tens of thousands during the Cold War?', options: ['Concrete bunkers', 'Lighthouses', 'Windmills'], fact: 'Many are still there, on beaches, in fields and in the middle of towns.' },
  { iso: 'AD', name: 'Andorra', region: 'Europe', q: 'Andorra has two heads of state. One is the Bishop of Urgell. Who is the other?', options: ['The President of France', 'The King of Spain', 'The Pope'], fact: 'The arrangement of two co-princes goes back to 1278.' },
  { iso: 'BE', name: 'Belgium', region: 'Europe', q: 'Which instrument was invented by a Belgian?', options: ['Saxophone', 'Accordion', 'Clarinet'], fact: 'Adolphe Sax was born in Dinant and patented it in 1846.' },
  { iso: 'BA', name: 'Bosnia and Herzegovina', region: 'Europe', q: 'What did Sarajevo host in 1984?', options: ['The Winter Olympics', 'The World Expo', 'The football World Cup'], fact: 'The abandoned bobsleigh track on Mount Trebević is now covered in graffiti.' },
  { iso: 'BG', name: 'Bulgaria', region: 'Europe', q: 'Which alphabet took shape in the medieval Bulgarian Empire?', options: ['Cyrillic', 'Greek', 'Georgian'], fact: 'It is named after Saint Cyril and was developed by scholars who followed him.' },
  { iso: 'HR', name: 'Croatia', region: 'Europe', q: 'Which piece of clothing is named after the Croats?', options: ['The cravat', 'The beret', 'The poncho'], fact: 'Croatian soldiers wore knotted neckcloths in 17th-century France, and Paris copied them.' },
  { iso: 'CZ', name: 'Czech Republic', region: 'Europe', q: 'Which word did a Czech play from 1920 give the world?', options: ['Robot', 'Cyborg', 'Laser'], fact: 'Karel Čapek’s R.U.R. took it from “robota”, forced labour.' },
  { iso: 'FR', name: 'France', region: 'Europe', q: 'With which country does France share its longest land border?', options: ['Brazil', 'Spain', 'Belgium'], fact: 'French Guiana, in South America, is part of France. Its border with Brazil runs about 730 km.' },
  { iso: 'DE', name: 'Germany', region: 'Europe', q: 'About how many kinds of bread are listed in Germany’s national bread register?', options: ['Over 3,000', 'About 300', 'About 80'], fact: 'German bread culture is also on the country’s own list of intangible heritage.' },
  { iso: 'GR', name: 'Greece', region: 'Europe', q: 'The Greek anthem comes from a poem. How many stanzas does it have?', options: ['158', '12', '40'], fact: 'It is the “Hymn to Liberty”. Only the first two stanzas are normally sung.' },
  { iso: 'HU', name: 'Hungary', region: 'Europe', q: 'What did a Budapest architecture professor invent in 1974?', options: ['The Rubik’s Cube', 'Tetris', 'Sudoku'], fact: 'Ernő Rubik needed about a month to solve his own puzzle.' },
  { iso: 'IT', name: 'Italy', region: 'Europe', q: 'How many independent countries sit entirely inside Italy?', options: ['Two', 'None', 'One'], fact: 'San Marino and Vatican City.' },
  { iso: 'JP', name: 'Japan', region: 'Asia', q: 'About how many islands did Japan have after its 2023 recount?', options: ['14,000', '430', '2,900'], fact: 'The old official figure was 6,852. Better digital maps roughly doubled it.' },
  { iso: 'JO', name: 'Jordan', region: 'Middle East', q: 'Who carved the city of Petra into the rock?', options: ['The Nabataeans', 'The Phoenicians', 'The Hittites'], fact: 'They grew rich on the incense trade and were experts at storing water in the desert.' },
  { iso: 'XK', name: 'Kosovo', region: 'Europe', q: 'In which year did Kosovo declare independence?', options: ['2008', '1991', '2015'], fact: 'The date, 17 February, is marked every year in Pristina.' },
  { iso: 'LT', name: 'Lithuania', region: 'Europe', q: 'Which living language is the closest relative of Lithuanian?', options: ['Latvian', 'Estonian', 'Polish'], fact: 'They are the only two Baltic languages still widely spoken.' },
  { iso: 'MY', name: 'Malaysia', region: 'Asia', q: 'How does Malaysia get its king?', options: ['Nine royal rulers choose one of themselves', 'The eldest child inherits', 'A national election'], fact: 'Each king serves five years, then the throne moves to another state.' },
  { iso: 'MD', name: 'Moldova', region: 'Europe', q: 'Moldova’s Mileștii Mici cellars hold a world record. For what?', options: ['The largest wine collection', 'The longest slide', 'The oldest cheese'], fact: 'The tunnels are so long that visitors tour them by car.' },
  { iso: 'NL', name: 'Netherlands', region: 'Europe', q: 'Roughly how much of the Netherlands lies below sea level?', options: ['A quarter', 'A twentieth', 'Two thirds'], fact: 'The lowest point is close to seven metres below the sea.' },
  { iso: 'MK', name: 'North Macedonia', region: 'Europe', q: 'Who was born in Skopje in 1910?', options: ['Mother Teresa', 'Nikola Tesla', 'Maria Callas'], fact: 'The city was still part of the Ottoman Empire, and was called Üsküp.' },
  { iso: 'PL', name: 'Poland', region: 'Europe', q: 'Which element did Marie Curie name after her home country?', options: ['Polonium', 'Radium', 'Francium'], fact: 'Poland did not exist as an independent state when she named it, in 1898.' },
  { iso: 'PT', name: 'Portugal', region: 'Europe', q: 'Portugal makes about half of the world’s supply of what?', options: ['Cork', 'Olive oil', 'Salt'], fact: 'It is stripped from cork oaks about every nine years. The tree is not cut down.' },
  { iso: 'RO', name: 'Romania', region: 'Europe', q: 'What did Timișoara switch on in 1884, among the first cities in Europe to do so?', options: ['Electric street lights', 'A metro line', 'A telephone network'], fact: 'It started with 731 lamps.' },
  { iso: 'RU', name: 'Russia', region: 'Europe', q: 'How many time zones does Russia use?', options: ['11', '5', '8'], fact: 'When Kaliningrad has breakfast, Kamchatka is already having dinner.' },
  { iso: 'RS', name: 'Serbia', region: 'Europe', q: 'Who is Belgrade’s airport named after?', options: ['Nikola Tesla', 'Novak Djokovic', 'Ivo Andrić'], fact: 'Tesla’s ashes are in a museum in the same city.' },
  { iso: 'SK', name: 'Slovakia', region: 'Europe', q: 'What is unusual about where Bratislava sits?', options: ['It borders two other countries', 'It lies on an island', 'It is below sea level'], fact: 'Austria and Hungary both start at the edge of the city.' },
  { iso: 'SI', name: 'Slovenia', region: 'Europe', q: 'Which landscape word comes from a plateau in Slovenia?', options: ['Karst', 'Fjord', 'Geyser'], fact: 'It describes limestone country full of caves and sinkholes. Slovenia has thousands of caves.' },
  { iso: 'ES', name: 'Spain', region: 'Europe', q: 'What is missing from Spain’s national anthem?', options: ['Official words', 'A title', 'Drums'], fact: 'The “Marcha Real” is played, not sung.' },
  { iso: 'CH', name: 'Switzerland', region: 'Europe', q: 'Switzerland has a square flag. Which other country does?', options: ['Vatican City', 'Monaco', 'Nepal'], fact: 'Nepal’s is the odd one out in another way: it is not a rectangle at all.' },
  { iso: 'TH', name: 'Thailand', region: 'Asia', q: 'What do Thais call Bangkok?', options: ['Krung Thep', 'Siam', 'Ayutthaya'], fact: 'It is short for a ceremonial name that runs to more than 160 letters.' },
  { iso: 'UA', name: 'Ukraine', region: 'Europe', q: 'The heaviest aircraft ever built came from Kyiv and was called Mriya. What does that mean?', options: ['Dream', 'Eagle', 'Giant'], fact: 'Only one Antonov An-225 was ever finished. It had six engines and 32 wheels.' },
  { iso: 'VN', name: 'Vietnam', region: 'Asia', q: 'Vietnam’s Sơn Đoòng is the largest known what?', options: ['Cave', 'Waterfall', 'Banyan tree'], fact: 'It has its own river and a jungle growing where the roof fell in.' },
];
