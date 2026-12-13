// M4: the global __TAURI__ API isn't injected (it would reach Mea's own pages too); the splash talks
// to the app through Tauri's IPC bridge, and only its capability may call ensure_mea.
const invoke = (cmd, args) => (window.__TAURI__ ? window.__TAURI__.core.invoke(cmd, args) : window.__TAURI_INTERNALS__.invoke(cmd, args));
const status = document.getElementById("status");
const note = document.getElementById("note");
const retry = document.getElementById("retry");
// Matches SLOW_START in main.rs: past this, a start that hasn't answered is treated as stuck.
const GIVE_UP_MS = 10 * 60_000;
const DOTS = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';

function elapsed(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
}

function fail(message) {
  status.className = "err";
  status.textContent = message;
  note.hidden = true;
  retry.hidden = false;
}

async function go() {
  retry.hidden = true;
  note.hidden = true;
  status.className = "";
  status.innerHTML = DOTS;
  const started = Date.now();
  let tick = 0;
  try {
    // ensure_mea gives Mea's address once it answers, or null while its task is still starting it.
    for (;;) {
      const url = await invoke("ensure_mea");
      if (url) return location.replace(url);
      const waited = Date.now() - started;
      if (waited > GIVE_UP_MS) {
        return fail(`Mea has been starting for ${elapsed(waited)} without answering. Run "bun run start" in Mea's folder to see what it prints.`);
      }
      clearInterval(tick);
      const show = () => (status.innerHTML = `${DOTS}<br>Mea is still starting (${elapsed(Date.now() - started)})`);
      show();
      tick = setInterval(show, 1000);
      note.hidden = false;
    }
  } catch (e) {
    fail(String(e));
  } finally {
    clearInterval(tick);
  }
}
retry.onclick = go;
go();
