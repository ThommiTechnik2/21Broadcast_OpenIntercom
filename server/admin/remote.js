// Live view of one station inside the admin. It drives the same panel page as
// the stations do, but reads and writes through the server, so it works for
// every device that is connected: web, Raspberry Pi, phone or beltpack.
(() => {
  const userId = Number(new URLSearchParams(window.location.search).get('user'));
  const QUIET_GAIN = 0.25; // -12 dB
  let last = null;

  async function admin(path, opts = {}) {
    const res = await fetch(`/admin/api/clients/${userId}${path}`, {
      headers: { 'content-type': 'application/json' },
      ...opts
    });
    if (!res.ok) {
      let message = res.statusText;
      try {
        message = (await res.json()).error || message;
      } catch {
        // Keep the HTTP status text if the response is not JSON.
      }
      throw new Error(message);
    }
    return res.json();
  }

  function patch(body) {
    return admin('', { method: 'PATCH', body: JSON.stringify(body) });
  }

  const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
  function sortKeys(value) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]));
  }

  // Send only what was changed here. The operator may be working on the
  // station at the same moment, and their changes must survive.
  async function saveConfig(config) {
    const changed = Object.fromEntries(
      Object.entries(config).filter(([key, value]) => !same(value, last?.[key]))
    );
    if (!Object.keys(changed).length) return { ok: true };
    return patch(changed);
  }

  async function loadState() {
    last = await admin('/panel');
    renderBanner(last);
    const audio = last.telemetry?.audio || {};
    return {
      ...structuredClone(last),
      // Locks apply to the operator, not to the admin.
      lockout: {},
      mic_gain: audio.mic_gain,
      speaker_gain: audio.speaker_gain,
      active_input_backend: null,
      requested_input_backend: null,
      playback: last.telemetry?.playback
    };
  }

  async function request(path, opts = {}) {
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (method === 'GET' && path === '/state') return loadState();
    if (method === 'PUT' && path === '/config') return saveConfig(body);
    if (path === '/mute') return patch({ talk_mode: 'muted' });
    if (path === '/unmute') return patch({ talk_mode: 'ptt' });
    throw new Error('In der Fernansicht kannst Du nicht für die Sprechstelle sprechen oder antworten.');
  }

  function decibel(value) {
    if (value == null) return '–';
    if (value <= 0.001) return 'aus';
    const db = Math.round(20 * Math.log10(value));
    return `${db > 0 ? '+' : ''}${db} dB`.replace('-', '−');
  }

  function channelName(panel, id) {
    return panel.channel_rosters.find((item) => item.channel_id === id)?.name || `Kanal ${id}`;
  }

  // Everything that can explain "I can't hear anything".
  function findings(panel) {
    if (!panel.online) return ['Die Sprechstelle ist nicht verbunden. Du siehst die gespeicherten Einstellungen.'];
    const list = [];
    const speaker = panel.telemetry?.audio?.speaker_gain;
    if (speaker != null && speaker <= QUIET_GAIN) {
      list.push(`Lautsprecher am Gerät steht auf ${decibel(speaker)}.`);
    }
    if (!panel.listen.length) list.push('Es ist kein Kanal auf Hören.');
    const quiet = panel.listen.filter((id) => (panel.vol[id] ?? 1) <= QUIET_GAIN);
    if (quiet.length) {
      list.push(`Sehr leise oder aus: ${quiet.map((id) => `${channelName(panel, id)} (${decibel(panel.vol[id])})`).join(', ')}.`);
    }
    const names = new Map(panel.channel_rosters.flatMap((item) => item.members.map((m) => [String(m.user_id), m.name])));
    const quietTalkers = Object.entries(panel.talker_vol).filter(([, gain]) => gain <= QUIET_GAIN);
    if (quietTalkers.length) {
      list.push(`Sprechstellen leise gestellt: ${quietTalkers.map(([id, gain]) => `${names.get(id) || id} (${decibel(gain)})`).join(', ')}.`);
    }
    return list;
  }

  function renderBanner(panel) {
    const banner = document.getElementById('remote-banner');
    if (!banner) return;
    const name = panel.name ? `${panel.user_id} – ${panel.name}` : `Sprechstelle ${panel.user_id}`;
    document.title = `Fernansicht ${name}`;
    const speaker = panel.telemetry?.audio?.speaker_gain;
    const mic = panel.telemetry?.audio?.mic_gain;
    const values = panel.online
      ? [
          `Lautsprecher am Gerät: ${speaker == null ? 'nicht gemeldet' : decibel(speaker)}`,
          `Mikrofon am Gerät: ${mic == null ? 'nicht gemeldet' : decibel(mic)}`,
          `Ton zur Sprechstelle: ${panel.output.rms > 0.001 ? decibel(panel.output.rms) : 'still'}`,
          `Ton von der Sprechstelle: ${panel.input.active ? decibel(panel.input.rms) : 'still'}`
        ]
      : [];
    const row = (className, text) => {
      const div = document.createElement('div');
      div.className = className;
      div.textContent = text;
      return div;
    };
    banner.replaceChildren(
      row('remote-title', `Fernansicht · ${name}`),
      ...(values.length ? [row('remote-values', values.join('  ·  '))] : []),
      ...findings(panel).map((text) => row('remote-finding', text)),
      row('remote-note', 'Regler, Mithören und Stumm wirken sofort an der Sprechstelle. Sprechen ist hier gesperrt.')
    );
  }

  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = `
      #remote-banner{border:1px solid #3b82f6;border-radius:8px;background:#1b2a3d;padding:10px 14px;display:grid;gap:4px;font-size:14px}
      .remote-title{font-weight:700;font-size:16px}
      .remote-values,.remote-note{color:#b8c4d2}
      .remote-finding{color:#ffd27a;font-weight:600}
      #channel-keys .tx-tile,#channel-keys .own,#on-air,#buttons,#alerts button,#cue-list button{pointer-events:none}
      #channel-keys .tx-tile,#buttons{opacity:.75}
    `;
    document.head.append(style);
    const banner = document.createElement('section');
    banner.id = 'remote-banner';
    document.querySelector('main').prepend(banner);
  });

  window.intercomClientApi = {
    name: 'admin-remote',
    // Every look goes over the network to the server here.
    refreshIntervalMs: 1000,
    capabilities: { setup: false, runtimeSettings: false, gain: false, macosMicrophoneModes: false },
    request,
    setup() {}
  };
})();
