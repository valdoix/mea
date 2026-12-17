<script lang="ts">
  import { tick } from "svelte";
  import Modal from "../Modal.svelte";
  import { get, post } from "../../lib/api";
  import { CHANGE_ICON, type TrackerChange } from "../../lib/castroll";
  import { MessagesSquare, Plus, Trash, Undo } from "../../lib/icons";
  import { askMeus } from "../../lib/meus.svelte";
  import { errorToast, toast } from "../../lib/state.svelte";
  import { refreshTrackers } from "../../lib/trackers.svelte";

  /**
   * What a reply changed, as the lines behind it: correct one, take one out, add one. Saved lines
   * are yours, so reading the reply again keeps them; the toast's Undo puts the old ones back.
   * Lines from the world off the page are shown but keep their own Undo on the chip.
   */
  interface Line {
    id: string;
    source: string;
    line: string;
    editable: boolean;
    verdict: { ok: boolean; reason?: string; warn?: string } | null;
    changes: TrackerChange[];
  }

  let { open = $bindable(false), chatId, messageId, seq, focus = null }: { open?: boolean; chatId: string; messageId: string; seq?: number; focus?: string | null } = $props();

  let lines = $state<Line[]>([]);
  let drafts = $state<Record<string, string>>({});
  let removed = $state<Set<string>>(new Set());
  let added = $state<string[]>([]);
  let fresh = $state("");
  let loading = $state(false);
  let busy = $state(false);
  let box = $state<HTMLDivElement | null>(null);

  const by: Record<string, string> = { model: "the tracker", inline: "the story model", user: "you", init: "the card", timeskip: "a time skip", engine: "the world off the page" };
  const edited = (l: Line) => (drafts[l.id] ?? l.line).trim() !== l.line;
  const dirty = $derived(lines.some((l) => edited(l)) || removed.size > 0 || added.some((a) => a.trim()) || fresh.trim() !== "");

  async function load() {
    loading = true;
    try {
      const r = await get<{ lines: Line[] }>(`/api/chats/${chatId}/trackers/message/${messageId}/lines`);
      lines = r.lines;
      drafts = Object.fromEntries(r.lines.map((l) => [l.id, l.line]));
      removed = new Set();
      added = [];
      fresh = "";
    } catch (e) {
      errorToast(e);
    } finally {
      loading = false;
    }
    if (focus) {
      await tick();
      const el = box?.querySelector<HTMLInputElement>(`[data-line="${focus}"]`);
      el?.scrollIntoView({ block: "center" });
      el?.focus();
    }
  }

  // Read the lines afresh each time it opens.
  $effect(() => {
    if (open) void load();
  });

  function toggleRemove(id: string) {
    const next = new Set(removed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    removed = next;
  }

  function addFresh() {
    if (!fresh.trim()) return;
    added = [...added, fresh.trim()];
    fresh = "";
  }

  async function save() {
    if (!dirty || busy) return;
    busy = true;
    const add = [...added, fresh].map((a) => a.trim()).filter(Boolean);
    const edit = lines.filter((l) => l.editable && !removed.has(l.id) && edited(l)).map((l) => ({ id: l.id, line: (drafts[l.id] ?? "").trim() }));
    // An emptied line is taken out.
    const remove = [...removed, ...edit.filter((e) => !e.line).map((e) => e.id)];
    try {
      const r = await post<{ undo: string | null; lines: Line[] }>(`/api/chats/${chatId}/trackers/message/${messageId}/lines`, { edit: edit.filter((e) => e.line), remove, add });
      refreshTrackers(chatId);
      if (r.undo) {
        const token = r.undo;
        toast("Saved what this reply changed", { kind: "ok", action: { label: "Undo", run: () => void post(`/api/undo/${token}`).then(() => refreshTrackers(chatId)).catch(errorToast) } });
      }
      // A saved line the story refuses stays in view, with why.
      const mine = new Set([...edit.map((e) => e.id)]);
      const refused = r.lines.filter((l) => (mine.has(l.id) || (l.source === "user" && !lines.some((o) => o.id === l.id))) && l.verdict && !l.verdict.ok);
      lines = r.lines;
      drafts = Object.fromEntries(r.lines.map((l) => [l.id, l.line]));
      removed = new Set();
      added = [];
      fresh = "";
      if (refused.length) toast(`Saved, but the story didn't take ${refused.length === 1 ? "one line" : `${refused.length} lines`}: see why below`, { kind: "info" });
      else open = false;
    } catch (e) {
      errorToast(e);
    } finally {
      busy = false;
    }
  }

  function meus() {
    open = false;
    askMeus(`What #${seq ?? "?"} changed is wrong: `);
  }
</script>

<Modal bind:open title={seq ? `What #${seq} changed` : "What this reply changed"} size="md">
  <div class="stack tight" bind:this={box}>
    <p class="tiny muted">Each line is what was written down for this reply. Change one, take one out, or add one: the story reads it again from here. Your lines stay when the reply is read again.</p>
    {#if loading && !lines.length}
      <p class="tiny faint">Reading the lines…</p>
    {:else if !lines.length && !added.length}
      <p class="tiny faint">Nothing was written down for this reply yet.</p>
    {/if}

    {#each lines as l (l.id)}
      <div class="ln" class:gone={removed.has(l.id)} class:locked={!l.editable} class:bad={l.verdict && !l.verdict.ok}>
        <div class="did">
          {#if l.changes.length}
            {#each l.changes as c, k (k)}<span class="c"><span aria-hidden="true">{CHANGE_ICON[c.kind] ?? "•"}</span> {c.text}</span>{/each}
          {:else if l.verdict && !l.verdict.ok}
            <span class="why">Not taken: {l.verdict.reason ?? "it didn't apply"}</span>
          {:else}
            <span class="faint">changed nothing you can see</span>
          {/if}
          <span class="src">from {by[l.source] ?? l.source}</span>
        </div>
        {#if l.verdict?.warn}<div class="tiny why">{l.verdict.warn}</div>{/if}
        {#if l.editable}
          <div class="edit">
            <input class="input mono" data-line={l.id} bind:value={drafts[l.id]} disabled={removed.has(l.id)} aria-label="Line" onkeydown={(e) => e.key === "Enter" && save()} />
            <button class="btn ghost icon small" type="button" onclick={() => toggleRemove(l.id)} title={removed.has(l.id) ? "Keep this line" : "Take this line out"} aria-label={removed.has(l.id) ? "Keep this line" : "Take this line out"}>
              {#if removed.has(l.id)}<Undo size={14} />{:else}<Trash size={14} />{/if}
            </button>
          </div>
        {:else}
          <div class="tiny faint mono">{l.line}</div>
          <div class="tiny faint">Use Undo on its chip: that also takes back what came from it.</div>
        {/if}
      </div>
    {/each}

    {#each added as _, i (i)}
      <div class="ln new">
        <div class="edit">
          <input class="input mono" bind:value={added[i]} aria-label="New line" />
          <button class="btn ghost icon small" type="button" onclick={() => (added = added.filter((_, j) => j !== i))} title="Drop this line" aria-label="Drop this line"><Trash size={14} /></button>
        </div>
      </div>
    {/each}

    <div class="edit">
      <input class="input mono" bind:value={fresh} placeholder="Add a line: mood Anna: calm → afraid" aria-label="Add a line" onkeydown={(e) => e.key === "Enter" && (e.preventDefault(), addFresh())} />
      <button class="btn ghost icon small" type="button" onclick={addFresh} disabled={!fresh.trim()} title="Add this line" aria-label="Add this line"><Plus size={14} /></button>
    </div>
  </div>

  {#snippet footer()}
    <div class="row foot">
      <button class="btn ghost small" type="button" onclick={meus} title="Tell Meus what's wrong and let it fix the lines"><MessagesSquare size={14} /> Ask Meus</button>
      <span class="grow"></span>
      <button class="btn ghost small" type="button" onclick={() => (open = false)}>Cancel</button>
      <button class="btn primary small" type="button" onclick={save} disabled={!dirty || busy}>Save</button>
    </div>
  {/snippet}
</Modal>

<style>
  .ln {
    display: grid;
    gap: 0.3rem;
    padding: 0.5rem 0.6rem;
    border-radius: var(--r-md, 12px);
    border: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 80%, transparent);
  }
  .ln.gone {
    opacity: 0.55;
  }
  .ln.gone .did {
    text-decoration: line-through;
  }
  .ln.locked {
    opacity: 0.8;
    border-style: dashed;
  }
  .ln.bad {
    border-color: color-mix(in srgb, var(--warn, #c98a00) 45%, var(--border));
  }
  .ln.new {
    border-style: dashed;
    border-color: color-mix(in srgb, var(--accent) 40%, var(--border));
  }
  .did {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
    font-size: 0.86rem;
  }
  .c {
    overflow-wrap: anywhere;
  }
  .why {
    color: var(--warn-t, var(--warn, #c98a00));
  }
  .src {
    margin-left: auto;
    font-size: 0.72rem;
    color: var(--faint, var(--muted));
  }
  .edit {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
  .edit .input {
    flex: 1;
    min-width: 0;
  }
  .mono {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 0.8rem;
  }
  .foot {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
  }
  .grow {
    flex: 1;
  }
</style>
