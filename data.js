// Exakte 24 unmarkierte Länder vom Arbeitsblatt (inkl. Angola & Namibia)
window.AFRICA_REGIONS = [
  { id: 'Alle', label: 'Alle', color: '#2f9e44' },
  { id: 'Nordafrika', label: 'Nordafrika', color: '#0284c7' },
  { id: 'Westafrika', label: 'Westafrika', color: '#d97706' },
  { id: 'Zentralafrika', label: 'Zentralafrika', color: '#7c3aed' },
  { id: 'Ostafrika', label: 'Ostafrika', color: '#db2777' },
  { id: 'Südliches Afrika', label: 'Südliches Afrika', color: '#0d9488' },
];

window.AFRICA_COUNTRIES = [
  // Nordafrika (5)
  {
    iso: '504',
    name: 'Marokko',
    fullName: 'Marokko',
    capital: 'Rabat',
    acceptedCapitals: ['rabat'],
    region: 'Nordafrika',
    hint: 'Ganz im Nordwesten direkt gegenüber von Spanien. Mittelmeer-Reihe von West nach Ost: Marokko – Algerien – Tunesien – Libyen – Ägypten.',
  },
  {
    iso: '012',
    name: 'Algerien',
    fullName: 'Algerien',
    capital: 'Algier',
    acceptedCapitals: ['algier', 'algiers'],
    region: 'Nordafrika',
    hint: 'Das größte Land Afrikas – direkt östlich von Marokko. Die Hauptstadt Algier klingt fast wie der Landesname.',
  },
  {
    iso: '788',
    name: 'Tunesien',
    fullName: 'Tunesien',
    capital: 'Tunis',
    acceptedCapitals: ['tunis'],
    region: 'Nordafrika',
    hint: 'Der kleine schmale „Keil“ am Mittelmeer zwischen Algerien und Libyen. Hauptstadt: Tunis.',
  },
  {
    iso: '434',
    name: 'Libyen',
    fullName: 'Libyen',
    capital: 'Tripolis',
    acceptedCapitals: ['tripolis', 'tripoli'],
    region: 'Nordafrika',
    hint: 'Großes Wüstenland am Mittelmeer zwischen Tunesien/Algerien und Ägypten. Hauptstadt am Meer: Tripolis.',
  },
  {
    iso: '818',
    name: 'Ägypten',
    fullName: 'Ägypten',
    capital: 'Kairo',
    acceptedCapitals: ['kairo', 'cairo'],
    region: 'Nordafrika',
    hint: 'Ganz im Nordosten am Nil und Roten Meer (fast rechteckige Form). Hauptstadt: Kairo.',
  },

  // Westafrika & Sahel (7)
  {
    iso: '466',
    name: 'Mali',
    fullName: 'Mali',
    capital: 'Bamako',
    acceptedCapitals: ['bamako'],
    region: 'Westafrika',
    hint: 'Sahel-Reihe von West nach Ost: „Ma-Ni-Tsch“ = Mali – Niger – Tschad. Mali liegt ganz links in dieser Dreierreihe.',
  },
  {
    iso: '562',
    name: 'Niger',
    fullName: 'Niger',
    capital: 'Niamey',
    acceptedCapitals: ['niamey'],
    region: 'Westafrika',
    hint: 'In der Mitte der „Ma-Ni-Tsch“-Reihe (Mali – Niger – Tschad) direkt über Nigeria. Niger → Niamey (beide mit „Ni“).',
  },
  {
    iso: '148',
    name: 'Tschad',
    fullName: 'Tschad',
    capital: 'N’Djamena',
    acceptedCapitals: ['ndjamena', "n'djamena", 'n djamena', 'n’djamena'],
    region: 'Zentralafrika',
    hint: 'Ganz rechts in der „Ma-Ni-Tsch“-Reihe (Mali – Niger – Tschad), genau unter Libyen. Hauptstadt: N’Djamena.',
  },
  {
    iso: '686',
    name: 'Senegal',
    fullName: 'Senegal',
    capital: 'Dakar',
    acceptedCapitals: ['dakar'],
    region: 'Westafrika',
    hint: 'Die westlichste „Nase“ Afrikas am Atlantik – berühmt durch die Rallye Dakar.',
  },
  {
    iso: '854',
    name: 'Burkina Faso',
    fullName: 'Burkina Faso',
    capital: 'Ouagadougou',
    acceptedCapitals: ['ouagadougou'],
    region: 'Westafrika',
    hint: 'Binnenland direkt unterhalb von Mali und oberhalb von Elfenbeinküste & Ghana. Unverwechselbare Hauptstadt: Ouagadougou.',
  },
  {
    iso: '384',
    name: 'Elfenbeinküste',
    fullName: 'Elfenbeinküste (Côte d’Ivoire)',
    capital: 'Yamoussoukro',
    capitalNote: 'Offizielle Hauptstadt (größte Stadt ist Abidjan)',
    acceptedCapitals: ['yamoussoukro'],
    region: 'Westafrika',
    hint: 'An der Südküste Westafrikas direkt links neben Ghana (fast quadratisch). Offizielle Hauptstadt: Yamoussoukro.',
  },
  {
    iso: '288',
    name: 'Ghana',
    fullName: 'Ghana',
    capital: 'Accra',
    acceptedCapitals: ['accra', 'akkra'],
    region: 'Westafrika',
    hint: 'Rechts neben der Elfenbeinküste und unter Burkina Faso. Hauptstadt an der Küste: Accra.',
  },
  {
    iso: '566',
    name: 'Nigeria',
    fullName: 'Nigeria',
    capital: 'Abuja',
    acceptedCapitals: ['abuja'],
    region: 'Westafrika',
    hint: 'Das große Land an der „Biegung“ Westafrikas direkt unter Niger. Achtung: Hauptstadt ist Abuja (nicht Lagos!).',
  },

  // Zentralafrika (3 weitere + Tschad = 4)
  {
    iso: '120',
    name: 'Kamerun',
    fullName: 'Kamerun',
    capital: 'Yaoundé',
    acceptedCapitals: ['yaounde', 'yaoundé', 'jaunde'],
    region: 'Zentralafrika',
    hint: 'Liegt wie ein „Dreieck“ genau im Knick zwischen Nigeria und dem Tschad. Hauptstadt: Yaoundé (dt. auch Jaunde).',
  },
  {
    iso: '728',
    name: 'Südsudan',
    fullName: 'Südsudan',
    capital: 'Juba',
    acceptedCapitals: ['juba', 'dschuba'],
    region: 'Ostafrika',
    hint: 'Binnenland direkt südlich des Sudan und westlich von Äthiopien. Kurze Hauptstadt: Juba.',
  },
  {
    iso: '231',
    name: 'Äthiopien',
    fullName: 'Äthiopien',
    capital: 'Addis Abeba',
    acceptedCapitals: ['addis abeba', 'addis ababa'],
    region: 'Ostafrika',
    hint: 'Großes Hochland im „Horn von Afrika“ (Ostafrika), östlich vom Südsudan und nördlich von Kenia. Hauptstadt: Addis Abeba.',
  },
  {
    iso: '178',
    name: 'Kongo',
    fullName: 'Republik Kongo',
    capital: 'Brazzaville',
    acceptedCapitals: ['brazzaville'],
    region: 'Zentralafrika',
    hint: 'Der KLEINERE Kongo liegt westlich (links) von der riesigen D.R. Kongo. Hauptstadt: Brazzaville.',
  },
  {
    iso: '180',
    name: 'D.R. Kongo',
    fullName: 'Demokratische Republik Kongo',
    capital: 'Kinshasa',
    acceptedCapitals: ['kinshasa'],
    region: 'Zentralafrika',
    hint: 'Das riesige Land im Herzen Afrikas (zweigrößtes Land Afrikas). Hauptstadt: Kinshasa – liegt direkt gegenüber von Brazzaville am Kongo-Fluss!',
  },
  {
    iso: '404',
    name: 'Kenia',
    fullName: 'Kenia',
    capital: 'Nairobi',
    acceptedCapitals: ['nairobi'],
    region: 'Ostafrika',
    hint: 'Am Indischen Ozean direkt südlich von Äthiopien (auf dem Äquator). Berühmte Hauptstadt: Nairobi.',
  },

  // Südliches Afrika (5)
  {
    iso: '024',
    name: 'Angola',
    fullName: 'Angola',
    capital: 'Luanda',
    acceptedCapitals: ['luanda'],
    region: 'Südliches Afrika',
    hint: 'Großes, blockförmiges Land an der Südwestküste direkt unter der D.R. Kongo und über Namibia. Hauptstadt: Luanda.',
  },
  {
    iso: '516',
    name: 'Namibia',
    fullName: 'Namibia',
    capital: 'Windhoek',
    acceptedCapitals: ['windhoek', 'windhuk'],
    region: 'Südliches Afrika',
    hint: 'Zwischen Angola (Norden) und Südafrika (Süden) am Atlantik – leicht erkennbar am schmalen „Finger“ nach Osten. Hauptstadt: Windhoek.',
  },
  {
    iso: '508',
    name: 'Mosambik',
    fullName: 'Mosambik',
    capital: 'Maputo',
    acceptedCapitals: ['maputo'],
    region: 'Südliches Afrika',
    hint: 'Langes Küstenland im Südosten direkt gegenüber der Insel Madagaskar. Beide mit „M“: Mosambik → Maputo.',
  },
  {
    iso: '710',
    name: 'Südafrika',
    fullName: 'Südafrika',
    capital: 'Pretoria',
    capitalNote: 'Verwaltungshauptstadt; Parlament: Kapstadt, Gerichtshof: Bloemfontein',
    acceptedCapitals: ['pretoria', 'kapstadt', 'bloemfontein'],
    region: 'Südliches Afrika',
    hint: 'Ganz an der Südspitze Afrikas (umschließt das kleine Lesotho). Verwaltungshauptstadt: Pretoria (auch Kapstadt & Bloemfontein bekannt).',
  },
  {
    iso: '450',
    name: 'Madagaskar',
    fullName: 'Madagaskar',
    capital: 'Antananarivo',
    acceptedCapitals: ['antananarivo'],
    region: 'Südliches Afrika',
    hint: 'Die riesige Insel im Indischen Ozean östlich von Mosambik. Hauptstadt: Antananarivo.',
  },
];

// ==================== KATEGORIEN ====================
window.AFRICA_CATEGORIES = [
  { id: 'laender', label: 'Länder', icon: '🗺️' },
  { id: 'hauptstaedte', label: 'Hauptstädte', icon: '🏛️' },
  { id: 'meere', label: 'Ozeane/Meere/Meerenge', short: 'Meere', icon: '🌊' },
  { id: 'inseln', label: 'Inseln/Halbinseln', short: 'Inseln', icon: '🏝️' },
  { id: 'gebirge', label: 'Gebirge', icon: '⛰️' },
  { id: 'wuesten', label: 'Wüsten', icon: '🏜️' },
  { id: 'fluesse', label: 'Flüsse', icon: '〰️' },
  { id: 'seen', label: 'Seen', icon: '💧' },
  { id: 'becken', label: 'Becken/Schwellen', short: 'Becken', icon: '🟣' },
];

// ==================== TOPOGRAFISCHER MERKSTOFF AFRIKA ====================
const BECKEN_MERK = 'Von Nord nach Süd wechseln sich ab: Tschadbecken – Asandeschwelle – Kongobecken – Lundaschwelle – Kalaharibecken.';

window.AFRICA_TOPO = [
  // 1. Ozeane / Meere / Meerenge
  { id: 'atlantik', cat: 'meere', name: 'Atlantischer Ozean', accepted: ['Atlantik', 'Atlantischer Ozean'], hint: 'Der Ozean im Westen Afrikas – zwischen Afrika und Amerika.' },
  { id: 'indik', cat: 'meere', name: 'Indischer Ozean', accepted: ['Indik', 'Indischer Ozean'], hint: 'Der Ozean im Osten Afrikas – Madagaskar liegt darin.' },
  { id: 'mittelmeer', cat: 'meere', name: 'Mittelmeer', accepted: ['Mittelmeer', 'Mittelländisches Meer'], hint: 'Im Norden – trennt Afrika von Europa.' },
  { id: 'rotesmeer', cat: 'meere', name: 'Rotes Meer', accepted: ['Rotes Meer'], hint: 'Schmales Meer im Nordosten zwischen Afrika (Ägypten, Sudan, Eritrea) und der Arabischen Halbinsel.' },
  { id: 'golfaden', cat: 'meere', name: 'Golf von Aden', accepted: ['Golf von Aden', 'Aden'], hint: 'Meeresarm zwischen dem Horn von Afrika (Somalia) und dem Jemen – verbindet Rotes Meer und Indischen Ozean.' },
  { id: 'gibraltar', cat: 'meere', name: 'Straße von Gibraltar', accepted: ['Straße von Gibraltar', 'Strasse von Gibraltar', 'Gibraltar'], hint: 'Nur 14 km breite Meerenge zwischen Marokko und Spanien – verbindet Atlantik und Mittelmeer.' },

  // 2. Inseln / Halbinseln
  { id: 'madagaskar', cat: 'inseln', name: 'Madagaskar', accepted: ['Madagaskar'], hint: 'Die riesige Insel im Indischen Ozean vor Mosambik (viertgrößte Insel der Welt).' },
  { id: 'seychellen', cat: 'inseln', name: 'Seychellen', accepted: ['Seychellen'], hint: 'Kleine Inselgruppe weit draußen im Indischen Ozean, nordöstlich von Madagaskar.' },
  { id: 'kanaren', cat: 'inseln', name: 'Kanarische Inseln', accepted: ['Kanarische Inseln', 'Kanaren'], hint: 'Inselgruppe im Atlantik direkt vor der Küste Marokkos (gehört zu Spanien).' },
  { id: 'kapverden', cat: 'inseln', name: 'Kapverdische Inseln', accepted: ['Kapverdische Inseln', 'Kapverden', 'Kap Verde'], hint: 'Inselgruppe im Atlantik westlich vom Senegal – ganz links auf der Karte.' },

  // 3. Gebirge
  { id: 'atlas', cat: 'gebirge', name: 'Atlas', accepted: ['Atlas', 'Atlasgebirge'], hint: 'Langes Gebirge im Nordwesten – zieht sich durch Marokko, Algerien und Tunesien.' },
  { id: 'ahaggar', cat: 'gebirge', name: 'Ahaggar', accepted: ['Ahaggar', 'Hoggar', 'Ahaggargebirge'], hint: 'Hochgebirge mitten in der Sahara im Süden Algeriens (auch „Hoggar“).' },
  { id: 'kilimandscharo', cat: 'gebirge', name: 'Kilimandscharo', accepted: ['Kilimandscharo', 'Kilimanjaro', 'Kilimandjaro'], hint: 'Höchster Berg Afrikas (5.895 m) – in Tansania, nahe der Grenze zu Kenia.' },
  { id: 'aethiopischeshochland', cat: 'gebirge', name: 'Hochland von Äthiopien', accepted: ['Hochland von Äthiopien', 'Äthiopisches Hochland', 'Abessinisches Hochland'], hint: 'Großes Hochland im Osten, in Äthiopien – hier entspringt der Blaue Nil.' },
  { id: 'drakensberge', cat: 'gebirge', name: 'Drakensberge', accepted: ['Drakensberge', 'Drakensberg'], hint: 'Gebirge im Südosten Südafrikas – rund um Lesotho.' },

  // 4. Wüsten
  { id: 'sahara', cat: 'wuesten', name: 'Sahara', accepted: ['Sahara'], hint: 'Größte Trockenwüste der Welt – bedeckt fast ganz Nordafrika.' },
  { id: 'libysche', cat: 'wuesten', name: 'Libysche Wüste', accepted: ['Libysche Wüste', 'Lybische Wüste'], hint: 'Östlicher Teil der Sahara – in Libyen, Ägypten und Sudan, westlich vom Nil. (Auf dem Blatt: „Lybische Wüste“)' },
  { id: 'kalahari', cat: 'wuesten', name: 'Kalahari Wüste', accepted: ['Kalahari', 'Kalahari Wüste', 'Kalahariwüste'], hint: 'Trockengebiet im südlichen Afrika – vor allem in Botsuana.' },
  { id: 'nubische', cat: 'wuesten', name: 'Nubische Wüste', accepted: ['Nubische Wüste'], hint: 'Wüste im Nordosten des Sudan – östlich vom Nil, am Roten Meer.' },
  { id: 'namib', cat: 'wuesten', name: 'Namib', accepted: ['Namib', 'Namib Wüste', 'Namibwüste'], hint: 'Schmale Küstenwüste am Atlantik – in Namibia (steckt im Ländernamen!).' },

  // 5. Flüsse
  { id: 'nil', cat: 'fluesse', name: 'Nil', accepted: ['Nil', 'Weißer Nil', 'Blauer Nil', 'Weisser Nil'], hint: 'Längster Fluss Afrikas, fließt nach Norden ins Mittelmeer. Weißer Nil (aus dem Victoriasee) + Blauer Nil (aus Äthiopien) treffen sich in Khartum.' },
  { id: 'kongo', cat: 'fluesse', name: 'Kongo', accepted: ['Kongo'], hint: 'Wasserreichster Fluss Afrikas – großer Bogen über den Äquator, mündet in den Atlantik.' },
  { id: 'niger', cat: 'fluesse', name: 'Niger', accepted: ['Niger'], hint: 'Großer Bogen durch Westafrika: Guinea → Mali → Niger → Nigeria → Golf von Guinea.' },
  { id: 'sambesi', cat: 'fluesse', name: 'Sambesi', accepted: ['Sambesi', 'Zambezi'], hint: 'Fluss im südlichen Afrika mit den Victoriafällen – mündet in Mosambik in den Indischen Ozean.' },
  { id: 'okawango', cat: 'fluesse', name: 'Okawango', accepted: ['Okawango', 'Okavango'], hint: 'Fließt von Angola nach Botsuana und versickert im Okawangodelta – erreicht kein Meer!' },

  // 6. Seen
  { id: 'victoriasee', cat: 'seen', name: 'Victoriasee', accepted: ['Victoriasee', 'Viktoriasee'], hint: 'Größter See Afrikas – zwischen Uganda, Kenia und Tansania; Quelle des Weißen Nils.' },
  { id: 'malawisee', cat: 'seen', name: 'Malawisee', accepted: ['Malawisee', 'Njassasee', 'Nyassasee'], hint: 'Langer, schmaler See ganz im Süden der drei großen Seen – zwischen Malawi, Mosambik und Tansania.' },
  { id: 'tanganjikasee', cat: 'seen', name: 'Tanganjikasee', accepted: ['Tanganjikasee', 'Tanganyikasee'], hint: 'Sehr langer, schmaler See westlich vom Victoriasee – Grenze D.R. Kongo/Tansania.' },

  // 7. Becken / Schwellen
  { id: 'tschadbecken', cat: 'becken', name: 'Tschadbecken', accepted: ['Tschadbecken'], hint: 'Großes Becken rund um den Tschadsee (Tschad, Niger, Nigeria, Kamerun). ' + BECKEN_MERK },
  { id: 'asandeschwelle', cat: 'becken', name: 'Asandeschwelle', accepted: ['Asandeschwelle', 'Azandeschwelle'], hint: 'Höhenzug zwischen Kongobecken und Nil-Gebiet – nördlich des Kongobeckens. ' + BECKEN_MERK },
  { id: 'kongobecken', cat: 'becken', name: 'Kongobecken', accepted: ['Kongobecken'], hint: 'Riesiges Becken im Herzen Afrikas mit Regenwald, durchflossen vom Kongo. ' + BECKEN_MERK },
  { id: 'lundaschwelle', cat: 'becken', name: 'Lundaschwelle', accepted: ['Lundaschwelle', 'Ludaschwelle'], hint: 'Höhenzug zwischen Kongobecken und Sambesi – südlich des Kongobeckens (auf dem Blatt: „Ludaschwelle“). ' + BECKEN_MERK },
  { id: 'kalaharibecken', cat: 'becken', name: 'Kalaharibecken', accepted: ['Kalaharibecken'], hint: 'Großes Becken im südlichen Afrika – darin liegt die Kalahari. ' + BECKEN_MERK },
];
