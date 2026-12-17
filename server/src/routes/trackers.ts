import { Hono } from "hono";
import { stash, stashRestore } from "../services/undo";
import { editReplyLines, replyLines, undoReplyEdit } from "../trackers/replylines";
import { z } from "zod";
import { all, one, parseJson } from "../db/db";
import { badRequest, body, must, notFound } from "../lib/http";
import { belongingsOf, itemsAt } from "../trackers/belongings";
import { currentNotes, PlaceBook } from "../trackers/places";
import { passingFace } from "../trackers/whois";
import { OFFER_AT, placeEntryDraft, placeLore, visitsWithin } from "../lore/placelore";
import { getCharacterRow } from "../services/characters";
import { type ChatSettings, getMessageRow, mustChat, trackerConfigSchema, updateChat } from "../services/chats";
import { enqueue } from "../services/jobs";
import { describeWhen, spanLabel } from "../trackers/calendars";
import { formatStoryTime, parseStoryTime, shortStoryTime } from "../trackers/clock";
import { checkCondition, evalCondition } from "../trackers/condition";
import { hudLine } from "../trackers/note";
import { STARTER_TEMPLATES, templateInput } from "../trackers/schema";
import { newEpisode, timeskip, trackerPrompt, userEdit } from "../trackers/service";
import {
  castFactions,
  castKey,
  castProfiles,
  characterTrackerDefaults,
  clearEvents,
  currentFold,
  deleteCastFaction,
  deleteCastProfile,
  deleteEvent,
  deleteTemplate,
  eventsOf,
  foldAt,
  foldConfigFor,
  getTemplate,
  hasBase,
  invalidate,
  linesToOps,
  listTemplates,
  markHeard,
  markNotThere,
  moveCastProfile,
  placeProfiles,
  saveCastFaction,
  saveCastProfile,
  savePlaceProfile,
  saveTemplate,
  setCharacterTrackerDefaults,
  trackerConfig,
} from "../trackers/store";
import { personName } from "../trackers/fold";
import { stillHere } from "../trackers/stillhere";
import { fixSweep, leaveSweep, reachSweep, undoSweep } from "../trackers/sweep";
import { factionBook, groupsSettings } from "../trackers/factions";
import { groupKey } from "../trackers/groups";
import type { Change, Moment } from "../trackers/types";

export const trackers = new Hono();

const momentText = (t: Moment | null) => (t ? formatStoryTime(t) : null);

function seqOf(chatId: string, messageId?: string | null) {
  if (!messageId) return undefined;
  const m = getMessageRow(messageId);
  if (!m || m.chat_id !== chatId) throw badRequest("That message isn't in this chat");
  return m.seq;
}

/** The story world now, or as of a message (TRK-26, the drawer of an older message). */
trackers.get("/chats/:id/trackers", (c) => {
  const chatId = c.req.param("id");
  const chat = mustChat(chatId);
  const at = c.req.query("at");
  const seq = c.req.query("seq");
  // ?at=<message> or ?seq=<n>: the world as it stood then (the Almanac's rewind).
  const state = at ? foldAt(chatId, { uptoSeq: seqOf(chatId, at) }).state : seq ? foldAt(chatId, { uptoSeq: Number(seq) }).state : currentFold(chatId).result.state;
  const config = trackerConfig(chatId);
  const fc = foldConfigFor(chatId, config);
  const running = Boolean(one("SELECT 1 FROM jobs WHERE chat_id = ? AND kind IN ('tracker.update', 'tracker.init') AND status IN ('queued', 'running')", chatId));
  return c.json({
    state,
    time: momentText(state.time),
    when: state.time ? describeWhen(state.time, config.calendar, config.season) : null,
    hud: hudLine(state, fc.templates, config.calendar),
    config,
    templates: fc.templates,
    userName: fc.userName,
    mainName: fc.mainName,
    profiles: castProfiles(chatId),
    hasBase: hasBase(chatId),
    running,
    // The "This place is…" corrections, so every scene window paints the same place.
    placeKinds: parseJson<ChatSettings>(chat.settings, {}).placeKinds ?? {},
    houseStyles: parseJson<ChatSettings>(chat.settings, {}).houseStyles ?? {},
    keepStyles: parseJson<ChatSettings>(chat.settings, {}).keepStyles ?? {},
    maxSeq: one<{ s: number | null }>("SELECT MAX(seq) AS s FROM messages WHERE chat_id = ? AND deleted_at IS NULL", chatId)?.s ?? 0,
  });
});

/** The prompt block the trackers add, with its lanes (for the inspector and the settings preview). */
trackers.get("/chats/:id/trackers/note", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const p = trackerPrompt(chatId, { kind: "story" });
  return c.json({ note: p.note, inline: p.inline });
});

/** Change chips for every message (TRK-07) and in-story time per message (CHAT-20). */
trackers.get("/chats/:id/trackers/chips", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const fold = currentFold(chatId);
  const cal = trackerConfig(chatId).calendar;
  const times: Record<string, string> = {};
  for (const [id, t] of Object.entries(fold.times)) {
    if (!t) continue;
    const [minutes, form] = t.split(":");
    const moment = { minutes: Number(minutes), form: form as Moment["form"] };
    times[id] = cal === "gregorian" ? shortStoryTime(formatStoryTime(moment)) : describeWhen(moment, cal).short;
  }
  // Clock chips read in the chat's calendar ("21:40 → 23:10" within a day).
  const byMessage: Record<string, Change[]> = {};
  for (const [id, list] of Object.entries(fold.result.changes)) {
    byMessage[id] = list.map((ch) => {
      if (ch.kind !== "clock" || ch.flag) return ch;
      const to = parseStoryTime(ch.to);
      return to ? { ...ch, text: spanLabel(parseStoryTime(ch.from), to, cal) } : ch;
    });
  }
  const issues: Record<string, number> = {};
  return c.json({ byMessage, times, issues });
});

/** One message's ledger: its lines, what each did, and why any was refused. */
trackers.get("/chats/:id/trackers/message/:mid", (c) => {
  const chatId = c.req.param("id");
  const mid = c.req.param("mid");
  mustChat(chatId);
  const m = must(getMessageRow(mid), "Message not found");
  const fold = currentFold(chatId).result;
  const events = eventsOf(chatId, mid).filter((e) => e.swipeIdx === -1 || e.swipeIdx === m.active_swipe);
  return c.json({
    events: events.map((e) => ({ ...e, verdict: fold.verdicts[e.id] ?? null })),
    changes: fold.changes[mid] ?? [],
  });
});

/** A reply's lines, each with the chips it made, for editing what that reply changed. */
trackers.get("/chats/:id/trackers/message/:mid/lines", (c) => c.json({ lines: replyLines(c.req.param("id"), c.req.param("mid")) }));

/** Correct, take out or add lines on one reply (they become yours); the toast's Undo puts them back. */
trackers.post("/chats/:id/trackers/message/:mid/lines", async (c) => {
  const chatId = c.req.param("id");
  const mid = c.req.param("mid");
  const line = z.string().max(2000);
  const input = await body(c, z.object({ edit: z.array(z.object({ id: z.string().max(80), line })).max(60).optional(), remove: z.array(z.string().max(80)).max(60).optional(), add: z.array(line).max(60).optional() }));
  const u = editReplyLines(chatId, mid, input);
  const undo = u ? stashRestore("Edit of a reply's changes", () => undoReplyEdit(chatId, u)) : null;
  return c.json({ undo, lines: replyLines(chatId, mid) });
});

/** Your edits (TRK-05): ledger lines, anchored to the newest message on every swipe of it. */
trackers.post("/chats/:id/trackers/edit", async (c) => {
  const chatId = c.req.param("id");
  const input = await body(c, z.object({ lines: z.array(z.string().max(2000)).min(1).max(60) }));
  const { ops, bad } = linesToOps(input.lines);
  if (bad.length && !ops.length) throw badRequest(`Couldn't read: ${bad[0]}`);
  const fold = userEdit(chatId, ops);
  return c.json({ ok: true, bad, state: fold.state });
});

/** docs/31 1.1: "{Name} wasn't there": one person off a tracker's know line; the others keep it. */
trackers.post("/chats/:id/trackers/events/:eid/not-there", async (c) => {
  const input = await body(c, z.object({ who: z.string().min(1).max(200) }));
  if (!markNotThere(c.req.param("id"), c.req.param("eid"), input.who.trim())) throw badRequest("That isn't a line about who knows something.");
  return c.json({ ok: true });
});

/** docs/31 2.2: "Keep": someone the line wasn't sure about did hear it. */
trackers.post("/chats/:id/trackers/events/:eid/heard", async (c) => {
  const input = await body(c, z.object({ who: z.string().min(1).max(200) }));
  if (!markHeard(c.req.param("id"), c.req.param("eid"), input.who.trim())) throw badRequest("That line isn't asking about anyone.");
  return c.json({ ok: true });
});

/** docs/31 Part 4: older lines that reached people who weren't there (read on demand: it folds the whole story). */
trackers.get("/chats/:id/reach-sweep", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  return c.json({ findings: reachSweep(chatId) });
});

trackers.post("/chats/:id/reach-sweep", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, z.object({ action: z.enum(["fix", "undo", "leave"]), ids: z.array(z.string().max(80)).max(2000).optional() }));
  if (input.action !== "fix" && !input.ids?.length) throw badRequest("Which lines?");
  const changed = input.action === "fix" ? fixSweep(chatId, input.ids) : input.action === "undo" ? undoSweep(chatId, input.ids!) : leaveSweep(chatId, input.ids!);
  return c.json({ changed, findings: reachSweep(chatId) });
});

trackers.delete("/chats/:id/trackers/events/:eid", (c) => {
  deleteEvent(c.req.param("id"), c.req.param("eid"));
  return c.json({ ok: true });
});

/** Read the latest reply again (or a chosen one). */
trackers.post("/chats/:id/trackers/run", async (c) => {
  const chatId = c.req.param("id");
  const input = await body(c, z.object({ messageId: z.string().optional() }));
  mustChat(chatId);
  const target = input.messageId
    ? must(getMessageRow(input.messageId), "Message not found")
    : one<{ id: string; active_swipe: number }>("SELECT id, active_swipe FROM messages WHERE chat_id = ? AND role = 'assistant' AND deleted_at IS NULL ORDER BY seq DESC LIMIT 1", chatId);
  if (!target) throw badRequest("There's no reply to read yet");
  if (!hasBase(chatId)) enqueue("tracker.init", { chatId }, { dedupeKey: `tracker.init:${chatId}`, priority: 6, chatId });
  enqueue("tracker.update", { chatId, messageId: target.id, swipeIdx: target.active_swipe }, { dedupeKey: `tracker.update:${target.id}:${target.active_swipe}`, priority: 7, chatId });
  return c.json({ ok: true });
});

/** The starting state from the card (TRK-09); `fresh` clears everything first. */
trackers.post("/chats/:id/trackers/init", async (c) => {
  const chatId = c.req.param("id");
  const input = await body(c, z.object({ fresh: z.boolean().default(false) }));
  mustChat(chatId);
  if (input.fresh) clearEvents(chatId);
  else clearEvents(chatId, ["init"]);
  enqueue("tracker.init", { chatId }, { dedupeKey: `tracker.init:${chatId}`, priority: 7, chatId });
  if (input.fresh) {
    // Read the latest reply again too, so the state isn't only the opening.
    const last = one<{ id: string; active_swipe: number }>("SELECT id, active_swipe FROM messages WHERE chat_id = ? AND role = 'assistant' AND deleted_at IS NULL AND seq > 1 ORDER BY seq DESC LIMIT 1", chatId);
    if (last) enqueue("tracker.update", { chatId, messageId: last.id, swipeIdx: last.active_swipe }, { dedupeKey: `tracker.update:${last.id}:${last.active_swipe}`, priority: 5, chatId, delayMs: 2000 });
  }
  return c.json({ ok: true });
});

/** docs/23: "/episode": a new episode, the status quo restored. */
trackers.post("/chats/:id/episode", async (c) => {
  const input = await body(c, z.object({ title: z.string().max(120).optional() }));
  return c.json(newEpisode(c.req.param("id"), input.title));
});

/** TRK-10: "/timeskip 3 days". */
trackers.post("/chats/:id/timeskip", async (c) => {
  const input = await body(c, z.object({ duration: z.string().min(1).max(40), note: z.string().max(500).optional() }));
  return c.json(timeskip(c.req.param("id"), input.duration, input.note));
});

/** TRK-28: every change in story order, plus series for the sparklines. */
trackers.get("/chats/:id/trackers/timeline", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const fold = currentFold(chatId).result;
  const seqs = new Map(all<{ id: string; seq: number }>("SELECT id, seq FROM messages WHERE chat_id = ? AND deleted_at IS NULL", chatId).map((m) => [m.id, m.seq]));
  const entries: (Change & { messageId: string; seq: number })[] = [];
  for (const [mid, list] of Object.entries(fold.changes)) for (const ch of list) if (ch.kind !== "thought" && ch.kind !== "mask") entries.push({ ...ch, messageId: mid, seq: seqs.get(mid) ?? 0 });
  entries.sort((a, b) => a.seq - b.seq);
  const st = fold.state;
  const userName = foldConfigFor(chatId).userName ?? "You";
  const nm = (id: string) => (st.chars[id]?.isUser ? userName : (st.chars[id]?.name ?? id));
  const series: { key: string; label: string; min: number; max: number; points: { seq: number; v: number }[] }[] = [];
  for (const b of Object.values(st.bonds)) {
    const axes = new Set(b.history.map((h) => h.axis));
    for (const axis of axes) {
      const pts = b.history.filter((h) => h.axis === axis).map((h) => ({ seq: h.seq, v: h.to }));
      const first = b.history.find((h) => h.axis === axis)!;
      series.push({ key: `bond:${b.from}>${b.to}:${axis}`, label: `${nm(b.from)} → ${nm(b.to)} · ${axis}`, min: ["trust", "affection", "respect", "comfort"].includes(axis) ? -5 : 0, max: 5, points: [{ seq: first.seq - 1, v: first.from }, ...pts] });
    }
  }
  for (const l of Object.values(st.ladders)) series.push({ key: `ladder:${l.from}>${l.to}`, label: `${nm(l.from)} → ${nm(l.to)} · romance`, min: 0, max: 7, points: l.history.map((h) => ({ seq: h.seq, v: h.tier })) });
  for (const g of Object.values(st.gauges)) series.push({ key: `gauge:${g.name}`, label: g.name, min: 0, max: g.max, points: g.history.map((h) => ({ seq: h.seq, v: h.v })) });
  for (const k of Object.values(st.clocks)) series.push({ key: `clock:${k.faction}:${k.name}`, label: `${k.faction}: ${k.name}`, min: 0, max: k.max, points: k.history.map((h) => ({ seq: h.seq, v: h.v })) });
  // Meters from the change log (their history isn't kept on the state).
  const meterPts = new Map<string, { label: string; points: { seq: number; v: number }[] }>();
  for (const e of entries) {
    const m = e.path.match(/^chars\.([^.]+)\.meters\.(\w+)$/);
    if (!m || typeof e.to !== "number") continue;
    const k = `meter:${m[1]}:${m[2]}`;
    if (!meterPts.has(k)) meterPts.set(k, { label: `${nm(m[1]!)} · ${m[2]}`, points: typeof e.from === "number" ? [{ seq: e.seq - 1, v: e.from }] : [] });
    meterPts.get(k)!.points.push({ seq: e.seq, v: e.to });
  }
  for (const [key, v] of meterPts) series.push({ key, label: v.label, min: 0, max: 5, points: v.points });
  return c.json({ entries, series });
});

/** TRK-29: the relationship web, now or as of a message (the time scrubber). */
trackers.get("/chats/:id/trackers/graph", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const seq = c.req.query("seq") ? Number(c.req.query("seq")) : undefined;
  const st = seq != null ? foldAt(chatId, { uptoSeq: seq }).state : currentFold(chatId).result.state;
  const profiles = castProfiles(chatId);
  const nodes = Object.values(st.chars).map((ch) => ({
    id: ch.id,
    name: ch.isUser ? (foldConfigFor(chatId).userName ?? "You") : ch.name,
    isUser: ch.isUser,
    isMain: ch.isMain,
    present: ch.tier === "spot" || ch.tier === "peri",
    dead: Boolean(ch.dead),
    mood: ch.mood?.name ?? null,
    avatarId: profiles[castKey(ch.name)]?.avatarId ?? null,
    color: profiles[castKey(ch.name)]?.color ?? null,
    // G2: the group they stand best with (the factions layer).
    faction: Object.values(st.rep).filter((r) => r.who === ch.id && r.score > 0).sort((a, b) => b.score - a.score)[0]?.group ?? null,
  }));
  const edges = Object.values(st.bonds).map((b) => {
    const a = b.axes;
    const warmth = ((a.trust ?? 0) + (a.affection ?? 0) + (a.respect ?? 0) + (a.comfort ?? 0)) / 4;
    const heat = Math.max(a.attraction ?? 0, a.fear ?? 0, a.worry ?? 0, a.resentment ?? 0, a.rivalry ?? 0);
    // G2: the bond's history, for "click a line" (each change with Jump to the message).
    const history = b.history.slice(-24).map((h) => ({ axis: h.axis, delta: h.delta, to: h.to, cause: h.cause ?? null, seq: h.seq }));
    return { from: b.from, to: b.to, label: b.label ?? null, axes: b.axes, tags: b.tags, warmth, heat, ladder: st.ladders[`${b.from}>${b.to}`]?.tier ?? null, history };
  });
  for (const l of Object.values(st.ladders)) if (!edges.some((e) => e.from === l.from && e.to === l.to)) edges.push({ from: l.from, to: l.to, label: null, axes: {}, tags: [], warmth: 0, heat: 0, ladder: l.tier, history: [] });
  // G2 layers: who knows each secret, and the trail each important object took between people.
  const secrets = Object.values(st.facts)
    .filter((f) => f.secret || Object.values(f.stances).some((x) => x.status === "unaware"))
    .map((f) => ({
      key: f.key,
      statement: f.statement,
      knows: Object.entries(f.stances).filter(([, x]) => ["knows", "believes", "suspects"].includes(x.status)).map(([id]) => id),
      unaware: Object.entries(f.stances).filter(([, x]) => x.status === "unaware").map(([id]) => id),
    }));
  const trails = Object.values(st.items)
    .map((i) => ({ id: i.id, name: i.name, gift: i.gift ?? null, steps: i.custody.filter((h) => h.to && st.chars[h.to]).map((h) => ({ from: h.from && st.chars[h.from] ? h.from : null, to: h.to!, seq: h.seq, at: h.at ?? null })) }))
    .filter((t) => t.steps.length >= 1 && t.steps.some((x) => x.from));
  const maxSeq = one<{ s: number | null }>("SELECT MAX(seq) AS s FROM messages WHERE chat_id = ? AND deleted_at IS NULL", chatId)?.s ?? 0;
  return c.json({ nodes, edges, secrets, trails, seq: seq ?? maxSeq, maxSeq });
});

/** TRK-12: is this condition readable, and does it hold now? */
trackers.post("/chats/:id/trackers/check", async (c) => {
  const chatId = c.req.param("id");
  const input = await body(c, z.object({ condition: z.string().min(1).max(500) }));
  const st = currentFold(chatId).result.state;
  const error = checkCondition(st, input.condition);
  return c.json({ ok: !error, error, holds: error ? false : evalCondition(st, input.condition) });
});

// ---------- the cast (CHAT-26, CHAT-27) ----------

const castInput = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(2000).optional(),
  voice: z.string().max(600).optional(),
  pinned: z.boolean().optional(),
  avatarId: z.string().nullable().optional(),
  stamina: z.string().max(30).optional(),
  color: z.string().max(20).optional(),
  standing: z.enum(["here", "away", "captive", "changed", "dead", "companion", "construct"]).optional(),
  where: z.string().max(200).optional(),
  base: z.string().max(200).optional(),
  routine: z.string().max(400).optional(),
  role: z.string().max(200).optional(),
  out: z.boolean().optional(),
});

/** E2: a person's rooms and belongings, with each item's history. */
trackers.get("/chats/:id/belongings/:char", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const st = currentFold(chatId).result.state;
  const who = st.chars[c.req.param("char")];
  if (!who) throw notFound("Who?");
  const places = Object.values(st.places).map((p) => ({ id: p.id, name: p.name, path: p.path.join(" › "), owner: p.owner ? (st.chars[p.owner]?.name ?? null) : null }));
  return c.json({ ...belongingsOf(st, who), places });
});

/** docs/30 2.1: the story's places as a tree (town › building › room › spot), with your edits to them. */
trackers.get("/chats/:id/places", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const st = currentFold(chatId).result.state;
  const profiles = placeProfiles(chatId);
  // docs/30 2.7: each place's location entry, and an offer to write one for a place often visited.
  const lore = placeLore(chatId, st);
  const book = new PlaceBook(st);
  const places = Object.values(st.places).map((p) => ({
    id: p.id,
    name: p.name,
    path: p.path.join(" › "),
    parent: p.parent ?? null,
    kind: p.kind ?? null,
    aliases: p.aliases ?? [],
    address: p.address ?? null,
    owner: p.owner ? (st.chars[p.owner]?.name ?? null) : null,
    // docs/30 2.4: who lives here, and which of them are a guess from the story.
    residents: (p.residents ?? []).filter((r) => st.chars[r] && !st.chars[r]!.dead).map((r) => ({ name: st.chars[r]!.isUser ? `${st.chars[r]!.name} (you)` : st.chars[r]!.name, guess: Boolean(p.guessed?.includes(r)) })),
    pinned: Boolean(p.pinned),
    visits: p.visits,
    lastSeq: p.lastSeq,
    notes: currentNotes(p).map((n) => ({ text: n.text, seq: n.seq })),
    items: itemsAt(st, p).map((i) => i.name),
    here: st.placeId === p.id,
    lore: lore.get(p.id) ?? null,
    offerLore: !lore.has(p.id) && ["town", "district", "building", "home", "outdoors"].includes(p.kind ?? "") && visitsWithin(book, p) >= OFFER_AT,
    profile: profiles[p.id] ?? null,
  }));
  // docs/30 2.6: the phrases you said aren't places, so they can be taken back.
  const notPlaces = Object.entries(profiles)
    .filter(([, p]) => p.notPlace)
    .map(([id, p]) => ({ id, name: p.name ?? id.replace(/-/g, " ") }));
  return c.json({ places, notPlaces });
});

const placeEdit = z.object({
  name: z.string().trim().max(120).optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
  kind: z.string().trim().max(30).optional(),
  into: z.string().max(80).nullable().optional(),
  notPlace: z.boolean().optional(),
  notSame: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
  parent: z.string().max(80).nullable().optional(),
  pinned: z.boolean().nullable().optional(),
});

/** docs/30 2.7: a Lore Studio draft with a location entry planned for this place (nothing is written until you write it there). */
trackers.post("/chats/:id/places/:placeId/lore", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const d = placeEntryDraft(chatId, currentFold(chatId).result.state, c.req.param("placeId"));
  if (!d) throw notFound("No such place");
  return c.json({ draftId: d.id }, 201);
});

/** docs/30 2.1: your edit to a place: kept through every refold (empty fields remove it). */
trackers.put("/chats/:id/places/:placeId", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, placeEdit);
  const placeId = c.req.param("placeId");
  if (input.into === placeId) throw badRequest("A place can't be merged into itself");
  if (input.parent === placeId) throw badRequest("A place can't be moved under itself");
  // docs/30 2.6: never under something inside it.
  if (input.parent) {
    const st = currentFold(chatId).result.state;
    for (let p = st.places[input.parent], i = 0; p && i < 12; p = p.parent ? st.places[p.parent] : undefined, i++) if (p.id === placeId) throw badRequest("That place is inside this one");
  }
  return c.json(savePlaceProfile(chatId, placeId, { ...input, into: input.into ?? undefined, parent: input.parent ?? undefined, pinned: input.pinned || undefined }));
});

trackers.get("/chats/:id/cast", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const st = currentFold(chatId).result.state;
  // Profiles filed under a name the story no longer uses (a renamed duplicate, "Jackie Taylor@down-slope")
  // go back to the person their name points to; what's already set on that person wins.
  const byName = new Map<string, string>();
  for (const ch of Object.values(st.chars)) if (!ch.isUser) for (const n of [ch.name, ...ch.aliases]) byName.set(castKey(n), ch.name);
  for (const [key, p] of Object.entries(castProfiles(chatId))) {
    if (byName.has(key)) continue;
    const owner = byName.get(castKey(p.name)) ?? byName.get(castKey(personName(key)));
    if (owner) moveCastProfile(chatId, key, owner);
  }
  const profiles = castProfiles(chatId);
  const seen = new Set<string>();
  const people = Object.values(st.chars)
    .filter((ch) => !ch.isUser)
    .map((ch) => {
      const key = castKey(ch.name);
      // A profile saved under another name they go by still belongs to them.
      const names = [ch.name, ...ch.aliases].map(castKey);
      for (const k of names) seen.add(k);
      const items = Object.values(st.items).filter((i) => i.holder === ch.id && !i.gone).map((i) => i.name);
      const toUser = st.bonds[`${ch.id}>user`];
      return {
        key,
        id: ch.id,
        name: ch.name,
        aliases: ch.aliases,
        isMain: ch.isMain,
        // docs/30 3.1: a description for a name, seen in fewer than three scenes, not pinned.
        passing: passingFace(ch, names.map((k) => profiles[k]).find(Boolean)?.pinned),
        present: ch.tier === "spot" || ch.tier === "peri",
        dead: Boolean(ch.dead),
        mood: ch.mood?.name ?? null,
        place: ch.place ?? null,
        activity: ch.activity ?? null,
        look: ch.look ?? null,
        traits: ch.traits.map((t) => t.text),
        wants: ch.drives.want ?? null,
        items,
        regard: toUser ? { label: toUser.label ?? null, axes: toUser.axes } : null,
        lastSeq: ch.lastSeq,
        firstSeq: ch.firstSeq,
        profile: names.map((k) => profiles[k]).find(Boolean) ?? null,
        char: ch,
      };
    });
  // docs/30 0.6: names kept off the cast (a place, a group, a faction). A profile filed under one is kept, but isn't a person.
  const notPeople = Object.values(st.notPeople ?? {});
  const routed = new Set(notPeople.map((n) => castKey(n.name)));
  // People you added who haven't been on the page yet.
  for (const [key, p] of Object.entries(profiles)) if (!seen.has(key) && !routed.has(key) && !Object.values(st.chars).some((ch) => ch.isUser && castKey(ch.name) === key)) people.push({ key, id: key, name: p.name, aliases: [], isMain: false, passing: false, present: false, dead: p.standing === "dead", mood: null, place: p.where ?? null, activity: null, look: null, traits: [], wants: null, items: [], regard: null, lastSeq: 0, firstSeq: 0, profile: p, char: null as never });
  // The tidy notice: what's new since you last looked. Field names ("traits", "?") are noise, not news.
  const tidySeen = new Set((parseJson<ChatSettings>(mustChat(chatId).settings, {}).castTidy?.seen ?? []).map(castKey));
  // docs/30 1.2: a group that became a faction shows with the factions instead.
  const adopted = new Set(Object.values(st.groups ?? {}).filter((g) => g.adopted).flatMap((g) => [g.name, ...(g.aliases ?? [])].map(groupKey)));
  const tidied = notPeople
    .filter((n) => n.as !== "field" && !tidySeen.has(castKey(n.name)) && !adopted.has(groupKey(n.name)))
    .map((n) => ({ name: n.name, as: n.as, members: n.members ?? [], lines: n.lines, lastSeq: n.lastSeq, profile: Boolean(profiles[castKey(n.name)]) }));
  // docs/31 3.2: anyone the scene still has whom the story hasn't named in a while.
  // docs/32 4.1: names read as someone else (or nobody), until you say they're right or a person after all.
  const reread = Object.values(st.reread ?? {})
    .filter((n) => !tidySeen.has(castKey(n.name)))
    .map((n) => ({ name: n.name, as: n.as, lines: n.lines, lastSeq: n.lastSeq }));
  return c.json({ people, tidied, reread, stillHere: stillHere(chatId, st), userName: foldConfigFor(chatId).userName });
});

/**
 * docs/30 0.6: an answer to the tidy notice. "person": it's a person after all, so the fold keeps it
 * in the cast from now on; "seen": right as it is. Either way the notice stops showing it.
 */
trackers.post("/chats/:id/cast/tidy", async (c) => {
  const chatId = c.req.param("id");
  const chat = mustChat(chatId);
  const input = await body(c, z.object({ name: z.string().trim().min(1).max(120), action: z.enum(["person", "seen", "undo"]) }));
  const cur = parseJson<ChatSettings>(chat.settings, {}).castTidy ?? {};
  const key = castKey(input.name);
  const without = (xs: string[] | undefined) => (xs ?? []).filter((x) => castKey(x) !== key);
  const people = input.action === "person" ? [...without(cur.people), input.name] : without(cur.people);
  const seen = input.action === "undo" ? without(cur.seen) : [...without(cur.seen), input.name];
  updateChat(chatId, { settings: { castTidy: { people: people.slice(-200), seen: seen.slice(-500) } } });
  invalidate(chatId);
  return c.json({ ok: true });
});

trackers.put("/chats/:id/cast/:name", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, castInput);
  const name = decodeURIComponent(c.req.param("name"));
  // A new name: the story calls them that from now on, and the profile follows.
  if (input.name && castKey(input.name) !== castKey(name)) {
    const ch = Object.values(currentFold(chatId).result.state.chars).find((x) => !x.isUser && [x.name, ...x.aliases].some((n) => castKey(n) === castKey(name)));
    if (ch) userEdit(chatId, [{ op: "rename", subject: ch.name, args: { to: input.name }, raw: `rename ${ch.name}: ${input.name}` }]);
    moveCastProfile(chatId, name, input.name);
    return c.json(saveCastProfile(chatId, input.name, input));
  }
  return c.json(saveCastProfile(chatId, name, input));
});

/** Two entries that are one person: the first folds into the second, in the story and in the cast. */
trackers.post("/chats/:id/cast/merge", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, z.object({ from: z.string().min(1).max(120), into: z.string().min(1).max(120) }));
  const st = currentFold(chatId).result.state;
  const into = Object.values(st.chars).find((x) => x.name === input.into || x.id === input.into);
  const from = Object.values(st.chars).find((x) => x.name === input.from || x.id === input.from);
  if (from && into) {
    const raw = `merge ${from.name} → ${into.name}`;
    const fold = userEdit(chatId, [{ op: "merge", subject: from.name, args: { to: into.name }, raw }]);
    const verdict = Object.values(fold.verdicts).filter((v) => v.raw === raw).at(-1);
    if (verdict && !verdict.ok) throw badRequest(verdict.reason ?? "Couldn't merge them");
  }
  moveCastProfile(chatId, from?.name ?? input.from, into?.name ?? input.into);
  return c.json({ ok: true });
});

/** ?forget=1 also takes them out of the story's records (not just the profile). */
trackers.delete("/chats/:id/cast/:name", (c) => {
  const chatId = c.req.param("id");
  const name = decodeURIComponent(c.req.param("name"));
  if (c.req.query("forget")) {
    const ch = Object.values(currentFold(chatId).result.state.chars).find((x) => !x.isUser && [x.name, ...x.aliases].some((n) => castKey(n) === castKey(name)));
    if (ch) userEdit(chatId, [{ op: "edit", args: { path: ["chars", ch.id], value: null }, raw: `edit ${JSON.stringify(["chars", ch.id])} = null` }]);
    // Forgotten people leave their factions too.
    for (const f of castFactions(chatId)) if (f.members.some((m) => castKey(m.name) === castKey(name))) saveCastFaction(chatId, f.id, { members: f.members.filter((m) => castKey(m.name) !== castKey(name)) });
  }
  deleteCastProfile(chatId, name);
  return c.json({ ok: true });
});

// ---------- factions: groups of the cast ----------

const factionInput = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(2000).optional(),
  color: z.string().max(20).optional(),
  members: z.array(z.object({ name: z.string().trim().min(1).max(80), role: z.string().max(120).optional() })).max(200).optional(),
  aliases: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  kind: z.enum(["family", "household", "circle", "organisation", "side"]).optional(),
  source: z.enum(["you", "story", "lore", "engine"]).optional(),
});

/** docs/30 1.1: every faction (yours, the lore's, the story's, the engine's) and the groups Mea thinks it spotted. */
trackers.get("/chats/:id/factions", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const book = factionBook(chatId, { prose: true });
  return c.json({ factions: castFactions(chatId), book });
});

/**
 * docs/30 1.6: an answer about a group. "make": make it a faction (with the people Mea found); "seen":
 * looks right; "not": it isn't a group (never adopted again); "undo": takes back "not" or "seen";
 * "add": it's another name for the faction `into`.
 */
trackers.post("/chats/:id/groups", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, z.object({ name: z.string().trim().min(1).max(120), action: z.enum(["make", "seen", "not", "undo", "add"]), into: z.string().trim().min(1).max(120).optional() }));
  const cur = groupsSettings(chatId);
  const key = groupKey(input.name);
  const without = (xs: string[]) => xs.filter((x) => groupKey(x) !== key);
  let seen = without(cur.seen);
  let not = without(cur.not);
  if (input.action === "make") {
    const book = factionBook(chatId, { prose: true });
    const g = book.suggested.find((x) => x.key === key) ?? book.factions.find((x) => x.key === key);
    // With when each of them joined, as the story told it.
    const story = currentFold(chatId).result.state.groups?.[key];
    const since = (name: string) => story?.members.find((m) => castKey(m.name) === castKey(name) && m.left == null)?.since;
    if (!castFactions(chatId).some((f) => groupKey(f.name) === key))
      saveCastFaction(chatId, null, {
        name: g?.name ?? input.name,
        kind: g?.kind,
        members: (g?.members ?? []).map((m) => (typeof m === "string" ? { name: m, since: since(m) } : { name: m.name, ...(m.role ? { role: m.role } : {}), since: m.since || since(m.name) })),
        source: "story",
      });
    seen.push(input.name);
  } else if (input.action === "seen") seen.push(input.name);
  else if (input.action === "not") {
    not.push(input.name);
    seen.push(input.name);
  } else if (input.action === "add") {
    if (!input.into) throw badRequest("Add it to which faction?");
    const row = castFactions(chatId).find((f) => groupKey(f.name) === groupKey(input.into!));
    const found = factionBook(chatId).factions.find((f) => f.key === groupKey(input.into!));
    if (row) saveCastFaction(chatId, row.id, { aliases: [...new Set([...(row.aliases ?? []), input.name])] });
    else if (found) saveCastFaction(chatId, null, { name: found.name, kind: found.kind, aliases: [...found.aliases, input.name], members: found.members.filter((m) => m.left == null).map((m) => ({ name: m.name, ...(m.role ? { role: m.role } : {}) })), source: found.source });
    else throw notFound(`No faction called ${input.into}`);
    seen.push(input.name);
  }
  if (input.action === "undo") {
    seen = without(seen);
    not = without(not);
  }
  updateChat(chatId, { settings: { groups: { mode: cur.mode, seen: seen.slice(-500), not: not.slice(-500) } } });
  invalidate(chatId);
  return c.json({ ok: true });
});

/** docs/30 1.2: Groups: Automatic / Ask me / Off. */
trackers.put("/chats/:id/groups/mode", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, z.object({ mode: z.enum(["auto", "ask", "off"]) }));
  const cur = groupsSettings(chatId);
  updateChat(chatId, { settings: { groups: { ...cur, mode: input.mode } } });
  invalidate(chatId);
  return c.json({ ok: true });
});

trackers.post("/chats/:id/factions", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  const input = await body(c, factionInput.extend({ name: z.string().trim().min(1).max(80) }));
  return c.json(saveCastFaction(chatId, null, input), 201);
});

trackers.put("/chats/:id/factions/:fid", async (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  return c.json(saveCastFaction(chatId, c.req.param("fid"), await body(c, factionInput)));
});

trackers.delete("/chats/:id/factions/:fid", (c) => {
  const chatId = c.req.param("id");
  mustChat(chatId);
  deleteCastFaction(chatId, c.req.param("fid"));
  return c.json({ ok: true });
});

// ---------- template library (TRK-32) ----------

trackers.get("/tracker-templates", (c) => c.json({ templates: listTemplates() }));
// L2: validate here so bad JSON or a bad template is a 400, not a 500 from saveTemplate's parse.
trackers.post("/tracker-templates", async (c) => c.json(saveTemplate(await body(c, templateInput)), 201));
trackers.put("/tracker-templates/:id", async (c) => {
  const id = c.req.param("id");
  if (STARTER_TEMPLATES.some((t) => t.id === id)) throw badRequest("Starter templates can't be changed; duplicate one first");
  return c.json(saveTemplate(await body(c, templateInput), id));
});
trackers.delete("/tracker-templates/:id", (c) => {
  const id = c.req.param("id");
  if (STARTER_TEMPLATES.some((t) => t.id === id)) throw badRequest("Starter templates can't be deleted");
  const undo = stash("Template", [{ table: "tracker_templates", where: "id = ?", params: [id] }]);
  deleteTemplate(id);
  return c.json({ ok: true, undo });
});
/**
 * A free template key from `base` (max 30 chars). H9: the number replaces the tail instead of being
 * sliced off the end, so a 30-char key can't repeat forever; the loop is capped as well.
 */
function freeKey(base: string): string {
  const keys = new Set(listTemplates().map((x) => x.key));
  base = base.slice(0, 30);
  if (!keys.has(base)) return base;
  for (let i = 2; i < 10_000; i++) {
    const key = base.slice(0, 30 - String(i).length) + i;
    if (!keys.has(key)) return key;
  }
  throw badRequest("Too many templates share that key; rename one first");
}

/** Duplicate (a starter or your own), with a fresh key. */
trackers.post("/tracker-templates/:id/duplicate", (c) => {
  const t = must(getTemplate(c.req.param("id")), "Template not found");
  const key = freeKey(`${t.key.slice(0, 25)}_copy`);
  return c.json(saveTemplate({ key, name: `${t.name} (copy)`, description: t.description, schema: t.schema }), 201);
});
/** Share as JSON. */
trackers.get("/tracker-templates/:id/export", (c) => {
  const t = must(getTemplate(c.req.param("id")), "Template not found");
  c.header("Content-Disposition", `attachment; filename="${t.key}.mea-tracker.json"`);
  return c.json({ format: "mea-tracker-template", version: 1, key: t.key, name: t.name, description: t.description, schema: t.schema });
});
trackers.post("/tracker-templates/import", async (c) => {
  const raw = await body(c, z.record(z.string(), z.unknown()));
  const parsed = templateInput.safeParse({ key: raw.key, name: raw.name, description: raw.description ?? "", schema: raw.schema });
  if (!parsed.success) throw badRequest(`That isn't a Mea tracker template: ${z.prettifyError(parsed.error).slice(0, 300)}`);
  return c.json(saveTemplate({ ...parsed.data, key: freeKey(parsed.data.key) }), 201);
});

// ---------- per-character defaults (TRK-32) ----------

trackers.get("/characters/:id/trackers", (c) => {
  must(getCharacterRow(c.req.param("id")), "Character not found");
  return c.json(characterTrackerDefaults(c.req.param("id")));
});
trackers.put("/characters/:id/trackers", async (c) => {
  must(getCharacterRow(c.req.param("id")), "Character not found");
  const input = await body(c, trackerConfigSchema);
  setCharacterTrackerDefaults(c.req.param("id"), input);
  return c.json(input);
});


