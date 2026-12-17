import { emptySim, type SimState } from "../sim/types";

/**
 * The story world the trackers keep (TRK-16…22), modelled on ALMANAC's ledger state.
 * It is rebuilt by folding events in message order, so any message's state can be recomputed
 * and swipes, edits and deletes never corrupt it (TRK-04).
 */

export type OpName =
  | "clock" | "wx" | "at" | "scene" | "occasion" | "mode" | "cast" | "mood" | "body" | "look" | "trait" | "drive" | "mask" | "think" | "journal" | "dead"
  | "bond" | "ladder" | "know" | "secret" | "reveal" | "item" | "thread" | "owe" | "promise" | "deadline" | "plant" | "payoff" | "clue"
  | "gauge" | "clockf" | "rep" | "event" | "plan" | "motif" | "milestone" | "beat" | "loop" | "set" | "lock" | "unset" | "rename" | "merge" | "edit"
  // B2: a secret's exposure clock (written by the engine and by you, never by the model)
  | "expose"
  // E1: a character's hidden pressure (the engine and you, never the model)
  | "pressure"
  // E2: whose room a place is, and what they keep where
  | "room" | "keeps"
  // docs/30 0.4: what a place looks like now ("place Kitchen › Fridge door: league standings in marker")
  | "place"
  // docs/30 1.5: who's in a group ("member Scoobies: + Dawn | junior")
  | "member"
  // docs/30 2.4: where someone lives ("lives Dawn: Sunnydale › Summers Residence", "lives Anya: - Xander's apartment")
  | "lives"
  // engine-only: the world off the page (sim/types.ts)
  | "sim";

export type EventSource = "model" | "inline" | "user" | "init" | "timeskip" | "engine" | "memory";

/** One parsed ledger line. */
export interface Op {
  op: OpName;
  subject?: string;
  object?: string;
  args: Record<string, any>;
  cause?: string;
  /** The world off the page: the evidence the rules acted on ("tie: …", "place: …"), for the chip. */
  why?: string[];
  raw: string;
}

/** "Day 3 21:40" or a calendar date, as minutes (see clock.ts). */
export interface Moment {
  minutes: number;
  form: "date" | "day";
}

export type Tier = "spot" | "peri" | "off";
export const METERS = ["health", "fatigue", "hunger", "thirst", "pain", "intox", "composure", "arousal", "stress"] as const;
export type Meter = (typeof METERS)[number];

export interface Injury {
  where: string;
  /** 1 scratch · 2 wound · 3 serious · 4 critical */
  severity: 1 | 2 | 3 | 4;
  treated: boolean;
  /** Minutes on the clock when it happened or last stepped down. */
  since: number | null;
  worst: 1 | 2 | 3 | 4;
  note?: string;
}

export interface Condition {
  kind: string;
  text: string;
  since: number | null;
  /** When it should be over (minutes); null: only the story ends it. */
  until: number | null;
}

export type TraitKind = "eyes" | "hair" | "height" | "build" | "skin" | "face" | "scar" | "mark" | "voice" | "age" | "other";
export interface Trait {
  kind: TraitKind;
  text: string;
  by: "user" | "model" | "card";
  seq: number;
}

export interface Character {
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
  meters: Partial<Record<Meter, number>>;
  flags: string[];
  injuries: Injury[];
  conditions: Condition[];
  look?: string;
  /** docs/33 Part 5: the message the look was written at, so a later scene doesn't inherit it. */
  lookSeq?: number;
  /** docs/33 Part 5: the message the body meters were last written at. */
  bodySeq?: number;
  traits: Trait[];
  drives: { want?: string; fear?: string; need?: string; tactic?: string };
  mask?: { shown?: string; felt?: string; tell?: string };
  thoughts?: { text: string; seq: number };
  journal: { text: string; seq: number; at: string | null }[];
  dead?: boolean;
  /** How fast needs build and recover (stamina.ts). */
  stamina: string;
  /** Last clock reading drift was applied at. */
  driftAt?: number | null;
  /** E1: what they carry and haven't told anyone. */
  pressure?: Pressure;
  /** docs/30 3.1: in how many scenes they've been, and the last one (a passing face is promoted at three). */
  scenes?: number;
  lastScene?: number;
}

/** E1: a hidden pressure: drawn (from the deck or from what the story says), yours, or locked. */
export interface Pressure {
  text: string;
  /** hidden → growing → cracking (it nearly shows) → resolved; "head": the next scene tests it. */
  stage: "hidden" | "growing" | "cracking" | "head" | "resolved";
  by: "deck" | "grounded" | "you";
  locked?: boolean;
  /** The scene it last moved in (it grows over scenes, not replies). */
  scene: number;
  seq: number;
  /** How many times it was drawn (Redraw rolls the next one). */
  draws: number;
  history: { stage: string; text?: string; seq: number }[];
}

export const BIPOLAR_AXES = ["trust", "affection", "respect", "comfort"] as const;
export const UNIPOLAR_AXES = ["familiarity", "attraction", "fear", "worry", "resentment", "obligation", "rivalry"] as const;
export const AXES = [...BIPOLAR_AXES, ...UNIPOLAR_AXES] as const;
export type Axis = (typeof AXES)[number];
/** How an axis reads in words where its name alone is ambiguous: fear OF them (a threat) vs fear FOR them (they might come to harm). */
export const AXIS_WORDS: Partial<Record<Axis, string>> = { fear: "fear of them", worry: "worry for them" };

export interface BondMove {
  axis: Axis;
  from: number;
  to: number;
  delta: number;
  cause?: string;
  seq: number;
}

export interface Bond {
  from: string;
  to: string;
  axes: Partial<Record<Axis, number>>;
  label?: string;
  tags: string[];
  history: BondMove[];
}

export const LADDER = ["Strangers", "Aware", "Interested", "Charged", "Tested", "Spoken", "Together", "Established"];

/** The kinds of talk a social scene can name (docs/23 §4): each has its own line in the preset. */
export const TALKS = ["confrontation", "apology", "confession", "breakup", "request", "interrogation"] as const;
export type Talk = (typeof TALKS)[number];

export interface Ladder {
  from: string;
  to: string;
  tier: number;
  evidence?: string;
  seq: number;
  scene: number;
  history: { tier: number; evidence?: string; seq: number }[];
}

/** heard (docs/21 5.1): news that reached them off the page, not yet shown on it; a maybe, never a certainty. */
export type KnowStatus = "knows" | "believes" | "suspects" | "doubts" | "wrong" | "unaware" | "heard";
export type Truth = "true" | "false" | "partial" | "unknown";

export interface Fact {
  key: string;
  statement: string;
  truth: Truth;
  /** `everyone`: kept from all but the keepers, so whoever turns up later goes into `from` too. `groups` (docs/30 1.3): kept from a group, so whoever joins it later is kept from it too. */
  secret?: {
    keepers: string[];
    from: string[];
    everyone?: boolean;
    groups?: string[];
    /** docs/35 7.1: everyone it was kept from found out. It came out at this message; nothing more is checked or clocked. */
    out?: { seq: number; how?: string };
    /**
     * docs/35 7.2: how long each person it's kept from has been around the people it's about:
     * messages in the same scene, and scenes shared. Being there is how "she's alive" gets out.
     */
    together?: Record<string, { msgs: number; lastSeq: number; scenes: number; lastScene: number }>;
    /** docs/35 7.3: a line said this person learned something like it, in other words. Asked, not assumed. */
    maybe?: Record<string, { seq: number; said: string }>;
  };
  stances: Record<string, { status: KnowStatus; route?: string; seq: number; set?: boolean }>;
  revealed: { to: string[]; seq: number; how?: string }[];
  /** docs/21 4.3: who it's about (character ids), read once with the cast in hand. */
  about?: string[];
  firstSeq: number;
  lastSeq: number;
}

/** B2: how close a secret is to coming out (0–6), and who is closest to finding out, and why. */
export interface Exposure {
  cur: number;
  max: number;
  history: { delta: number; v: number; why?: string; who?: string; seq: number }[];
  /** Per character id: how much has pointed them at it, and the reasons. */
  near: Record<string, { score: number; why: string[] }>;
}

export interface Item {
  id: string;
  name: string;
  holder?: string;
  /** docs/30 2.2: the place it's at, in the tree (a key of `places`), when the holder is a place: "at counter" in the Summers kitchen. */
  placeId?: string;
  owner?: string;
  where?: string;
  condition?: string;
  gone?: boolean;
  gift?: string;
  /** E2: the seq a gift was lost at (until it turns up again). */
  lostGift?: number;
  /** Who held it, and (E2) where the story was and when, for the object's history. */
  custody: { from?: string; to?: string; how?: string; seq: number; at?: string; time?: number }[];
  lastSeq: number;
}

export type ThreadStatus = "open" | "stalled" | "resolved";
export interface Thread {
  id: string;
  title: string;
  kind?: string;
  status: ThreadStatus;
  latest?: string;
  blocker?: string;
  openedSeq: number;
  lastSeq: number;
  history: { op: string; detail?: string; seq: number }[];
}

export interface Obligation {
  id: string;
  kind: "owe" | "promise";
  who: string;
  whom?: string;
  what: string;
  status: "open" | "due" | "kept" | "broken" | "paid" | "forgiven" | "lapsed" | "excused";
  due?: { minutes: number | null; text: string };
  seq: number;
  /** Story minutes when it was made: the clock never breaks it sooner than its window after that. */
  made?: number;
  /** Kept/broken already moved the bond. */
  felt?: boolean;
  /** E3: a meeting (both there, at this place, in the window). */
  meet?: string;
  /** E3: minutes either side of the time (a meeting) or after it (a promise) before it's broken. */
  window?: number;
  /** E3: 1 minor, 2 (default), 3 vital: how far keeping or breaking it moves the bond. */
  importance?: number;
  /** E3: Mea's own verdict (from presence and the clock), which you can override. */
  auto?: boolean;
  /** E3: what the verdict moved on the bond, so an override can take it back. */
  moves?: { axis: Axis; delta: number }[];
  /** The message its status last changed at. */
  settled?: number;
}

/** docs/22 1.1: something the story expects to happen. Closing it happens once, here. */
export interface Loop {
  /** "L1a2b3", from its first wording (loops.ts). */
  id: string;
  what: string;
  kind: "promise" | "plan" | "errand" | "question";
  status: "open" | "done" | "dropped" | "lapsed";
  opened: number;
  /** The message it really happened at. */
  closed?: number;
  /** The line that closes it. */
  how?: string;
  due?: { minutes: number | null; text: string };
  /** "Tacos every Friday": an instance closes, and the loop stays open. */
  repeats?: boolean;
  /** The last instance of one that repeats. */
  last?: number;
  /** The promise or calendar plan that is this loop. */
  obligation?: string;
  calendar?: string;
  /** Every wording that's known to be this loop. */
  from: string[];
  /** Your word is on it, so no model changes it (docs/19 principle 7). */
  yours?: boolean;
  /** You closed it yourself, because nothing else did (docs/22 5.3). */
  byHand?: boolean;
  /** The message you reopened it at: what closes it again has to come after. */
  reopened?: number;
}

export interface Deadline {
  id: string;
  title: string;
  at: number | null;
  text: string;
  done: boolean;
  seq: number;
}

export interface Plant {
  id: string;
  text: string;
  payoff?: string;
  seq: number;
  scene: number;
  paidSeq?: number;
}

export interface Clue {
  id: string;
  text: string;
  pointsTo?: string;
  reliability?: string;
  seq: number;
}

export interface Gauge {
  name: string;
  cur: number;
  max: number;
  cause?: string;
  history: { v: number; seq: number }[];
}

export interface FactionClock {
  faction: string;
  name: string;
  cur: number;
  max: number;
  history: { v: number; seq: number }[];
}

export interface Reputation {
  who: string;
  group: string;
  score: number;
  tags: string[];
  history: { delta: number; deed?: string; seq: number }[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  kind: "birthday" | "anniversary" | "holiday" | "appointment" | "plan" | "recurring";
  when: string;
  /** For one-off events with a reading on the clock. */
  at: number | null;
  who: string[];
  done?: boolean;
  seq: number;
}

export interface Motif {
  id: string;
  text: string;
  who?: string;
  firstSeq: number;
  lastSeq: number;
  uses: number;
}

export interface Milestone {
  text: string;
  who: string[];
  seq: number;
  at: string | null;
}

export interface Place {
  id: string;
  name: string;
  path: string[];
  visits: number;
  lastSeq: number;
  /** E2: whose it is (a character id) and what kind of place (room, home, shop…). */
  owner?: string;
  /** docs/30 2.4: who lives here now (character ids). A home's household is these people. */
  residents?: string[];
  /** Residents who are a guess from the story (a home named for them, a bedroom of theirs), not a "lives" line. */
  guessed?: string[];
  kind?: string;
  /** E2: the item ids that were here when you last left, for "what's changed since". */
  seen?: string[];
  /**
   * docs/30 0.4 / 2.3: what it looks like, newest last (a `place` line, or a `room` line written about
   * the place). `feature` is what a note is about ("fridge"); a newer note about it makes the older one `past`.
   */
  notes?: { text: string; seq: number; feature?: string; past?: boolean }[];
  /** docs/30 2.1: the place it's in (a place id): Sunnydale › Winters Residence › Kitchen. */
  parent?: string;
  /** Other names it's been written as ("Gabriel's House", "downstairs kitchen"). */
  aliases?: string[];
  /** A home's street ("Revello Drive"), when a path put the street before it. */
  address?: string;
  source?: "story" | "lore" | "card" | "you";
  /** When the scene last left it, for "changed since you were last here". */
  leftSeq?: number;
  /** docs/30 2.6: pinned on the Story page: always kept in mind. */
  pinned?: boolean;
  /** How often each of its names was written: the most written is its name. */
  written?: Record<string, number>;
}

/**
 * docs/30 0.2: a name the tracker wrote where a person goes that isn't one: a place, a group, a
 * faction or a field name. Its lines went to the people it stands for, or nowhere.
 */
export interface NotPerson {
  name: string;
  as: "place" | "group" | "faction" | "field";
  /** Who it stood for, when anyone ("Melissa", "Kara", "Jamie"). */
  members?: string[];
  firstSeq: number;
  lastSeq: number;
  /** How many lines named it. */
  lines: number;
}

/**
 * docs/32 Part 4: a name the tracker wrote that Mea read as someone else (a blend of two names, a
 * misspelling, a name the story never has), or as nobody.
 */
export interface Reread {
  name: string;
  /** Whose lines they became; null when nobody was added. */
  as: string | null;
  firstSeq: number;
  lastSeq: number;
  lines: number;
}

/** docs/30 1.4: what sort of group it is. */
export type GroupKind = "family" | "household" | "circle" | "organisation" | "side";

/** docs/30 1.2: one person in a group, from when (and until when, if they left). */
export interface GroupMember {
  name: string;
  role?: string;
  /** The seq they joined at (0: from the start, or yours on the Story page). */
  since: number;
  /** The seq they left at, when they did. */
  left?: number;
  why?: string;
}

/**
 * docs/30 Part 1: a group the story knows: yours on the Story page, the lore's, or one the story
 * wrote ("Dawn's friends (Melissa, Kara, Jamie)", "member Scoobies: + Dawn"). Who's in it, and what it was told.
 */
export interface Group {
  name: string;
  aliases?: string[];
  kind?: GroupKind;
  /** you: on the Story page; lore: a lore entry; story: the tracker wrote it. */
  source: "you" | "lore" | "story";
  members: GroupMember[];
  /** docs/30 1.3: what was said to the group as a whole, and who was in it then. */
  facts: { text: string; seq: number; members: string[] }[];
  /** The person a possessive name is anchored to ("Dawn's friends": Dawn). */
  anchor?: string;
  firstSeq: number;
  lastSeq: number;
  /** Whether it stands for its people: yours and the lore's always, the story's once adopted (docs/30 1.2). */
  adopted?: boolean;
  /** In how many messages a line named it. */
  mentions: number;
  /** docs/30 2.4: a household's home (a place id): its members are whoever lives there now. */
  home?: string;
}

export interface WorldState {
  time: Moment | null;
  /** When the clock was first set: the story's opening, the "tonight" a card's scenario speaks of. */
  start?: Moment;
  /** `at` (docs/33 Part 13): the story minute it was written at, so the sky moves on from it. */
  weather: { now: string; prev?: string; seq: number; at?: number } | null;
  /** docs/33 Part 13: a `wx` line that was light or mood, not weather; it holds for its scene. */
  light?: { text: string; seq: number };
  /** docs/33 Part 13: the air of a room ("cold off the ice", "sixty-two degrees inside"), true while the scene stays in that place. */
  indoor?: { text: string; seq: number; place: string };
  /** docs/25 §4.2: an event under way, in the model's words ("a royal wedding feast"), and where and when it began, so it ends by itself. */
  occasion?: { now: string; seq: number; at: number | null; root: string } | null;
  place: string[];
  /** docs/30 2.1: the place the scene is in (a key of `places`); `place` is its path. */
  placeId?: string;
  sceneNo: number;
  sceneTitle?: string;
  sceneStartSeq: number;
  mode?: string;
  /** docs/23: what kind of talk a social scene is ("social (apology)"), for the matching scene line. */
  talk?: Talk;
  chars: Record<string, Character>;
  bonds: Record<string, Bond>;
  ladders: Record<string, Ladder>;
  facts: Record<string, Fact>;
  /** B2: exposure clocks, by fact key. */
  exposure: Record<string, Exposure>;
  items: Record<string, Item>;
  threads: Record<string, Thread>;
  obligations: Record<string, Obligation>;
  /** docs/22 1.1: what's open, by id. */
  loops: Record<string, Loop>;
  deadlines: Record<string, Deadline>;
  plants: Record<string, Plant>;
  clues: Clue[];
  gauges: Record<string, Gauge>;
  clocks: Record<string, FactionClock>;
  rep: Record<string, Reputation>;
  calendar: Record<string, CalendarEvent>;
  motifs: Record<string, Motif>;
  milestones: Milestone[];
  /** docs/20 1.1: what happened, one line per reply, stamped with the story time, place and who was there. */
  beats: Beat[];
  /** docs/26 3.1: who was in the scene, each time that changed: who was there for something said long ago. */
  presence?: { seq: number; who: string[] }[];
  places: Record<string, Place>;
  /** docs/30 0.2: names kept off the cast, by lower-case name. */
  notPeople?: Record<string, NotPerson>;
  /** docs/32 Part 4: names read as someone else, by lower-case name. */
  reread?: Record<string, Reread>;
  /** docs/30 Part 1: the story's groups, by key (lower case, without "the"). */
  groups?: Record<string, Group>;
  /** Custom template values (TRK-01): { templateKey: { field: value } }. */
  custom: Record<string, Record<string, unknown>>;
  /** Paths the user locked (TRK-05). */
  locks: string[];
  /** The world off the page: subplots, arrivals, news (sim/). */
  sim: SimState;
  lastSeq: number;
}

/** One change, for the chips under a message (TRK-07) and the timeline (TRK-28). */
export interface Change {
  kind: string;
  /** Short text for the chip: "Trust +1", "21:40 → 23:10", "Harbor → Lighthouse". */
  text: string;
  /** Who or what it's about. */
  subject?: string;
  reason?: string;
  tone?: "up" | "down" | "due" | "warn";
  /** Stable path for locks, history and "when did X change?". */
  path: string;
  from?: unknown;
  to?: unknown;
  /** A note for the detail view: "capped from +3", "flashback". */
  flag?: string;
  /** This change opened a new scene (memory treats it as a scene break). */
  newScene?: boolean;
  memory?: boolean;
  source: EventSource;
  /** The world off the page: the event behind it (so you can undo it) and why the engine did it. */
  event?: string;
  why?: string[];
  /** docs/31 1.1: the tracker's line behind a knowledge chip, so "wasn't there" can take one person off it. */
  lineId?: string;
  /** The reply's line that made this change, so it can be edited or taken out from the reply. */
  line?: string;
}

export interface Verdict {
  raw: string;
  ok: boolean;
  reason?: string;
  /** Accepted with a warning. */
  warn?: string;
}

export function emptyWorld(): WorldState {
  return {
    time: null,
    weather: null,
    occasion: null,
    place: [],
    sceneNo: 1,
    sceneStartSeq: 0,
    chars: {},
    bonds: {},
    ladders: {},
    facts: {},
    exposure: {},
    items: {},
    threads: {},
    obligations: {},
    loops: {},
    deadlines: {},
    plants: {},
    clues: [],
    gauges: {},
    clocks: {},
    rep: {},
    calendar: {},
    motifs: {},
    milestones: [],
    beats: [],
    places: {},
    custom: {},
    locks: [],
    sim: emptySim(),
    lastSeq: 0,
  };
}

/** docs/20 1.1: one reply's events in a line, where and when they happened. */
export interface Beat {
  text: string;
  seq: number;
  /** Story minutes after the reply (null before the clock is set). */
  minutes: number | null;
  form?: "date" | "day";
  place: string[];
  /** Who was in the scene (ids). */
  who: string[];
}
