import { beforeAll, describe, expect, test } from "bun:test";
import { createApp } from "../src/app";
import { normalizeCard } from "../src/cards/card";
import { one } from "../src/db/db";
import { applyChange, checkChanges, undoStep } from "../src/meus/changes";
import { lookup } from "../src/meus/lookups";
import { createCharacter } from "../src/services/characters";
import { addMessage, createChat, getMessage } from "../src/services/chats";
import { createPersona } from "../src/services/personas";
import { registerJob } from "../src/services/jobs";
import { editReplyLines, previewReplyEdit, replyLines, undoReplyEdit } from "../src/trackers/replylines";
import { currentFold, deleteEvent, linesToOps, writeEvents } from "../src/trackers/store";
import { freshDb } from "./helpers";

let chatId = "";
let reply = "";
let later = "";
const state = () => currentFold(chatId).result.state;
const mood = (name: string) => Object.values(state().chars).find((c) => c.name === name)?.mood?.name;
const lineOf = (text: string) => replyLines(chatId, reply).find((l) => l.line.includes(text))!;
const source = (id: string) => one<{ source: string }>("SELECT source FROM tracker_events WHERE id = ?", id)?.source;

beforeAll(() => {
  freshDb();
  for (const kind of ["memory.segment", "memory.build", "memory.embed", "quota.refresh", "cache.probe", "tracker.init", "tracker.update"]) registerJob(kind, async () => {});
  createPersona({ name: "Shauna", data: { description: "A goalkeeper." }, isDefault: true });
  const { data } = normalizeCard({ spec: "chara_card_v2", data: { name: "Jackie", description: "Team captain.", first_mes: "Jackie waves from the pitch." } });
  chatId = createChat({ characterId: createCharacter(data) }).id;
  addMessage(chatId, "user", "Shauna jogs over.", { name: "Shauna" });
  reply = addMessage(chatId, "assistant", "Jackie scowls at the cold lake.", { name: "Jackie" });
  // What the tracker wrote for that reply.
  writeEvents(chatId, { messageId: reply, swipeIdx: 0 }, linesToOps(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]).ops, "model");
  addMessage(chatId, "user", "Shauna shrugs.", { name: "Shauna" });
  later = addMessage(chatId, "assistant", "Jackie sighs.", { name: "Jackie" });
});

describe("what a reply changed can be edited", () => {
  test("every chip knows its line, and a reply's lines come with what they did", () => {
    const chips = currentFold(chatId).result.changes[reply] ?? [];
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.every((c) => Boolean(c.line))).toBe(true);
    const lines = replyLines(chatId, reply);
    expect(lines.map((l) => l.line)).toEqual(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]);
    expect(lines.every((l) => l.editable && l.source === "model")).toBe(true);
    expect(lineOf("mood").changes.some((c) => c.kind === "mood")).toBe(true);
  });

  test("a preview saves nothing", () => {
    const pv = previewReplyEdit(chatId, reply, { edit: [{ id: lineOf("mood").id, line: "mood Jackie: calm → sad" }] });
    expect(pv.edits[0]!.verdict?.ok).toBe(true);
    expect(pv.edits[0]!.was).toBe("mood Jackie: calm → angry");
    expect(mood("Jackie")).toBe("angry");
  });

  test("correct a line, take one out, add one: the story reads it again, and Undo puts it back", () => {
    const m = lineOf("mood");
    const w = lineOf("weather");
    const u = editReplyLines(chatId, reply, { edit: [{ id: m.id, line: "mood Jackie: calm → sad" }], remove: [w.id], add: ["mood Shauna: calm → amused"] })!;
    expect(u).not.toBeNull();
    expect(mood("Jackie")).toBe("sad");
    expect(mood("Shauna")).toBe("amused");
    expect(source(m.id)).toBe("user");
    expect(source(w.id)).toBeUndefined();
    const now = replyLines(chatId, reply).map((l) => l.line);
    expect(now).toEqual(["cast: Jackie@pitch", "mood Jackie: calm → sad", "mood Shauna: calm → amused"]);

    undoReplyEdit(chatId, u);
    expect(replyLines(chatId, reply).map((l) => l.line)).toEqual(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]);
    expect(source(m.id)).toBe("model");
    expect(mood("Jackie")).toBe("angry");
    expect(mood("Shauna")).toBeUndefined();
  });

  test("reading the reply again keeps your correction on top", () => {
    const u = editReplyLines(chatId, reply, { edit: [{ id: lineOf("mood").id, line: "mood Jackie: calm → sad" }] })!;
    // The tracker writes the same lines again, the wrong mood among them.
    writeEvents(chatId, { messageId: reply, swipeIdx: 0 }, linesToOps(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]).ops, "model", { replace: ["model"], before: "user" });
    expect(mood("Jackie")).toBe("sad");
    expect(replyLines(chatId, reply).at(-1)!.line).toBe("mood Jackie: calm → sad");
    // Back to the reply as the tracker first wrote it.
    undoReplyEdit(chatId, u);
    writeEvents(chatId, { messageId: reply, swipeIdx: 0 }, linesToOps(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]).ops, "model", { replace: ["model"] });
    expect(replyLines(chatId, reply).map((l) => l.line)).toEqual(["cast: Jackie@pitch", "mood Jackie: calm → angry", "weather: rain"]);
    expect(mood("Jackie")).toBe("angry");
  });

  test("nothing changed is no edit; another reply's line or an unreadable one is refused", () => {
    const m = lineOf("mood");
    expect(editReplyLines(chatId, reply, { edit: [{ id: m.id, line: m.line }] })).toBeNull();
    expect(() => editReplyLines(chatId, later, { remove: [m.id] })).toThrow(/isn't one of this reply's/);
    expect(() => editReplyLines(chatId, reply, { add: ["this is not a line"] })).toThrow(/Couldn't read/);
  });

  test("a line from the world off the page keeps its own Undo", () => {
    const [id] = writeEvents(chatId, { messageId: later, swipeIdx: -1 }, linesToOps(["mood Jackie: angry → calm"]).ops, "engine");
    const l = replyLines(chatId, later).find((x) => x.id === id)!;
    expect(l.editable).toBe(false);
    expect(() => editReplyLines(chatId, later, { remove: [id!] })).toThrow(/world off the page/);
    deleteEvent(chatId, id!);
  });

  test("the routes list, save and undo", async () => {
    const app = createApp();
    const local = { requestIP: () => ({ address: "127.0.0.1", family: "IPv4", port: 5000 }) };
    const call = (method: string, path: string, body?: unknown) =>
      app.fetch(new Request(`http://localhost/api${path}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), local as never);
    const listed = (await (await call("GET", `/chats/${chatId}/trackers/message/${reply}/lines`)).json()) as { lines: { id: string; line: string }[] };
    expect(listed.lines).toHaveLength(3);
    const id = listed.lines.find((l) => l.line.startsWith("weather"))!.id;
    const saved = (await (await call("POST", `/chats/${chatId}/trackers/message/${reply}/lines`, { edit: [{ id, line: "weather: snow" }] })).json()) as { undo: string; lines: { id: string; line: string }[] };
    expect(saved.undo).toBeTruthy();
    expect(saved.lines.find((l) => l.id === id)!.line).toBe("weather: snow");
    expect((await call("POST", `/undo/${saved.undo}`)).status).toBe(200);
    expect(lineOf("weather").line).toBe("weather: rain");
    const bad = await call("POST", `/chats/${chatId}/trackers/message/${reply}/lines`, { add: ["nonsense here"] });
    expect(bad.status).toBe(400);
  });
});

describe("Meus edits what a reply changed", () => {
  test("reading the message shows its lines with ids", async () => {
    const seq = getMessage(reply)!.seq;
    const looked = await lookup(chatId, `message: ${seq}`);
    expect(looked!.text).toContain(`[${lineOf("mood").id}] mood Jackie: calm → angry (the tracker)`);
  });

  test("a reply_line is checked, applied in place, and undone", () => {
    const seq = getMessage(reply)!.seq;
    const id = lineOf("mood").id;
    const { changes, dropped } = checkChanges(chatId, [
      { kind: "reply_line", message: seq, line: id, text: "mood Jackie: calm → worried", why: "She was worried, not angry" },
      { kind: "reply_line", message: seq, line: "nope", text: "mood Jackie: calm → sad" },
      { kind: "reply_line", message: 999, text: "weather: fog" },
    ]);
    expect(dropped.some((d) => /isn't one of this reply's/.test(d))).toBe(true);
    expect(dropped.some((d) => /no message #999/.test(d))).toBe(true);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.before).toBe("mood Jackie: calm → angry");
    expect(changes[0]!.label).toContain(`what #${seq} changed`);

    const steps = applyChange(chatId, { ...changes[0]!, id: "c1" });
    expect(mood("Jackie")).toBe("worried");
    expect(lineOf("mood").line).toBe("mood Jackie: calm → worried");
    for (const s of steps.reverse()) undoStep(chatId, s);
    expect(mood("Jackie")).toBe("angry");
    expect(source(id)).toBe("model");
  });

  test("taking a line out, and adding one to a reply", () => {
    const seq = getMessage(reply)!.seq;
    const { changes } = checkChanges(chatId, [
      { kind: "reply_line", message: seq, line: lineOf("weather").id, text: "" },
      { kind: "reply_line", message: seq, text: "mood Shauna: calm → amused" },
    ]);
    expect(changes.map((c) => c.after)).toEqual(["(taken out)", expect.stringContaining("amused")]);
    const steps = changes.flatMap((c, i) => applyChange(chatId, { ...c, id: `c${i}` }));
    expect(replyLines(chatId, reply).some((l) => l.line.startsWith("weather"))).toBe(false);
    expect(mood("Shauna")).toBe("amused");
    for (const s of steps.reverse()) undoStep(chatId, s);
    expect(lineOf("weather").line).toBe("weather: rain");
    expect(mood("Shauna")).toBeUndefined();
  });
});
