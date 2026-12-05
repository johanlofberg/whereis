import { getGenerativeModel, Schema } from 'firebase/ai';
import { ai, DEFAULT_GEMINI_MODEL } from './firebase';
import {
  ITEM_CATEGORIES,
  type AIAnalyzedItem,
  type BoundingBox2D,
  type ConfidenceLevel,
  type ConversationTurn,
  type ItemCategory,
  type Observation,
  type PhotoAnalysisResult,
  type SearchAnswer,
} from '../types/inventory';

const LOCAL_API_KEY_STORAGE = 'whereis_local_gemini_api_key';
const MODEL_PREF_STORAGE = 'whereis_gemini_model';

export function getSavedGeminiModel(): string {
  if (typeof window === 'undefined') return DEFAULT_GEMINI_MODEL;
  return window.localStorage.getItem(MODEL_PREF_STORAGE)?.trim() || DEFAULT_GEMINI_MODEL;
}

export function setSavedGeminiModel(model: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = model.trim();
  if (trimmed) {
    window.localStorage.setItem(MODEL_PREF_STORAGE, trimmed);
  } else {
    window.localStorage.removeItem(MODEL_PREF_STORAGE);
  }
}

export function getLocalGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(LOCAL_API_KEY_STORAGE)?.trim() || '';
}

export function setLocalGeminiApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = key.trim();
  if (trimmed) {
    window.localStorage.setItem(LOCAL_API_KEY_STORAGE, trimmed);
  } else {
    window.localStorage.removeItem(LOCAL_API_KEY_STORAGE);
  }
}

function normalizeCategory(raw: string | undefined): ItemCategory {
  if (!raw) return 'Övrigt';
  const match = ITEM_CATEGORIES.find(
    (c) => c.toLowerCase() === raw.trim().toLowerCase()
  );
  return match || 'Övrigt';
}

function normalizeConfidence(raw: string | undefined): ConfidenceLevel {
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'medium';
}

function normalizeBox2d(raw: unknown): BoundingBox2D | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
  if (ymax <= ymin || xmax <= xmin) return undefined;
  return [ymin, xmin, ymax, xmax];
}

function formatDateSv(ms: number): string {
  return new Date(ms).toLocaleDateString('sv-SE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const PHOTO_ANALYSIS_SCHEMA = Schema.object({
  properties: {
    sceneSummary: Schema.string({
      description:
        'En kort sammanfattning på svenska (1-2 meningar) av vad bilden visar, t.ex. arbetsbänk, hyllplan, golv eller lådor.',
    }),
    items: Schema.array({
      description:
        'Alla tydligt urskiljbara föremål, verktyg, förpackningar, burkar, maskiner och prylar i bilden.',
      items: Schema.object({
        properties: {
          name: Schema.string({
            description:
              'Tydligt och specifikt namn på svenska, t.ex. "Fogsvans (Bahco)", "Sladdlös skruvdragare", "Träskruv 5x60 mm".',
          }),
          aliases: Schema.array({
            description:
              '3-6 sökbara synonymer/vardagsord på svenska och engelska (t.ex. ["handsåg", "såg", "trä-såg", "hand saw"]).',
            items: Schema.string(),
          }),
          category: Schema.enumString({
            enum: ITEM_CATEGORIES,
            description: 'Lämplig kategori för föremålet.',
          }),
          description: Schema.string({
            description:
              'Detaljerad visuell beskrivning på svenska: färg, märke, storlek, material, märkning på etiketter etc.',
          }),
          placement: Schema.string({
            description:
              'Exakt var i bilden/rummet föremålet befinner sig, t.ex. "Ligger på arbetsbordet till vänster om skruvdragaren" eller "På övre hyllplanet längst till höger".',
          }),
          box2d: Schema.array({
            description:
              'Bounding box [ymin, xmin, ymax, xmax] normaliserat 0-1000 som ramar in föremålet i bilden.',
            items: Schema.integer(),
          }),
          confidence: Schema.enumString({
            enum: ['high', 'medium', 'low'],
            description: 'Hur säker identifieringen är.',
          }),
        },
        optionalProperties: ['box2d'],
      }),
    }),
  },
});

const SEARCH_ANSWER_SCHEMA = Schema.object({
  properties: {
    answer: Schema.string({
      description:
        'Ett tydligt, hjälpsamt och rakt svar på svenska om var föremålet finns och dess exakta placering.',
    }),
    primaryObservationIds: Schema.array({
      description:
        'ID:n på de mest aktuella (senast sedda) matchande observationerna, sorterade med bästa/senaste träffen först.',
      items: Schema.string(),
    }),
    historicalObservationIds: Schema.array({
      description:
        'ID:n på äldre observationer av samma eller liknande föremål (historik).',
      items: Schema.string(),
    }),
    relatedSuggestions: Schema.array({
      description:
        '0-3 korta följdfrågor eller relaterade prylar i inventeringen som kan vara relevanta.',
      items: Schema.string(),
    }),
    shouldEndConversation: Schema.boolean({
      description:
        'Sätt till true ENDAST om användaren tydligt säger att samtalet är slut (t.ex. "tack det räcker", "hejdå", "sluta lyssna", "stopp"). Annars false.',
    }),
  },
  optionalProperties: ['shouldEndConversation'],
});

function buildPhotoPrompt(context: { locationName: string; zoneNote?: string }): string {
  const zoneInfo = context.zoneNote?.trim()
    ? `Användarens anteckning om delplats/zon: "${context.zoneNote.trim()}".`
    : '';
  return [
    'Du är en extremt noggrann inventeringsexpert för appen "Where Is".',
    `Bilden är tagen i platsen: "${context.locationName}". ${zoneInfo}`,
    '',
    'Uppgift:',
    '1. Skanna HELA bilden noggrant — både stora föremål (maskiner, stegar, lådor, verktyg) och små saker på hyllor, bänkar, krokar och i öppna behållare (t.ex. fogsvans, skruvmejslar, tejp, burkar, etiketter, skruvförpackningar, kablar).',
    '2. Läs synlig text på etiketter, märken (t.ex. Bahco, Makita, Bosch, Biltema, Falu rödfärg) och mått/dimensioner.',
    '3. För varje föremål: ange ett precist svenskt namn, bra synonymer/aliases (både fackord som "fogsvans" och vardagsord som "såg", "handsåg", plus engelska), visuell beskrivning, exakt placering i bilden/rummet, samt normaliserade koordinater box2d [ymin, xmin, ymax, xmax] i intervallet 0–1000.',
    '4. Hitta inte på saker som inte syns. Om du är osäker på en skymd pryl, sätt confidence till "low".',
    '5. Svara alltid på svenska och returnera giltig JSON enligt schemat.',
  ].join('\n');
}

function buildSearchPrompt(
  userQuery: string,
  observations: Observation[],
  options?: { fromVoice?: boolean; history?: ConversationTurn[] }
): string {
  const fromVoice = Boolean(options?.fromVoice);
  const history = options?.history || [];
  const sorted = [...observations].sort((a, b) => b.observedAt - a.observedAt);
  const compactCatalog = sorted.slice(0, 1500).map((o) => ({
    id: o.id,
    datum: formatDateSv(o.observedAt),
    ts: o.observedAt,
    plats: o.locationName,
    namn: o.name,
    aliases: o.aliases.slice(0, 6),
    kategori: o.category,
    beskrivning: o.description,
    placering: o.placement,
  }));

  const historyBlock =
    history.length > 0
      ? [
          '',
          'Tidigare meddelanden i detta pågående samtal (använd detta för att förstå följdfrågor som "när sågs den?", "vad ligger mer där?", "finns det fler?"):',
          ...history.slice(-8).map((turn) => {
            const label = turn.role === 'user' ? 'Användaren' : 'Assistenten';
            const ids =
              turn.observationIds && turn.observationIds.length > 0
                ? ` [visade ID:n: ${turn.observationIds.join(', ')}]`
                : '';
            return `- ${label}: ${turn.text}${ids}`;
          }),
        ].join('\n')
      : '';

  const voiceRules = fromVoice
    ? [
        'VIKTIGT — RÖSTLÄGE:',
        '- Svaret kommer att läsas upp med röst. Håll det kort, naturligt och talspråkligt (helst 1–2 korta meningar).',
        '- NÄMN INTE datum, veckodagar, månader eller klockslag i ditt svar — OM INTE användaren uttryckligen frågar om när/vilket datum något syntes!',
        '- Exempel på bra röstsvar: "Din fogsvans ligger i Förrådet, på arbetsbordet bredvid skruvdragaren."',
        '- Om användaren frågar en följdfråga om datum/tid (t.ex. "När fotades den?" eller "När sågs den senast?"), svara då med rätt datum från databasen.',
        '- Om användaren tydligt avslutar samtalet (t.ex. "tack det räcker", "stopp", "hejdå", "sluta"), sätt shouldEndConversation till true och svara helt kort t.ex. "Varsågod, säg till om du undrar något mer!"',
      ]
    : [
        '- Skriv ett kort, tydligt svar på svenska som säger plats, datum och exakt var i bilden/rummet prylen syntes (t.ex. "Din fogsvans syntes senast 3 dec vid inventering av Förrådet — den ligger på arbetsbordet till vänster om skruvdragaren.").',
      ];

  return [
    'Du är sökassistenten i "Where Is", en fotoinventeringsapp för hem, garage, förråd och uthus.',
    `Användarens nuvarande fråga: "${userQuery}"`,
    historyBlock,
    '',
    'Regler:',
    '1. Sök igenom alla registrerade observationer nedan (sorterade med SENASTE först).',
    '2. Tänk smart kring svenska synonymer, vardagsnamn, felstavningar, följdfrågor och funktionsfrågor (t.ex. "kapa reglar" -> fogsvans/såg, "vad mer ligger på det bordet?" -> hitta övriga prylar på samma foto/plats).',
    '3. Om samma föremål har synts flera gånger vid olika datum: lyft fram var det SENAST syntes (högst ts) i primaryObservationIds, och lägg äldre fynd i historicalObservationIds.',
    ...voiceRules,
    '4. Om inget matchar: säg ärligt att prylen inte hittades i inventeringen, och nämn eventuellt närliggande prylar som finns.',
    '5. Returnera endast ID:n som exakt finns i listan nedan.',
    '',
    'Registrerade observationer (JSON):',
    JSON.stringify(compactCatalog),
  ].join('\n');
}

async function callDirectGeminiRest(
  apiKey: string,
  model: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  jsonSchemaObject: Record<string, unknown>
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: jsonSchemaObject,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API-fel (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returnerade ett tomt svar.');
  }
  return text;
}

const DIRECT_PHOTO_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    sceneSummary: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          aliases: { type: 'ARRAY', items: { type: 'STRING' } },
          category: { type: 'STRING', enum: ITEM_CATEGORIES },
          description: { type: 'STRING' },
          placement: { type: 'STRING' },
          box2d: { type: 'ARRAY', items: { type: 'INTEGER' } },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        },
        required: ['name', 'aliases', 'category', 'description', 'placement', 'confidence'],
      },
    },
  },
  required: ['sceneSummary', 'items'],
};

const DIRECT_SEARCH_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: { type: 'STRING' },
    primaryObservationIds: { type: 'ARRAY', items: { type: 'STRING' } },
    historicalObservationIds: { type: 'ARRAY', items: { type: 'STRING' } },
    relatedSuggestions: { type: 'ARRAY', items: { type: 'STRING' } },
    shouldEndConversation: { type: 'BOOLEAN' },
  },
  required: ['answer', 'primaryObservationIds', 'historicalObservationIds', 'relatedSuggestions'],
};

function sanitizePhotoAnalysis(raw: unknown): PhotoAnalysisResult {
  const obj = (raw || {}) as { sceneSummary?: string; items?: Array<Record<string, unknown>> };
  const rawItems = Array.isArray(obj.items) ? obj.items : [];

  const items: AIAnalyzedItem[] = rawItems
    .filter((item) => typeof item?.name === 'string' && item.name.trim().length > 0)
    .map((item) => ({
      name: String(item.name).trim(),
      aliases: Array.isArray(item.aliases)
        ? item.aliases.map((a) => String(a).trim()).filter(Boolean)
        : [],
      category: normalizeCategory(typeof item.category === 'string' ? item.category : undefined),
      description: String(item.description || '').trim(),
      placement: String(item.placement || '').trim(),
      box2d: normalizeBox2d(item.box2d),
      confidence: normalizeConfidence(
        typeof item.confidence === 'string' ? item.confidence : undefined
      ),
    }));

  return {
    sceneSummary: String(obj.sceneSummary || 'Analyserat foto.').trim(),
    items,
  };
}

export function canUseAI(mode: 'firebase' | 'local'): boolean {
  if (mode === 'firebase') return Boolean(ai);
  return Boolean(getLocalGeminiApiKey());
}

export async function analyzeInventoryPhoto(
  base64: string,
  mimeType: string,
  context: { locationName: string; zoneNote?: string },
  mode: 'firebase' | 'local'
): Promise<PhotoAnalysisResult> {
  const modelName = getSavedGeminiModel();
  const prompt = buildPhotoPrompt(context);

  let rawText: string;

  if (mode === 'firebase' && ai) {
    const model = getGenerativeModel(ai, {
      model: modelName,
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: PHOTO_ANALYSIS_SCHEMA,
      },
    });
    const result = await model.generateContent([
      prompt,
      { inlineData: { data: base64, mimeType } },
    ]);
    rawText = result.response.text();
  } else {
    const apiKey = getLocalGeminiApiKey();
    if (!apiKey) {
      throw new Error(
        'Ingen AI-koppling konfigurerad. Logga in via Firebase eller ange en Gemini API-nyckel i Inställningar.'
      );
    }
    rawText = await callDirectGeminiRest(
      apiKey,
      modelName,
      [{ text: prompt }, { inlineData: { mimeType, data: base64 } }],
      DIRECT_PHOTO_JSON_SCHEMA
    );
  }

  const parsed = JSON.parse(rawText) as unknown;
  return sanitizePhotoAnalysis(parsed);
}

/**
 * Fast local scoring for instant-as-you-type search & fallback when offline/no API key.
 */
export function localKeywordSearch(queryStr: string, observations: Observation[]): Observation[] {
  const normalized = queryStr.toLowerCase().trim();
  if (!normalized) return [];

  const stopWords = new Set([
    'var',
    'är',
    'min',
    'mitt',
    'mina',
    'finns',
    'har',
    'jag',
    'en',
    'ett',
    'den',
    'det',
    'de',
    'ligger',
    'står',
    'lade',
    'la',
    'någon',
    'några',
    'på',
    'i',
    'till',
    'med',
    'för',
    'where',
    'is',
    'my',
    'the',
  ]);

  const tokens = normalized
    .replace(/[?!.,;:()"]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));

  const effectiveTokens = tokens.length > 0 ? tokens : [normalized];

  const scored = observations
    .map((obs) => {
      const nameL = obs.name.toLowerCase();
      const aliasL = obs.aliases.join(' ').toLowerCase();
      const descL = `${obs.description} ${obs.placement} ${obs.category} ${obs.locationName}`.toLowerCase();

      let score = 0;
      for (const token of effectiveTokens) {
        if (nameL === token) score += 20;
        else if (nameL.includes(token)) score += 12;
        if (obs.aliases.some((a) => a.toLowerCase() === token)) score += 15;
        else if (aliasL.includes(token)) score += 9;
        if (descL.includes(token)) score += 4;
      }
      return { obs, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.obs.observedAt - a.obs.observedAt;
    });

  return scored.map((s) => s.obs);
}

export async function askWhereIs(
  userQuery: string,
  observations: Observation[],
  mode: 'firebase' | 'local',
  options?: { fromVoice?: boolean; history?: ConversationTurn[] }
): Promise<SearchAnswer> {
  const trimmed = userQuery.trim();
  const fromVoice = Boolean(options?.fromVoice);
  const validIds = new Set(observations.map((o) => o.id));

  if (observations.length === 0) {
    return {
      query: trimmed,
      answer:
        'Du har inga inventerade föremål ännu. Gå till fliken "Inventera" och fota i t.ex. garaget eller förrådet så bygger AI:n upp din databas!',
      primaryObservationIds: [],
      historicalObservationIds: [],
      relatedSuggestions: [],
      usedAI: false,
      timestamp: Date.now(),
    };
  }

  if (canUseAI(mode)) {
    const modelName = getSavedGeminiModel();
    const prompt = buildSearchPrompt(trimmed, observations, options);
    let rawText: string;

    if (mode === 'firebase' && ai) {
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json',
          responseSchema: SEARCH_ANSWER_SCHEMA,
        },
      });
      const result = await model.generateContent(prompt);
      rawText = result.response.text();
    } else {
      const apiKey = getLocalGeminiApiKey();
      rawText = await callDirectGeminiRest(
        apiKey,
        modelName,
        [{ text: prompt }],
        DIRECT_SEARCH_JSON_SCHEMA
      );
    }

    const parsed = JSON.parse(rawText) as {
      answer?: string;
      primaryObservationIds?: string[];
      historicalObservationIds?: string[];
      relatedSuggestions?: string[];
      shouldEndConversation?: boolean;
    };

    const primaryIds = (parsed.primaryObservationIds || []).filter((id) => validIds.has(id));
    const historicalIds = (parsed.historicalObservationIds || []).filter(
      (id) => validIds.has(id) && !primaryIds.includes(id)
    );

    return {
      query: trimmed,
      answer:
        parsed.answer?.trim() ||
        (primaryIds.length > 0
          ? 'Här är de senaste matchningarna i din inventering.'
          : 'Jag hittade tyvärr ingen matchning i din inventering.'),
      primaryObservationIds: primaryIds,
      historicalObservationIds: historicalIds,
      relatedSuggestions: Array.isArray(parsed.relatedSuggestions)
        ? parsed.relatedSuggestions.slice(0, 3)
        : [],
      shouldEndConversation: Boolean(parsed.shouldEndConversation),
      usedAI: true,
      timestamp: Date.now(),
    };
  }

  // Fallback: smart local keyword matching (useful in local demo mode before adding an API key)
  const matches = localKeywordSearch(trimmed, observations);
  if (matches.length === 0) {
    return {
      query: trimmed,
      answer: fromVoice
        ? `Jag hittade tyvärr inget som matchar ${trimmed}.`
        : `Hittade inget direkt som matchar "${trimmed}" i lokalt sökläge. Tips: prova "fogsvans", "skruvdragare", "stege" eller "träolja" — eller koppla in Gemini-AI för full semantisk sökning.`,
      primaryObservationIds: [],
      historicalObservationIds: [],
      relatedSuggestions: ['Var är min fogsvans?', 'Var finns träskruv?', 'Var är cykelpumpen?'],
      usedAI: false,
      timestamp: Date.now(),
    };
  }

  const sortedByTime = [...matches].sort((a, b) => b.observedAt - a.observedAt);
  const latest = sortedByTime[0];
  const older = sortedByTime.slice(1);

  const answer = fromVoice
    ? `${latest.name} finns i ${latest.locationName}, ${latest.placement}.`
    : older.length > 0
      ? `${latest.name} syntes senast ${formatDateSv(latest.observedAt)} i ${latest.locationName} — ${latest.placement}. Den har även synts tidigare (${older.length} äldre observation${older.length > 1 ? 'er' : ''}).`
      : `${latest.name} syntes senast ${formatDateSv(latest.observedAt)} i ${latest.locationName} — ${latest.placement}.`;

  return {
    query: trimmed,
    answer,
    primaryObservationIds: [latest.id],
    historicalObservationIds: older.map((o) => o.id),
    relatedSuggestions: [],
    usedAI: false,
    timestamp: Date.now(),
  };
}
