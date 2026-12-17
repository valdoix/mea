import { all, newId, now, one, parseJson, run, tx } from "../db/db";
import { publish } from "../lib/events";
import { badRequest, notFound } from "../lib/http";
import { mustChat } from "../services/chats";
import { parseLine } from "./dsl";
import { Folder, type TrackerEvent } from "./fold";
import { branchEvents, currentFold, foldConfigFor, invalidate } from "./store";
import type { Change, EventSource, Op, Verdict } from "./types";

/**
 * The lines behind what a reply changed ("What changed" under it), edited in place: you, or Meus,
 * correct a line, take one out, or add one to that reply. An edited or added line is yours
 * (source "user"), so reading the reply again keeps it. Lines the world off the page wrote keep
 * their own Undo, which also takes back what came from them.
 */

export interface ReplyLine {
  id: string;
  source: EventSource;
  line: string;
  /** False for the world off the page: its chips have their own Undo. */
  editable: boolean;
  verdict: Verdict | null;
  /** What this line did in the story (the chips it made). */
  changes: Change[];
}

export interface LineEdits {
  edit?: { id: string; line: string }[];
  remove?: string[];
  add?: string[];
}

/** What undoes an edit: the rows as they were, and the ids it added. */
export interface LinesUndo {
  messageId: string;
  before: EventRowCopy[];
  added: string[];
}

export interface EventRowCopy {
  id: string;
  chat_id: string;
  message_id: string | null;
  swipe_idx: number;
  source: EventSource;
  ord: number;
  op: string;
  created_at: number;
}

interface Msg {
  id: string;
  seq: number;
  active_swipe: number;
}

function replyOf(chatId: string, messageId: string): Msg {
  mustChat(chatId);
  const m = one<Msg>("SELECT id, seq, active_swipe FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL", messageId, chatId);
  if (!m) throw notFound("Message not found");
  return m;
}

/** The reply's lines as the story reads them now: swipe-wide ones and the shown version's. */
function rowsOf(chatId: string, m: Msg): EventRowCopy[] {
  return all<EventRowCopy>(
    "SELECT * FROM tracker_events WHERE chat_id = ? AND message_id = ? AND (swipe_idx = -1 OR swipe_idx = ?) ORDER BY ord, rowid",
    chatId,
    m.id,
    m.active_swipe,
  );
}

const opOf = (r: EventRowCopy) => parseJson<Op>(r.op, { op: "clock", args: {}, raw: "" });
const editable = (s: EventSource) => s !== "engine";

/** Folds the story with these events in place of the stored ones: each event's verdict and chips. */
function foldWith(chatId: string, events: TrackerEvent[]) {
  const f = new Folder(foldConfigFor(chatId));
  for (const ev of events) f.apply(ev);
  const look = (ev: { id: string; messageId: string | null }) => ({
    verdict: f.verdicts[ev.id] ?? null,
    changes: (ev.messageId ? f.changes[ev.messageId] ?? [] : []).filter((c) => c.line === ev.id),
  });
  return look;
}

/** A reply's lines, what each did, and whether you can edit it here. */
export function replyLines(chatId: string, messageId: string): ReplyLine[] {
  const m = replyOf(chatId, messageId);
  const rows = rowsOf(chatId, m);
  if (!rows.length) return [];
  const fold = currentFold(chatId).result;
  const mine = fold.changes[m.id] ?? [];
  return rows.map((r) => ({ id: r.id, source: r.source, line: opOf(r).raw, editable: editable(r.source), verdict: fold.verdicts[r.id] ?? null, changes: mine.filter((c) => c.line === r.id) }));
}

interface Plan {
  m: Msg;
  rows: EventRowCopy[];
  edits: { row: EventRowCopy; op: Op }[];
  removes: EventRowCopy[];
  adds: Op[];
}

function plan(chatId: string, messageId: string, input: LineEdits): Plan {
  const m = replyOf(chatId, messageId);
  const rows = rowsOf(chatId, m);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const own = (id: string) => {
    const r = byId.get(id);
    if (!r) throw badRequest("That line isn't one of this reply's.");
    if (!editable(r.source)) throw badRequest("That line came from the world off the page: use Undo on its chip.");
    return r;
  };
  const read = (line: string) => {
    const op = parseLine(line.trim());
    if (!op) throw badRequest(`Couldn't read: ${line.trim()}`);
    return op;
  };
  const removes = [...new Set(input.remove ?? [])].map(own);
  const gone = new Set(removes.map((r) => r.id));
  const edits = (input.edit ?? [])
    .filter((e) => !gone.has(e.id))
    .map((e) => ({ row: own(e.id), line: e.line.trim() }))
    .filter((e) => e.line && e.line !== opOf(e.row).raw)
    .map((e) => ({ row: e.row, op: read(e.line) }));
  const adds = (input.add ?? []).filter((l) => l.trim()).map(read);
  return { m, rows, edits, removes, adds };
}

/** What the reply's lines would do after these edits (nothing is saved). */
export function previewReplyEdit(chatId: string, messageId: string, input: LineEdits) {
  const p = plan(chatId, messageId, input);
  const swapped = new Map(p.edits.map((e) => [e.row.id, e.op]));
  const gone = new Set(p.removes.map((r) => r.id));
  const events: TrackerEvent[] = [];
  const added = p.adds.map((op, i) => ({ id: `add:${i}`, messageId: p.m.id, seq: p.m.seq, source: "user" as EventSource, op }));
  const evs = branchEvents(chatId);
  let placed = false;
  for (const ev of evs) {
    // The added lines go after the reply's own, where saving puts them.
    if (!placed && ev.seq > p.m.seq) {
      events.push(...added);
      placed = true;
    }
    if (gone.has(ev.id)) continue;
    const op = swapped.get(ev.id);
    events.push(op ? { ...ev, op, source: "user" } : ev);
  }
  if (!placed) events.push(...added);
  const at = foldWith(chatId, events);
  const look = (id: string) => at({ id, messageId: p.m.id });
  return {
    edits: p.edits.map((e) => ({ id: e.row.id, line: e.op.raw, was: opOf(e.row).raw, ...look(e.row.id) })),
    removes: p.removes.map((r) => ({ id: r.id, line: opOf(r).raw })),
    adds: added.map((a) => ({ line: a.op.raw, ...look(a.id) })),
  };
}

/** Saves the edits to the reply's lines. Returns what undoes them, or null when nothing changed. */
export function editReplyLines(chatId: string, messageId: string, input: LineEdits): LinesUndo | null {
  const p = plan(chatId, messageId, input);
  if (!p.edits.length && !p.removes.length && !p.adds.length) return null;
  const before = [...p.edits.map((e) => e.row), ...p.removes];
  const added: string[] = [];
  tx(() => {
    for (const e of p.edits) run("UPDATE tracker_events SET op = ?, source = 'user' WHERE chat_id = ? AND id = ?", JSON.stringify(e.op), chatId, e.row.id);
    for (const r of p.removes) run("DELETE FROM tracker_events WHERE chat_id = ? AND id = ?", chatId, r.id);
    let ord = (one<{ o: number | null }>("SELECT MAX(ord) AS o FROM tracker_events WHERE chat_id = ? AND message_id = ?", chatId, p.m.id)?.o ?? 0) + 1;
    const t = now();
    for (const op of p.adds) {
      const id = newId();
      added.push(id);
      // This version of the reply only: another swipe has its own lines.
      run(
        "INSERT INTO tracker_events (id, chat_id, message_id, swipe_idx, source, ord, op, created_at) VALUES (?, ?, ?, ?, 'user', ?, ?, ?)",
        id,
        chatId,
        p.m.id,
        p.m.active_swipe,
        ord++,
        JSON.stringify(op),
        t,
      );
    }
  });
  changed(chatId, p.m.seq);
  return { messageId: p.m.id, before, added };
}

/** Puts a reply's lines back as they were before an edit. */
export function undoReplyEdit(chatId: string, u: LinesUndo) {
  tx(() => {
    for (const id of u.added) run("DELETE FROM tracker_events WHERE chat_id = ? AND id = ?", chatId, id);
    for (const r of u.before) {
      run(
        "INSERT OR REPLACE INTO tracker_events (id, chat_id, message_id, swipe_idx, source, ord, op, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        r.id,
        r.chat_id,
        r.message_id,
        r.swipe_idx,
        r.source,
        r.ord,
        r.op,
        r.created_at,
      );
    }
  });
  changed(chatId, one<{ seq: number }>("SELECT seq FROM messages WHERE id = ?", u.messageId)?.seq);
}

function changed(chatId: string, seq?: number) {
  invalidate(chatId, seq != null ? { seq } : undefined);
  publish({ type: "trackers.changed", chatId });
}
