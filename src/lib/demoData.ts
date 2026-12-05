import type { InventorySession, Location, Observation, PhotoRecord } from '../types/inventory';

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

const DEMO_SHED_TABLE_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="table" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#92623a"/>
      <stop offset="100%" stop-color="#6b4423"/>
    </linearGradient>
  </defs>
  <rect width="1000" height="750" fill="url(#wall)"/>
  <!-- Pegboard / wood panels -->
  <line x1="0" y1="140" x2="1000" y2="140" stroke="#475569" stroke-width="2" opacity="0.5"/>
  <line x1="0" y1="280" x2="1000" y2="280" stroke="#475569" stroke-width="2" opacity="0.5"/>
  <!-- Upper shelf -->
  <rect x="80" y="185" width="840" height="24" rx="4" fill="#7c502b"/>
  <!-- Paint cans on upper shelf -->
  <rect x="130" y="95" width="95" height="90" rx="6" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
  <rect x="130" y="120" width="95" height="32" fill="#0ea5e9"/>
  <text x="177" y="141" font-family="sans-serif" font-size="14" font-weight="bold" fill="#fff" text-anchor="middle">TRÄOLJA</text>
  <rect x="245" y="105" width="85" height="80" rx="6" fill="#f1f5f9" stroke="#94a3b8" stroke-width="3"/>
  <rect x="245" y="128" width="85" height="26" fill="#dc2626"/>
  <text x="287" y="146" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">FALURÖD</text>
  <!-- Screw organizer box -->
  <rect x="650" y="110" width="190" height="75" rx="8" fill="#1e293b" stroke="#f59e0b" stroke-width="4"/>
  <line x1="713" y1="110" x2="713" y2="185" stroke="#f59e0b" stroke-width="2"/>
  <line x1="776" y1="110" x2="776" y2="185" stroke="#f59e0b" stroke-width="2"/>
  <text x="745" y="154" font-family="sans-serif" font-size="14" fill="#fcd34d" text-anchor="middle">TRÄSKRUV 4-6mm</text>
  <!-- Workbench table -->
  <polygon points="40,420 960,420 1000,750 0,750" fill="url(#table)"/>
  <rect x="40" y="420" width="920" height="22" fill="#a87346"/>
  <!-- Fogsvans (hand saw) on the table -->
  <g transform="translate(150,490)">
    <polygon points="80,25 460,5 465,60 85,95" fill="#cbd5e1" stroke="#64748b" stroke-width="3"/>
    <path d="M85,95 L105,103 L120,92 L140,100 L155,89 L175,97 L190,86 L210,94 L225,83 L245,91 L260,80 L280,88 L295,77 L315,85 L330,74 L350,82 L365,71 L385,79 L400,68 L420,76 L435,65 L455,72 L465,60" fill="none" stroke="#475569" stroke-width="3"/>
    <path d="M10,18 Q5,55 15,98 L90,95 L85,20 Z" fill="#f97316" stroke="#9a3412" stroke-width="4"/>
    <rect x="28" y="38" width="32" height="36" rx="8" fill="#6b4423"/>
    <text x="275" y="48" font-family="sans-serif" font-size="16" font-weight="bold" fill="#475569" text-anchor="middle">BAHCO</text>
  </g>
  <!-- Cordless drill next to saw -->
  <g transform="translate(650,460)">
    <rect x="20" y="15" width="145" height="58" rx="14" fill="#0d9488" stroke="#134e4a" stroke-width="4"/>
    <rect x="0" y="28" width="28" height="32" rx="4" fill="#1e293b"/>
    <rect x="85" y="70" width="38" height="75" rx="8" fill="#0f766e" stroke="#134e4a" stroke-width="4"/>
    <rect x="65" y="135" width="85" height="32" rx="6" fill="#0f172a"/>
    <rect x="75" y="143" width="65" height="10" rx="3" fill="#ef4444"/>
  </g>
  <!-- Hammer on right -->
  <g transform="translate(835,485) rotate(12)">
    <rect x="22" y="40" width="24" height="150" rx="6" fill="#d97706" stroke="#78350f" stroke-width="3"/>
    <rect x="0" y="15" width="75" height="34" rx="6" fill="#475569" stroke="#1e293b" stroke-width="3"/>
  </g>
</svg>
`);

const DEMO_GARAGE_WALL_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750">
  <rect width="1000" height="750" fill="#1e293b"/>
  <!-- Concrete floor -->
  <rect x="0" y="560" width="1000" height="190" fill="#475569"/>
  <!-- Ladder leaning on left -->
  <g stroke="#cbd5e1" stroke-width="10" stroke-linecap="round">
    <line x1="120" y1="90" x2="80" y2="610"/>
    <line x1="240" y1="90" x2="200" y2="610"/>
    <line x1="115" y1="160" x2="235" y2="160" stroke-width="7"/>
    <line x1="110" y1="240" x2="230" y2="240" stroke-width="7"/>
    <line x1="104" y1="320" x2="224" y2="320" stroke-width="7"/>
    <line x1="98" y1="400" x2="218" y2="400" stroke-width="7"/>
    <line x1="92" y1="480" x2="212" y2="480" stroke-width="7"/>
  </g>
  <!-- Red toolbox -->
  <g transform="translate(360,445)">
    <rect x="0" y="25" width="230" height="125" rx="10" fill="#dc2626" stroke="#7f1d1d" stroke-width="4"/>
    <rect x="0" y="65" width="230" height="10" fill="#991b1b"/>
    <rect x="75" y="0" width="80" height="28" rx="6" fill="none" stroke="#e2e8f0" stroke-width="7"/>
    <rect x="95" y="58" width="40" height="22" rx="4" fill="#cbd5e1"/>
  </g>
  <!-- Bike pump -->
  <g transform="translate(675,260)">
    <rect x="28" y="30" width="22" height="270" rx="6" fill="#eab308" stroke="#713f12" stroke-width="3"/>
    <rect x="0" y="15" width="78" height="20" rx="8" fill="#0f172a"/>
    <rect x="5" y="295" width="68" height="18" rx="4" fill="#0f172a"/>
  </g>
  <!-- Extension cord reel -->
  <g transform="translate(790,415)">
    <circle cx="80" cy="80" r="74" fill="#0f172a" stroke="#f97316" stroke-width="14"/>
    <circle cx="80" cy="80" r="24" fill="#334155"/>
    <circle cx="72" cy="76" r="5" fill="#f8fafc"/>
    <circle cx="88" cy="76" r="5" fill="#f8fafc"/>
  </g>
</svg>
`);

export interface DemoDataset {
  locations: Location[];
  sessions: InventorySession[];
  photos: PhotoRecord[];
  observations: Observation[];
}

export function createDemoDataset(): DemoDataset {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const locations: Location[] = [
    {
      id: 'loc-forrad',
      name: 'Förrådet',
      description: 'Uteförråd vid gaveln — verktygsbord och hyllor',
      icon: 'storage',
      createdAt: now - 30 * day,
    },
    {
      id: 'loc-garage',
      name: 'Garaget',
      description: 'Huvudgarage — cyklar, stege, verktygslåda',
      icon: 'garage',
      createdAt: now - 30 * day,
    },
    {
      id: 'loc-uthus',
      name: 'Uthuset',
      description: 'Trädgårdsredskap och vedbod',
      icon: 'shed',
      createdAt: now - 25 * day,
    },
  ];

  const sessions: InventorySession[] = [
    {
      id: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      title: 'Inventering Garaget — höststädning',
      note: 'Vänstra väggen och golvet',
      createdAt: now - 18 * day,
      photoCount: 1,
    },
    {
      id: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      title: 'Inventering Förrådet',
      note: 'Arbetsbordet och övre hyllan',
      createdAt: now - 2 * day,
      photoCount: 1,
    },
  ];

  const photos: PhotoRecord[] = [
    {
      id: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      zoneNote: 'Vänstra väggen vid porten',
      storagePath: 'demo/garage-1.svg',
      imageUrl: DEMO_GARAGE_WALL_SVG,
      thumbnailUrl: DEMO_GARAGE_WALL_SVG,
      sceneSummary:
        'Garagevägg med aluminiumstege lutad mot vänstra sidan, röd verktygslåda i mitten på golvet, gul cykelpump och kabelvinda till höger.',
      status: 'done',
      width: 1000,
      height: 750,
      capturedAt: now - 18 * day,
      analyzedAt: now - 18 * day,
    },
    {
      id: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      zoneNote: 'Arbetsbordet & övre hyllan',
      storagePath: 'demo/forrad-1.svg',
      imageUrl: DEMO_SHED_TABLE_SVG,
      thumbnailUrl: DEMO_SHED_TABLE_SVG,
      sceneSummary:
        'Arbetsbänk i trä med fogsvans, grön sladdlös skruvdragare och hammare på bordsskivan. Ovanför finns en hylla med träolja, faluröd färg och sortimentlåda med träskruv.',
      status: 'done',
      width: 1000,
      height: 750,
      capturedAt: now - 2 * day,
      analyzedAt: now - 2 * day,
    },
  ];

  const observations: Observation[] = [
    // Older sighting of fogsvans in Garage (shows history!)
    {
      id: 'obs-old-saw',
      photoId: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      name: 'Fogsvans (i röd verktygslåda)',
      aliases: ['handsåg', 'såg', 'trä-såg', 'hand saw', 'bahco'],
      category: 'Handverktyg',
      description: 'Syntes tidigare invid den röda verktygslådan vid höststädningen.',
      placement: 'Vid den röda verktygslådan på garagegolvet',
      box2d: [593, 360, 793, 590],
      confidence: 'medium',
      observedAt: now - 18 * day,
    },
    {
      id: 'obs-ladder',
      photoId: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      name: 'Aluminiumstege',
      aliases: ['stege', 'trappstege', 'ladder'],
      category: 'Trädgård & utomhus',
      description: 'Silverfärgad enkelstege i aluminium',
      placement: 'Lutad mot vänstra garageväggen',
      box2d: [110, 75, 825, 250],
      confidence: 'high',
      observedAt: now - 18 * day,
    },
    {
      id: 'obs-toolbox',
      photoId: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      name: 'Röd verktygslåda',
      aliases: ['verktygslåda', 'verktygsväska', 'toolbox'],
      category: 'Förvaring & lådor',
      description: 'Röd metallåda med vitt handtag och metallspänne',
      placement: 'På betonggolvet i mitten av väggen',
      box2d: [590, 355, 800, 595],
      confidence: 'high',
      observedAt: now - 18 * day,
    },
    {
      id: 'obs-pump',
      photoId: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      name: 'Golvpump / Cykelpump',
      aliases: ['cykelpump', 'pump', 'fotpump', 'bike pump'],
      category: 'Bil & cykel',
      description: 'Gul stående cykelpump med svart handtag',
      placement: 'Stående mot väggen till höger om verktygslådan',
      box2d: [360, 670, 765, 760],
      confidence: 'high',
      observedAt: now - 18 * day,
    },
    {
      id: 'obs-cord',
      photoId: 'photo-garage-1',
      sessionId: 'sess-1',
      locationId: 'loc-garage',
      locationName: 'Garaget',
      name: 'Kabelvinda',
      aliases: ['förlängningskabel', 'skarvsladd', 'kabeltrumma', 'extension cord'],
      category: 'El & belysning',
      description: 'Svart kabelvinda med orange sladd',
      placement: 'Längst till höger på garagegolvet',
      box2d: [550, 785, 770, 955],
      confidence: 'high',
      observedAt: now - 18 * day,
    },
    // Latest sighting of Fogsvans in Förrådet!
    {
      id: 'obs-forrad-saw',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Fogsvans (Bahco)',
      aliases: ['fogsvans', 'handsåg', 'såg', 'trä-såg', 'hand saw', 'bahco'],
      category: 'Handverktyg',
      description: 'Bahco fogsvans med orange handtag och tandat stålblad',
      placement: 'Ligger mitt på arbetsbordet, till vänster om den gröna skruvdragaren',
      box2d: [655, 155, 805, 625],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
    {
      id: 'obs-forrad-drill',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Sladdlös skruvdragare',
      aliases: ['skruvdragare', 'borrmaskin', 'batteriborrmaskin', 'makita', 'drill'],
      category: 'Elverktyg',
      description: 'Turkosgrön batteridriven skruvdragare med svart batteri',
      placement: 'På arbetsbordet till höger om fogsvansen',
      box2d: [625, 645, 845, 825],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
    {
      id: 'obs-forrad-hammer',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Hammare',
      aliases: ['snickarhammare', 'klohammare', 'hammer'],
      category: 'Handverktyg',
      description: 'Klassisk hammare med träskaft och stålhuvud',
      placement: 'Längst till höger på arbetsbordet',
      box2d: [655, 805, 915, 920],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
    {
      id: 'obs-forrad-screws',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Sortimentlåda med träskruv (4–6 mm)',
      aliases: ['träskruv', 'skruv', 'skruvlåda', 'sortimentlåda', 'fästelement', 'screws'],
      category: 'Skruv & fästelement',
      description: 'Svart sortimentlåda med gul ram märkt Träskruv 4-6 mm',
      placement: 'På övre hyllplanet till höger',
      box2d: [140, 645, 255, 845],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
    {
      id: 'obs-forrad-oil',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Träolja (blå etikett)',
      aliases: ['träolja', 'altanolja', 'olja', 'wood oil'],
      category: 'Färg & kemi',
      description: 'Plåtburk med träolja, blå etikett',
      placement: 'På övre hyllplanet längst till vänster',
      box2d: [120, 125, 255, 230],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
    {
      id: 'obs-forrad-paint',
      photoId: 'photo-forrad-1',
      sessionId: 'sess-2',
      locationId: 'loc-forrad',
      locationName: 'Förrådet',
      name: 'Falu rödfärg',
      aliases: ['faluröd', 'rödfärg', 'fasadfärg', 'färgburk', 'paint'],
      category: 'Färg & kemi',
      description: 'Färgburk med röd etikett (Faluröd)',
      placement: 'På övre hyllplanet bredvid träoljan',
      box2d: [135, 240, 255, 335],
      confidence: 'high',
      observedAt: now - 2 * day,
    },
  ];

  return { locations, sessions, photos, observations };
}
