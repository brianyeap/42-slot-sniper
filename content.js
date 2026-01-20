(() => {
  const INTERVAL_MS = 3000;
  const BEEP_FREQ = 880;
  const BEEP_DURATION = 300;

  if (window.__SLOT_WATCHER_RUNNING__) return;
  window.__SLOT_WATCHER_RUNNING__ = true;

  const endTimeInput = prompt("Enter END time (24h format, e.g. 21:00)");
  if (!/^\d{2}:\d{2}$/.test(endTimeInput)) {
    alert("Invalid time format");
    return;
  }

  const url = new URL(window.location.href);
  const teamId = url.searchParams.get("team_id");
  const projectMatch = url.pathname.match(/\/projects\/([^/]+)\//);

  if (!teamId || !projectMatch) {
    alert("Slot Watcher: unable to detect project/team");
    return;
  }

  const projectSlug = projectMatch[1];
  const todayISO = new Date().toISOString().slice(0, 10);
  const seenSlots = new Set();

  function beep() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.frequency.value = BEEP_FREQ;
    osc.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, BEEP_DURATION);
  }

  function speak(text) {
    const msg = new SpeechSynthesisUtterance(text);
    msg.lang = "en-US";
    speechSynthesis.speak(msg);
  }

  function notify(slot) {
    const start = new Date(slot.start).toLocaleTimeString();
    const end = new Date(slot.end).toLocaleTimeString();
    const msg = `Available slot from ${start} to ${end}`;
    alert(`🚨 SLOT AVAILABLE\n${msg}`);
    beep();
    speak(msg);
  }

  async function poll() {
    try {
      const now = new Date();
      const endTime = new Date(`${todayISO}T${endTimeInput}:00`);

      const apiUrl = `/projects/${projectSlug}/slots.json?team_id=${teamId}&start=${todayISO}&end=${todayISO}`;

      const res = await fetch(apiUrl, {
        headers: {
          accept: "application/json",
          "x-requested-with": "XMLHttpRequest"
        },
        credentials: "same-origin"
      });

      const data = await res.json();

      data
        .filter(s =>
          s.title === "Available" &&
          s.start.startsWith(todayISO) &&
          new Date(s.start) >= now &&
          new Date(s.end) <= endTime
        )
        .forEach(slot => {
          const key = slot.start + slot.end;
          if (!seenSlots.has(key)) {
            seenSlots.add(key);
            notify(slot);
          }
        });
    } catch (e) {
      console.error("Slot Watcher error:", e);
    }
  }

  poll();
  setInterval(poll, INTERVAL_MS);
})();
