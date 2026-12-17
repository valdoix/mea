import type { DisplayFontId, StoryFontId, UiFontId } from "./fonts";
import type { LayoutId } from "./layouts";

export type Role = "system" | "user" | "assistant";
export type ChatMode = "companion" | "narrator";

export interface CardData {
  name: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  creator_notes: string;
  system_prompt: string;
  post_history_instructions: string;
  alternate_greetings: string[];
  group_only_greetings: string[];
  tags: string[];
  creator: string;
  character_version: string;
  nickname?: string;
  extensions: Record<string, unknown>;
  [k: string]: unknown;
}

export interface CharacterSummary {
  id: string;
  name: string;
  avatarId: string | null;
  tags: string[];
  folder: string | null;
  favorite: boolean;
  palette: string[];
  creatorNotes: string;
  chatCount: number;
  lastUsedAt: number | null;
  updatedAt: number;
  createdAt: number;
  /** Set when this card is a linked version of another (docs/14). */
  version?: VersionLabel | null;
}

export type VersionKind = "au" | "era" | "skip" | "whatif";

export const VERSION_KINDS: { id: VersionKind; label: string }[] = [
  { id: "au", label: "Alternate universe" },
  { id: "era", label: "Another era" },
  { id: "skip", label: "Time skip" },
  { id: "whatif", label: "What if" },
];

export interface VersionLabel {
  originId: string;
  originName: string;
  kind: VersionKind | null;
  label: string;
  /** Part 6: the universe it lives in, if any. */
  universeId?: string | null;
}

export interface VersionSummary {
  id: string;
  name: string;
  avatarId: string | null;
  kind: VersionKind | null;
  label: string;
  updatedAt: number;
}

/** A card's or persona's family: the original it's a version of, and its own versions (docs/14). */
export interface LinkInfo {
  origin: { id: string; name: string; avatarId: string | null; inTrash: boolean } | null;
  kind: VersionKind | null;
  label: string;
  anchors: string[];
  universeId: string | null;
  universe?: { id: string; name: string } | null;
  versions: VersionSummary[];
  /** Part 5: changes from the original waiting for this version. */
  changes?: number;
}

/** Something the original changed since the version was written from it (docs/14, part 5). */
export interface OriginChange {
  key: string;
  target: "field" | "entry";
  label: string;
  /** kept: the version had it the same (take it across); changed: the version translated it. */
  state: "kept" | "changed";
  was: string;
  now: string;
  mine: string;
}

export interface OriginSync {
  origin: { id: string; name: string } | null;
  auto: boolean;
  changes: OriginChange[];
}

/** A shared setting for versions (docs/14, part 4): one premise, one map, one world book. */
export interface Universe {
  id: string;
  name: string;
  premise: string;
  kind: VersionKind | null;
  map: MapRow[];
  bookId: string | null;
  createdAt: number;
  updatedAt: number;
  members: { kind: "character" | "persona"; id: string; name: string; avatarId: string | null; label: string; originId: string | null; originName: string }[];
  book: { id: string; name: string; entries: number } | null;
}

export interface UniverseSummary {
  id: string;
  name: string;
  premise: string;
  kind: VersionKind | null;
  rows: number;
  bookId: string | null;
  updatedAt: number;
  members: { kind: "character" | "persona"; id: string; name: string; avatarId: string | null }[];
}

export interface TokenCounts {
  fields: Record<string, number>;
  permanent: number;
  temporary: number;
}

export interface Character {
  id: string;
  name: string;
  card: CardData;
  avatarId: string | null;
  gallery: string[];
  tags: string[];
  folder: string | null;
  favorite: boolean;
  defaultPersonaId: string | null;
  mode: ChatMode | null;
  palette: string[];
  lorebooks: { id: string; name: string }[];
  settings: CharacterSettings;
  tokens: TokenCounts;
  versionCount: number;
  link?: LinkInfo | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface PersonaData {
  pronouns: string;
  description: string;
  appearance: string;
  personality: string;
  background: string;
}

export interface Persona {
  id: string;
  name: string;
  data: PersonaData;
  avatarId: string | null;
  isDefault: boolean;
  lorebooks?: { id: string; name: string }[];
  link?: LinkInfo | null;
  version?: VersionLabel | null;
}

/** UI-08: per-chat ambience. */
export interface Ambience {
  accent?: boolean;
  imageId?: string | null;
  blur?: number;
  dim?: number;
  vignette?: boolean;
  panel?: number;
}

export interface ChatSettings {
  /** H3: who plans each reply: the writer itself, or a separate planner model. */
  planning?: "reply" | "planner";
  plannerProfileId?: string | null;
  /** H2: no optional model reads in this chat. */
  budgetMode?: boolean;
  /** H1: blocks this chat never cuts to fit the ceiling. */
  promptKeep?: string[];
  authorsNote?: { content: string; depth: number; role: Role };
  profileId?: string | null;
  presetId?: string | null;
  trackers?: Partial<TrackerConfig>;
  world?: Partial<WorldConfig>;
  story?: { genre?: string; tone?: string; pov?: string; tense?: string; style?: string; intensity?: string; language?: string };
  length?: "short" | "normal" | "long" | null;
  pacing?: "slow" | "normal" | "fast" | null;
  ooc?: { id: string; text: string }[];
  cue?: string | null;
  guidance?: { active?: string[]; once?: string[] };
  director?: boolean;
  modelOverride?: { connectionId: string; modelId: string } | null;
  truths?: string[];
  meus?: { autoApply?: boolean };
  controls?: ControlValues;
  variantId?: string | null;
  personaVariantId?: string | null;
  /** Phase 5: this chat's own guard settings over the global ones. */
  guards?: Partial<GuardsConfig>;
  /** D2: the craft coach here. */
  craft?: { paused?: boolean; ignored?: string[] };
  /** C1: the canon cutoff (edited in the Chat tab's Canon card). */
  canon?: Record<string, unknown>;
  /** STEER-01 / STEER-03 (null = the global default). */
  advisor?: boolean | null;
  editor?: "off" | "flagged" | "every" | null;
  /** STEER-04 */
  /** UI-08 */
  ambience?: Ambience;
  style?: StyleProfile;
}

export interface Chat {
  id: string;
  characterId: string | null;
  personaId: string | null;
  title: string;
  mode: ChatMode;
  settings: ChatSettings;
  messageCount: number;
  createdAt: number;
  lastMessageAt: number | null;
  archivedAt: number | null;
  /** LIB-04: you named it yourself, so the Story So Far won't. */
  titleLocked?: boolean;
  coverImageId?: string | null;
}

export interface ChatListItem extends Chat {
  /** LIB-06 */
  collections?: string[];
  characterName: string | null;
  avatarId: string | null;
  lastText: string;
  lastRole: string | null;
}

export interface SwipeInfo {
  idx: number;
  content: string;
  status: string;
  error: string | null;
  meta: Record<string, any>;
}

export interface Message {
  id: string;
  chatId: string;
  seq: number;
  role: Role;
  name: string | null;
  hidden: boolean;
  bookmarked: boolean;
  activeSwipe: number;
  swipeCount: number;
  content: string;
  reasoning: string | null;
  status: "done" | "streaming" | "error" | "stopped";
  error: string | null;
  meta: Record<string, any>;
  swipes?: SwipeInfo[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatDetail {
  chat: Chat;
  character?: { id: string; name: string; avatarId: string | null; palette: string[]; mode: ChatMode | null; tags: string[]; universeId?: string | null };
  persona?: { id: string; name: string; avatarId: string | null };
  lorebooks: { id: string; name: string }[];
  active: { generationId: string; chatId: string; messageId: string; swipeIdx: number; text: string; reasoning: string }[];
  /** CHAR-06 / PER-05 */
  variants?: { id: string; name: string; note: string; fromOriginal?: boolean }[];
  personaVariants?: { id: string; name: string; note: string; fromOriginal?: boolean }[];
  /** PROMPT-06: what applies when the chat leaves a choice empty. */
  defaults?: { from: { preset: "chat" | "character" | "global"; profile: "chat" | "character" | "global"; authorsNote: "chat" | "character" | null }; presetId: string | null; profileId: string | null; characterControls: ControlValues; characterStyle?: StyleProfile | null };
  /** SUM-20: messages up to this seq reach the model through memory, not word for word. */
  memory?: { evictedThrough: number };
}

export type LorePosition = "before_char" | "after_char" | "an_top" | "an_bottom" | "depth" | "ex_top" | "ex_bottom";

export interface LoreEntry {
  id: string;
  uid: number;
  comment: string;
  keys: string[];
  secondaryKeys: string[];
  logic: "and_any" | "not_all" | "not_any" | "and_all";
  content: string;
  enabled: boolean;
  constant: boolean;
  order: number;
  position: LorePosition;
  depth: number;
  role: Role;
  probability: number;
  useProbability: boolean;
  scanDepth: number | null;
  caseSensitive: boolean | null;
  matchWholeWords: boolean | null;
  excludeRecursion: boolean;
  preventRecursion: boolean;
  delayUntilRecursion: boolean;
  group: string;
  groupOverride: boolean;
  groupWeight: number;
  useGroupScoring: boolean | null;
  sticky: number;
  cooldown: number;
  delay: number;
  extra: Record<string, unknown>;
}

export interface LorebookSettings {
  scanDepth?: number;
  tokenBudget?: number;
  recursive?: boolean;
  caseSensitive?: boolean;
  matchWholeWords?: boolean;
  /** LORE-05 */
  semantic?: boolean;
  /** LORE-12 */
  chronicleFor?: string;
  /** What the book is for: depth and lore fire by meaning, people by name, rules always. */
  role?: BookRole;
  /** docs/15, 2.3: the story's changes to this book's entries. */
  keepup?: "ask" | "tracker" | "all";
}

export type BookRole = "depth" | "lore" | "people" | "rules";

export interface LoreLink {
  type: "global" | "character" | "persona" | "chat";
  id: string;
}

export interface LorebookSummary {
  id: string;
  name: string;
  description: string;
  settings: LorebookSettings;
  entryCount: number;
  links: LoreLink[];
  updatedAt: number;
}

export interface Lorebook {
  id: string;
  name: string;
  description: string;
  settings: LorebookSettings;
  links: LoreLink[];
  entries: LoreEntry[];
}

export interface LoreTrace {
  id: string;
  bookName: string;
  comment: string;
  status: "active" | "inactive";
  reason: string;
  level?: number;
  tokens?: number;
  position?: LorePosition;
  order: number;
  /** docs/15: the facts it sent, as the prompt says them. */
  facts?: string[];
  /** 6.1: focus (the full entry) or around (its essentials). */
  tier?: "focus" | "around";
  /** 6.3: why it fired, in a word. */
  why?: string;
  priority?: number;
}

/** Living lore (docs/15): one small, exact, dated statement on an entry. */
export type FactKind = "attribute" | "never" | "state" | "event" | "habit" | "voice" | "bond";
export interface LoreFact {
  id: string;
  entryId: string;
  /** null: canon, true in every chat. */
  chatId: string | null;
  chatTitle?: string | null;
  slot: string | null;
  value: string;
  kind: FactKind;
  sinceSeq: number | null;
  untilSeq: number | null;
  messageId: string | null;
  swipeIdx: number;
  origin: "card" | "studio" | "you" | "story" | "tracker" | "invented";
  locked: boolean;
  status: "active" | "superseded" | "disputed" | "invented";
  supersededBy: string | null;
  replaces: string | null;
  knownBy: string[];
  createdAt: number;
  updatedAt: number;
  /** True now, on the branch shown. */
  now: boolean;
  /** Its source message was edited since: it needs a re-check (the Inbox asks). */
  stale?: boolean;
}

export type BlockKind =
  | "text"
  | "character"
  | "description"
  | "personality"
  | "scenario"
  | "persona"
  | "examples"
  | "lore_before"
  | "lore_after"
  | "history"
  | "authors_note"
  | "post_history"
  | "memory_story"
  | "memory_recall"
  | "controls";

export interface PromptBlock {
  id: string;
  name: string;
  kind: BlockKind;
  enabled: boolean;
  role: Role;
  position: "inline" | "depth";
  depth?: number;
  content?: string;
  /** Sent only while this holds on the story state, e.g. "mode = conflict". */
  when?: string;
}

export interface Preset {
  id?: string;
  name: string;
  mode: "simple" | "advanced";
  blocks: PromptBlock[];
  samplers: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    min_p?: number;
    frequency_penalty?: number;
    presence_penalty?: number;
    repetition_penalty?: number;
    max_tokens?: number;
    seed?: number;
    stop?: string[];
  };
  impersonationPrompt: string;
  expandPrompt: string;
  continuePrompt: string;
  prefill: string;
  simple: { length: "short" | "normal" | "long"; style: string };
  importNotes?: string[];
  controls: PresetControl[];
  /** Sent when you send nothing and the last message is already a reply. */
  waitPrompt?: string;
  /** "mea" on Mea's own installed preset. */
  builtin?: string;
}

/** PROMPT-07: a friendly switch a preset exposes. */
export interface PresetControl {
  id: string;
  label: string;
  help: string;
  type: "toggle" | "choice" | "text";
  default: boolean | string;
  /** Toggle: the instruction while on. Text: the instruction, with {{value}} for what you typed. */
  text: string;
  options: { value: string; label: string; text: string }[];
  /** Listed under "More" in the chat panel. */
  advanced?: boolean;
}
export type ControlValues = Record<string, boolean | string>;

/** PROMPT-06 / CHAR-07 / CHAR-14: per-character settings. */
export interface CharacterSettings {
  notes?: string;
  sourceUrl?: string;
  presetId?: string | null;
  profileId?: string | null;
  authorsNote?: { content: string; depth: number; role: "system" | "user" | "assistant" } | null;
  story?: Partial<Record<"genre" | "tone" | "pov" | "tense" | "style" | "intensity" | "language", string>>;
  truths?: string[];
  controls?: ControlValues;
  voice?: { kept: { id: string; situation: string; cue: string; line: string }[] };
  /** CON-03: your own re-anchor text. */
  anchor?: string;
  /** STEER-04: the default style profile for this character's chats. */
  style?: StyleProfile;
}

/** PROMPT-08 */
export interface RegexScript {
  id: string;
  name: string;
  find: string;
  replace: string;
  targets: ("ai" | "user")[];
  mode: "display" | "prompt" | "persistent";
  enabled: boolean;
  characterIds: string[];
}

/** PROMPT-09 */
export interface PromptSet {
  id: string;
  name: string;
  overrides: Record<string, { mode: "append" | "replace"; text: string }>;
}

export interface Connection {
  id: string;
  name: string;
  kind: "nanogpt" | "openai" | "mock";
  baseUrl: string;
  billing: "subscription" | "paygo" | "unknown";
  hasKey: boolean;
  keyMask: string | null;
  modelCount: number;
  lastSyncAt: number | null;
  lastError: string | null;
  format?: "openai" | "anthropic";
  /** A LinkAPI connection: it can show its balance (CONN-25). */
  linkApi?: boolean;
  wallet?: { userId: string; tokenMask: string | null } | null;
}

/** LinkAPI balance (CONN-25); amounts are New API quota units. */
export interface LinkApiBalance {
  currency: { perUnit: number; symbol: string; rate: number; tokens: boolean };
  key: { name: string | null; granted: number; used: number; available: number; unlimited: boolean; expiresAt: number | null } | null;
  keyError: string | null;
  wallet: { available: number; used: number; requests: number | null; group: string | null } | null;
  walletError: string | null;
  usage: { days: number; models: { model: string; requests: number; tokens: number; quota: number }[]; partial: boolean; source: "data" | "logs" } | null;
  usageError: string | null;
  fetchedAt: number;
}

export interface ModelInfo {
  connectionId: string;
  id: string;
  name: string;
  contextLength: number | null;
  maxOutput: number | null;
  capabilities: Record<string, any>;
  pricing: Record<string, any>;
  subscription: boolean;
  starred: boolean;
  learnedContext?: number | null;
  calibration?: number | null;
  cacheProbe?: CacheProbe | null;
}

/** docs/29 §4.2: the family a profile's model is treated as, and the samplers its maker suggests. */
export interface ModelAdapterHint {
  family: string;
  label: string;
  samplers: { temperature?: number; top_p?: number; why: string } | null;
}

export interface ProfileParams {
  temperature?: number;
  top_p?: number;
  top_k?: number;
  min_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  repetition_penalty?: number;
  max_tokens?: number;
  reasoning_effort?: string;
  hide_reasoning?: boolean;
  context_target?: number;
  cache?: "auto" | "off";
  prefill?: string;
  /** docs/29: the model family whose notes this model gets (unset: read from the id; "none": no family notes). */
  model_family?: string;
  /** docs/29: extra notes for this model. */
  model_notes?: string;
}

export interface Profile {
  id: string;
  name: string;
  connectionId: string | null;
  modelId: string | null;
  params: ProfileParams;
}

export interface QuotaWindow {
  used: number | null;
  limit: number | null;
  remaining: number | null;
  percentUsed: number | null;
  resetAt: number | null;
}

export interface Quota {
  active: boolean;
  daily: QuotaWindow | null;
  weekly: QuotaWindow | null;
  recommendedMode: string | null;
  fetchedAt: number;
}

/** UI-16 / UI-19 */
export interface Typography {
  uiFont: UiFontId;
  displayFont?: DisplayFontId;
  lineHeight: number;
  paragraphSpacing: number;
  width: number;
  dialogueColor: string | null;
  dyslexic: boolean;
}

export interface LivingPage {
  voices: "blocks" | "balloons" | "quest" | "texts" | "sticky" | "seal" | "stage" | "patch" | "holo" | "off";
  artifacts: boolean;
  /** Visuals the model designs itself (<vtk>) drawn too; off, their words show. */
  freeform: boolean;
  window: boolean;
  thoughts: "never" | "drawer" | "always";
  /** Each reply's plan: in a folded drawer or always open (planning itself is always on). */
  plan?: "drawer" | "always";
}

export interface Settings {
  "routing.story": string | null;
  "appearance.theme": "lantern" | "wildflower" | "overprint" | "citadel" | "marquee" | "sugarrush" | "arcade" | "noir" | "rosewater" | "meringue" | "menagerie" | "weatherglass" | "deepend" | "floatingworld" | "vesper" | "caravanserai" | "aphelion" | "hearthwool" | "prismlab" | "disco" | "herbarium" | "orchard" | "y2k" | "hollow" | "hoarfrost";
  /** J2: your colours per room, by day and by night. */
  "appearance.colors"?: Record<string, { day?: Record<string, string>; night?: Record<string, string> }>;
  /** Day or night for the themes that have both (Wildflower, Overprint, Citadel, Marquee). */
  "appearance.themeMode": "system" | "day" | "night";
  "appearance.chatStyle": "cards" | "book" | "bubbles";
  "appearance.layout"?: LayoutId;
  "appearance.fontScale": number;
  "appearance.storyFont": StoryFontId;
  /** LORE-15: underline lore terms in messages. */
  "appearance.glossary": boolean;
  "appearance.typography"?: Typography;
  "appearance.living"?: LivingPage;
  "chat.enterToSend": boolean;
  "chat.defaultPresetId": string | null;
  "backup.hourlyKeep": number;
  "backup.dailyKeep": number;
  "onboarding.done": boolean;
  "lore.defaults": { scanDepth: number; tokenBudget: number; recursive: boolean; maxRecursion: number; caseSensitive: boolean; matchWholeWords: boolean };
  "routing.tasks": { summarizer: string | null; helper: string | null; tracker: string | null; world: string | null; assistant?: string | null; planner?: string | null; studio?: string | null };
  "routing.fallbacks": { story: string[]; summarizer: string[]; helper: string[]; tracker: string[]; world: string[]; assistant?: string[]; planner?: string[] };
  "routing.timeouts": { story: number; summarizer: number; helper: number; tracker: number; world: number; assistant?: number; planner?: number };
  "routing.embeddings": { connectionId: string | null; model: string; dims: number };
  "memory.config": MemoryConfig;
  "quota.degradeAt": number;
  "trackers.defaults": Partial<TrackerConfig>;
  "world.defaults": { mode: WorldConfig["mode"]; director: WorldConfig["director"]; telling: WorldConfig["telling"]; seeding: WorldConfig["seeding"]; fates: WorldConfig["fates"]; news?: WorldConfig["news"]; view: WorldConfig["view"]; step: number };
  "chat.guidance": GuidanceChip[];
  "chat.banned": { list: { phrase: string; replace?: string }[]; action: "flag" | "regenerate" | "replace"; remind: boolean };
  "chat.cutoff": "continue" | "trim" | "off";
  "chat.retry": { empty: boolean; refusal: boolean; serverErrors: boolean; opening: boolean };
  "regex.scripts": RegexScript[];
  "prompts.sets": PromptSet[];
  "prompts.active": string | null;
  "guards.config": GuardsConfig;
  "steer.config": SteerConfig;
  "privacy.requestLog": { bodiesDays: number; rowsDays: number; fileLog: boolean; fileDays: number };
  /** How much the creators do in one go and how warm the model runs (null: Mea default). */
  "creator.tuning"?: CreatorTuning;
  /** docs/28: pictures. */
  "images.config"?: ImagesConfig;
}

// ---------- docs/28: pictures ----------

export type LookField = "age" | "presentation" | "build" | "height" | "face" | "skin" | "hair" | "eyes" | "marks" | "wears" | "signature" | "palette" | "expression" | "never";
export type LookSource = "you" | "lore" | "card" | "canon" | "guess";
export type PortraitStyle = "storybook" | "painted" | "photo" | "anime" | "oil" | "ink";
export type LookMedium = "live-action" | "animated" | "drawn" | "written" | "game" | "original";
export interface Look {
  name: string;
  canon: { work: string; medium: LookMedium } | null;
  age: number | null;
  presentation: string;
  build: string;
  height: string;
  face: string;
  skin: string;
  hair: string;
  eyes: string;
  marks: string[];
  wears: string;
  signature: string[];
  palette: string[];
  expression: string;
  never: string[];
  source: Partial<Record<LookField, LookSource>>;
  style: PortraitStyle | null;
  keyImage: string | null;
  useName: boolean;
}
export interface PortraitDirection {
  title: string;
  setting: string;
  light: string;
  framing: string;
  mood: string;
  outfit: string;
  action: string;
}
export interface PortraitQuestion {
  id: string;
  text: string;
  why: string;
  suggestions: string[];
}
export interface PortraitReadBack {
  look: Look;
  reading: { subject: string; work: string; medium: LookMedium; canonAge: number | null; era: string; change: string };
  sources: { title: string; url: string }[];
  realPeople: string[];
  questions: PortraitQuestion[];
  refused: string | null;
}
export interface CompiledPrompt {
  prompt: string;
  negative: string | null;
  family: "prose" | "tags" | "pony";
  style: PortraitStyle;
  notes: string[];
  model: string;
}

export type ImageJob = "portrait" | "edit" | "anime" | "plate";
export interface ImagesConfig {
  connectionId: string | null;
  defaults: Record<ImageJob, string | null>;
  nsfw: boolean;
}

export interface ImageModel {
  id: string;
  name: string;
  description?: string;
  category?: string;
  tags: string[];
  prices: Record<string, number>;
  estimated?: boolean;
  capabilities: { generate: boolean; edit: boolean; inpainting: boolean; nsfw: boolean };
  sizes: string[];
  aspectRatios: string[];
  maxImages: number;
  maxInputImages: number;
  maxPromptChars: number | null;
  tool: boolean;
  family: "prose" | "tags" | "pony";
  knowsFaces: boolean;
}

export interface ImageBatch {
  id: string;
  status: "queued" | "running" | "done" | "error";
  error: string | null;
  model: string;
  prompt: string;
  params: { n: number; size: string | null; aspectRatio: string | null; seed: number | null };
  kind: string;
  ownerType: string | null;
  ownerId: string | null;
  negative: string | null;
  references?: string[];
  recipe: Record<string, unknown>;
  estimate: number | null;
  cost: number | null;
  images: { id: string; width: number | null; height: number | null; cost: number | null; kept: boolean }[];
  createdAt: number;
  finishedAt: number | null;
}

// ---------- Phase 5: steering ----------

export interface SteerConfig {
  advisor: boolean;
  advisorMemory: number;
  advisorWait: number;
  advisorTyping?: boolean;
  editor: "off" | "flagged" | "every";
  editorApply: "suggest" | "auto";
  recapAfterHours: number;
  /** D2 */
  craft?: boolean;
}

export interface StyleProfile {
  guide?: string;
  banned?: string[];
  actions?: "asterisks" | "plain" | "any";
  quotes?: "straight" | "curly" | "any";
  dialogue?: string;
}

export interface AdvisorPlan {
  direction: string;
  beats: string[];
  threads: string[];
  reminders: string[];
  avoid: string[];
}

export interface EditSuggestion {
  status: "proposed" | "applied" | "dismissed";
  text: string;
  notes: string[];
  original: string;
  at: number;
}

export interface Moment {
  tag: string;
  text: string;
  seq?: number;
}

export interface RebuildEstimate {
  messages: number;
  storyTokens: number;
  scenes: number;
  chapters: number;
  arcs: number;
  inputTokens: number;
  outputTokens: number;
  calls: number;
  quotaShare: number | null;
}

export interface RebuildProgress {
  startedAt: number | null;
  estimate: RebuildEstimate | null;
  segmentedThrough: number;
  lastSeq: number;
  scenes: { total: number; ready: number; failed: number };
  working: boolean;
  paused: boolean;
  done: boolean;
}

// ---------- Phase 5: accuracy guards ----------

export interface GuardsConfig {
  anchor: "auto" | "always" | "off";
  anchorAfter: number;
  anchorDepth: number;
  pov: boolean;
  tense: boolean;
  puppet: boolean;
  puppetAction: "flag" | "trim" | "regenerate";
  names: "off" | "flag" | "fix";
  drift: boolean;
  driftEvery: number;
  driftThreshold: number;
  timeline: boolean;
  maxJumpHours: number;
  /** P1: checks switched off here (id → false). */
  slips?: Record<string, boolean>;
  /** A1: suggest lessons from swipes and edits. */
  lessons?: "off" | "rules" | "model";
}

/** P1: one check in the slip registry, as Chat › Guards lists it. */
export interface SlipInfo {
  id: string;
  label: string;
  description: string;
  phase: "reply" | "trackers";
  /** The guard setting that also governs it. */
  setting: keyof GuardsConfig | null;
  on: boolean;
  /** It will run on the next reply (switched on, and nothing else stops it). */
  runs: boolean;
  /** Off until switched on. */
  optIn?: boolean;
}

export interface DriftReading {
  id: string;
  seq: number;
  score: number;
  drifting: boolean;
  reasons: string[];
  semantic: number | null;
  style: number;
  samples: number;
  replies: number;
  at: number;
}

export interface GuardsView {
  config: GuardsConfig;
  own: Partial<GuardsConfig>;
  anchor: { active: boolean; strong: boolean; text: string };
  drift: { history: DriftReading[]; samples: number; source: "voice lab" | "examples" | "both" | "none" };
  slips: SlipInfo[];
}

/** P1: where an Inbox suggestion comes from. */
export type InboxSource = "memory" | "lore" | "world" | "lesson" | "canon" | "pressure" | "calendar" | "secret" | "versions";

export interface InboxItem {
  key: string;
  kind: "summary" | "journal" | "chronicle" | "merge" | "disputed" | "world" | (string & {});
  source: InboxSource;
  chatId: string;
  chatTitle: string;
  title: string;
  why: string;
  before: string | null;
  after: string;
  editable: boolean;
  createdAt: number;
  link: string;
  /** The buttons' words when they aren't Approve / Reject ("Apply" / "Not this"). */
  labels?: { accept?: string; reject?: string };
}

/** An inbox card you said never to show again, listed so it can be brought back. */
export interface NeverShownItem {
  key: string;
  kind: string;
  title: string;
  chatTitle: string | null;
  createdAt: number;
}

export interface NameEntry {
  name: string;
  kind: string;
  source: "card" | "persona" | "entity" | "tracker" | "lore";
  hint?: string;
}

export interface BlockTrace {
  id: string;
  name: string;
  kind: string;
  role: string;
  tokens: number;
  included: boolean;
  note?: string;
  depth?: number;
  /** P1: a prompt lane ([LESSONS], [CANON]…), with what it said. */
  lane?: string;
  text?: string;
}

export interface PromptTrace {
  /** PERF-10: how long building the prompt took, by part. */
  timing?: { totalMs: number; trackersMs: number; retrievalMs: number; loreMs: number; advisorMs: number; assemblyMs: number };
  blocks: BlockTrace[];
  history: { included: number; total: number; tokens: number; dropped: number; evicted?: number; filtered?: number };
  lore: LoreTrace[];
  budget: { contextTarget: number; reserve: number; fixed: number; history: number; total: number; memory?: number; recall?: number; lore?: number; ratio?: number; effectiveTarget?: number };
  memory?: MemoryTrace;
  /** B1: memory and lore reworded to keep a secret off the page. */
  reworded?: { where: string; before: string; after: string; by: "rules" | "model" }[];
  /** Reliable state 3.2: text in the prompt the story has moved past, and what's true now. */
  outdated?: { kind: "knowledge" | "death" | "time" | "done"; where: string; sentence: string; now: string; seq: number; ref: string }[];
  /** H1: the ceiling on what Mea adds, and what was cut to fit it this turn. */
  ceiling?: { tokens: number; auto: boolean; before: number; after: number; cuts: { key: string; name: string; tokens: number }[] };
  /** docs/29: the model adapter this prompt was written for, and whether the profile chose it. */
  model?: { family: string; label: string; chosen: boolean };
  /** D2: the craft coach's numbers for this turn. */
  craft?: { replies: number; filter: number; emdash: number; ellipsis: number; triads: number; dialogue: number; baselineDialogue: number | null; topOpening: { word: string; share: number } | null };
}

export type MeaEvent =
  | { type: "gen.start"; chatId: string; messageId: string; swipeIdx: number; generationId: string }
  | { type: "gen.delta"; chatId: string; messageId: string; generationId: string; text: string; reasoning?: string; reset?: boolean }
  | { type: "gen.end"; chatId: string; messageId: string; generationId: string; status: string; error?: string }
  | { type: "message.changed"; chatId: string; messageId: string }
  | { type: "chat.changed"; chatId: string }
  | { type: "jobs.activity"; running: number; queued: number }
  | { type: "quota.changed" }
  | { type: "memory.changed"; chatId: string }
  | { type: "continuity.changed"; chatId: string; messageId: string }
  | { type: "trackers.changed"; chatId: string; running?: boolean }
  | { type: "draft.changed"; chatId: string; device: string | null }
  | { type: "library.changed"; what: "characters" | "personas" | "lorebooks" | "presets" | "connections" }
  | { type: "studio.changed"; draftId: string }
  | { type: "studio.step"; draftId: string; step: string }
  | { type: "creator.changed"; draftId: string }
  | { type: "inbox.changed" }
  | { type: "meus.changed"; chatId: string }
  | { type: "filings.changed"; chatId: string }
  | { type: "lessons.changed"; chatId: string }
  | { type: "offpage.changed"; chatId: string }
  | { type: "lore.facts"; entryId: string; chatId: string | null }
  | { type: "import.progress"; chatId: string; done: number; total: number; label: string }
  /** A reply you sent is still being prepared: waiting for the trackers or the plan (null: done). */
  | { type: "gen.prep"; chatId: string; stage: "trackers" | "planning" | null }
  | { type: "images.changed"; batchId: string }
  | { type: "reconnected" };

// ---------- Phase 1: memory ----------

export type SummaryLevel = "scene" | "chapter" | "arc" | "story";
export type SummaryState = "pending" | "building" | "ready" | "stale" | "review" | "error";

export interface Verification {
  verdict: "ok" | "minor" | "major";
  unsupported: { claim: string; reason: string }[];
  omissions: { what: string; seq?: number }[];
  repaired?: boolean;
  skipped?: string;
}

export interface Summary {
  id: string;
  level: SummaryLevel;
  startSeq: number;
  endSeq: number | null;
  closed: boolean;
  boundary: string | null;
  manual: boolean;
  title: string;
  content: string;
  data: Record<string, any>;
  state: SummaryState;
  error: string | null;
  verification: Verification | null;
  userEdited: boolean;
  importance: number | null;
  tokens: number;
  sourceTokens: number;
  storyTime: string | null;
  proposal: { title: string; content: string; data: Record<string, any>; at: number } | null;
  builtAt: number | null;
  updatedAt: number;
}

export type AtomType = "event" | "fact" | "trait" | "preference" | "promise" | "secret" | "quote" | "plan" | "relationship";
export const ATOM_TYPES: AtomType[] = ["event", "fact", "trait", "preference", "promise", "secret", "quote", "plan", "relationship"];

export interface Atom {
  id: string;
  sceneId: string | null;
  type: AtomType;
  content: string;
  entities: string[];
  importance: number;
  emotions: string[];
  storyTime: string | null;
  knownBy: string[];
  status: "active" | "superseded" | "resolved" | "disputed";
  supersededBy: string | null;
  confidence: number;
  pinned: boolean;
  userEdited: boolean;
  stale: boolean;
  minSeq: number | null;
  maxSeq: number | null;
  tokens: number;
  sources?: { messageId: string; seq: number }[];
  createdAt: number;
  updatedAt: number;
  /** MEM-19 */
  recallCount?: number;
  refCount?: number;
  /** MEM-30, MEM-31 */
  ledger?: { status: string; by?: string; to?: string; markedBy?: string } | null;
}

export interface UsageRef {
  generationId: string;
  slot: string;
  at: number;
  messageId: string | null;
  seq: number | null;
}

export interface CoverageRow {
  id: string;
  level: SummaryLevel;
  title: string;
  startSeq: number;
  endSeq: number | null;
  closed: boolean;
  state: SummaryState;
  manual: boolean;
  userEdited: boolean;
  tokens: number;
}

export interface EmbeddingStatus {
  enabled: boolean;
  model: string;
  dims: number;
  byModel: { model: string; dims: number; n: number }[];
  total: number;
  current: number;
  mismatched: number;
  missing: number;
}

export interface MemoryOverview {
  enabled: boolean;
  paused: boolean;
  onEdit: "auto" | "ask";
  firstSeq: number;
  lastSeq: number;
  segmentedThrough: number;
  evictedThrough: number;
  coverage: CoverageRow[];
  gaps: { startSeq: number; endSeq: number; reason: string }[];
  stats: {
    scenes: number;
    chapters: number;
    arcs: number;
    hasStory: boolean;
    summarizedSourceTokens: number;
    sceneSummaryTokens: number;
    telescopeTokens: number;
    lastPromptMemoryTokens: number | null;
    /** SUM-16 */
    messages?: number;
    storyTokens?: number;
    memoryTokens?: number;
    atoms: number;
    pinned: number;
    stale: number;
    review: number;
    errors: number;
    edited: number;
  };
  atomCounts: { type: string; status: string; n: number }[];
  jobs: { kind: string; status: string; n: number }[];
  embeddings: EmbeddingStatus;
}

export interface Boundary {
  id: string;
  level: "scene" | "chapter";
  startSeq: number;
  title: string;
  state: SummaryState;
  manual: boolean;
  boundary: string | null;
  storyTime: string | null;
}

export interface RecallItem {
  ownerType: "memory" | "summary" | "entity" | "quote" | "journal";
  id: string;
  type: string;
  content: string;
  slot: "pinned" | "entity" | "recent" | "relevant" | "serendipity" | "deep";
  score: number;
  reasons: string[];
  tokens: number;
  seq: number | null;
  when?: string | null;
  where?: string | null;
  who?: string[];
  confirmed?: boolean;
  disputed?: boolean;
}

export interface MemoryTrace {
  enabled: boolean;
  evictedThrough: number;
  window: { messages: number; tokens: number; budget: number; target: number; moved: "kept" | "advanced" | "restored"; unsafe: boolean };
  gaps: { startSeq: number; endSeq: number; reason: string }[];
  telescope: { id: string; level: SummaryLevel; title: string; startSeq: number; endSeq: number; tokens: number; state: string }[];
  telescopeTokens: number;
  telescopeBudget: number;
  dropped: number;
  recall: RecallItem[];
  recallTokens: number;
  recallBudget: number;
  query: string;
  vector: boolean;
  queries?: { label: string; weight: number; vector: boolean }[];
  stats?: { candidates: number; filteredPov: number; signaled: number; queries: string[]; librarian: "used" | "none"; deep: number; entities: string[]; diversity: number };
  pov?: string | null;
  format?: MemoryConfig["format"];
  index?: { coverage: number; vectors: number; of: number };
  journalTokens?: number;
}

export interface MemoryConfig {
  enabled: boolean;
  sceneTokenCap: number;
  pauseHours: number;
  lag: number;
  boundaryCheck: boolean;
  scenesPerChapter: number;
  chaptersPerArc: number;
  verify: boolean;
  autoRepair: boolean;
  onEdit: "auto" | "ask";
  budget: { summaries: number; recall: number };
  /** H1: one ceiling for what Mea adds (0: automatic) and what goes first when space is short. */
  ceiling: number;
  cutOrder: string[];
  slots: { recent: number; relevant: number; serendipity: number };
  filterDepth: number;
  lowWater: number;
  cacheTtl: "5m" | "1h";
  profile: "light" | "balanced" | "deep" | "custom";
  pov: "auto" | "character" | "narrator";
  format: "prose" | "attributed" | "clinical" | "minimal";
  rewriteQuery: boolean;
  diversity: number;
  entityRecall: boolean;
  reinforcement: boolean;
  deepSearch: boolean;
  librarian: boolean;
  journals: boolean;
  consolidate: boolean;
  continuity: boolean;
  leakGuard: "auto" | "on" | "off";
  correctOutdated: boolean;
  checkerModel: boolean;
  chronicle: boolean;
  /** docs/15, part 2: propose updates to lore entries the story changes. */
  loreKeepup: boolean;
  /** Since the card: a per-chat note of how the character and persona have changed. */
  sinceCard: boolean;
  /** docs/15, 6.1: lore tiers. */
  loreTiers: boolean;
  /** SUM-10 */
  compression: { scene: Compression; chapter: Compression; arc: Compression; story: Compression };
  /** SUM-11 */
  moments: boolean;
  /** SUM-17 */
  voice: { tense: "past" | "present"; person: "third" | "first"; register: "record" | "storybook" };
}
export type Compression = "tight" | "balanced" | "detailed";

// ---------- Phase 3 ----------

export type EntityKind = "person" | "place" | "object" | "group" | "concept";
export interface Entity {
  id: string;
  kind: EntityKind;
  name: string;
  aliases: string[];
  description: string;
  status: "active" | "dead" | "missing" | "gone" | "unknown";
  facts: string[];
  firstSeq: number | null;
  lastSeq: number | null;
  mentions: number;
  userEdited: boolean;
  mergedInto: string | null;
  isUser: boolean;
  isMain: boolean;
  path: string[] | null;
  holder: string | null;
  sources: string[];
  descSource: string | null;
  updatedAt: number;
}
export type CodexEntity = Omit<Entity, "facts"> & { card: string; facts: number; journal: boolean };
export interface Journal {
  id: string;
  name: string;
  content: string;
  throughSeq: number;
  userEdited: boolean;
  proposal: { content: string; throughSeq: number; at: number } | null;
  tokens: number;
  updatedAt: number;
}
export interface PromiseEntry {
  key: string;
  source: "tracker" | "memory";
  who: string | null;
  whom: string | null;
  what: string;
  status: "pending" | "kept" | "broken";
  due: string | null;
  seq: number | null;
  messageId: string | null;
  kind: "promise" | "debt";
  memoryIds: string[];
  markedBy: string | null;
}
export interface SecretEntry {
  key: string;
  source: "tracker" | "memory";
  statement: string;
  keepers: string[];
  hiddenFrom: string[];
  knows: { name: string; status: string }[];
  revealed: { to: string[]; seq: number | null; how: string | null; messageId: string | null }[];
  truth: string | null;
  seq: number | null;
  messageId: string | null;
  memoryIds: string[];
}
/** Reliable state 2.1: a lore secret and the tracker secret it's about in this chat. */
export interface LoreSecretLink {
  ref: string;
  entryId: string;
  index: number;
  entry: string;
  text: string;
  knownBy: string[];
  fact: string | null;
  by: "match" | "you" | null;
  near: string | null;
  unlinked: boolean;
}
export interface Citation {
  ref: string;
  type: "tracker" | "memory" | "lore" | "card" | "message" | "lesson" | "secret";
  label: string;
  id?: string;
  messageId?: string | null;
  seq?: number | null;
}
export interface ContinuityIssue {
  id: string;
  kind: "trait" | "dead" | "name" | "time" | "place" | "fact" | "leak" | "pov" | "tense" | "puppet" | "timeline" | "lesson" | (string & {});
  severity: "minor" | "major";
  claim: string;
  conflict: string;
  citations: Citation[];
  fix: string;
  canon?: { memory: string; wrong?: string; trackerLine?: string };
  by: "rules" | "model";
  dismissed?: boolean;
  /** docs/22 4.2: its kind has gone quiet: it stays out of the reply, and in Story health. */
  quiet?: boolean;
  /** docs/14, part 6: a one-tap fix, the version's name for the original's. */
  replace?: { from: string; to: string };
  /** docs/35: a tracker leak's person and secret (fact key), so dismissing it can teach. */
  about?: { id: string; fact: string };
}
export interface ContinuityFlag {
  id: string;
  messageId: string;
  swipeIdx: number;
  status: "open" | "clean" | "resolved";
  issues: ContinuityIssue[];
  open: number;
  updatedAt: number;
}
export interface ArchiveCitation {
  n: number;
  type: string;
  label: string;
  excerpt: string;
  messageId: string | null;
  seq: number | null;
  ownerId: string | null;
}
export interface ArchiveAnswer {
  id: string;
  question: string;
  answer: string;
  citations: ArchiveCitation[];
  sources: ArchiveCitation[];
  confidence: "sure" | "likely" | "unknown";
  createdAt: number;
}
export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  strength: number;
  kind: "bond" | "memory" | "holds";
  history: { seq: number; strength: number }[];
  fromName?: string;
  toName?: string;
}
export interface CodexScene {
  id: string;
  title: string;
  startSeq: number;
  endSeq: number | null;
  storyTime: string | null;
  state: string;
  summary: string;
}
export interface Codex {
  story: { title: string; summary: string; throughSeq: number | null } | null;
  cast: CodexEntity[];
  places: CodexEntity[];
  objects: CodexEntity[];
  groups: CodexEntity[];
  concepts: CodexEntity[];
  timeline: (CodexScene & { scenes: CodexScene[] })[];
  unfiled: CodexScene[];
  threads: { tracked: { id: string; title: string; status: string; latest: string | null; openedSeq: number; lastSeq: number }[]; fromRecords: string[] };
  calendar: { title: string; when: string; who: string[] }[];
  milestones: { text: string; seq: number }[];
  relationships: GraphEdge[];
  promises: number;
  secrets: number;
}
export interface CodexPage {
  entity: Entity;
  card: string;
  facts: Atom[];
  appearances: { id: string; title: string; startSeq: number; endSeq: number | null; storyTime: string | null }[];
  ties: (GraphEdge & { other: string; direction: "in" | "out" })[];
  journal: Journal | null;
  lore: { id: string; bookId: string; bookName: string; title: string; content: string; type?: string | null }[];
}
export interface QuizQuestion {
  id: string;
  question: string;
  answer: string;
  atomId: string;
  retrieved?: boolean;
  rank?: number | null;
  given?: string;
  correct?: boolean | null;
  /** docs/15, 8.3: a detail-sheet question. */
  slot?: string;
}
export interface QuizRun {
  id: string;
  settings: Record<string, unknown>;
  questions: QuizQuestion[];
  retrieval: number | null;
  answers: number | null;
  score: number | null;
  /** docs/15, 8.3: the detail sheet's score (null: no slot facts yet). */
  slots?: number | null;
  createdAt: number;
}
export interface ChronicleProposal {
  id: string;
  entityId: string | null;
  name: string;
  entry: { comment: string; keys: string[]; content: string; extra: Record<string, unknown> };
  status: string;
  createdAt: number;
}
export interface LoreHealthIssue {
  kind: string;
  severity: "info" | "warn";
  entries: string[];
  message: string;
}
export interface LoreHealth {
  bookId: string;
  entries: number;
  issues: LoreHealthIssue[];
  cost: { constantTokens: number; totalTokens: number; budget: number; averageTriggeredTokens: number; top: { id: string; title: string; tokens: number; hits: number; constant: boolean }[] };
}
export interface LorePreview {
  id: string;
  bookId: string;
  bookName: string;
  title: string;
  reason: string;
  tokens: number;
  type: string | null;
}
export interface GlossaryTerm {
  term: string;
  entryId: string;
  bookId: string;
  title: string;
  type: string | null;
  snippet: string;
}
export interface Collection {
  id: string;
  name: string;
  builtin: string | null;
  sort: number;
  count: number;
}
export interface StoryStats {
  messages: number;
  yourMessages: number;
  words: number;
  yourWords: number;
  characterWords: number;
  swipes: number;
  tokens: { prompt: number; completion: number; cached: number; requests: number };
  cost: number;
  minutesSpent: number;
  daysActive: number;
  longestStreak: number;
  firstAt: number | null;
  lastAt: number | null;
  memories: number;
  scenes: number;
}
export interface GlobalHit {
  kind: "message" | "character" | "lore" | "memory" | "summary";
  id: string;
  title: string;
  snippet: string;
  chatId: string | null;
  chatTitle: string | null;
  link: string;
  seq?: number | null;
}

export interface Planner {
  measured: boolean;
  turns: number;
  swipes: number;
  swipeRatio: number;
  avgStoryPrompt: number;
  features: { task: string; kind: string; perTurn: number }[];
  perTurn: number;
  turnsPerDay: number | null;
  turnsLeftThisWeek: number | null;
  turnsLeftToday: number | null;
  calibration: { cachedWeight: number | null; samples: number; updatedAt: number | null };
  pacing: { ahead: boolean; usedShare: number; elapsedShare: number; resetAt: number | null } | null;
  state: { known: boolean; used: number | null; exhausted: boolean; resetAt: number | null; window: string | null; degradeAt: number; shed: string[] };
  scenarios: { target: number; turnsPerDay: number }[];
}

export interface RequestRow {
  id: string;
  chatId: string | null;
  chatTitle: string | null;
  kind: string;
  task: string;
  model: string | null;
  billing: string;
  estPromptTokens: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  cachedTokens: number | null;
  cacheWriteTokens: number | null;
  cost: number | null;
  status: string;
  error: string | null;
  startedAt: number;
  ttftMs: number | null;
  durationMs: number | null;
}

export interface JobRow {
  id: string;
  kind: string;
  status: string;
  priority: number;
  attempts: number;
  maxAttempts: number;
  runAfter: number;
  lastError: string | null;
  chatId: string | null;
  payload: Record<string, any>;
  meta: Record<string, any>;
  inputTokens: number;
  outputTokens: number;
  createdAt: number;
  updatedAt: number;
}

export interface CacheProbe {
  verified: boolean;
  format: string;
  firstWrite: number;
  secondRead: number;
  hitRate: number;
  at: number;
  error?: string;
}

// ---------- Phase 2: trackers ----------

export type Tier = "spot" | "peri" | "off";

export interface TrackerCharacter {
  id: string;
  name: string;
  aliases: string[];
  isUser: boolean;
  isMain: boolean;
  firstSeq: number;
  lastSeq: number;
  tier?: Tier;
  activity?: string;
  place?: string;
  mood?: { name: string; v?: number; a?: number; d?: number; prev?: string; seq: number };
  meters: Partial<Record<"health" | "fatigue" | "hunger" | "thirst" | "pain" | "intox" | "composure" | "arousal" | "stress", number>>;
  flags: string[];
  injuries: { where: string; severity: 1 | 2 | 3 | 4; treated: boolean; since: number | null; worst: number }[];
  conditions: { kind: string; text: string; since: number | null; until: number | null }[];
  look?: string;
  traits: { kind: string; text: string; by: "user" | "model" | "card"; seq: number }[];
  drives: { want?: string; fear?: string; need?: string; tactic?: string };
  mask?: { shown?: string; felt?: string; tell?: string };
  thoughts?: { text: string; seq: number };
  journal: { text: string; seq: number; at: string | null }[];
  dead?: boolean;
  stamina: string;
}

export interface TrackerBond {
  from: string;
  to: string;
  axes: Partial<Record<string, number>>;
  label?: string;
  tags: string[];
  history: { axis: string; from: number; to: number; delta: number; cause?: string; seq: number }[];
}

export interface TrackerState {
  time: { minutes: number; form: "date" | "day" } | null;
  weather: { now: string; prev?: string; seq: number } | null;
  /** An event under way, in the model's words (docs/25 §4.2). */
  occasion?: { now: string; seq: number } | null;
  place: string[];
  sceneNo: number;
  sceneTitle?: string;
  mode?: string;
  chars: Record<string, TrackerCharacter>;
  bonds: Record<string, TrackerBond>;
  ladders: Record<string, { from: string; to: string; tier: number; evidence?: string; seq: number; history: { tier: number; evidence?: string; seq: number }[] }>;
  facts: Record<string, { key: string; statement: string; truth: string; secret?: { keepers: string[]; from: string[]; out?: { seq: number; how?: string } }; stances: Record<string, { status: string; route?: string; seq: number; set?: boolean }>; firstSeq: number; lastSeq: number }>;
  items: Record<string, { id: string; name: string; holder?: string; owner?: string; where?: string; condition?: string; gone?: boolean; gift?: string; custody: { from?: string; to?: string; how?: string; seq: number }[]; lastSeq: number }>;
  threads: Record<string, { id: string; title: string; kind?: string; status: "open" | "stalled" | "resolved"; latest?: string; blocker?: string; openedSeq: number; lastSeq: number; history: { op: string; detail?: string; seq: number }[] }>;
  obligations: Record<string, { id: string; kind: "owe" | "promise"; who: string; whom?: string; what: string; status: string; due?: { minutes: number | null; text: string }; seq: number }>;
  deadlines: Record<string, { id: string; title: string; at: number | null; text: string; done: boolean; seq: number }>;
  plants: Record<string, { id: string; text: string; payoff?: string; seq: number; scene: number; paidSeq?: number }>;
  clues: { id: string; text: string; pointsTo?: string; reliability?: string; seq: number }[];
  gauges: Record<string, { name: string; cur: number; max: number; cause?: string; history: { v: number; seq: number }[] }>;
  clocks: Record<string, { faction: string; name: string; cur: number; max: number; history: { v: number; seq: number }[] }>;
  rep: Record<string, { who: string; group: string; score: number; tags: string[] }>;
  calendar: Record<string, { id: string; title: string; kind: string; when: string; at: number | null; who: string[]; done?: boolean; seq: number }>;
  motifs: Record<string, { id: string; text: string; who?: string; firstSeq: number; lastSeq: number; uses: number }>;
  milestones: { text: string; who: string[]; seq: number; at: string | null }[];
  places: Record<string, { id: string; name: string; path: string[]; visits: number; lastSeq: number }>;
  custom: Record<string, Record<string, unknown>>;
  locks: string[];
  sim: SimState;
  lastSeq: number;
}

export interface TrackerChange {
  kind: string;
  text: string;
  subject?: string;
  reason?: string;
  tone?: "up" | "down" | "due" | "warn";
  path: string;
  from?: unknown;
  to?: unknown;
  flag?: string;
  memory?: boolean;
  source: "model" | "inline" | "user" | "init" | "timeskip" | "engine";
  /** The world off the page: its event (for undo) and what the rules acted on. */
  event?: string;
  why?: string[];
  /** docs/31 1.1: the tracker's line behind a knowledge chip ("wasn't there" takes one person off it). */
  lineId?: string;
  /** The reply's line that made this change (edit it from the reply). */
  line?: string;
}

export interface TemplateField {
  key: string;
  label: string;
  type: "text" | "longtext" | "number" | "meter" | "enum" | "tags" | "boolean" | "datetime" | "duration" | "entity" | "object" | "table";
  hint?: string;
  options?: string[];
  min?: number;
  max?: number;
  visibility?: "prompt" | "ui" | "hidden";
  hud?: boolean;
  spoiler?: boolean;
  memory?: boolean;
  maxDelta?: number;
  fields?: TemplateField[];
  keyField?: string;
}

export interface TrackerTemplate {
  id: string;
  key: string;
  name: string;
  description: string;
  schema: { fields: TemplateField[] };
  builtin: boolean;
}

export type TrackerSection = "scene" | "cast" | "body" | "bonds" | "romance" | "knowledge" | "items" | "threads" | "stakes" | "calendar" | "motifs" | "persona" | "custom" | "world";

export interface TrackerConfig {
  mode: "helper" | "inline" | "off";
  cadence: "every" | "everyN" | "scene" | "manual";
  everyN: number;
  sections: Record<TrackerSection, boolean>;
  templates: string[];
  romance: "off" | "slow" | "measured" | "fast" | "established";
  sealed: boolean;
  strictness: "strict" | "lenient";
  limits: boolean;
  budget: number;
  quietAfter: number;
  nudges: boolean;
  calendar: "gregorian" | "westeros" | `custom:${string}`;
  season: string;
  /** Settings the chat's preset decides through its Persona and Romance pace controls. */
  dialed?: ("sealed" | "romance")[];
}

export interface CastProfile {
  name: string;
  description?: string;
  voice?: string;
  pinned?: boolean;
  avatarId?: string | null;
  stamina?: string;
  color?: string;
  standing?: string;
  where?: string;
  base?: string;
  routine?: string;
  role?: string;
  out?: boolean;
}

/** A group of the cast (a house, a crew, a guild), with its people by name. */
export type GroupKind = "family" | "household" | "circle" | "organisation" | "side";

export interface CastFaction {
  id: string;
  name: string;
  description?: string;
  color?: string;
  members: { name: string; role?: string }[];
  aliases?: string[];
  kind?: GroupKind;
  source?: "you" | "story" | "lore" | "engine";
}

/** docs/30 Part 1: a faction as the Story page shows it (yours, or one Mea found). */
export interface FactionView {
  key: string;
  id: string | null;
  name: string;
  aliases: string[];
  kind: GroupKind;
  description?: string;
  color?: string;
  source: "you" | "lore" | "story" | "engine";
  found: boolean;
  seen: boolean;
  members: { name: string; role?: string; since: number; left?: number; dead: boolean; why?: string }[];
  facts: { text: string; seq: number; members: string[] }[];
  anchor?: string;
  standing: { clocks: { name: string; cur: number; max: number }[]; rep: { who: string; score: number }[]; relations: { with: string; score: number }[] };
  mentions: number;
  prose: number;
  firstSeq: number;
  lastSeq: number;
}

export interface GroupCandidate {
  key: string;
  name: string;
  kind: GroupKind;
  members: string[];
  mentions: number;
  prose: number;
  firstSeq: number;
  lastSeq: number;
}

export interface FactionBook {
  mode: "auto" | "ask" | "off";
  factions: FactionView[];
  suggested: GroupCandidate[];
}

export interface StoryWhen {
  calendar: "gregorian" | "westeros" | `custom:${string}`;
  form: "date" | "day";
  label: string;
  date: string;
  time: string;
  short: string;
  hour: number;
  period: string;
  weekday: string | null;
  day: number | null;
  month: number | null;
  monthName: string | null;
  year: number | null;
  season: string | null;
}

export interface TrackersResponse {
  state: TrackerState;
  time: string | null;
  when: StoryWhen | null;
  hud: string;
  config: TrackerConfig;
  templates: TrackerTemplate[];
  userName: string;
  mainName: string;
  profiles: Record<string, CastProfile>;
  hasBase: boolean;
  running: boolean;
  maxSeq?: number;
  /** Your "This place is…" corrections, by place name. */
  placeKinds?: Record<string, string>;
  /** Your "This house is…" corrections, by house. */
  houseStyles?: Record<string, string>;
  /** Your "This keep is…" corrections, by castle. */
  keepStyles?: Record<string, KeepStyle>;
}

/** What a castle is built of, and the colours of its cloth (hex). */
export interface KeepStyle {
  masonry: string;
  banners?: [string, string];
}

export interface CastPerson {
  key: string;
  id: string;
  name: string;
  aliases: string[];
  /** docs/30 3.1: a passing face ("woman in brown cardigan"): a line under People, not a card. */
  passing?: boolean;
  /** Everything the trackers hold about them (null for someone you added who hasn't appeared). */
  char: TrackerCharacter | null;
  isMain: boolean;
  present: boolean;
  dead: boolean;
  mood: string | null;
  place: string | null;
  activity: string | null;
  look: string | null;
  traits: string[];
  wants: string | null;
  items: string[];
  regard: { label: string | null; axes: Record<string, number> } | null;
  lastSeq: number;
  firstSeq: number;
  profile: CastProfile | null;
}

// ---------- Phase 2: the world off the page ----------

export type ArcKind =
  | "pursuit" | "scheme" | "rivalry" | "revenge" | "courtship" | "rift" | "reconcile" | "debt" | "secret" | "decline" | "recovery"
  | "investigation" | "threat" | "return" | "duty" | "ambition" | "protect" | "life" | "loss" | "faction";
export type ArcStage = "hook" | "rising" | "reversal" | "crisis" | "climax" | "aftermath";

export interface ArcBeat {
  at: number;
  roll: [number, number];
  mod: number;
  why: string[];
  result: "win" | "cost" | "loss";
  stage: ArcStage;
  twist?: string;
  text: string;
  told: "template" | "model";
  /** The player called this outcome. */
  forced?: ArcForce;
  /** What set it off elsewhere: "Joss's revenge", 'the thread "Lost locket"'. */
  answers?: string;
  /** The story showed this on the page; no dice were rolled. */
  page?: boolean;
  seq: number;
}

/** The player's call on a subplot's next beat. */
export type ArcForce = "win" | "cost" | "loss" | "twist" | "reversal";

export interface Arc {
  id: string;
  kind: ArcKind;
  lead: string;
  leadName: string;
  cast: string[];
  target?: string;
  premise: string;
  want: string;
  fear: string;
  grounds: string[];
  secrecy: "public" | "private" | "secret";
  clock: { cur: number; max: number };
  tally: { win: number; cost: number; loss: number };
  heat: number;
  stage: ArcStage;
  beats: ArcBeat[];
  nextAt: number;
  status: "running" | "held" | "crossed" | "resolved" | "dropped" | "fate";
  by: "engine" | "player";
  locked?: boolean;
  push?: boolean;
  bringIn?: boolean;
  /** A call on the next beat, waiting for it to land. */
  force?: ArcForce | null;
  foreshadowed?: boolean;
  place?: string[];
  ending?: { result: string; text: string; at: number; seq: number };
  fate?: { result: string; text: string; at: number };
  createdAt: number;
}

export interface Arrival {
  id: string;
  arc?: string;
  route: "carrier" | "signal" | "ambient" | "trace" | "entrance" | "omen";
  text: string;
  carrier?: string;
  to?: string;
  place?: string[];
  medium?: string;
  at: number;
  until: number | null;
  status: "pending" | "offered" | "used" | "expired";
  offers: number;
  maxOffers: number;
}

export interface SimProposal {
  id: string;
  kind: ArcKind;
  lead: string;
  leadName: string;
  cast: string[];
  premise: string;
  want: string;
  fear: string;
  grounds: string[];
  secrecy: string;
  why: string;
  at: number;
}

export interface SimState {
  lastTickAt: number | null;
  tension: { at: number; value: number; target: number }[];
  arcs: Record<string, Arc>;
  arrivals: Record<string, Arrival>;
  proposals: Record<string, SimProposal>;
  news: { at: number; fact: string; statement: string; from: string; to: string; medium: string; distorted?: string }[];
  incidents: { at: number; text: string; place?: string[] }[];
  ticks: number;
}

export interface WorldConfig {
  mode: "off" | "quiet" | "living" | "restless";
  director: "steady" | "rising" | "chaotic" | "gentle";
  telling: "model" | "engine";
  seeding: "auto" | "ask" | "off";
  fates: "page" | "ask" | "allow";
  /** docs/21 5.3: news off the page travels on its own, waits for your word, or doesn't travel. */
  news: "auto" | "ask" | "off";
  view: "director" | "surprise";
  climate: string;
  latitude: number;
  /** The climate comes from the story, not a setting. */
  climateAuto?: boolean;
  tech: "modern" | "historic" | "fantasy" | "future";
  genres: string[];
  step: number;
}

export interface WorldPerson {
  id: string;
  name: string;
  ring: "onstage" | "offstage" | "unmet";
  /** story: in the story's records; cast: a profile you added; lore: only a lorebook entry. */
  source: "story" | "cast" | "lore";
  role: string | null;
  description: string | null;
  standing: string;
  where: string | null;
  reach: string;
  travel: number | null;
  /** docs/21 Part 3: what they are to each other, whether they're in touch now, and where that came from. */
  ties: { id: string; name: string; strength: number; type: "close" | "friend" | "knows" | "knowsOf" | "past" | "enemy"; inTouch: boolean; by: WorldBasis }[];
  flag: string | null;
  /** docs/21 Part 2: where their standing and place came from, and the lore's words when the sheet decided. */
  basis: { standing: WorldBasis; where: WorldBasis; quote?: string };
  arcs: string[];
}
export type WorldBasis = "you" | "story" | "lore" | "guess" | "none";

/** How a live subplot is tied to the others: each tied subplot's latest step, which way it pulls, and what stands. */
export interface ArcTies {
  ties: { id: string; leadName: string; kind: string; stance: "for" | "against" | "shared"; dir: "theirs" | "mine" | "target" | null; person: string; ending: boolean; fresh: boolean; text: string; at: number; pull: string; mod: number }[];
  stands: { text: string; leadName: string; kind: string; at: number }[];
  pull: { mod: number; why: string[] } | null;
}

export interface WorldViewData {
  config: WorldConfig;
  personalities: Record<string, { label: string; about: string }>;
  modes: string[];
  kinds: Record<string, { label: string; clock: number; hostile: boolean }>;
  time: string | null;
  sky: { line: string; doubt?: string | null; weather: { text: string; tempC: number; level: number }; season: string; sunrise: string | null; sunset: string | null; moon: string; forecast: { minutes: number; text: string; tempC: number }[] } | null;
  arcs: (Arc & ArcTies)[];
  arrivals: Arrival[];
  proposals: SimProposal[];
  /** News waiting for your word, with why the world would pass it on. */
  newsAsk: { id: string; hop: SimState["news"][number]; op: { why?: string[] }; at: number }[];
  news: SimState["news"];
  incidents: SimState["incidents"];
  tension: SimState["tension"];
  lastTickAt: string | null;
  ticks: number;
  people: WorldPerson[];
  /** People off the page the engine is guessing about, and people whose lore hasn't been read yet. */
  guessing: number;
  toRead: number;
  /** Names two people in the story's records share: probably one person, written twice. */
  twins: string[];
  town: string;
  /** The groups the story knows (faction clocks, stances, the lore), which can be given a story too. */
  factions: string[];
}

export interface GuidanceChip {
  id: string;
  name: string;
  text: string;
  mode: "once" | "persistent";
  auto?: { characterIds?: string[]; when?: string };
}

export interface SearchResult {
  messageId: string;
  chatId: string;
  chatTitle: string;
  characterName: string | null;
  seq: number;
  role: string;
  name: string | null;
  createdAt: number;
  snippet: string;
  match: { start: number; length: number };
}

// ---------- Phase 4: the Lore Studio ----------

export type LoreType = "character" | "location" | "item" | "faction" | "concept" | "event" | "rule";
/** "version": a linked version's own lorebook (docs/14), translated from its original's. */
export type StudioSourceKind = "idea" | "character" | "persona" | "document" | "book" | "version" | "convert";
export type StudioStage = "start" | "questions" | "plan" | "review" | "done";

export interface StudioOptions {
  size: "small" | "medium" | "large" | "complete";
  length: "lean" | "standard" | "rich";
  types: LoreType[];
  /** docs/17: how many of each kind the plan aims for (empty: the planner decides). */
  mix: Partial<Record<string, MixLevel>>;
  /** The recipe the mix came from ("" once changed). */
  recipe: string;
  tone: string;
  style: string;
  secrets: boolean;
  faithful: boolean;
  overview: boolean;
  /** The profile this studio uses (unset: Settings › Routing). */
  profileId?: string | null;
  /** A converted book: each kind's place in the prompt (Mea's), or where the other app put it. */
  placement?: "mea" | "original";
}

/** What a lorebook file would convert to, before a draft is made. */
export interface ConvertPreview {
  format: string;
  label: string;
  name: string;
  count: number;
  entries: { title: string; kind: string | null; keys: number; words: number; folder: string }[];
}

export type MixLevel = "few" | "each" | "all";
export interface StudioRecipe {
  id: string;
  label: string;
  blurb: string;
  mix: Partial<Record<string, MixLevel>>;
}
/** docs/17: what the mix asks for that the plan lacks (a person's missing voice, a timeline boundary). */
export interface KindGap {
  kind: string;
  about: string[];
  label: string;
}

export interface StudioEntry {
  content: string;
  keys: string[];
  aliases: string[];
  essentials: string;
  secrets: { text: string; knownBy: string[] }[];
  /** docs/17: the kind's parts (a voice's sample lines, a mystery's clues). */
  parts?: Record<string, string | string[]>;
}

export interface StudioItem {
  id: string;
  title: string;
  type: LoreType | null;
  pitch: string;
  parent: string;
  folder: string;
  source: string;
  constant: boolean;
  keep: boolean;
  status: "planned" | "queued" | "writing" | "drafted" | "error";
  error: string;
  entry: StudioEntry | null;
  previous: StudioEntry | null;
  steer: string;
  savedEntryId: string | null;
  basis: string;
  research: { title: string; url: string; text: string } | null;
  links: { creatorDraftId?: string; characterId?: string; personaId?: string };
  /** I1/I2: the lore category, and whether this writes a new entry or changes / switches off one in the book. */
  category?: string | null;
  action?: "write" | "change" | "off";
  targetEntryId?: string | null;
  /** docs/17: who a satellite is about (item ids, "entry:<id>", "card:<id>", or "user"). */
  about?: string[];
  /** A version's entry (docs/14): the original entry it comes from, kept, translated or new. */
  versionSource?: { entryId: string | null; bookId: string | null; from: string; state: "kept" | "changed" | "new"; basis: string; text: string } | null;
}

/** The co-writer (both studios): the conversation, and the changes it proposes. */
export interface ChatTurn {
  role: "user" | "mea";
  text: string;
  at: number;
  sources?: { title: string; url: string }[];
}

/** Canon gathered from the web (the source's wiki, Wikipedia, pasted links), distilled into a brief. */
export interface Research {
  basedOn: string;
  at: number;
  wikis: { name: string; api: string; base: string; kind: string }[];
  sources: { title: string; url: string; kind: string; chars: number }[];
  names: string[];
  brief: string;
}
export interface ProposedChange {
  id: string;
  kind: string;
  target: string;
  label: string;
  before: string;
  after: string;
  steer?: string;
  data?: Record<string, unknown>;
}
export interface Proposal {
  id: string;
  message: string;
  reply: string;
  changes: ProposedChange[];
  at: number;
}

/** Meus in a chat (docs/13-meus.md). */
export interface MeusTurn extends ChatTurn {
  cites?: ArchiveCitation[];
  reads?: string[];
  seq?: number;
  setId?: string;
  handoff?: { card: "character" | "persona"; id: string; name: string; request: string };
}
export interface MeusSet {
  id: string;
  at: number;
  labels: string[];
  failed: string[];
  undone: boolean;
}
export interface MeusView {
  turns: MeusTurn[];
  proposal: Proposal | null;
  sets: MeusSet[];
  header: { seq: number; time: string | null; place: string | null } | null;
  autoApply: boolean;
  auto?: boolean;
}

export interface CensusEntry {
  name: string;
  type: LoreType | null;
  tier: "core" | "supporting" | "minor";
  note: string;
}

export interface CritiqueIssue {
  id: string;
  kind: string;
  items: string[];
  problem: string;
  fix: string;
  add: { title: string; type: LoreType | null; pitch: string; kind?: string | null; about?: string[] } | null;
}

export interface StudioDraft {
  id: string;
  title: string;
  stage: StudioStage;
  source: { kind: StudioSourceKind; text: string; refId: string | null; refName: string; fileName: string };
  options: StudioOptions;
  readback: { understood: string; missing: string[] } | null;
  questions: { id: string; q: string; why: string; answer: string; suggestions: string[] }[];
  directions: { title: string; pitch: string }[];
  expansion: Expansion | null;
  overview: string;
  items: StudioItem[];
  targetBookId: string | null;
  links: { type: "global" | "character" | "persona" | "chat"; id: string }[];
  committedBookId: string | null;
  consistency: { items: string[]; problem: string; fix: string }[] | null;
  basedOn: string;
  census: CensusEntry[] | null;
  critique: CritiqueIssue[] | null;
  /** docs/17, 7.2: what the last plan left out, and why. */
  planNotes?: string[];
  chat: ChatTurn[];
  proposal: Proposal | null;
  research: Research | null;
  /** A version's lore draft (docs/14): whose version, from whom, and the two books it saves into. */
  version?: { kind: "character" | "persona"; id: string; name: string; originId: string; originName: string; plan: VariantPlan; companionBookId: string | null; worldBookId: string | null } | null;
  /** A converted lorebook: the format it came from. */
  convert?: { format: string; label: string; description: string } | null;
  createdAt: number;
  updatedAt: number;
}

export interface StudioDraftSummary {
  id: string;
  title: string;
  stage: StudioStage;
  kind: StudioSourceKind;
  refName: string;
  items: number;
  drafted: number;
  writing: number;
  committedBookId: string | null;
  updatedAt: number;
}

export interface StudioIssue {
  kind: string;
  severity: "info" | "warn";
  message: string;
}

export interface StudioReview {
  issues: Record<string, StudioIssue[]>;
  tokens: Record<string, number>;
  /** Entries written before their sources changed, with what changed. */
  stale: Record<string, string[]>;
  cost: { entries: number; totalTokens: number; alwaysOnTokens: number; averageTokens: number };
  /** docs/17, 6.3: the cost by shelf ("other" for entries with no kind); the overview counts as ground truth. */
  shelves?: { shelf: string; entries: number; tokens: number; alwaysOnTokens: number }[];
}

// ---------- Phase 4: expand my idea, the character and persona creator ----------

export interface ExpansionSection {
  id: string;
  heading: string;
  text: string;
}

export interface Expansion {
  sections: ExpansionSection[];
  use: boolean;
  steer: string;
}

export interface ExpansionPatch {
  sections?: { id: string; heading?: string; text?: string }[];
  use?: boolean;
  remove?: string[];
}

export type CreatorKind = "character" | "persona";
/** A version (docs/14) also has a map step between its questions and its bible. */
export type CreatorStage = "idea" | "questions" | "map" | "bible" | "write" | "done";

export type MapRowType = "self" | "person" | "place" | "group" | "thing" | "event" | "idea";
export type MapRowState = "open" | "kept" | "changed" | "dropped" | "new";

/** One row of a version's map: what something from the original becomes in the version. */
export interface MapRow {
  id: string;
  type: MapRowType;
  from: string;
  to: string;
  state: MapRowState;
  note: string;
  source: "card" | "lore" | "you" | "mea";
}

/** A version draft's plan (docs/14): its original, premise, what stays true, and the map. */
export interface VariantPlan {
  originKind: "character" | "persona";
  originId: string;
  originName: string;
  kind: VersionKind;
  label: string;
  premise: string;
  anchors: { id: string; text: string; kept: boolean; from: "mea" | "you" }[];
  map: MapRow[];
  mapBuilt: boolean;
  originBible: { key: string; label: string; text: string }[] | null;
  marks: Record<string, "kept" | "changed" | "new">;
  directions: string[];
  /** The universe it joins (part 4); saving joins it, or makes one for this version. */
  universeId: string | null;
}

/** An original name that slipped into a version's bible or fields. */
export interface VariantLeak {
  term: string;
  to: string;
  state: "changed" | "dropped";
  where: "bible" | "field";
  key: string;
  label: string;
}

export interface CreatorOptions {
  pov: "first" | "second" | "third";
  tense: "present" | "past";
  length: "lean" | "standard" | "rich";
  tone: string;
  style: string;
  mode: "companion" | "narrator";
  greetings: number;
  format: "prose" | "tagged";
  autoCheck: boolean;
  depthBook: boolean;
  rulesBook: boolean;
}

/** A pass/fail check with named criteria (the bible, a field, a depth entry, a profile). */
export interface GateVerdict {
  passed: boolean;
  criteria: { key: string; label: string; passed: boolean; note: string }[];
  summary: string;
}

export interface CardField {
  key: string;
  label: string;
  value: string;
  status: "empty" | "queued" | "writing" | "done" | "error";
  error: string;
  previous: string | null;
  steer: string;
  basis: string;
  gate?: GateVerdict | null;
  revised?: boolean;
  accepted?: boolean;
  edited?: boolean;
}

export type FactSource = "idea" | "typed" | "picked" | "extended";

export interface CreatorFact {
  id: string;
  section: string;
  text: string;
  source: FactSource;
  qid?: string;
}

export interface Direction {
  caption: string;
  text: string;
}

export interface CreatorQuestion {
  id: string;
  q: string;
  why: string;
  answer: string;
  suggestions: string[];
  section: string;
  source: FactSource;
  directions: Direction[];
  shown: string[];
  skipped: boolean;
}

/** What the interview will do about a bible section. */
export interface PlanItem {
  key: string;
  label: string;
  status: "covered" | "ask" | "mixed" | "write";
  impact: "critical" | "high" | "medium" | "low";
  you?: string;
  mea?: string;
  claimed: boolean;
  detected: boolean;
  note: string;
}

export interface DepthEntry {
  id: string;
  title: string;
  content: string;
  keys: string[];
  from: "answer" | "bible" | "you";
  qid?: string;
  gate?: GateVerdict | null;
  entryId?: string;
  /** docs/17, 7.3: what it is (history, reaction, belief, secret, moment, relationship), and a secret's truth. */
  kind?: string | null;
  truth?: string;
}

export interface CreatorDraft {
  id: string;
  kind: CreatorKind;
  name: string;
  stage: CreatorStage;
  idea: string;
  expansion: Expansion | null;
  options: CreatorOptions;
  worldBookIds: string[];
  loreDraftId: string | null;
  origin: { loreDraftId?: string; loreItemId?: string; fromDraftId?: string; copyOf?: string; versionOf?: { id: string; kind: VersionKind | null; label: string }; fromEntry?: { bookId: string; entryId: string }; personId?: string } | null;
  baseId: string | null;
  /** A version of an existing card or persona (docs/14), with what the server works out from it. */
  variant?: VariantPlan | null;
  leaks?: VariantLeak[];
  marks?: Record<string, "kept" | "changed" | "new">;
  fieldPlan?: { keep: string[]; rewrite: string[] } | null;
  readback: { understood: string; missing: string[]; gaps?: { section: string; note: string }[] } | null;
  questions: CreatorQuestion[];
  bible: { key: string; label: string; text: string; origin?: "yours" | "mea" | "guess" }[];
  bibleCheck: { section: string; problem: string; fix: string }[] | null;
  bibleGate: GateVerdict | null;
  brief: string;
  links: { from: string; to: string; relation: string }[];
  fields: CardField[];
  modeHint: { mode: CreatorOptions["mode"]; why: string } | null;
  facts: CreatorFact[];
  claims: string[];
  optional: string[];
  detected: string[];
  taste: string[];
  editedSections: string[];
  interviewDone: boolean;
  depth: DepthEntry[];
  depthBookId: string | null;
  rulesBookId: string | null;
  counterpart: { draftId: string | null; characterId: string | null; name: string; text: string } | null;
  pairing: { register: string; text: string; appliedTo: string | null } | null;
  /** What the interview will do about each section (from the server). */
  plan?: PlanItem[];
  savedId: string | null;
  companionLoreDraftId: string | null;
  basedOn: string;
  fieldCheck: { id: string; field: string; problem: string; fix: string }[] | null;
  chat: ChatTurn[];
  proposal: Proposal | null;
  research: Research | null;
  /** The read-back thinks the material describes the other kind (a persona written as a card, or the reverse). */
  kindHint?: { kind: CreatorKind; why: string } | null;
  kindSure?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CreatorDraftSummary {
  id: string;
  kind: CreatorKind;
  name: string;
  stage: CreatorStage;
  written: number;
  fields: number;
  writing: number;
  savedId: string | null;
  updatedAt: number;
}

export interface CreatorReview {
  issues: Record<string, StudioIssue[]>;
  tokens: Record<string, number>;
  stale: Record<string, string[]>;
  cost: { permanent: number; greeting: number; examples: number };
}

/** The planner's notebook (server/src/steer/planbook.ts): how each plan turned out. */
export interface PlanStats {
  n: number;
  /** Share kept on the first take and left as written (0–1). */
  firstTry: number | null;
  /** Extra takes per reply. */
  swipes: number | null;
  /** Continuity slips per 100 replies. */
  slips: number | null;
  /** Share with a readable plan (0–1). */
  planned: number | null;
}
export interface PlanTrendPoint extends PlanStats {
  fromSeq: number;
  toSeq: number;
}
export interface Planbook {
  scope: "chat" | "model";
  model: string | null;
  all: PlanStats;
  recent: PlanStats;
  earlier: PlanStats;
  trend: PlanTrendPoint[];
  byTier: Partial<Record<"Routine" | "Charged" | "Pivotal", PlanStats>>;
  byHow: Partial<Record<string, PlanStats>>;
  slipKinds: { kind: string; count: number }[];
}

// ---------- growing a lorebook ----------

export interface PersonAnswer {
  id: string;
  q: string;
  why: string;
  answer: string;
  source: FactSource;
  directions: Direction[];
  shown: string[];
}

/** Someone in a world's roster: a name, an extra (a few lines), named (a voiced profile), or promoted to a card. */
export interface LorePerson {
  id: string;
  bookId: string;
  name: string;
  hook: string;
  origin: "proposed" | "manual" | "interview";
  tier: "unfleshed" | "extra" | "named";
  interview: PersonAnswer[];
  entryId: string | null;
  creatorDraftId: string | null;
  characterId: string | null;
  gate: GateVerdict | null;
  createdAt: number;
  updatedAt: number;
}

export interface EnrichRun {
  bookId: string;
  state: "running" | "stopped" | "done";
  items: { entryId: string; title: string; status: "pending" | "working" | "enriched" | "kept" | "error" | "restored"; why: string; original: string }[];
  startedAt: number;
}

export interface WorldAgency {
  enabled: boolean;
  agenda: string;
  holds: string[];
}

export interface CreatorTuning {
  writeTemp: number | null;
  judgeTemp: number | null;
  deepenCap: number | null;
  peopleCount: number | null;
  namedTarget: number | null;
}
