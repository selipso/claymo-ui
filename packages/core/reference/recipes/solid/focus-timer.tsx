import { Button, CircularProgress, Typography } from "@claymo/solid";
import { createSignal, onCleanup } from "solid-js";

export default function FocusTimer() {
  const [work, setWork] = createSignal(true);
  const [running, setRunning] = createSignal(false);
  const [remaining, setRemaining] = createSignal(1500);
  const [notice, setNotice] = createSignal("Ready to focus");
  const [log, setLog] = createSignal("");
  let timer: number | undefined;
  let end = 0;
  function duration() {
    return work() ? 1500 : 300;
  }
  function clock(seconds: number) {
    return (
      Math.floor(seconds / 60)
        .toString()
        .padStart(2, "0") +
      ":" +
      String(seconds % 60).padStart(2, "0")
    );
  }
  function stop() {
    window.clearInterval(timer);
    setRunning(false);
  }
  function next(completed: boolean) {
    stop();
    const label = work() ? "Focus" : "Break";
    const seconds = work() ? 300 : 1500;
    if (completed) {
      setLog(
        label +
          " · " +
          duration() / 60 +
          " min · " +
          new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
          "\n" +
          log(),
      );
    }
    setWork(!work());
    setRemaining(seconds);
    setNotice(
      label +
        (completed ? " complete. " : " skipped. ") +
        (seconds === 300 ? "Break" : "Focus") +
        " ready.",
    );
  }
  function toggle() {
    if (running()) {
      stop();
      setNotice("Timer paused");
    } else {
      end = Date.now() + remaining() * 1000;
      setRunning(true);
      setNotice((work() ? "Focus" : "Break") + " started");
      timer = window.setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) {
          next(true);
          return;
        }
        if (left !== remaining()) {
          setRemaining(left);
        }
      }, 250);
    }
  }
  onCleanup(() => clearInterval(timer));
  return (
    <>
      <main class="focus-timer">
        <header>
          <Typography variant="overline" color="primary">
            Deep work
          </Typography>
          <Typography variant="h4" as="h1">
            Focus timer
          </Typography>
        </header>
        <div class="focus-timer-split">
          <section class="focus-timer-panel">
            <div class="focus-timer-clock">
              <CircularProgress
                aria-label="Time remaining"
                size={208}
                thickness={2}
                variant="determinate"
                enableTrackSlot
                value={(100 * remaining()) / duration()}
              />
              <div>
                <Typography variant="overline" color="primary">
                  {work() ? "Focus" : "Break"}
                </Typography>
                <Typography as="p" variant="h3">
                  {clock(remaining())}
                </Typography>
              </div>
            </div>
            <div class="focus-timer-line">
              <Button
                onClick={() => {
                  toggle();
                }}
              >
                {running() ? "Pause" : "Start"}
              </Button>
              <Button
                variant="text"
                onClick={() => {
                  next(false);
                }}
              >
                Skip
              </Button>
            </div>
            <div role="status">
              <Typography variant="body2" color="text.secondary">
                {notice()}
              </Typography>
            </div>
          </section>
          <section class="focus-timer-stack">
            <Typography variant="h6" as="h2">
              Session log
            </Typography>
            <Typography variant="body2" color="text.secondary">
              25 min focus · 5 min break
            </Typography>
            <div class="focus-timer-history">
              <Typography>{log() || "No sessions completed yet."}</Typography>
            </div>
          </section>
        </div>
      </main>
      <style>{`.focus-timer{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:720px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.focus-timer-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.focus-timer-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.focus-timer-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.focus-timer-split{display:grid;gap:24px;align-items:start;grid-template-columns:minmax(0,1fr)}@media(min-width:720px){.focus-timer-split{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}.focus-timer-panel{text-align:center}.focus-timer-clock{display:grid;place-items:center;position:relative}.focus-timer-clock>div{position:absolute}.focus-timer-line{justify-content:center}.focus-timer-history{white-space:pre-line}`}</style>
    </>
  );
}
