let state = { sessions: [], clients: [], devices: [], channels: [], metrics: {}, warnings: [], deepfilternet: { models: [] }, models: { models: [] } };
let selectedUser = null;
let refreshTimer = null;
let recordingModelTouched = false;
let clientEditorDirty = false;
let editingAntenna = null;
let clientTypeDefaults = {};
try { clientTypeDefaults = JSON.parse(window.localStorage.getItem('redline.clientTypeDefaults') || '{}'); } catch { clientTypeDefaults = {}; }

const page = document.body.dataset.page || 'dashboard';
const $ = (id) => document.getElementById(id);
const root = () => $('page-root');
const modalRoot = () => $('modal-root');
const editorRoot = () => $('client-detail') || modalRoot();

// German wording for values that the server and clients report in English.
const GERMAN = {
  client: 'Sprechstelle', bridge: 'Bridge', desktop: 'Desktop', mobile: 'Mobilgerät', pi: 'Pi', esp32: 'ESP32', unknown: 'unbekannt',
  ptt: 'PTT', open: 'offen', muted: 'stumm', input: 'Eingang', output: 'Ausgang', duplex: 'beide Richtungen',
  active: 'aktiv', inactive: 'nicht aktiv', talking: 'spricht', stereo: 'Stereo', configured: 'eingerichtet',
  enrolled: 'angemeldet', pending: 'wartet', rejected: 'abgelehnt', auto: 'automatisch', approval: 'mit Freigabe', 'preconfigured-only': 'nur vorbereitete',
  disabled: 'aus', enabled: 'ein', off: 'aus', running: 'läuft', starting: 'startet', stopped: 'gestoppt', failed: 'fehlgeschlagen',
  fast: 'schnell', balanced: 'ausgewogen', reliable: 'zuverlässig', accuracy_first: 'hohe Genauigkeit', low_accuracy: 'geringe Genauigkeit',
  gate_closed: 'Gate zu', peak_limited: 'durch Spitzen begrenzt', below_noise_floor: 'unter der Rauschgrenze',
  installed: 'installiert', missing: 'fehlt', downloading: 'wird geladen', unavailable: 'nicht verfügbar',
  recording: 'Aufnahme', live: 'live', manual: 'manuell', mixed: 'gemischt', direct: 'direkt', channel: 'Kanal', user: 'Teilnehmer',
  left: 'links', right: 'rechts', average: 'Mittelwert',
};
function de(value) { return Object.hasOwn(GERMAN, value) ? GERMAN[value] : value; }

async function api(path, opts = {}) {
  const res = await fetch('/admin/api' + path, {
    headers: { 'content-type': 'application/json' },
    ...opts,
  });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}
function csv(values) { return [...(values || [])].sort((a, b) => Number(a) - Number(b)).join(','); }
function parseCsv(value, { allowZero = false } = {}) {
  const minimum = allowZero ? 0 : 1;
  return String(value || '').split(',').map((v) => Number(v.trim())).filter((v) => Number.isInteger(v) && v >= minimum);
}
function sorted(values, { allowZero = false } = {}) {
  const minimum = allowZero ? 0 : 1;
  return [...new Set((values || []).map(Number).filter((v) => Number.isInteger(v) && v >= minimum))].sort((a, b) => a - b);
}
function sortedChannels(values) { return sorted(values, { allowZero: true }); }
const METER_FLOOR_DB = -60;
function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}
function dbfs(value) {
  const number = finite(value);
  if (number <= 0) return METER_FLOOR_DB;
  return Math.max(METER_FLOOR_DB, Math.min(0, 20 * Math.log10(number)));
}
function dbfsText(value) {
  const number = finite(value);
  if (number <= 0) return '−∞ dBFS';
  return `${dbfs(number).toFixed(0)} dBFS`;
}
function meterPercent(value) {
  return Math.max(0, Math.min(100, Math.round(((dbfs(value) - METER_FLOOR_DB) / -METER_FLOOR_DB) * 100)));
}
function levelText(value) {
  return `${dbfsText(value)} / ${pct(value)} linear`;
}
function meter(value, cls = '', peakValue = null) {
  const fill = meterPercent(value);
  const peak = peakValue == null ? null : meterPercent(peakValue);
  const title = peak == null ? `RMS ${levelText(value)}` : `RMS ${levelText(value)}; Spitze ${levelText(peakValue)}`;
  return `<span class="meter ${cls}" title="${esc(title)}" aria-label="${esc(title)}"><span class="fill" style="width:${fill}%"></span>${peak == null ? '' : `<span class="peak" style="left:${peak}%"></span>`}</span>`;
}
function badge(text, cls = '') { return `<span class="badge ${cls}">${esc(de(text))}</span>`; }
function pct(value) { return `${Math.round((Number(value) || 0) * 100)}%`; }
function desired(userId) { return (state.clients || []).find((client) => client.user_id === userId); }
function session(userId) { return (state.sessions || []).find((item) => item.user_id === userId); }
function deviceByUser(userId) { return (state.devices || []).find((item) => item.user_id === Number(userId)); }
function deviceByUid(uid) { return (state.devices || []).find((item) => item.client_uid === uid); }
function mergedUsers() {
  return sorted([...(state.clients || []).map((c) => c.user_id), ...(state.sessions || []).map((s) => s.user_id), ...(state.devices || []).map((d) => d.user_id)]);
}
function nextUserId() {
  const used = new Set(mergedUsers());
  let id = 1;
  while (used.has(id)) id += 1;
  return id;
}
function clientLabel(id) {
  const d = desired(Number(id)) || {};
  const s = session(Number(id)) || {};
  const device = deviceByUser(Number(id)) || {};
  const name = d.name || s.name || device.name || '';
  return name ? `${id} ${name}` : `${id}`;
}
function clientUidForUser(id) {
  return desired(Number(id))?.client_uid || session(Number(id))?.client_uid || deviceByUser(Number(id))?.client_uid || '';
}
function clientEditorName(id, cfg, live) {
  const device = deviceByUser(Number(id)) || {};
  const uid = cfg.client_uid || live.client_uid || device.client_uid || '';
  const role = cfg.role || live.role || device.role || '';
  const name = String(cfg.name || live.name || device.name || '').trim();
  return name && name !== uid && name !== role ? name : '';
}
function persistClientTypeDefaults() {
  window.localStorage.setItem('redline.clientTypeDefaults', JSON.stringify(clientTypeDefaults));
}
function defaultCapabilitiesForType(type) {
  const actions = ['transmit', 'alert', 'apply_preset', 'set_talk_mode', 'route_edit'];
  const base = {
    advertised: false,
    client_kind: type || 'unknown',
    supports_processing: false,
    supports_native_voice_processing: false,
    supports_esp32_audio: false,
    supports_stereo: false,
    supports_ifb: false,
    supports_local_api: false,
    supports_device_selection: false,
    button_action_types: actions,
  };
  if (type === 'desktop') return { ...base, supports_processing: true, supports_native_voice_processing: true, supports_stereo: true, supports_ifb: true, supports_local_api: true, supports_device_selection: true };
  if (type === 'mobile') return { ...base, supports_native_voice_processing: true, supports_stereo: true, supports_ifb: true };
  if (type === 'pi') return { ...base, supports_stereo: true, supports_ifb: true, supports_local_api: true, supports_device_selection: true };
  if (type === 'esp32') return { ...base, supports_esp32_audio: true, button_action_types: actions };
  if (type === 'bridge') return { ...base, supports_stereo: true, supports_device_selection: true, button_action_types: [] };
  return { ...base, client_kind: 'desktop', supports_processing: true, supports_native_voice_processing: true, supports_stereo: true, supports_ifb: true, supports_local_api: true, supports_device_selection: true };
}
function fallbackClientType(userId, cfg = {}, live = {}, device = {}) {
  const stored = clientTypeDefaults[userId];
  if (stored) return stored;
  if ((cfg.role || live.role || device.role) === 'bridge') return 'bridge';
  const kind = live.capture?.runtime?.client_kind || live.capabilities?.client_kind || device.capabilities?.client_kind;
  if (kind && kind !== 'unknown') return kind;
  return 'desktop';
}
function capabilityContext(userId, cfg = {}, live = {}, device = {}) {
  if (live.capabilities?.advertised) return { capabilities: live.capabilities, source: 'live gemeldet', fallback: false };
  if (device.capabilities?.advertised) return { capabilities: device.capabilities, source: 'zuletzt gemeldet', fallback: false };
  const type = fallbackClientType(userId, cfg, live, device);
  return { capabilities: defaultCapabilitiesForType(type), source: `Standard für ${de(type)}`, fallback: true };
}
function clientSupportedCodecs(userId, cfg = {}, live = {}, device = {}, capabilities = {}) {
  const liveCodecs = live.supported_codecs || [];
  if (liveCodecs.length) return liveCodecs;
  const deviceCodecs = device.supported_codecs || [];
  if (deviceCodecs.length) return deviceCodecs;
  if ((capabilities.client_kind || '') === 'bridge') return ['pcm16', 'pcm24', 'pcm48', 'opus'];
  return ['pcm16', 'pcm24', 'pcm48', 'opus'];
}
function clientAdvertisedButtons(live = {}, device = {}) {
  return (live.advertised_buttons || []).length ? live.advertised_buttons : (device.advertised_buttons || []);
}
function channelLabel(id) {
  const ch = (state.channels || []).find((item) => item.id === Number(id));
  return ch ? `${id} ${ch.name}` : `${id}`;
}
function collectChannels(client, ids) {
  for (const ch of client.listen || []) ids.add(Number(ch));
  for (const ch of client.tx || []) ids.add(Number(ch));
  for (const ch of client.priority_channels || []) ids.add(Number(ch));
  for (const ch of Object.keys(client.vol || {})) ids.add(Number(ch));
  for (const ch of Object.keys(client.stereo?.channel_pan || {})) ids.add(Number(ch));
  for (const ch of client.ifb?.program || []) ids.add(Number(ch));
  for (const ch of client.ifb?.interrupt || []) ids.add(Number(ch));
  for (const button of client.buttons || []) {
    for (const action of button.actions || []) {
      if (action.type === 'transmit') for (const ch of action.channels || []) ids.add(Number(ch));
    }
  }
}
function allChannelIds(extra = []) {
  const ids = new Set((state.channels || []).map((ch) => Number(ch.id)));
  for (const item of state.clients || []) collectChannels(item, ids);
  for (const item of state.sessions || []) collectChannels(item, ids);
  for (const item of extra) collectChannels(item, ids);
  if (!ids.size) ids.add(0);
  return sortedChannels([...ids]);
}
function defaultLockout() {
  return {
    allow_channels: true, allow_volumes: true, allow_codec: true, allow_talk_mode: true,
    allow_priority: true, allow_buttons: true, allow_ifb: true, allow_device_selection: true,
    allow_local_api: true,
  };
}
function defaultProcessing() {
  return {
    mode: 'auto',
    engine: 'built_in',
    profile: 'voice',
    high_pass: true,
    noise_gate: true,
    compressor: true,
    presence: true,
    vad: true,
    transient_suppression: true,
    native_voice_processing: true,
    fallback_to_builtin: true,
    deep_filter_model: '',
    deep_filter_backend: 'auto',
    apple_compute_units: 'all',
    worker_queue_frames: 12,
    pipeline: [],
    normalization: {
      enabled: false,
      target_rms: 0.14,
      max_boost: 4,
      max_attenuation: 8,
      adaptation_ms: 250,
      noise_floor_rms: 0.012,
    },
  };
}
function processingPipelinePresetValue(pipeline) {
  const engines = (pipeline || []).filter(stage => stage?.enabled !== false).map(stage => stage.engine).join(',');
  const known = ['', 'webrtc,built_in', 'webrtc,rnnoise,built_in', 'rnnoise,built_in', 'deepfilternet,built_in'];
  return known.includes(engines) ? engines : '';
}
function processingPipelineFromPreset(value) {
  return (value || '').split(',').filter(Boolean).map(engine => ({ engine, enabled: true }));
}
function processingStageText(status) {
  const stages = status?.stages || [];
  if (!stages.length) return '';
  return stages.map(stage => {
    const backend = stage.backend ? `/${stage.backend}` : '';
    const time = Number.isFinite(stage.inference_ms) ? ` ${Number(stage.inference_ms).toFixed(1)}ms` : '';
    return `${stage.engine}${backend}${stage.available === false ? ' nicht verfügbar' : ''}${stage.bypassed ? ' umgangen' : ''}${time}`;
  }).join(' -> ');
}
function normalizationStatusText(status) {
  if (!status) return '';
  const gain = Number(status.applied_gain || 1).toFixed(2);
  const input = meterPercent(status.input_rms);
  const output = meterPercent(status.output_rms);
  const target = meterPercent(status.target_rms);
  if (status.active) {
    return `${gain}x Eingang ${input}% -> ${output}% Ziel ${target}%${status.reason && status.reason !== 'active' ? ` (${status.reason})` : ''}`;
  }
  return `umgangen: ${de(status.reason || 'inactive')} Eingang ${input}% Ziel ${target}%`;
}
function pipelineStatusHtml(live = {}) {
  const rows = [];
  const processing = live.processing_status || {};
  if (processing.engine) rows.push(`<span>Aktive Engine ${esc(processing.engine)}</span>`);
  const stageText = processingStageText(processing);
  if (stageText) rows.push(`<span>Stufen ${esc(stageText)}</span>`);
  const normalization = normalizationStatusText(processing.normalization);
  if (normalization) rows.push(`<span>Pegelautomatik ${esc(normalization)}</span>`);
  if (processing.engine_detail) rows.push(`<span>${esc(processing.engine_detail)}</span>`);
  if (state.deepfilternet?.detail) rows.push(`<span>${esc(state.deepfilternet.detail)}</span>`);
  if (!rows.length) rows.push('<span>Diese Sprechstelle hat noch keinen Bearbeitungsstatus gemeldet.</span>');
  return `<div class="pipeline-status wide">${rows.join('')}</div>`;
}
function deepFilterNetModelOptions(selected) {
  const models = state.deepfilternet?.models || [];
  const values = new Set(models.map((model) => model.path));
  const options = [`<option value="">Kein DeepFilterNet-Modell gewählt</option>`];
  if (selected && !values.has(selected)) {
    options.push(`<option value="${esc(selected)}" selected>Aktueller eigener Pfad -  ${esc(selected)}</option>`);
  }
  for (const model of models) {
    const selectedAttr = selected && selected === model.path ? ' selected' : '';
    const runtime = model.runtime ? ` (${model.runtime})` : '';
    options.push(`<option value="${esc(model.path)}"${selectedAttr}>${esc(model.name)}${esc(runtime)}</option>`);
  }
  if (!models.length) {
    options.push(`<option value="" disabled>Keine Modelle gefunden in ${esc(state.deepfilternet?.model_dir || 'deepfilternet-models')}</option>`);
  }
  return options.join('');
}
function deepFilterNetCoreMlStatusHtml() {
  const deepFilter = state.deepfilternet || {};
  const packages = deepFilter.coreml_packages || [];
  if (!deepFilter.coreml_compiled && !packages.length) return '';
  const support = deepFilter.coreml_compiled
    ? 'Dieser macOS-Build unterstützt Core ML. Für die Apple-Beschleunigung ein vollständiges Core-ML-Paket und das Core-ML-Backend wählen; ONNX-Archive laufen über Tract.'
    : 'Dieser Server-Build enthält keine Unterstützung für Core-ML-Pakete.';
  const packageText = packages.length
    ? ` Pakete: ${packages.map((pkg) => `${pkg.name}${pkg.complete ? '' : ' unvollständig'}`).join(', ')}.`
    : '';
  return `<p class="muted wide">${esc(support + packageText)}</p>`;
}
function deepFilterNetBackendOptions() {
  const coremlLabel = state.deepfilternet?.coreml_runtime_available ? 'Apple Core ML' : 'Apple Core ML (geplant)';
  return `<option value="auto">Auto</option><option value="tract">Tract CPU</option><option value="coreml">${esc(coremlLabel)}</option>`;
}
function defaultEsp32Audio() {
  return {
    enabled: false,
    adc_input: 'difference',
    mic_pga_gain_db: 9,
    capture_channel: 'left',
    mic_software_gain_percent: 100,
    speaker_software_gain_percent: 100,
    notification_gain_percent: 50,
    high_pass_enabled: true,
    alc_enabled: true,
    noise_gate_enabled: true,
    sidetone: { mode: 'off', firmware_gain_percent: 25, codec_bypass_gain_percent: 25, mic_bypass_gain_percent: 100 },
  };
}
function defaultClient(userId) {
  return {
    user_id: userId || nextUserId(), client_uid: null, role: 'client', name: '', own_channel: null, on_air_channel: null, listen: [], tx: [], vol: {}, talker_vol: {},
    codec: 'pcm16', opus_profile: 'speech_24_standard', talk_mode: 'ptt', priority: false,
    priority_channels: [], buttons: [], ifb: { enabled: false, program: [], interrupt: [], duck_gain: 0.125 },
    lockout: defaultLockout(), stereo: { enabled: false, channel_pan: {} }, processing: defaultProcessing(),
    esp32_audio: defaultEsp32Audio(),
  };
}
function shownClient(userId) { return { ...defaultClient(userId), ...(session(userId) || {}), ...(desired(userId) || {}) }; }
function codecName(codec) {
  return { pcm16: 'PCM 16', pcm24: 'PCM 24', pcm48: 'PCM 48', opus: 'Opus' }[codec] || codec || '-';
}
function normalizeOpusProfile(profile) {
  return {
    speech_low: 'speech_16_low',
    speech_standard: 'speech_24_standard',
    speech_high: 'speech_48_high',
    music_high: 'music_48',
  }[profile] || profile || 'speech_24_standard';
}
function opusProfileName(profile) {
  return {
    speech_16_low: 'Sprache 16 niedrig',
    speech_24_standard: 'Sprache 24 Standard',
    speech_48_high: 'Sprache 48 hoch',
    music_48: 'Musik 48',
  }[normalizeOpusProfile(profile)] || profile || 'Sprache 24 Standard';
}
function audioLabel(item) {
  const codec = codecName(item.codec);
  return item.codec === 'opus' ? `${codec} ${opusProfileName(item.opus_profile)}` : codec;
}
function codecOptionsHtml(live = {}, cfg = {}, supportedCodecs = null) {
  const supported = new Set(supportedCodecs || live.supported_codecs || []);
  const canValidate = supported.size > 0;
  const current = cfg.codec || 'pcm16';
  const options = [
    ['pcm16', 'PCM wenig CPU-Last (16 kHz)'],
    ['pcm24', 'PCM ausgewogen (24 kHz)'],
    ['pcm48', 'PCM hohe Qualität (48 kHz)'],
    ['opus', 'Opus'],
  ].filter(([value]) => !supported.size || supported.has(value));
  if (current && !options.some(([value]) => value === current)) {
    options.unshift([current, `${codecName(current)} (aktuell gespeichert)`]);
  }
  return options.map(([value, label]) => {
    const unsupported = canValidate && !supported.has(value);
    const selected = current === value;
    const suffix = unsupported ? ' (von der verbundenen Sprechstelle nicht unterstützt)' : '';
    return `<option value="${value}" ${selected ? 'selected' : ''} ${unsupported && !selected ? 'disabled' : ''} ${unsupported && selected ? 'hidden' : ''}>${label}${suffix}</option>`;
  }).join('');
}
function liveCodecNoteHtml(live = {}, cfg = {}, supportedCodecs = null, source = 'Meldung der Sprechstelle') {
  const codecs = supportedCodecs || live.supported_codecs || [];
  if (!codecs.length) return '';
  const supported = new Set(codecs);
  if (!supported.has(cfg.codec || 'pcm16')) {
    return `<p class="muted wide">Die verbundene Sprechstelle meldet den gewünschten Codec ${esc(codecName(cfg.codec))} nicht. Der Server speichert ihn, überträgt aber mit ${esc(codecName(live.codec))}, bis die Sprechstelle ihn unterstützt.</p>`;
  }
  return `<p class="muted wide">Codecs (${esc(source)}): ${codecs.map(codecName).join(', ')}</p>`;
}
function alertTargetLabel(target) { return !target ? '-' : `${de(target.kind)} ${target.id ?? ''}`; }
function directCallSummary(calls) {
  const active = (calls || []).filter((call) => call.active);
  return active.length ? active.map((call) => `${call.caller}->${call.target}${call.duck ? ' (absenken)' : ''}`).join(', ') : '-';
}
function buttonActionSummary(button) {
  const actions = button.actions || [];
  if (!actions.length) return 'keine Aktionen';
  return actions.map((action) => {
    if (action.type === 'transmit') return `Sprechen Kanal ${csv(action.channels)} Teilnehmer ${csv(action.users)}${action.duck ? ' (absenken)' : ''}`;
    if (action.type === 'alert') return `Meldung ${(action.targets || []).map(alertTargetLabel).join(', ')}`;
    if (action.type === 'apply_preset') return `Preset ${action.preset_id}`;
    if (action.type === 'set_talk_mode') return `Sprechmodus ${de(action.mode)}`;
    if (action.type === 'route_edit') return 'Routing ändern';
    return action.type;
  }).join(' | ');
}
function userRows() {
  return mergedUsers().map((id) => {
    const d = desired(id) || {};
    const s = session(id) || {};
    const item = { ...d, ...s };
    const input = s.input || {};
    const output = s.output || {};
    return `<tr class="clickable" data-open-client="${id}">
      <td><strong>${esc(clientLabel(id))}</strong></td>
      <td>${esc(de(item.role || 'client'))}</td>
      <td>${bridgeText(item)}</td>
      <td>${s.addr ? badge('online') : badge('offline', 'offline')}</td>
      <td>${esc(audioLabel(item))}</td>
      <td>${item.stereo?.enabled ? badge(item.stereo_status?.active ? 'stereo' : 'configured', item.stereo_status?.active ? '' : 'warn') : '-'}</td>
      <td>${esc(de(item.talk_mode || 'ptt'))}</td>
      <td>${s.regular_talk_active ? badge('active', 'talk') : '-'}</td>
      <td>${input.active ? badge('talking', 'talk') : '-'}</td>
      <td>${meter(input.rms, '', input.peak)}</td>
      <td>${meter(output.rms, 'out', output.peak)}</td>
      <td>${csv(item.listen)}</td>
      <td>${csv(item.tx)}</td>
      <td>${s.queue_depth ?? ''}</td>
      <td>${healthText(s)}</td>
    </tr>`;
  }).join('');
}
function clientField(label, value, cls = '') {
  return `<div class="client-field ${cls}"><dt>${esc(label)}</dt><dd>${value || '-'}</dd></div>`;
}
function clientCards() {
  const cards = mergedUsers().map((id) => {
    const d = desired(id) || {};
    const s = session(id) || {};
    const item = { ...d, ...s };
    const input = s.input || {};
    const output = s.output || {};
    const online = !!s.addr;
    const bridge = bridgeText(item);
    return `<article class="client-card clickable ${selectedUser === id ? 'active' : ''}" data-open-client="${id}" role="button" tabindex="0">
      <div class="client-card-head">
        <div class="client-title"><strong>${esc(clientLabel(id))}</strong><span>${esc(de(item.role || 'client'))} · ${esc(audioLabel(item))}</span></div>
        <div class="client-badges">${online ? badge('online') : badge('offline', 'offline')}${item.stereo?.enabled ? badge(item.stereo_status?.active ? 'stereo' : 'Stereo eingestellt', item.stereo_status?.active ? '' : 'warn') : ''}</div>
      </div>
      ${(item.role || '') === 'bridge' ? `<div class="client-card-bridge">${bridge}</div>` : ''}
      <dl class="client-card-grid">
        ${clientField('Sprechmodus', esc(de(item.talk_mode || 'ptt')))}
        ${clientField('Sprechtaste', s.regular_talk_active ? badge('active', 'talk') : '-')}
        ${clientField('Spricht', input.active ? badge('talking', 'talk') : '-')}
        ${clientField('Eingang', meter(input.rms, '', input.peak), 'meter-field')}
        ${clientField('Ausgang', meter(output.rms, 'out', output.peak), 'meter-field')}
        ${clientField('Hört', esc(csv(item.listen) || '-'))}
        ${clientField('Spricht auf', esc(csv(item.tx) || '-'))}
        ${clientField('Puffer', esc(s.queue_depth ?? '-'))}
        ${clientField('Zustand', healthText(s), 'wide-field')}
      </dl>
    </article>`;
  }).join('');
  return cards ? `<div class="client-card-list">${cards}</div>` : '<p class="muted">Keine Sprechstellen.</p>';
}
function healthText(s) {
  const parts = [];
  if (s.transport?.source_frames_dropped) parts.push(`${s.transport.source_frames_dropped} verworfen`);
  if (s.transport?.malformed_packets) parts.push(`${s.transport.malformed_packets} fehlerhaft`);
  if ((s.role || '') === 'bridge' && !s.bridge) parts.push('Bridge meldet keinen Status');
  if (s.processing_status?.active) {
    const engine = s.processing_status.engine || s.processing?.engine || 'built_in';
    const engineWarn = s.processing_status.engine_available === false ? ' nicht verfügbar' : '';
    const stageCount = s.processing_status.stages?.length ? ` ${s.processing_status.stages.length} Stufen` : '';
    parts.push(`DSP ${engine}${engineWarn}${stageCount} ${s.processing_status.gate_open ? 'Gate offen' : 'Gate zu'}`);
    if (s.processing_status.normalization?.active) {
      parts.push(`Pegel ${Number(s.processing_status.normalization.applied_gain || 1).toFixed(2)}x`);
    }
  } else if (s.processing_status?.engine_available === false) {
    parts.push(`DSP ${(s.processing_status.engine || 'Engine')} nicht verfügbar`);
  }
  if (s.output?.limiter_reduction_db > 0.1) parts.push(`Limiter ${s.output.limiter_reduction_db.toFixed(1)} dB`);
  const telemetry = s.capture?.client_transport || {};
  const playback = s.capture?.playback || {};
  if (telemetry.malformed_packets || telemetry.decode_errors) parts.push(`RX verworfen ${telemetry.malformed_packets || 0}/${telemetry.decode_errors || 0}`);
  if (telemetry.packet_encode_errors || telemetry.tx_queue_drops || telemetry.tx_send_failures) parts.push(`TX verworfen ${telemetry.packet_encode_errors || 0}/${telemetry.tx_queue_drops || 0}/${telemetry.tx_send_failures || 0}`);
  if (playback.underflows || playback.overflows) parts.push(`Wiedergabe U/O ${playback.underflows || 0}/${playback.overflows || 0}`);
  if (s.capture?.desktop?.post_gain_clipped_samples) parts.push(`Desktop übersteuert ${s.capture.desktop.post_gain_clipped_samples}`);
  if (s.capture?.desktop?.post_gain) parts.push(`Mikrofon ${dbfsText(s.capture.desktop.post_gain.rms)} RMS`);
  if (s.capture?.audio?.post_gain_clipped_samples && !s.capture?.desktop) parts.push(`übersteuert ${s.capture.audio.post_gain_clipped_samples}`);
  if (s.capture?.audio?.input && !s.capture?.desktop && !s.capture?.selected) parts.push(`Mikrofon ${dbfsText(s.capture.audio.input.rms)} RMS`);
  if (!s.capture?.desktop && (s.capture?.raw_clipped_samples || s.capture?.software_clipped_samples)) parts.push(`Aufnahme übersteuert ${s.capture.raw_clipped_samples || 0}/${s.capture.software_clipped_samples || 0}`);
  if (!s.capture?.desktop && s.capture?.selected?.dc_offset && Math.abs(s.capture.selected.dc_offset) > 0.08) parts.push(`Aufnahme DC ${pct(s.capture.selected.dc_offset)}`);
  if (s.capture?.selected && !s.capture?.desktop) parts.push(`Mikrofon ${dbfsText(s.capture.selected.rms)} RMS`);
  return parts.length ? `<span class="health-warn">${esc(parts.join(', '))}</span>` : '-';
}
function bridgeText(item = {}) {
  if ((item.role || '') !== 'bridge') return '-';
  const bridge = item.bridge;
  if (!bridge) return '<span class="muted">nicht gemeldet</span>';
  const parts = [de(bridge.mode || 'duplex')];
  if (bridge.input_device) parts.push(`Eingang ${bridge.input_device}`);
  if (bridge.output_device) parts.push(`Ausgang ${bridge.output_device}`);
  if ((bridge.tx || []).length) parts.push(`sendet auf ${csv(bridge.tx)}`);
  if ((bridge.listen || []).length) parts.push(`hört ${csv(bridge.listen)}`);
  const gains = [];
  if (Number.isFinite(Number(bridge.input_gain)) && Number(bridge.input_gain) !== 1) gains.push(`Eingang ${Number(bridge.input_gain).toFixed(2)}x`);
  if (Number.isFinite(Number(bridge.output_gain)) && Number(bridge.output_gain) !== 1) gains.push(`Ausgang ${Number(bridge.output_gain).toFixed(2)}x`);
  if (gains.length) parts.push(`Gain ${gains.join('/')}`);
  if (bridge.note) parts.push(bridge.note);
  return `<span class="bridge-detail" title="${esc(parts.join(' | '))}">${esc(parts.join(' | '))}</span>`;
}

function renderShell() {
  document.querySelectorAll('[data-nav]').forEach((link) => link.classList.toggle('active', link.dataset.nav === page));
  const online = (state.sessions || []).filter((s) => s.addr).length;
  $('summary').textContent = `${online}/${mergedUsers().length} online | ${(state.channels || []).length} Kanäle | ${(state.active_alerts || []).length} Meldungen`;
}
async function refresh() {
  state = await api('/state');
  renderShell();
  renderPage();
  restoreTableScroll();
}
// Every refresh rebuilds the tables, so their scroll position is kept here.
const tableScroll = new Map();
let lastTableScroll = 0;
function tableScrollKey(wrap) {
  const card = wrap.closest('.card');
  const title = card?.querySelector('h2')?.textContent || '';
  return `${title}#${card ? [...card.querySelectorAll('.table-wrap')].indexOf(wrap) : 0}`;
}
function restoreTableScroll() {
  root().querySelectorAll('.table-wrap').forEach((wrap) => {
    const saved = tableScroll.get(tableScrollKey(wrap));
    if (!saved) return;
    wrap.scrollLeft = saved.left;
    wrap.scrollTop = saved.top;
  });
}
document.addEventListener('scroll', (e) => {
  const wrap = e.target;
  if (!wrap.classList?.contains('table-wrap') || !root().contains(wrap)) return;
  const key = tableScrollKey(wrap);
  const saved = tableScroll.get(key) || { left: 0, top: 0 };
  // Restoring the position fires this event too, without any change.
  if (saved.left === wrap.scrollLeft && saved.top === wrap.scrollTop) return;
  tableScroll.set(key, { left: wrap.scrollLeft, top: wrap.scrollTop });
  lastTableScroll = Date.now();
}, true);
function renderPage() {
  if (page === 'clients') return renderClientsPage();
  if (page === 'routing') return renderRoutingPage();
  if (page === 'presets') return renderPresetsPage();
  if (page === 'calls') return renderCallsPage();
  if (page === 'recording') return renderRecordingPage();
  if (page === 'antennas') return renderAntennasPage();
  if (page === 'system') return renderSystemPage();
  return renderDashboardPage();
}

function renderWarnings(limit = 8) {
  const warnings = [
    ...antennaWarnings(),
    ...(state.warnings || []).map((warn) => ({ label: clientLabel(warn.user_id), message: warn.message })),
  ];
  if (!warnings.length) return '<div class="muted">Keine Warnungen.</div>';
  return warnings.slice(0, limit).map((warn) => `<div class="warn-box"><strong>${esc(warn.label)}</strong>: ${esc(warn.message)}</div>`).join('');
}
function renderAlertTable(alerts = state.active_alerts || [], actions = false) {
  const rows = alerts.map((alert) => `<tr>
    <td>${alert.id}</td><td>${esc(clientLabel(alert.sender))}</td><td>${esc(alertTargetLabel(alert.target))}</td>
    <td>${esc(alert.message || '')}</td>
    <td>${(alert.recipients || []).map((r) => `${esc(clientLabel(r.user_id))}${r.acked_at_ms ? ' (quittiert)' : ''}`).join(', ')}</td>
    ${actions ? `<td><button data-cancel-alert="${alert.id}" type="button">Aufheben</button></td>` : ''}
  </tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>ID</th><th>Absender</th><th>Ziel</th><th>Text</th><th>Empfänger</th>${actions ? '<th></th>' : ''}</tr></thead><tbody>${rows || `<tr><td colspan="${actions ? 6 : 5}" class="muted">Keine aktiven Meldungen</td></tr>`}</tbody></table></div>`;
}

function renderDashboardPage() {
  const online = (state.sessions || []).filter((s) => s.addr).length;
  const talking = (state.sessions || []).filter((s) => s.input?.active).length;
  const rec = state.recording || {};
  root().innerHTML = `
    <div class="grid five">
      <section class="card metric"><span class="muted">Sprechstellen online</span><strong>${online}</strong><span>${mergedUsers().length} eingerichtet oder verbunden</span></section>
      <section class="card metric"><span class="muted">Sprechen gerade</span><strong>${talking}</strong><span>nach Eingangspegel (RMS)</span></section>
      ${antennaMetricHtml()}
      <section class="card metric"><span class="muted">Meldungen</span><strong>${(state.active_alerts || []).length}</strong><span>${(state.recent_alerts || []).length} kürzlich</span></section>
      <section class="card metric"><span class="muted">Aufnahme</span><strong>${rec.active ? 'An' : 'Aus'}</strong><span>${rec.active ? esc(rec.session_id || '') : 'nicht aktiv'}</span></section>
    </div>
    ${state.emergency?.active ? `<section class="card">${badge('Notruf aktiv', 'danger')} Quelle ${esc(clientLabel(state.emergency.source))}; Empfänger ${csv(state.emergency.recipients)}</section>` : ''}
    <section class="card"><div class="card-head"><h2>Live-Sprechmatrix</h2><a href="/admin/routing/">Routing</a></div>${liveTalkMatrixHtml()}</section>
    <div class="grid two">
      <section class="card"><div class="card-head"><h2>Sprechstellen</h2><a href="/admin/clients/">Sprechstellen öffnen</a></div>${clientTable(['Teilnehmer','Rolle','Status','Codec','Sprechmodus','Spricht','Eingang','Ausgang'], userRowsForDashboard())}</section>
      <section class="card"><div class="card-head"><h2>Warnungen</h2><a href="/admin/system/">System</a></div>${renderWarnings()}</section>
      <section class="card"><div class="card-head"><h2>Aktive Meldungen</h2><a href="/admin/calls/">Rufe &amp; Meldungen</a></div>${renderAlertTable()}</section>
      <section class="card"><div class="card-head"><h2>Aufnahme</h2><a href="/admin/recording/">Aufnahme</a></div>${recordingSummary()}</section>
    </div>`;
}
function userRowsForDashboard() {
  return mergedUsers().map((id) => {
    const d = desired(id) || {};
    const s = session(id) || {};
    const item = { ...d, ...s };
    return `<tr><td>${esc(clientLabel(id))}</td><td>${esc(de(item.role || 'client'))}</td><td>${s.addr ? badge('online') : badge('offline', 'offline')}</td><td>${esc(audioLabel(item))}</td><td>${esc(de(item.talk_mode || 'ptt'))}</td><td>${s.input?.active ? badge('talking', 'talk') : '-'}</td><td>${meter(s.input?.rms, '', s.input?.peak)}</td><td>${meter(s.output?.rms, 'out', s.output?.peak)}</td></tr>`;
  }).join('');
}
function clientTable(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}" class="muted">Keine Sprechstellen.</td></tr>`}</tbody></table></div>`;
}
function recordingSummary() {
  const rec = state.recording || {};
  const live = state.transcription || {};
  const accel = live.acceleration?.active_backend || rec.engine?.acceleration?.active_backend || 'cpu';
  return `<div class="status-line">${rec.active ? badge('active') : badge('inactive', 'offline')}<span>Teilnehmer ${csv(rec.recorded_users || []) || '-'}</span><span>Frames ${rec.frames_recorded || 0}</span><span>Transkripte ${rec.transcript_segments || 0}</span></div>
    <div class="status-line">${live.active ? badge('Live-Transkription') : badge('Live aus', 'offline')}<span>Engine ${esc(de(live.engine || rec.engine?.mode || 'disabled'))}</span><span>Modus ${esc(de(live.mode || 'balanced'))}</span><span>Qualität ${esc(de(live.model_quality || rec.engine?.model_quality || 'unknown'))}</span><span>Beschleunigung ${esc(accel)}</span><span>Wartend ${live.queued_jobs || 0}</span><span>Verworfen ${live.dropped_jobs || 0}</span></div>
    <p class="muted">Whisper ${rec.engine?.available || live.available ? 'eingerichtet' : 'nicht eingerichtet'}${(live.model_recommendation || rec.engine?.model_recommendation) ? `: ${esc(live.model_recommendation || rec.engine.model_recommendation)}` : ''}${(live.last_error || rec.engine?.last_error) ? `: ${esc(live.last_error || rec.engine.last_error)}` : ''}</p>`;
}

function renderClientsPage() {
  root().innerHTML = `
    <div class="clients-page">
      <section class="card clients-enrollment">
        <div class="card-head"><h2>Geräte-Anmeldung</h2><span class="muted">Regel: ${esc(de(state.enrollment_policy || 'auto'))}</span></div>
        <div class="table-wrap device-table"><table><thead><tr><th>Gerät</th><th>Sprechstelle</th><th>Status</th><th>Art</th><th>Zuletzt gesehen</th><th>Warnungen</th><th></th></tr></thead><tbody>${deviceRows() || '<tr><td colspan="7" class="muted">Keine angemeldeten oder wartenden Geräte.</td></tr>'}</tbody></table></div>
      </section>
      <div class="clients-layout">
        <section class="card client-selection">
          <div class="card-head"><h2>Sprechstellen</h2><button id="add-client" class="primary" type="button">Sprechstelle hinzufügen</button></div>
          ${clientCards()}
        </section>
        <section id="client-detail" class="card client-detail">
          ${selectedUser ? clientDetailHtml(selectedUser) : '<div class="empty-panel"><h2>Sprechstelle wählen</h2><p class="muted">Wähle eine Sprechstelle oder füge eine neue hinzu, um Einrichtung, Routing und Audiobearbeitung auf dem Server einzustellen.</p></div>'}
        </section>
      </div>
    </div>`;
  $('add-client').onclick = () => openClientEditor(nextUserId());
  root().querySelectorAll('[data-open-client]').forEach((row) => row.onclick = () => openClientEditor(Number(row.dataset.openClient)));
  root().querySelectorAll('[data-open-client]').forEach((row) => row.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openClientEditor(Number(row.dataset.openClient));
    }
  });
  root().querySelectorAll('[data-approve-device]').forEach((button) => button.onclick = () => updateDevice(button.dataset.approveDevice, 'approve'));
  root().querySelectorAll('[data-reject-device]').forEach((button) => button.onclick = () => updateDevice(button.dataset.rejectDevice, 'reject'));
  root().querySelectorAll('[data-assign-device]').forEach((select) => select.onchange = () => assignDevice(select.dataset.assignDevice, Number(select.value)));
  root().querySelectorAll('[data-delete-device]').forEach((button) => button.onclick = () => deleteDevice(button.dataset.deleteDevice));
  if (selectedUser) bindClientEditor(buildClientEditorConfig(selectedUser));
}

function remoteUrl(id) { return `/admin/remote/?user=${encodeURIComponent(id)}`; }
function deviceStatusHtml(device) {
  if (device.status === 'rejected') return badge('rejected', 'danger');
  if (device.status === 'pending') return badge('pending', 'warn');
  return `<a class="remote-link" href="${remoteUrl(device.user_id)}" target="_blank" title="Fernansicht der Sprechstelle öffnen">${badge('enrolled')} ↗</a>`;
}
// A device can take over any station that is set up for its kind.
function deviceStationSelect(device) {
  const current = Number(device.user_id);
  const bridge = (role) => (role || 'client') === 'bridge';
  const ids = (state.clients || [])
    .filter((client) => client.user_id === current || bridge(client.role) === bridge(device.role))
    .map((client) => Number(client.user_id));
  if (!ids.includes(current)) ids.push(current);
  const options = ids.sort((a, b) => a - b).map((id) => {
    const taken = id !== current && deviceByUser(id) ? ' (hat ein Gerät)' : '';
    return `<option value="${id}" ${id === current ? 'selected' : ''}>${esc(clientLabel(id))}${taken}</option>`;
  });
  return `<select data-assign-device="${esc(device.client_uid || '')}" title="Sprechstelle für dieses Gerät wählen">${options.join('')}</select>`;
}
function deviceKindLabel(device) {
  const kind = device.capabilities?.client_kind;
  return de(kind && kind !== 'unknown' ? kind : device.role || 'client');
}
function lastSeenLabel(device) {
  if (session(Number(device.user_id))?.addr) return 'jetzt verbunden';
  return device.last_seen_ms ? new Date(device.last_seen_ms).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '-';
}
function deviceRows() {
  return (state.devices || []).map((device) => {
    const uid = device.client_uid || '';
    const statusActions = device.status === 'pending'
      ? `<button type="button" data-approve-device="${esc(uid)}">Freigeben</button><button type="button" data-reject-device="${esc(uid)}">Ablehnen</button>`
      : device.status === 'rejected'
        ? `<button type="button" data-approve-device="${esc(uid)}">Freigeben</button>`
        : '';
    const actions = `${statusActions}<button type="button" class="danger" data-delete-device="${esc(uid)}">Löschen</button>`;
    return `<tr><td><code>${esc(uid)}</code></td><td>${deviceStationSelect(device)}</td><td>${deviceStatusHtml(device)}</td><td>${esc(deviceKindLabel(device))}</td><td>${esc(lastSeenLabel(device))}</td><td>${(device.warnings || []).map(esc).join(', ') || '-'}</td><td class="actions">${actions}</td></tr>`;
  }).join('');
}

async function updateDevice(uid, action) {
  try {
    await api(`/devices/${encodeURIComponent(uid)}/${action}`, { method: 'POST', body: JSON.stringify({}) });
    await refresh();
  } catch (err) {
    showError(err);
  }
}
async function assignDevice(uid, station) {
  const other = deviceByUser(station);
  const replaced = other && other.client_uid !== uid ? ' Das bisherige Gerät wird davon getrennt und meldet sich neu an.' : '';
  if (window.confirm(`Dieses Gerät zu „${clientLabel(station)}“ machen? Es übernimmt alle Einstellungen dieser Sprechstelle.${replaced}`)) {
    try {
      await api(`/devices/${encodeURIComponent(uid)}/assign`, { method: 'POST', body: JSON.stringify({ user_id: station }) });
    } catch (err) {
      showError(err);
    }
  }
  await refresh().catch(showError);
}
async function deleteDevice(uid) {
  if (!window.confirm(`Geräte-Anmeldung ${uid} löschen? Die Einstellungen der Sprechstelle bleiben erhalten, das Gerät muss sich aber neu anmelden.`)) return;
  try {
    await api(`/devices/${encodeURIComponent(uid)}`, { method: 'DELETE' });
    await refresh();
  } catch (err) {
    showError(err);
  }
}

function antennaLabel(antenna) { return antenna.name || antenna.antenna_uid; }
function enrolledAntennas() { return (state.antennas || []).filter((item) => item.enrollment === 'enrolled'); }
const ANTENNA_STATES = {
  connected: ['verbunden', ''],
  radio_fault: ['Funkmodul gestört', 'warn'],
  no_radio: ['kein Funkmodul', 'warn'],
  offline: ['offline', 'danger'],
  pending: ['wartet auf Freigabe', 'warn'],
  rejected: ['abgelehnt', 'offline'],
};
const ANTENNA_RADIO = { ok: 'OK', fault: 'antwortet nicht', not_installed: 'nicht eingebaut', unknown: 'unbekannt' };
function antennaBadge(antenna) {
  const [text, cls] = ANTENNA_STATES[antenna.state] || [antenna.state, 'warn'];
  return badge(text, cls);
}
function antennaWarnings() {
  return (state.antennas || [])
    .filter((item) => item.state !== 'connected' && item.state !== 'rejected')
    .sort((a, b) => (a.state === 'pending') - (b.state === 'pending'))
    .map((item) => ({ label: `Antenne ${antennaLabel(item)}`, message: (ANTENNA_STATES[item.state] || [item.state])[0] }));
}
function antennaMetricHtml() {
  const enrolled = enrolledAntennas();
  const online = enrolled.filter((item) => item.state !== 'offline').length;
  const faults = enrolled.filter((item) => item.state === 'radio_fault').length;
  const pending = (state.antennas || []).filter((item) => item.enrollment === 'pending').length;
  const notes = [];
  if (faults) notes.push(`${faults} mit gestörtem Funkmodul`);
  if (pending) notes.push(`${pending} warten auf Freigabe`);
  const detail = notes.join(', ') || (enrolled.length ? 'online' : 'keine eingerichtet');
  return `<section class="card metric"><span class="muted">Antennen</span><strong>${online} / ${enrolled.length}</strong><span><a href="/admin/antennas/">${esc(detail)}</a></span></section>`;
}
function agoText(ms) {
  if (ms == null) return '-';
  const seconds = Math.round(ms / 1000);
  if (seconds < 5) return 'gerade eben';
  if (seconds < 60) return `vor ${seconds} s`;
  if (seconds < 3600) return `vor ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `vor ${Math.floor(seconds / 3600)} Std.`;
  return `vor ${Math.floor(seconds / 86400)} Tg.`;
}
function antennaBeltpacksHtml(antenna) {
  const links = antenna.report?.beltpacks || [];
  if (!antenna.report) return '-';
  const title = links.map((link) => {
    const device = deviceByUid(link.client_uid);
    const parts = [device ? clientLabel(device.user_id) : link.client_uid];
    if (link.rssi_dbm != null) parts.push(`${link.rssi_dbm} dBm`);
    if (link.loss_percent != null) parts.push(`${Number(link.loss_percent).toFixed(1)} % Verlust`);
    return parts.join(', ');
  }).join(' | ');
  return `<span title="${esc(title)}">${links.length}</span>`;
}
function antennaRow(antenna) {
  const uid = esc(antenna.antenna_uid);
  const editing = editingAntenna === antenna.antenna_uid;
  const report = antenna.report;
  const radio = report
    ? `${ANTENNA_RADIO[report.radio?.state] || 'unbekannt'}${report.radio?.temperature_c != null ? `, ${Number(report.radio.temperature_c).toFixed(0)} °C` : ''}`
    : '-';
  const buttons = [];
  if (editing) {
    buttons.push(`<button type="button" class="primary" data-antenna-save="${uid}">Speichern</button>`, '<button type="button" data-antenna-cancel>Abbrechen</button>');
  } else {
    if (antenna.enrollment !== 'enrolled') buttons.push(`<button type="button" class="primary" data-antenna-approve="${uid}">Freigeben</button>`);
    if (antenna.enrollment === 'pending') buttons.push(`<button type="button" data-antenna-reject="${uid}">Ablehnen</button>`);
    if (antenna.online) buttons.push(`<button type="button" data-antenna-identify="${uid}">${antenna.identify ? 'Blinkt …' : 'Blinken lassen'}</button>`);
    buttons.push(`<button type="button" data-antenna-edit="${uid}">Bearbeiten</button>`, `<button type="button" class="danger" data-antenna-delete="${uid}">Löschen</button>`);
  }
  const name = editing
    ? `<input id="antenna-name" type="text" maxlength="48" aria-label="Name der Antenne" value="${esc(antenna.name)}">`
    : `<strong>${esc(antennaLabel(antenna))}</strong>${antenna.name ? `<br><code>${uid}</code>` : ''}`;
  const location = editing
    ? `<input id="antenna-location" type="text" maxlength="80" aria-label="Standort der Antenne" value="${esc(antenna.location)}">`
    : esc(antenna.location || '-');
  return `<tr><td>${name}</td><td>${location}</td><td>${antennaBadge(antenna)}</td><td>${esc(radio)}</td><td>${antennaBeltpacksHtml(antenna)}</td><td>${esc(report?.ip || '-')}</td><td>${agoText(antenna.last_seen_age_ms)}</td><td>${esc(report?.firmware || '-')}</td><td class="actions">${buttons.join('')}</td></tr>`;
}
function renderAntennasPage() {
  const rows = (state.antennas || []).map(antennaRow).join('');
  root().innerHTML = `
    <section class="card">
      <div class="card-head"><h2>Antennen</h2><span class="muted">${enrolledAntennas().filter((item) => item.online).length} / ${enrolledAntennas().length} online</span></div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Standort</th><th>Status</th><th>Funkmodul</th><th>Beltpacks</th><th>IP</th><th>Zuletzt gesehen</th><th>Firmware</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">Noch keine Antennen. Eine neue Antenne erscheint hier, sobald sie den Server erreicht.</td></tr>'}</tbody></table></div>
      <p class="muted">Die Werte zu Funkmodul und Beltpacks stammen aus der letzten Meldung der Antenne. „OK“ heißt: Das Funkmodul meldet, dass es läuft. Ob der Empfang klappt, zeigt erst ein verbundenes Beltpack.</p>
    </section>`;
  const on = (name, handler) => root().querySelectorAll(`[data-antenna-${name}]`).forEach((button) => {
    button.onclick = () => handler(button.getAttribute(`data-antenna-${name}`));
  });
  on('approve', (uid) => antennaRequest(uid, 'PATCH', { status: 'enrolled' }));
  on('reject', (uid) => antennaRequest(uid, 'PATCH', { status: 'rejected' }));
  on('identify', (uid) => antennaRequest(`${uid}/identify`, 'POST', {}));
  on('delete', (uid) => {
    if (window.confirm(`Antenne ${uid} löschen? Läuft sie noch, erscheint sie wieder und wartet auf Freigabe.`)) antennaRequest(uid, 'DELETE');
  });
  on('edit', (uid) => { editingAntenna = uid; renderAntennasPage(); $('antenna-name')?.focus(); });
  on('cancel', () => { editingAntenna = null; renderAntennasPage(); });
  on('save', (uid) => antennaRequest(uid, 'PATCH', { name: $('antenna-name').value, location: $('antenna-location').value }));
}
async function antennaRequest(path, method, body) {
  try {
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    await api(`/antennas/${encoded}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    editingAntenna = null;
    await refresh();
  } catch (err) {
    showError(err);
  }
}

function renderRoutingPage() {
  root().innerHTML = `
    <div class="grid">
      <section class="card"><div class="card-head"><h2>Live-Sprechmatrix</h2><span class="muted">wer spricht wohin, wer hört es</span></div>${liveTalkMatrixHtml()}</section>
      <section class="card">${channelManagerHtml()}</section>
      <section class="card"><div class="card-head"><h2>Misch-Matrix</h2><span class="muted">Hören, Sprechen, Priorität, Gain</span></div>${mixMatrixHtml()}</section>
      <section class="card"><div class="card-head"><h2>Gain pro Sprecher</h2><span class="muted">Zeilen: wer hört, Spalten: wer spricht</span></div>${talkerMatrixHtml()}</section>
    </div>`;
  bindChannelManager();
  bindMixMatrix();
  bindTalkerMatrix();
}
function channelManagerHtml() {
  const rows = (state.channels || []).map((ch) => `<tr><td>${ch.id}</td><td>${esc(ch.name)}</td><td><button data-edit-channel="${ch.id}" type="button">Bearbeiten</button> <button data-delete-channel="${ch.id}" type="button" class="danger">Name löschen</button></td></tr>`).join('');
  return `<div class="card-head"><h2>Kanäle</h2></div>
    <form id="channel-form" class="form-grid">
      <label>Kanal-ID<input id="channel-id" type="number" min="0" max="65535" required></label>
      <label>Name<input id="channel-name" type="text" required></label>
      <button class="primary" type="submit">Kanal speichern</button>
    </form>
    <div class="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">Noch keine benannten Kanäle.</td></tr>'}</tbody></table></div>`;
}
function bindChannelManager() {
  $('channel-form').onsubmit = async (e) => {
    e.preventDefault();
    await api(`/channels/${Number($('channel-id').value)}`, { method: 'PUT', body: JSON.stringify({ name: $('channel-name').value.trim() }) });
    await refresh();
  };
  root().querySelectorAll('[data-edit-channel]').forEach((button) => button.onclick = () => {
    const ch = (state.channels || []).find((item) => item.id === Number(button.dataset.editChannel));
    if (ch) { $('channel-id').value = ch.id; $('channel-name').value = ch.name; }
  });
  root().querySelectorAll('[data-delete-channel]').forEach((button) => button.onclick = async () => {
    await api(`/channels/${Number(button.dataset.deleteChannel)}`, { method: 'DELETE' });
    await refresh();
  });
}
// --- Live talk matrix (EIC overview) ---------------------------------------
// Rows = stations, columns = channels. Each crosspoint shows whether the
// station listens (L) / may talk (T) and lights up while it talks there.
function channelShortName(id) {
  const ch = (state.channels || []).find((item) => item.id === Number(id));
  return ch?.name || `Kanal ${id}`;
}
function channelListeners(ch, exceptUser) {
  return (state.sessions || []).filter((s) => s.addr && s.user_id !== exceptUser && (s.listen || []).includes(ch));
}
function liveTalkMatrixHtml() {
  const users = mergedUsers();
  if (!users.length) return '<p class="muted">Noch keine Sprechstellen.</p>';
  const channels = allChannelIds();
  const talkingOn = new Set();
  for (const s of state.sessions || []) for (const ch of s.talking_channels || []) talkingOn.add(ch);
  const head = channels.map((ch) => `<th class="${talkingOn.has(ch) ? 'live' : ''}" title="${esc(channelLabel(ch))}">${esc(channelShortName(ch))}</th>`).join('');
  const rows = users.map((id) => {
    const s = session(id) || {};
    const cfg = shownClient(id);
    const online = !!s.addr;
    const listen = new Set(s.listen || cfg.listen || []);
    const tx = new Set(s.tx || cfg.tx || []);
    const talking = new Set(s.talking_channels || []);
    const voice = !!s.input?.active;
    const own = s.own_channel ?? cfg.own_channel ?? null;
    const cells = channels.map((ch) => {
      const cls = ['xp'];
      if (talking.has(ch)) cls.push('talk', voice ? 'voice' : '');
      if (own === ch) cls.push('own');
      const marks = `${tx.has(ch) ? 'S' : ''}${listen.has(ch) ? 'H' : ''}`;
      const tip = `${clientLabel(id)} / ${channelLabel(ch)}${own === ch ? ' (eigener Kanal)' : ''}: ${talking.has(ch) ? 'SPRICHT' : (marks ? `${tx.has(ch) ? 'darf sprechen' : ''}${marks.length === 2 ? ', ' : ''}${listen.has(ch) ? 'hört' : ''}` : 'nicht geroutet')}`;
      return `<td class="${cls.join(' ')}" title="${esc(tip)}">${talking.has(ch) ? '▶' : esc(marks)}</td>`;
    }).join('');
    const direct = (s.talking_users || []).map((u) => clientLabel(u)).join(', ');
    return `<tr class="${online ? '' : 'offline'}"><th class="xp-name">${online ? '●' : '○'} ${esc(clientLabel(id))}</th>${cells}<td class="xp-direct">${direct ? `▶ ${esc(direct)}` : ''}</td></tr>`;
  }).join('');
  return `<div class="table-wrap talk-matrix"><table><thead><tr><th>Sprechstelle</th>${head}<th>Direkt</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted xp-legend">S = darf sprechen · H = hört · <span class="xp-sample talk">▶</span> spricht gerade · <span class="xp-sample own">eigen</span> eigener Kanal</p>
    ${activeTalkListHtml()}`;
}
// Who is talking to whom right now, and who actually hears it.
function activeTalkListHtml() {
  const items = [];
  for (const s of state.sessions || []) {
    for (const ch of s.talking_channels || []) {
      const heard = channelListeners(ch, s.user_id);
      items.push(`<li><strong>${esc(clientLabel(s.user_id))}</strong> → ${esc(channelShortName(ch))} ${heard.length ? `<span class="muted">gehört von ${esc(heard.map((h) => clientLabel(h.user_id)).join(', '))}</span>` : badge('niemand hört zu', 'warn')}</li>`);
    }
    for (const u of s.talking_users || []) {
      items.push(`<li><strong>${esc(clientLabel(s.user_id))}</strong> → ${esc(clientLabel(u))} <span class="muted">direkt</span></li>`);
    }
  }
  return items.length ? `<ul class="active-talk-list">${items.join('')}</ul>` : '<p class="muted">Niemand spricht.</p>';
}

function mixMatrixHtml() {
  const channels = allChannelIds();
  const users = mergedUsers();
  if (!users.length) return '<p class="muted">Füge Sprechstellen hinzu, um das Routing zu bearbeiten.</p>';
  let html = `<div class="table-wrap matrix"><table><thead><tr><th>Sprechstelle</th>${channels.map((ch) => `<th>${esc(channelLabel(ch))}</th>`).join('')}</tr></thead><tbody>`;
  for (const id of users) {
    const item = shownClient(id);
    html += `<tr><td><strong>${esc(clientLabel(id))}</strong></td>${channels.map((ch) => `<td><div class="cell-stack">
      <label class="check"><input type="checkbox" data-listen-user="${id}" data-ch="${ch}" ${(item.listen || []).includes(ch) ? 'checked' : ''}> Hören</label>
      <label class="check"><input type="checkbox" data-tx-user="${id}" data-ch="${ch}" ${(item.tx || []).includes(ch) ? 'checked' : ''}> Sprechen</label>
      <label class="check"><input type="checkbox" data-priority-user="${id}" data-ch="${ch}" ${(item.priority_channels || []).includes(ch) ? 'checked' : ''}> Priorität</label>
      <label>Gain<input type="number" min="0" max="4" step="0.05" data-gain-user="${id}" data-ch="${ch}" value="${item.vol?.[ch] ?? 1}"></label>
    </div></td>`).join('')}</tr>`;
  }
  return html + '</tbody></table></div>';
}
function bindMixMatrix() {
  root().querySelectorAll('[data-listen-user],[data-tx-user],[data-priority-user],[data-gain-user]').forEach((input) => input.onchange = saveMixCell);
}
async function saveMixCell(e) {
  const id = Number(e.target.dataset.listenUser || e.target.dataset.txUser || e.target.dataset.priorityUser || e.target.dataset.gainUser);
  const listen = new Set(shownClient(id).listen || []);
  const tx = new Set(shownClient(id).tx || []);
  const priority = new Set(shownClient(id).priority_channels || []);
  const vol = { ...(shownClient(id).vol || {}) };
  root().querySelectorAll(`[data-listen-user="${id}"]`).forEach((el) => el.checked ? listen.add(Number(el.dataset.ch)) : listen.delete(Number(el.dataset.ch)));
  root().querySelectorAll(`[data-tx-user="${id}"]`).forEach((el) => el.checked ? tx.add(Number(el.dataset.ch)) : tx.delete(Number(el.dataset.ch)));
  root().querySelectorAll(`[data-priority-user="${id}"]`).forEach((el) => el.checked ? priority.add(Number(el.dataset.ch)) : priority.delete(Number(el.dataset.ch)));
  root().querySelectorAll(`[data-gain-user="${id}"]`).forEach((el) => { vol[Number(el.dataset.ch)] = Number(el.value); });
  await api(`/clients/${id}`, { method: 'PATCH', body: JSON.stringify({ listen: sortedChannels([...listen]), tx: sortedChannels([...tx]), priority_channels: sortedChannels([...priority]), vol }) });
  await refresh();
}
function talkerMatrixHtml() {
  const users = mergedUsers();
  if (users.length < 2) return '<p class="muted">Für den Gain pro Sprecher braucht es mindestens zwei Sprechstellen.</p>';
  let html = `<div class="table-wrap matrix"><table><thead><tr><th>Hört</th>${users.map((id) => `<th>${esc(clientLabel(id))}</th>`).join('')}</tr></thead><tbody>`;
  for (const listener of users) {
    const item = shownClient(listener);
    html += `<tr><td><strong>${esc(clientLabel(listener))}</strong></td>${users.map((talker) => listener === talker ? '<td class="muted">Mix-Minus</td>' : `<td><input type="number" min="0" max="4" step="0.05" data-listener="${listener}" data-talker="${talker}" value="${item.talker_vol?.[talker] ?? 1}"></td>`).join('')}</tr>`;
  }
  return html + '</tbody></table></div>';
}
function bindTalkerMatrix() {
  root().querySelectorAll('[data-listener]').forEach((input) => input.onchange = async (e) => {
    const listener = Number(e.target.dataset.listener);
    const talkerVol = { ...(shownClient(listener).talker_vol || {}) };
    root().querySelectorAll(`[data-listener="${listener}"]`).forEach((el) => {
      const gain = Number(el.value);
      if (gain === 1) delete talkerVol[el.dataset.talker]; else talkerVol[el.dataset.talker] = gain;
    });
    await api(`/clients/${listener}`, { method: 'PATCH', body: JSON.stringify({ talker_vol: talkerVol }) });
    await refresh();
  });
}

function renderCallsPage() {
  if ($('calls-page')) {
    updateCallsPage();
    return;
  }
  root().innerHTML = `
    <div id="calls-page" class="grid two">
      <section class="card"><div class="card-head"><h2>Direktruf</h2></div>
        <form id="direct-call-form" class="form-grid">
          <label>Rufer<input id="direct-caller" type="number" min="1" placeholder="1"></label>
          <label>Ziel<input id="direct-target" type="number" min="1" placeholder="2"></label>
          <label class="check"><input id="direct-duck" type="checkbox"> Ton beim Ziel absenken</label>
          <div class="actions wide"><button id="direct-call-start" type="button" class="primary">Direktruf starten</button><button id="direct-call-stop" type="button">Direktruf beenden</button></div>
        </form>
      </section>
      <section class="card"><div class="card-head"><h2>Notruf</h2></div>
        <form id="emergency-form" class="form-grid">
          <label>Quelle<input id="emergency-source" type="number" min="1" placeholder="1"></label>
          <label>Ziel<select id="emergency-target-type"><option value="all">Alle</option><option value="users">Teilnehmer</option><option value="channels">Kanäle</option></select></label>
          <label>Ziel-IDs<input id="emergency-target-ids" type="text" placeholder="2,3"></label>
          <label>Gain beim Absenken<input id="emergency-duck-gain" type="number" min="0" max="1" step="any" value="0.125"></label>
          <label class="check"><input id="emergency-mute" type="checkbox"> Normalen Ton stummschalten</label>
          <div class="actions wide"><button id="emergency-start" type="button" class="primary">Notruf starten</button><button id="emergency-stop" type="button">Notruf beenden</button></div>
        </form>
      </section>
      <section class="card wide"><div class="card-head"><h2>Meldung / Durchsage</h2></div>
        <form id="announcement-form" class="form-grid">
          <label>Absender<input id="announcement-sender" type="number" min="0" placeholder="0"></label>
          <label>Zieltyp<select id="announcement-target-type"><option value="user">Teilnehmer</option><option value="channel">Kanal</option></select></label>
          <label>Ziel-IDs<input id="announcement-target-ids" type="text" placeholder="2,3"></label>
          <label class="wide">Text<input id="announcement-message" type="text" maxlength="240" placeholder="Achtung, gleich kommt der Programmton"></label>
          <label class="check"><input id="announcement-text-alert" type="checkbox" checked> Textmeldung senden</label>
          <label class="check"><input id="announcement-tts" type="checkbox"> Durchsage sprechen</label>
          <label class="check"><input id="announcement-priority" type="checkbox" checked> Übrigen Ton im Kanal absenken</label>
          <label class="check"><input id="announcement-duck" type="checkbox"> Ton bei direkten Empfängern absenken</label>
          <label>Sprachpegel<input id="announcement-gain" type="number" min="0.02" max="1" step="0.01" value="0.18"></label>
          <button id="send-announcement" type="button" class="primary">Senden</button>
        </form>
      </section>
      <section class="card"><div class="card-head"><h2>Aktive Rufe</h2></div><div id="active-calls-table">${activeCallsHtml()}</div></section>
      <section class="card wide"><div class="card-head"><h2>Aktive Meldungen</h2></div><div id="active-alerts-table">${renderAlertTable(state.active_alerts || [], true)}</div></section>
    </div>`;
  bindCallControls();
}
function updateCallsPage() {
  if ($('active-calls-table')) $('active-calls-table').innerHTML = activeCallsHtml();
  if ($('active-alerts-table')) $('active-alerts-table').innerHTML = renderAlertTable(state.active_alerts || [], true);
  bindAlertCancelControls();
}
function activeCallsHtml() {
  const rows = (state.sessions || []).flatMap((s) => (s.active_direct_calls || []).filter((c) => c.active).map((c) => `<tr><td>${esc(clientLabel(c.caller))}</td><td>${esc(clientLabel(c.target))}</td><td>${c.duck ? 'ja' : 'nein'}</td></tr>`)).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Rufer</th><th>Ziel</th><th>Absenken</th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">Keine aktiven Direktrufe.</td></tr>'}</tbody></table></div>`;
}
function emergencyTarget() {
  const kind = $('emergency-target-type').value;
  if (kind === 'all') return { kind: 'all' };
  const ids = parseCsv($('emergency-target-ids').value, { allowZero: kind === 'channels' });
  return kind === 'users' ? { kind: 'users', users: ids } : { kind: 'channels', channels: ids };
}
function bindCallControls() {
  async function direct(active) {
    const caller = Number($('direct-caller').value);
    const target = Number($('direct-target').value);
    if (!caller || !target) return window.alert('Bitte die IDs von Rufer und Ziel eingeben.');
    await api('/direct-call', { method: 'POST', body: JSON.stringify({ caller, target, active, duck: $('direct-duck').checked }) });
    await refresh();
  }
  async function emergency(active) {
    const source = Number($('emergency-source').value);
    if (!source) return window.alert('Bitte die ID der Notruf-Quelle eingeben.');
    await api('/emergency', { method: 'POST', body: JSON.stringify({ source, active, target: emergencyTarget(), duck_gain: Number($('emergency-duck-gain').value), mute_others: $('emergency-mute').checked }) });
    await refresh();
  }
  $('direct-call-start').onclick = () => direct(true).catch(showError);
  $('direct-call-stop').onclick = () => direct(false).catch(showError);
  $('emergency-start').onclick = () => emergency(true).catch(showError);
  $('emergency-stop').onclick = () => emergency(false).catch(showError);
  $('send-announcement').onclick = async () => {
    const kind = $('announcement-target-type').value;
    const ids = parseCsv($('announcement-target-ids').value, { allowZero: kind === 'channel' });
    const message = $('announcement-message').value.trim();
    const textAlert = $('announcement-text-alert').checked;
    const tts = $('announcement-tts').checked;
    if (!ids.length) return window.alert('Bitte mindestens eine Ziel-ID eingeben.');
    if (!message) return window.alert('Bitte einen Text eingeben.');
    if (!textAlert && !tts) return window.alert('Bitte Textmeldung, Durchsage oder beides wählen.');
    const targets = ids.map((id) => ({ kind, id }));
    await api('/announcements', { method: 'POST', body: JSON.stringify({ sender: Number($('announcement-sender').value) || 0, targets, message, text_alert: textAlert, tts, priority: $('announcement-priority').checked, duck: $('announcement-duck').checked, gain: Number($('announcement-gain').value) || 0.18 }) });
    $('announcement-message').value = '';
    await refresh();
  };
  bindAlertCancelControls();
}
function bindAlertCancelControls() {
  root().querySelectorAll('[data-cancel-alert]').forEach((button) => button.onclick = async () => {
    await api(`/alerts/${button.dataset.cancelAlert}/cancel`, { method: 'POST', body: JSON.stringify({ user_id: 0 }) });
    await refresh();
  });
}

function renderRecordingPage() {
  if ($('recording-page')) {
    updateRecordingPage();
    return;
  }
  root().innerHTML = `
    <div id="recording-page">
    <div class="grid two">
      <section class="card"><div class="card-head"><h2>Aufnahme</h2></div><div id="recording-summary"></div>
        <div class="actions"><label class="check"><input id="record-transcribe" type="checkbox"> Beim Beenden mit lokalem Whisper transkribieren</label><button id="recording-start" type="button" class="primary">Aufnahme starten</button><button id="recording-stop" type="button">Aufnahme beenden</button></div>
        <div id="recording-sessions"></div>
      </section>
      <section class="card"><div class="card-head"><h2>Live-Transkription</h2></div>
        <div id="live-transcription-status"></div>
        <div id="live-transcription-health"></div>
        <div id="live-transcription-error"></div>
        <form id="transcription-model-form" class="form-grid">
          <label>Whisper-Modell<select id="transcription-model"></select></label>
          <button id="select-transcription-model" type="button">Modell verwenden</button>
        </form>
        <form id="live-transcription-form" class="form-grid">
          <label>Teilnehmer<input id="live-transcription-users" type="text" placeholder="optional: 1,2"></label>
          <label>Modus<select id="live-transcription-mode"><option value="fast">Schnell</option><option value="balanced">Ausgewogen</option><option value="reliable">Zuverlässig</option></select></label>
          <label>Max. Aufträge<input id="live-transcription-concurrency" type="number" min="1" max="16" step="1" value="2"></label>
          <label>Auftrag veraltet nach (ms)<input id="live-transcription-stale-ms" type="number" min="5000" max="300000" step="1000" value="20000"></label>
          <div class="actions"><button id="live-transcription-start" type="button" class="primary">Live-Transkription starten</button><button id="live-transcription-stop" type="button">Live-Transkription beenden</button></div>
        </form>
        <div id="live-transcription-users-table"></div>
      </section>
      <section class="card"><div class="card-head"><h2>Transkripte filtern</h2></div>
        <form id="transcript-filter" class="form-grid">
          <label>Teilnehmer-IDs<input id="transcript-users" type="text" placeholder="optional: 1,2"></label>
          <label>Kanal-IDs<input id="transcript-channels" type="text" placeholder="optional: 1,2"></label>
          <label>Direkt-Teilnehmer<input id="transcript-direct-user" type="number" min="1" placeholder="optional"></label>
          <label>Quelle<select id="transcript-source"><option value="">Alle</option><option value="live">Live</option><option value="recording">Aufnahme</option><option value="manual">Manuell</option></select></label>
          <label>Suche<input id="transcript-search" type="text" placeholder="optionaler Text"></label>
          <button type="submit">Transkripte aktualisieren</button>
        </form>
      </section>
      <section class="card wide"><div class="card-head"><h2>Transkripte</h2></div><div id="transcript-results" class="grid"></div></section>
    </div>
    </div>`;
  $('recording-start').onclick = async () => { await api('/recording/start', { method: 'POST', body: JSON.stringify({ transcribe: $('record-transcribe').checked }) }); await refresh(); };
  $('recording-stop').onclick = async () => { await api('/recording/stop', { method: 'POST' }); await refresh(); };
  $('transcription-model').onchange = () => { recordingModelTouched = true; };
  $('select-transcription-model').onclick = async () => {
    const model = $('transcription-model').value;
    if (!model) return window.alert('Lege zuerst Whisper-Modelle (.bin oder .gguf) in den eingestellten Modellordner.');
    await api('/transcription/model', { method: 'PUT', body: JSON.stringify({ model }) });
    recordingModelTouched = false;
    await refresh();
  };
  $('live-transcription-start').onclick = async () => {
    const users = parseCsv($('live-transcription-users').value);
    const concurrency = Number($('live-transcription-concurrency').value);
    const staleJobMs = Number($('live-transcription-stale-ms').value);
    const body = {
      users: users.length ? users : null,
      mode: $('live-transcription-mode').value || 'balanced',
    };
    if (Number.isFinite(concurrency) && concurrency > 0) body.max_concurrent_jobs = concurrency;
    if (Number.isFinite(staleJobMs) && staleJobMs > 0) body.stale_job_ms = staleJobMs;
    await api('/transcription/live/start', { method: 'POST', body: JSON.stringify(body) });
    await refresh();
  };
  $('live-transcription-stop').onclick = async () => { await api('/transcription/live/stop', { method: 'POST' }); await refresh(); };
  $('transcript-filter').onsubmit = (e) => { e.preventDefault(); loadTranscripts().catch(showError); };
  updateRecordingPage();
}
function updateRecordingPage() {
  const live = state.transcription || {};
  const rec = state.recording || {};
  $('recording-summary').innerHTML = recordingSummary();
  $('recording-sessions').innerHTML = recordingSessionsTable(rec.recent_sessions || []);
  syncLiveTranscriptionControls(live);
  $('live-transcription-status').innerHTML = `<div class="status-line">${live.active ? badge('active') : badge('inactive', 'offline')}<span>Engine ${esc(de(live.engine || 'disabled'))}</span><span>Modus ${esc(de(live.mode || 'balanced'))}</span><span>Sprache ${esc(live.language || 'en')}</span><span>Qualität ${esc(de(live.model_quality || 'unknown'))}</span><span>Aufträge ${live.active_jobs || 0}/${live.max_concurrent_jobs || 0}</span><span>Beschleunigung ${esc(live.acceleration?.active_backend || 'cpu')}</span><span>Modell ${live.model ? esc(live.model) : '-'}</span><span>Ordner ${esc(live.model_dir || '-')}</span></div>${live.model_recommendation ? `<div class="warn-box">${esc(live.model_recommendation)}</div>` : ''}`;
  $('live-transcription-health').innerHTML = `<div class="status-line"><span>Wartend ${live.queued_jobs || 0}</span><span>Verworfene Aufträge ${live.dropped_jobs || 0}</span><span>Verworfene Frames ${live.dropped_frames || 0}</span><span>Veraltete Aufträge ${live.stale_jobs || 0}</span><span>Veraltete Frames ${live.stale_frames || 0}</span><span>Veraltet nach ms ${live.stale_job_ms || 0}</span><span>Segmente ${live.completed_segments || 0}</span></div>`;
  $('live-transcription-error').innerHTML = live.last_error ? `<div class="error-box">${esc(live.last_error)}</div>` : '';
  updateModelSelect(live.models || []);
  $('live-transcription-users-table').innerHTML = liveUserTable(live.users || []);
  loadTranscripts().catch(console.warn);
}
function syncLiveTranscriptionControls(live) {
  const mode = $('live-transcription-mode');
  const concurrency = $('live-transcription-concurrency');
  const stale = $('live-transcription-stale-ms');
  if (mode && document.activeElement !== mode) mode.value = live.mode || 'balanced';
  if (concurrency && document.activeElement !== concurrency) concurrency.value = live.max_concurrent_jobs || 2;
  if (stale && document.activeElement !== stale) stale.value = live.stale_job_ms || 20000;
}
function recordingSessionsTable(sessions) {
  const rows = (sessions || []).slice(-8).reverse().map((session) => `<tr><td>${esc(session.id)}</td><td>${esc(csv(session.recorded_users || [])) || '-'}</td><td>${session.frames_recorded || 0}</td><td>${session.transcribe ? 'ja' : 'nein'}</td><td>${esc(session.dir || '-')}</td></tr>`).join('');
  return `<div class="table-wrap compact"><table><thead><tr><th>Letzte Aufnahmen</th><th>Teilnehmer</th><th>Frames</th><th>Transkript</th><th>Ordner</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">Noch keine abgeschlossenen Aufnahmen.</td></tr>'}</tbody></table></div>`;
}
function updateModelSelect(models) {
  const select = $('transcription-model');
  if (!select) return;
  const selectedModel = (models || []).find((model) => model.selected)?.name || '';
  const preserveOperatorChoice = recordingModelTouched || document.activeElement === select;
  const value = preserveOperatorChoice ? select.value : selectedModel;
  const nextHtml = modelOptions(models || []);
  if (select.innerHTML !== nextHtml) select.innerHTML = nextHtml;
  if ([...select.options].some((option) => option.value === value)) select.value = value;
}
function modelOptions(models) {
  if (!models.length) return '<option value="">Keine Modelle gefunden</option>';
  return models.map((model) => `<option value="${esc(model.name)}" ${model.selected ? 'selected' : ''}>${esc(model.name)}${model.selected ? ' (gewählt)' : ''}</option>`).join('');
}
function liveUserTable(users) {
  const rows = users.map((user) => `<tr><td>${esc(clientLabel(user.user_id))}</td><td>${user.worker_running ? badge('running') : '-'}</td><td>${user.active_chunk ? badge('Sprache', 'talk') : '-'}</td><td>${user.queued_jobs}</td><td>${user.dropped_jobs}</td><td>${user.dropped_frames}</td><td>${user.stale_jobs || 0}</td><td>${user.stale_frames || 0}</td><td>${user.completed_segments}</td></tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Teilnehmer</th><th>Worker</th><th>Abschnitt</th><th>Wartend</th><th>Verworfene Aufträge</th><th>Verworfene Frames</th><th>Veraltete Aufträge</th><th>Veraltete Frames</th><th>Segmente</th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">Noch keine Teilnehmer in der Live-Transkription.</td></tr>'}</tbody></table></div>`;
}
async function loadTranscripts() {
  const params = new URLSearchParams();
  if ($('transcript-users')?.value) params.set('user_ids', $('transcript-users').value);
  if ($('transcript-channels')?.value) params.set('channel_ids', $('transcript-channels').value);
  if ($('transcript-direct-user')?.value) params.set('direct_user_id', $('transcript-direct-user').value);
  if ($('transcript-source')?.value) params.set('source', $('transcript-source').value);
  if ($('transcript-search')?.value) params.set('q', $('transcript-search').value);
  const items = await api('/transcripts' + (params.toString() ? `?${params}` : ''));
  const box = $('transcript-results');
  if (!box) return;
  box.innerHTML = (items || []).slice(-80).reverse().map((t) => `<div class="pill transcript-pill"><strong>${esc(clientLabel(t.user_id))}</strong><span>${esc(t.text)}</span><small>${esc(de(t.source || 'recording'))} ${transcriptContextLabel(t.contexts || [])}</small></div>`).join('') || '<p class="muted">Keine Transkripte.</p>';
}
function transcriptContextLabel(contexts) {
  if (!contexts.length) return '';
  return contexts.map((context) => {
    if (context.kind === 'channel') return `Kanal ${context.id}`;
    if (context.kind === 'direct') return `direkt ${context.id}`;
    return esc(de(context.kind || 'mixed'));
  }).join(', ');
}

function renderSystemPage() {
  root().innerHTML = `
    <div class="grid two">
      <section class="card"><div class="card-head"><h2>Sicherheit</h2></div><div class="warn-box"><strong>Ohne eigene Einrichtung ist der Admin nicht durch ein Passwort geschützt.</strong> Wer die Admin-Adresse erreicht, kann jede Sprechstelle steuern.</div></section>
      <section class="card"><div class="card-head"><h2>Transkription</h2></div>${recordingSummary()}</section>
      <section class="card wide"><div class="card-head"><h2>Modelle</h2><button id="refresh-model-assets" type="button">Aktualisieren</button></div>${modelAssetsHtml()}</section>
      <section class="card"><div class="card-head"><h2>Warnungen</h2></div>${renderWarnings(100)}</section>
      <section class="card"><div class="card-head"><h2>Messwerte</h2></div><pre>${esc(JSON.stringify(state.metrics || {}, null, 2))}</pre></section>
      <section class="card wide"><div class="card-head"><h2>Zustand der Verbindungen</h2></div>${clientTable(['Teilnehmer','Rolle','Bridge','Adresse','Puffer','Alter ms','Eingang','Ausgang','Zustand'], sessionHealthRows())}</section>
    </div>`;
  bindModelAssetControls();
}
function modelAssetsHtml() {
  const catalog = state.models || {};
  if (catalog.error) return `<div class="error-box">${esc(catalog.error)}</div>`;
  const models = catalog.models || [];
  if (!models.length) return '<p class="muted">Im Modellkatalog ist nichts eingetragen.</p>';
  return `
    <div class="model-assets">
      ${modelAssetGroup('Transkription', models.filter((model) => model.category === 'transcription'))}
      ${modelAssetGroup('Audio-Bereinigung', models.filter((model) => model.category === 'deepfilternet_onnx' || model.category === 'deepfilternet_coreml'))}
    </div>`;
}
function modelAssetGroup(title, models) {
  if (!models.length) return '';
  return `<div class="model-group"><h3>${esc(title)}</h3><div class="model-list">${models.map(modelAssetRow).join('')}</div></div>`;
}
function modelAssetRow(model) {
  const downloadable = model.available && !model.installed && !model.downloading && model.url && model.sha256;
  const statusClass = model.status === 'installed' ? 'ok' : model.status === 'failed' ? 'danger' : model.status === 'downloading' ? 'talk' : 'offline';
  const flags = [model.default ? 'Standard' : '', model.recommended ? 'empfohlen' : '', model.runtime].filter(Boolean).join(' | ');
  return `
    <div class="model-row">
      <div class="model-main">
        <strong>${esc(model.name)}</strong>
        <span class="muted">${esc(flags)}${model.size ? ` | ${esc(model.size)}` : ''}</span>
        <small title="${esc(model.destination_path || '')}">${esc(model.destination_path || model.filename)}</small>
        ${model.notes ? `<small class="muted">${esc(model.notes)}</small>` : ''}
        ${model.error ? `<small class="health-warn">${esc(model.error)}</small>` : ''}
      </div>
      <div class="model-actions">
        ${badge(model.status || 'missing', statusClass)}
        ${downloadable ? `<button type="button" data-download-model="${esc(model.id)}">Herunterladen</button>` : ''}
      </div>
    </div>`;
}
function bindModelAssetControls() {
  const refreshButton = $('refresh-model-assets');
  if (refreshButton) refreshButton.onclick = () => refresh().catch(showError);
  root().querySelectorAll('[data-download-model]').forEach((button) => {
    button.onclick = async () => {
      button.disabled = true;
      try {
        await api('/models/download', { method: 'POST', body: JSON.stringify({ id: button.dataset.downloadModel }) });
        await refresh();
      } catch (err) {
        showError(err);
        await refresh();
      }
    };
  });
}
function sessionHealthRows() {
  return (state.sessions || []).map((s) => `<tr><td>${esc(clientLabel(s.user_id))}</td><td>${esc(de(s.role || 'client'))}</td><td>${bridgeText(s)}</td><td>${esc(s.addr || '-')}</td><td>${s.queue_depth}</td><td>${s.age_ms}</td><td>${meter(s.input?.rms, '', s.input?.peak)}</td><td>${meter(s.output?.rms, 'out', s.output?.peak)}</td><td>${healthText(s)}</td></tr>`).join('');
}

function renderPresetsPage() {
  root().innerHTML = `
    <div class="grid two">
      <section class="card wide"><div class="card-head"><h2>Grundausstattung</h2><span class="muted">Ein neuer Server enthält die Kanäle Program, Production PL, Referee PL, Director IFB, Producer Cue, PA und Utility sowie IFB-Vorlagen.</span></div><p class="muted">Nimm <code>small-show-ifb</code> als Ausgangspunkt, passe es an und speichere Deine eigene Fassung für die Sendung. Der Notruf läuft über einen eigenen Weg im Server, nicht über einen Standardkanal.</p></section>
      <section class="card"><div class="card-head"><h2>Presets</h2><button id="new-preset" type="button">Neues Preset</button></div><div class="pill-list">${presetPills()}</div></section>
      <section class="card"><div class="card-head"><h2>Vorlagen für Sprechstellen</h2><button id="new-template" type="button">Neue Vorlage</button></div><div class="pill-list">${templatePills()}</div></section>
      <section class="card wide"><div class="card-head"><h2>Preset bearbeiten</h2><span class="muted">Im Normalfall die aktuellen Einstellungen übernehmen; für Feinheiten gibt es das JSON.</span></div>${presetEditorHtml()}</section>
      <section class="card wide"><div class="card-head"><h2>Vorlage bearbeiten</h2><span class="muted">Vorlage aus einer bestehenden Sprechstelle erstellen und auf beliebige IDs anwenden.</span></div>${templateEditorHtml()}</section>
    </div>`;
  bindPresetControls();
}
function presetPills() {
  return (state.presets || []).map((preset) => `<button class="pill" data-load-preset="${esc(preset.id)}" type="button">${esc(preset.id)}: ${esc(preset.name)} (${(preset.clients || []).length})</button>`).join('') || '<span class="muted">Keine Presets.</span>';
}
function templatePills() {
  return (state.templates || []).map((template) => `<button class="pill" data-load-template="${esc(template.id)}" type="button">${esc(template.id)}: ${esc(template.name)}</button>`).join('') || '<span class="muted">Keine Vorlagen.</span>';
}
function presetEditorHtml() {
  return `<form id="preset-form" class="form-grid">
    <label>Preset-ID<input id="preset-id" type="text" required placeholder="spieltag"></label>
    <label>Name<input id="preset-name" type="text" required placeholder="Spieltag"></label>
    <label class="wide">Einstellungen der Sprechstellen (JSON)<textarea id="preset-clients" class="json-text" placeholder="[]"></textarea></label>
    <div class="actions wide"><button type="submit" class="primary">Preset speichern</button><button id="capture-preset" type="button">Aktuelle Einstellungen übernehmen</button><button id="apply-preset" type="button">Preset anwenden</button><button id="delete-preset" class="danger" type="button">Preset löschen</button></div>
  </form>`;
}
function templateEditorHtml() {
  return `<form id="template-form" class="form-grid">
    <label>Vorlagen-ID<input id="template-id" type="text" required placeholder="schiedsrichter"></label>
    <label>Name<input id="template-name" type="text" required placeholder="Schiedsrichter"></label>
    <label>Quell-Sprechstelle<select id="template-source"><option value="">Sprechstelle wählen</option>${(state.clients || []).map((client) => `<option value="${client.user_id}">${esc(clientLabel(client.user_id))}</option>`).join('')}</select></label>
    <label>Anwenden auf ID<input id="template-apply-user" type="number" min="1" placeholder="1"></label>
    <label class="wide">Vorschau der Vorlage<textarea id="template-client-json" class="json-text" placeholder="{}"></textarea></label>
    <div class="actions wide"><button type="submit" class="primary">Vorlage speichern</button><button id="capture-template" type="button">Quell-Sprechstelle übernehmen</button><button id="apply-template" type="button">Vorlage anwenden</button><button id="delete-template" class="danger" type="button">Vorlage löschen</button></div>
  </form>`;
}
function bindPresetControls() {
  root().querySelectorAll('[data-load-preset]').forEach((button) => button.onclick = () => {
    const preset = (state.presets || []).find((item) => item.id === button.dataset.loadPreset);
    if (!preset) return;
    $('preset-id').value = preset.id; $('preset-name').value = preset.name; $('preset-clients').value = JSON.stringify(preset.clients || [], null, 2);
  });
  root().querySelectorAll('[data-load-template]').forEach((button) => {
    button.onclick = () => {
      const template = (state.templates || []).find((item) => item.id === button.dataset.loadTemplate);
      if (!template) return;
      $('template-id').value = template.id; $('template-name').value = template.name; $('template-client-json').value = JSON.stringify(template.client || {}, null, 2);
    };
  });
  $('new-preset').onclick = () => { $('preset-id').value = ''; $('preset-name').value = ''; $('preset-clients').value = '[]'; };
  $('new-template').onclick = () => { $('template-id').value = ''; $('template-name').value = ''; $('template-client-json').value = JSON.stringify(defaultClient(0), null, 2); };
  $('capture-preset').onclick = () => { $('preset-clients').value = JSON.stringify(state.clients || [], null, 2); };
  $('capture-template').onclick = () => {
    const id = Number($('template-source').value);
    const client = desired(id);
    if (!client) return window.alert('Bitte zuerst eine bestehende Sprechstelle wählen.');
    const { user_id, ...templateClient } = client;
    $('template-client-json').value = JSON.stringify(templateClient, null, 2);
  };
  $('preset-form').onsubmit = async (e) => {
    e.preventDefault();
    await api(`/presets/${encodeURIComponent($('preset-id').value.trim())}`, { method: 'PUT', body: JSON.stringify({ name: $('preset-name').value.trim(), clients: JSON.parse($('preset-clients').value || '[]') }) });
    await refresh();
  };
  $('apply-preset').onclick = async () => {
    const id = $('preset-id').value.trim();
    if (id && window.confirm(`Preset ${id} anwenden?`)) { await api(`/presets/${encodeURIComponent(id)}`, { method: 'POST' }); await refresh(); }
  };
  $('delete-preset').onclick = async () => {
    const id = $('preset-id').value.trim();
    if (id) { await api(`/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }); await refresh(); }
  };
  $('template-form').onsubmit = async (e) => {
    e.preventDefault();
    await api(`/templates/${encodeURIComponent($('template-id').value.trim())}`, { method: 'PUT', body: JSON.stringify({ name: $('template-name').value.trim(), client: JSON.parse($('template-client-json').value || '{}') }) });
    await refresh();
  };
  $('apply-template').onclick = async () => {
    const id = $('template-id').value.trim();
    const user_id = Number($('template-apply-user').value);
    if (id && user_id && window.confirm(`Vorlage ${id} auf Sprechstelle ${user_id} anwenden?`)) {
      await api(`/templates/${encodeURIComponent(id)}/apply`, { method: 'POST', body: JSON.stringify({ user_id }) });
      await refresh();
    }
  };
  $('delete-template').onclick = async () => {
    const id = $('template-id').value.trim();
    if (id) { await api(`/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }); await refresh(); }
  };
}

function buildClientEditorConfig(userId) {
  const live = session(userId) || {};
  const device = deviceByUser(userId) || {};
  const desiredCfg = desired(userId) || {};
  const cfg = {
    ...defaultClient(userId),
    client_uid: live.client_uid || device.client_uid || null,
    role: live.role || device.role || 'client',
    name: device.name || '',
    ...desiredCfg,
    user_id: userId,
  };
  cfg.name = clientEditorName(userId, cfg, live);
  return cfg;
}
function clientDetailHtml(userId) {
  const live = session(userId) || {};
  const device = deviceByUser(userId) || {};
  const cfg = buildClientEditorConfig(userId);
  const deviceUid = cfg.client_uid || live.client_uid || device.client_uid || clientUidForUser(userId);
  const capability = capabilityContext(userId, cfg, live, device);
  const caps = capability.capabilities;
  const supportedCodecs = clientSupportedCodecs(userId, cfg, live, device, caps);
  const advertisedButtons = clientAdvertisedButtons(live, device);
  const actionTypes = caps.button_action_types || [];
  return `
    <div class="client-detail-head"><div><h2>Sprechstelle ${esc(clientLabel(userId))}</h2><p class="muted">Fähigkeiten: ${esc(capability.source)}</p></div><div class="actions"><a class="button-link" href="${remoteUrl(userId)}" target="_blank">Fernansicht ↗</a><button id="close-client-panel" type="button">Schließen</button></div></div>
    <form id="client-form" class="config-form">
      <fieldset><legend>Einrichtung</legend>
        <label>ID<input id="user-id" type="number" min="1" max="65535" value="${cfg.user_id}" required title="Eindeutige Nummer der Sprechstelle."></label>
        <label>Feste Geräte-UID<span class="readonly-value" title="${esc(deviceUid || 'Kein Gerät verknüpft')}">${esc(deviceUid || 'Kein Gerät verknüpft')}</span><input id="client-uid" type="hidden" value="${esc(deviceUid || '')}"></label>
        <label>Anzeigename<input id="client-name" type="text" value="${esc(cfg.name)}" placeholder="Optional" autocomplete="off"></label>
        <label title="Der eigene Kanal der Sprechstelle (ihre Adresse). Er wird immer gehört und lässt sich an der Sprechstelle nicht abwählen.">Eigener Kanal<select id="own-channel"><option value="">Keiner</option>${allChannelIds([cfg]).map((ch) => `<option value="${ch}" ${cfg.own_channel === ch ? 'selected' : ''}>${esc(channelLabel(ch))}</option>`).join('')}</select></label>
        <label title="Für Kommentatoren: Die Leitung zum Tonpult. Die Sprechstelle bekommt damit eine Taste ON AIR, die das Mikrofon auf diesen Kanal legt. Gib dafür keinen Kanal an, auf dem die Sprechstelle auch spricht.">ON-AIR-Leitung<select id="on-air-channel"><option value="">Keine (keine ON-AIR-Taste)</option>${[...new Set([...allChannelIds([cfg]), ...(cfg.on_air_channel == null ? [] : [cfg.on_air_channel])])].sort((a, b) => a - b).map((ch) => `<option value="${ch}" ${cfg.on_air_channel === ch ? 'selected' : ''}>${esc(channelLabel(ch))}</option>`).join('')}</select></label>
        <label>Rolle<select id="client-role"><option value="client">Sprechstelle</option><option value="bridge">Bridge</option></select></label>
        ${capability.fallback ? `<label>Gerätetyp<select id="client-type-default"><option value="desktop">Desktop</option><option value="mobile">Mobilgerät</option><option value="pi">Pi</option><option value="esp32">ESP32</option><option value="bridge">Bridge</option></select></label>` : `<label>Gerätetyp<span class="readonly-value">${esc(de(caps.client_kind || 'unknown'))}</span></label>`}
        <label>Codec<select id="codec">${codecOptionsHtml(live, cfg, supportedCodecs)}</select></label>
        <label id="opus-profile-field">Qualität<select id="opus-profile"><option value="speech_16_low">Sprache 16 niedrig</option><option value="speech_24_standard">Sprache 24 Standard</option><option value="speech_48_high">Sprache 48 hoch</option><option value="music_48">Musik 48</option></select></label>
        ${liveCodecNoteHtml(live, cfg, supportedCodecs, capability.source)}
        <label>Sprechmodus<select id="talk-mode"><option value="muted">Stumm</option><option value="ptt">PTT</option><option value="open">Offen</option></select></label>
        <label class="check"><input id="priority" type="checkbox"> Priorität eingeschaltet</label>
      </fieldset>
      <fieldset class="wide"><legend>Routing &amp; Tasten</legend>
        ${editorRoutingHtml(cfg, { includeIfb: false })}
        <div class="tile-order-setup"><div class="tile-order-head"><strong>Reihenfolge der Tasten an der Sprechstelle</strong><span class="muted">ziehen oder Pfeile benutzen · gilt für Sprechen- und Hören-Tasten</span><button id="tile-order-reset" type="button">Nach Kanal-ID sortieren</button></div><ol id="tile-order" class="tile-order"></ol></div>
        ${buttonSetupHtml(cfg, advertisedButtons, actionTypes)}
      </fieldset>
      <fieldset class="wide audio-pipeline-section"><legend>Audiobearbeitung</legend>
        <label>Modus<select id="processing-mode"><option value="auto">Automatisch</option><option value="enabled">Ein</option><option value="disabled">Aus</option></select></label>
        <label>Engine<select id="processing-engine"><option value="built_in">Eingebauter schlanker DSP</option><option value="webrtc">WebRTC APM</option><option value="rnnoise">RNNoise</option><option value="deepfilternet">DeepFilterNet</option></select></label>
        <label>Stufen auf dem Server (Reihenfolge)<select id="processing-pipeline"><option value="">Nur gewählte Engine</option><option value="webrtc,built_in">WebRTC -> eingebauter DSP</option><option value="webrtc,rnnoise,built_in">WebRTC -> RNNoise -> eingebauter DSP</option><option value="rnnoise,built_in">RNNoise -> eingebauter DSP</option><option value="deepfilternet,built_in">DeepFilterNet -> eingebauter DSP</option></select></label>
        <label>Profil<select id="processing-profile"><option value="raw">Unbearbeitet</option><option value="voice">Sprache</option><option value="voice_isolation">Stimmisolierung</option><option value="broadcast">Broadcast</option></select></label>
        <label class="check"><input id="processing-high-pass" type="checkbox"> Hochpass</label>
        <label class="check"><input id="processing-noise-gate" type="checkbox"> Noise-Gate</label>
        <label class="check"><input id="processing-vad" type="checkbox"> Gate nach Spracherkennung (VAD)</label>
        <label class="check"><input id="processing-transient" type="checkbox"> Transienten unterdrücken</label>
        <label class="check"><input id="processing-compressor" type="checkbox"> Kompressor</label>
        <label class="check"><input id="processing-presence" type="checkbox"> Präsenz</label>
        <label class="check"><input id="processing-fallback" type="checkbox"> Eingebauten DSP nutzen, wenn die Engine nicht verfügbar ist</label>
        <label class="check"><input id="normalization-enabled" type="checkbox"> Lautheit angleichen</label>
        <label>Ziel-RMS<input id="normalization-target" type="number" min="0.02" max="0.4" step="0.01" title="Ziel für die Sprachlautheit nach der Bereinigung, vor dem Mischen. 0,14 ist ein vorsichtiger Wert für Intercom."></label>
        <label>Max. Anhebung<input id="normalization-max-boost" type="number" min="1" max="16" step="0.25" title="Höchste lineare Verstärkung für leise Sprache. Höhere Werte machen Flüstern verständlicher, heben aber auch Nebengeräusche an."></label>
        <label>Max. Absenkung<input id="normalization-max-attenuation" type="number" min="1" max="32" step="0.25" title="Höchste lineare Absenkung für laute Sprache. 8 heißt: Die Automatik darf bis auf 1/8 absenken."></label>
        <label>Regelzeit ms<input id="normalization-adaptation-ms" type="number" min="20" max="5000" step="10" title="Wie schnell die Automatik den Zielwert ansteuert. Kleiner ist schneller, kann aber pumpen."></label>
        <label>Rauschgrenze RMS<input id="normalization-noise-floor" type="number" min="0" max="0.2" step="0.001" title="Unterhalb dieses RMS-Werts wird nicht angehoben, damit Stille und Raumgeräusche leise bleiben."></label>
        <label id="deep-filter-backend-field">DeepFilterNet-Backend<select id="processing-deep-filter-backend">${deepFilterNetBackendOptions()}</select></label>
        <label id="apple-compute-units-field">Apple-Recheneinheiten<select id="processing-apple-compute-units"><option value="all">Alle</option><option value="cpu_and_gpu">CPU + GPU</option><option value="cpu_and_neural_engine">CPU + Neural Engine</option><option value="cpu_only">Nur CPU</option></select></label>
        <label id="deep-filter-model-field">DeepFilterNet-Modell<select id="processing-deep-filter-model">${deepFilterNetModelOptions(cfg.processing?.deep_filter_model || '')}</select></label>
        <label>Frames in der Warteschlange<input id="processing-worker-queue" type="number" min="1" max="200" step="1"></label>
        ${deepFilterNetCoreMlStatusHtml()}
        ${pipelineStatusHtml(live)}
      </fieldset>
      <details class="wide advanced-client-features"><summary>Weitere Einstellungen</summary>
        <div class="advanced-grid">
          <fieldset class="wide"><legend>Messwerte der Sprechstelle</legend>${captureHealthHtml(live)}</fieldset>
          ${(caps.supports_processing || caps.supports_native_voice_processing) ? `<fieldset><legend>Bearbeitung in der Sprechstelle</legend><label class="check"><input id="processing-native" type="checkbox"> Sprachbearbeitung des Betriebssystems nutzen, wenn vorhanden</label></fieldset>` : ''}
          ${caps.supports_esp32_audio ? `<fieldset class="wide"><legend>ESP32-Audiohardware</legend>${esp32AudioEditorHtml()}</fieldset>` : ''}
          ${caps.supports_stereo ? `<fieldset class="wide"><legend>Stereo hören</legend><label class="check"><input id="stereo-enabled" type="checkbox"> Stereo hören</label><div id="stereo-pan-wrap">${panEditorHtml(cfg)}</div></fieldset>` : ''}
          <fieldset class="wide"><legend>IFB</legend><p class="muted">Ruft jemand auf einem Unterbrechungs-Kanal, wird der Programmton leiser, bis die Sprechtaste wieder los ist.</p><label class="check"><input id="ifb-enabled" type="checkbox"> IFB eingeschaltet</label><label>Programm absenken um (dB)<input id="ifb-duck-db" type="number" min="0" max="60" step="any" value="${duckGainToDb(cfg.ifb?.duck_gain ?? 0.125)}"></label><div class="table-wrap">${ifbRoutingHtml(cfg)}</div></fieldset>
          <fieldset class="wide"><legend>Was darf die Sprechstelle selbst ändern?</legend>${lockoutHtml(cfg.lockout, caps)}</fieldset>
        </div>
      </details>
      <div class="actions wide"><button type="submit" class="primary">Sprechstelle speichern</button><button id="delete-client" type="button" class="danger">Einstellungen löschen</button></div>
    </form>`;
}
function openClientEditor(userId) {
  selectedUser = userId;
  clientEditorDirty = false;
  renderClientsPage();
}
function closeClientEditor() {
  selectedUser = null;
  clientEditorDirty = false;
  renderClientsPage();
}
function closeModal() { closeClientEditor(); modalRoot().innerHTML = ''; }
function captureHealthHtml(live) {
  const capture = live.capture;
  if (!capture) return '<p class="muted">Diese Sprechstelle meldet keine Messwerte.</p>';
  const runtime = capture.runtime || {};
  const audio = clientAudioTelemetry(capture);
  const playback = clientPlaybackTelemetry(capture);
  const clientTransport = clientTransportTelemetry(capture);
  const codec = capture.codec_config;
  const sidetone = codec?.sidetone;
  const wifi = capture.wifi || {};
  const memory = capture.memory || {};
  const stack = capture.task_stack_high_water_bytes || {};
  const display = capture.display || {};
  const battery = capture.battery || {};
  const row = (label, item) => `<tr><td>${esc(label)}</td><td>${meter(item?.rms, '', item?.peak)}</td><td>${esc(dbfsText(item?.rms))}</td><td>${esc(dbfsText(item?.peak))}</td><td>${esc(pct(item?.dc_offset))}</td></tr>`;
  const platformRows = [];
  if (capture.wifi || capture.battery) {
    platformRows.push(`<div class="status-line"><span>RSSI ${esc(wifi.rssi_dbm ?? '-')} dBm</span><span>WLAN ${wifi.connect_count || 0}/${wifi.disconnect_count || 0}</span><span>Steuerung ${wifi.control_connect_count || 0}/${wifi.control_disconnect_count || 0}</span><span>Akku ${esc(de(battery.status || 'unknown'))}</span></div>`);
  }
  if (codec) {
    platformRows.push(`<div class="status-line"><span>Codec ${esc(codec.chip || '-')}</span><span>Aktiv ${codecName(codec.active_codec)}</span><span>Ton vom Server gesteuert ${codec.server_control_enabled ? 'ja' : 'nein'}</span><span>Backend ${esc(codec.audio_backend || '-')}</span><span>HW ${esc(codec.hardware_sample_rate_hz || codec.i2s_sample_rate_hz || '-')} Hz ${esc(codec.hardware_channels || '-')}ch/${esc(codec.hardware_bits_per_sample || '-')}bit</span><span>I2S ${esc(codec.i2s_format || '-')} ${esc(codec.i2s_slot_width || '-')}</span><span>Mikrofon SW ${esc(codec.mic_software_gain_percent ?? '-')}%</span><span>Lautsprecher SW ${esc(codec.speaker_software_gain_percent ?? '-')}%</span><span>Hinweistöne ${esc(codec.notification_gain_percent ?? '-')}%</span><span>ALC ${codec.alc_enabled ? 'an' : 'aus'}</span><span>Gate ${codec.noise_gate_enabled ? 'an' : 'aus'}</span><span>Sidetone ${esc(de(sidetone?.mode || 'off'))}</span><span>FW-Mithören ${esc(sidetone?.firmware_gain_percent ?? '-')}%</span><span>Line-Bypass ${esc(sidetone?.codec_bypass_gain_percent ?? '-')}%</span><span>Mikrofon-Bypass ${esc(sidetone?.mic_bypass_gain_percent ?? '-')}%</span><span>Bypass-Quelle ${esc(sidetone?.active_bypass_source || '-')}</span><span>Bypass lässt DAC an ${sidetone?.codec_bypass_preserves_dac ? 'ja' : 'nein'}</span></div>`);
  }
  if (capture.memory || capture.free_heap_bytes || capture.min_free_heap_bytes) {
    platformRows.push(`<div class="status-line"><span>Heap ${memory.free_heap_bytes || capture.free_heap_bytes || 0}</span><span>Min. Heap ${memory.min_free_heap_bytes || capture.min_free_heap_bytes || 0}</span><span>Intern ${memory.internal_free_heap_bytes || 0}</span><span>Interner Block ${memory.internal_largest_free_block_bytes || 0}</span><span>PSRAM ${memory.spiram_free_heap_bytes || 0}</span><span>PSRAM-Block ${memory.spiram_largest_free_block_bytes || 0}</span></div>`);
  }
  if (capture.task_stack_high_water_bytes) {
    platformRows.push(`<div class="status-line"><span>Stack UDP ${stack.udp || 0}</span><span>Anmeldung ${stack.registration || 0}</span><span>Wiedergabe ${stack.playback || 0}</span><span>Aufnahme ${stack.capture || 0}</span><span>Tasten ${stack.buttons || 0}</span><span>Display ${stack.display || 0}</span></div>`);
  }
  if (capture.display) {
    platformRows.push(`<div class="status-line"><span>Display ${display.enabled ? (display.initialized ? 'bereit' : 'eingeschaltet') : 'aus'}</span><span>FB ${display.framebuffer_bytes || 0}</span><span>FB PSRAM ${display.framebuffer_in_psram ? 'ja' : 'nein'}</span></div>`);
  }
  return `
    <div class="status-line"><span>Typ ${esc(de(runtime.client_kind || live.role || 'client'))}</span><span>Phase ${esc(de(runtime.phase || 'running'))}</span><span>Laufzeit ${Math.round((capture.uptime_ms || 0) / 1000)}s</span>${runtime.last_error ? `<span>Fehler ${esc(runtime.last_error)}</span>` : ''}</div>
    <div class="status-line"><span>Audio ${esc(audio.backend || capture.adc_input || '-')}</span><span>Eingang ${esc(audio.input_device || '-')}</span><span>Ausgang ${esc(audio.output_device || '-')}</span><span>Format ${esc(audio.sample_format || '-')}</span><span>Abtastrate ${esc(audio.sample_rate_hz || '-')} Hz</span><span>Kanäle ${esc(audio.channels ?? '-')}</span><span>Modus ${esc(de(audio.channel_mode || capture.capture_channel || '-'))}</span><span>Mikrofon-Gain ${audio.mic_gain == null ? '-' : Number(audio.mic_gain).toFixed(2)}</span></div>
    <div class="status-line"><span>Wiedergabe ${playback.available_samples || playback.queue_depth || capture.playback_queue_depth || 0}/${playback.capacity_samples || '-'}</span><span>Vorpuffer ${playback.prebuffer_samples ?? '-'}</span><span>Kanäle ${playback.channels ?? '-'}</span><span>Gestartet ${playback.started ? 'ja' : 'nein'}</span><span>Underflows ${playback.underflows || capture.playback_underflows || 0}</span><span>Overflows ${playback.overflows || capture.playback_overflows || 0}</span><span>Verworfene Samples ${playback.dropped_samples || 0}</span></div>
    <div class="status-line"><span>RX ${clientTransport.udp_rx_packets || 0}</span><span>Fehlerhaft ${clientTransport.malformed_packets || 0}</span><span>Dekodierfehler ${clientTransport.decode_errors || 0}</span><span>Codec verworfen ${clientTransport.codec_drops || 0}</span><span>Nutzdatenfehler ${clientTransport.payload_decode_errors || 0}</span><span>Kodierfehler ${clientTransport.packet_encode_errors || 0}</span><span>TX ${clientTransport.tx_packets || capture.tx_packets_sent || 0}</span><span>TX-Fehler ${clientTransport.tx_send_failures || capture.tx_send_failures || 0}</span><span>Warteschlange verworfen ${clientTransport.tx_queue_drops || 0}</span></div>
    ${platformRows.join('')}
    <div class="table-wrap"><table><thead><tr><th>Stufe</th><th>Pegel</th><th>RMS</th><th>Spitze</th><th>DC</th></tr></thead><tbody>${row('Eingang', audio.input)}${row('Vor Gain', audio.pre_gain)}${row('Nach Gain', audio.post_gain)}${row('Links', capture.left)}${row('Rechts', capture.right)}${row('Gewählt', capture.selected)}</tbody></table></div>`;
}
function clientAudioTelemetry(capture) {
  if (capture.audio) return capture.audio;
  if (capture.desktop) {
    return {
      backend: capture.desktop.backend,
      input_device: capture.desktop.device,
      sample_format: capture.desktop.sample_format,
      sample_rate_hz: capture.desktop.sample_rate_hz,
      channels: capture.desktop.channels,
      channel_mode: capture.desktop.channel_mode,
      mic_gain: capture.desktop.mic_gain,
      input: capture.desktop.post_gain,
      pre_gain: capture.desktop.pre_gain,
      post_gain: capture.desktop.post_gain,
      pre_gain_clipped_samples: capture.desktop.pre_gain_clipped_samples,
      post_gain_clipped_samples: capture.desktop.post_gain_clipped_samples,
      dropped_frames: capture.desktop.dropped_frames,
    };
  }
  return {
    backend: capture.codec_config?.audio_backend || capture.adc_input || '',
    sample_rate_hz: capture.codec_config?.hardware_sample_rate_hz || capture.codec_config?.i2s_sample_rate_hz || 0,
    channels: capture.codec_config?.hardware_channels || 0,
    channel_mode: capture.capture_channel || '',
    mic_gain: capture.software_gain_percent == null ? null : Number(capture.software_gain_percent) / 100,
    input: capture.selected || {},
    pre_gain: capture.selected || {},
    post_gain: capture.selected || {},
  };
}
function clientPlaybackTelemetry(capture) {
  return capture.playback || {
    available_samples: capture.playback_queue_depth || 0,
    queue_depth: capture.playback_queue_depth || 0,
    underflows: capture.playback_underflows || 0,
    overflows: capture.playback_overflows || 0,
  };
}
function clientTransportTelemetry(capture) {
  const esp32 = capture.transport || {};
  return capture.client_transport || {
    udp_rx_packets: esp32.udp_rx_packets || 0,
    malformed_packets: esp32.udp_decode_errors || 0,
    decode_errors: esp32.opus_decode_failures || 0,
    codec_drops: esp32.udp_codec_drops || 0,
    payload_decode_errors: esp32.udp_payload_decode_errors || 0,
    packet_encode_errors: 0,
    tx_packets: capture.tx_packets_sent || 0,
    tx_send_failures: capture.tx_send_failures || esp32.udp_tx_send_failures || 0,
    tx_queue_drops: esp32.audio_tx_queue_drops || 0,
  };
}
function esp32AudioEditorHtml() {
  return `<div class="status-line"><span>Wenn eingeschaltet, überschreibt der Server die Audio-Vorgaben aus dem ESP32-menuconfig, soweit sie im Betrieb änderbar sind.</span></div>
    <label class="check"><input id="esp32-audio-enabled" type="checkbox"> Server steuert den ESP32-Ton</label>
    <div id="esp32-audio-fields" class="config-grid">
      <label>ADC-Eingang<select id="esp32-adc-input"><option value="difference">Differenzielles Mikrofon auf dem Board</option><option value="mic1">Mikrofon 1</option><option value="mic2">Mikrofon 2</option><option value="line1">Line 1</option><option value="line2">Line 2</option></select></label>
      <label>Mikrofon-PGA-Gain dB<input id="esp32-mic-pga" type="number" min="0" max="24" step="3"></label>
      <label>Aufnahmekanal<select id="esp32-capture-channel"><option value="left">Links</option><option value="right">Rechts</option><option value="average">Mittelwert</option></select></label>
      <label class="check"><input id="esp32-high-pass" type="checkbox"> Hochpass / DC-Sperre am Eingang</label>
      <label class="check"><input id="esp32-alc" type="checkbox"> Automatische Aussteuerung im ES8388 (ALC)</label>
      <label class="check"><input id="esp32-noise-gate" type="checkbox"> Noise-Gate im ES8388</label>
      <label>Mikrofon-Software-Gain %<input id="esp32-mic-sw-gain" type="number" min="0" max="400" step="1"></label>
      <label>Lautsprecher-Software-Gain %<input id="esp32-speaker-sw-gain" type="number" min="0" max="400" step="1"></label>
      <label>Hinweiston-Gain %<input id="esp32-notification-gain" type="number" min="0" max="200" step="1"></label>
      <label>Sidetone<select id="esp32-sidetone-mode"><option value="off">Aus</option><option value="firmware">Mithören über Firmware</option><option value="codec_bypass">ES8388-Line-Bypass</option></select></label>
      <label>Firmware-Sidetone-Gain %<input id="esp32-sidetone-gain" type="number" min="0" max="200" step="1"></label>
      <label>Line-Bypass-Gain %<input id="esp32-codec-bypass-gain" type="number" min="0" max="200" step="1"></label>
      <label>Mikrofon-Bypass-Gain %<input id="esp32-mic-bypass-gain" type="number" min="0" max="400" step="1"></label>
    </div>`;
}
function editorRoutingHtml(cfg, { includeIfb = true } = {}) {
  const listen = new Set(cfg.listen || []);
  const tx = new Set(cfg.tx || []);
  const priority = new Set(cfg.priority_channels || []);
  const ifbProgram = new Set(cfg.ifb?.program || []);
  const ifbInterrupt = new Set(cfg.ifb?.interrupt || []);
  const ifbHead = includeIfb ? '<th>IFB-Programm</th><th>IFB-Unterbrechung</th>' : '';
  return `<div class="table-wrap"><table><thead><tr><th>Kanal</th><th>Hören</th><th>Sprechen</th><th>Priorität</th><th>Gain</th>${ifbHead}</tr></thead><tbody>${allChannelIds([cfg]).map((ch) => `<tr>
    <td>${esc(channelLabel(ch))}</td>
    <td><input data-editor-listen="${ch}" type="checkbox" ${listen.has(ch) || cfg.own_channel === ch ? 'checked' : ''} ${cfg.own_channel === ch ? 'disabled title="Eigener Kanal: wird immer gehört"' : ''}></td>
    <td><input data-editor-tx="${ch}" type="checkbox" ${tx.has(ch) ? 'checked' : ''}></td>
    <td><input data-editor-priority="${ch}" type="checkbox" ${priority.has(ch) ? 'checked' : ''}></td>
    <td><input data-editor-vol="${ch}" type="number" min="0" max="4" step="0.05" value="${cfg.vol?.[ch] ?? 1}"></td>
    ${includeIfb ? `<td><input data-ifb-program="${ch}" type="checkbox" ${ifbProgram.has(ch) ? 'checked' : ''}></td><td><input data-ifb-interrupt="${ch}" type="checkbox" ${ifbInterrupt.has(ch) ? 'checked' : ''}></td>` : ''}
  </tr>`).join('')}</tbody></table></div>`;
}
// The server mixes the IFB, so it works for every kind of station, 4-wires
// included. It stores a gain, the editor shows how many dB that takes away.
function duckGainToDb(gain) {
  const value = Number(gain);
  return value > 0.001 ? Math.round(-200 * Math.log10(value)) / 10 : 60;
}
function duckDbToGain(db) {
  const value = Math.max(0, Math.min(60, Number(db) || 0));
  return Number((10 ** (-value / 20)).toFixed(4));
}
function ifbRoutingHtml(cfg) {
  const ifbProgram = new Set(cfg.ifb?.program || []);
  const ifbInterrupt = new Set(cfg.ifb?.interrupt || []);
  return `<table><thead><tr><th>Kanal</th><th>Programm (wird leiser)</th><th>Unterbrechung (löst aus)</th></tr></thead><tbody>${allChannelIds([cfg]).map((ch) => `<tr><td>${esc(channelLabel(ch))}</td><td><input data-ifb-program="${ch}" type="checkbox" ${ifbProgram.has(ch) ? 'checked' : ''}></td><td><input data-ifb-interrupt="${ch}" type="checkbox" ${ifbInterrupt.has(ch) ? 'checked' : ''}></td></tr>`).join('')}</tbody></table>`;
}
function panEditorHtml(cfg) {
  const pan = cfg.stereo?.channel_pan || {};
  return `<div class="pan-list">${allChannelIds([cfg]).map((ch) => {
    const value = Math.round((Number(pan[ch]) || 0) * 100);
    return `<div class="pan-row"><strong>${esc(channelLabel(ch))}</strong><span class="pan-slider-wrap"><input data-pan="${ch}" type="range" min="-100" max="100" step="1" value="${value}"></span><input data-pan-number="${ch}" type="number" min="-100" max="100" step="1" value="${value}"></div>`;
  }).join('')}</div>`;
}
function advertisedButtonHtml(live, cfg) {
  const configured = new Set((cfg.buttons || []).map((button) => button.id));
  const buttons = live.advertised_buttons || [];
  if (!buttons.length) return '<span class="muted">Die verbundene Sprechstelle meldet keine Tasten.</span>';
  return buttons.map((button) => `<button class="pill" data-add-advertised="${esc(button.id)}" data-label="${esc(button.label || button.id)}" type="button">${esc(button.id)}: ${esc(button.label || button.id)}${configured.has(button.id) ? ' (eingerichtet)' : ' (frei)'}</button>`).join('');
}
function buttonSetupHtml(cfg, advertisedButtons = [], actionTypes = []) {
  const actions = actionTypes;
  const configured = new Set((cfg.buttons || []).map((button) => button.id));
  const advertised = advertisedButtons.length
    ? advertisedButtons.map((button) => `<button class="pill" data-add-advertised="${esc(button.id)}" data-label="${esc(button.label || button.id)}" type="button">${esc(button.id)}: ${esc(button.label || button.id)}${configured.has(button.id) ? ' (eingerichtet)' : ' (frei)'}</button>`).join('')
    : '<span class="muted">Diese Sprechstelle meldet keine eigenen Tasten.</span>';
  if (!advertisedButtons.length && !(cfg.buttons || []).length) {
    return `<div class="button-setup"><h3>Gemeldete Tasten</h3><div class="pill-list">${advertised}</div><input id="button-action-types" type="hidden" value="${esc(actions.join(','))}"></div>`;
  }
  return `<div class="button-setup"><h3>Gemeldete Tasten</h3><div class="pill-list">${advertised}</div><input id="button-action-types" type="hidden" value="${esc(actions.join(','))}"><div id="button-editor">${(cfg.buttons || []).map((button) => buttonRowHtml(button, actions)).join('')}</div><button id="add-button-row" type="button">Taste hinzufügen</button></div>`;
}
function buttonColor(value) {
  const color = String(value || '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color) ? color : '#2f7dd3';
}
function buttonRowHtml(button = { id: '', label: '', color: '#2f7dd3', mode: 'momentary', actions: [] }, actionTypes = []) {
  const show = (type) => actionTypes.includes(type);
  const tx = (button.actions || []).find((action) => action.type === 'transmit') || {};
  const alert = (button.actions || []).find((action) => action.type === 'alert') || {};
  const alertTarget = (alert.targets || [])[0] || {};
  const preset = (button.actions || []).find((action) => action.type === 'apply_preset') || {};
  const talk = (button.actions || []).find((action) => action.type === 'set_talk_mode') || {};
  const route = (button.actions || []).find((action) => action.type === 'route_edit') || {};
  return `<div class="button-row">
    <label>ID<input data-button-id value="${esc(button.id)}" placeholder="regie"></label>
    <label>Beschriftung<input data-button-label value="${esc(button.label || button.id)}" placeholder="Regie"></label>
    <label>Farbe<input data-button-color type="color" value="${buttonColor(button.color)}"></label>
    <label>Verhalten<select data-button-mode><option value="momentary">Tastend</option><option value="latching">Rastend</option></select></label>
    <label class="check" title="Solange die Taste gehalten wird, senden die normalen Sprechwege und alle nicht exklusiven Tasten nicht."><input data-button-exclusive type="checkbox" ${button.exclusive ? 'checked' : ''}> Exklusiv</label>
    <button data-remove-button type="button" class="danger">Entfernen</button>
    ${show('transmit') ? `<label>Spricht auf Kanälen<input data-button-tx-channels value="${csv(tx.channels)}" placeholder="1,4"></label><label>Spricht zu Teilnehmern<input data-button-tx-users value="${csv(tx.users)}" placeholder="2,3"></label><label class="check"><input data-button-tx-duck type="checkbox" ${tx.duck ? 'checked' : ''}> Ton bei direkten Zielen absenken</label>` : ''}
    ${show('alert') ? `<label>Meldung an<select data-button-alert-kind><option value="">Niemanden</option><option value="user">Teilnehmer</option><option value="channel">Kanal</option></select></label><label>Ziel-ID der Meldung<input data-button-alert-id type="number" min="0" value="${alertTarget.id ?? ''}"></label><label>Text der Meldung<input data-button-alert-message value="${esc(alert.message || '')}"></label>` : ''}
    ${show('apply_preset') ? `<label>Preset anwenden<input data-button-preset value="${esc(preset.preset_id || '')}" placeholder="preset-id"></label>` : ''}
    ${show('set_talk_mode') ? `<label>Sprechmodus setzen bei<input data-button-talk-users value="${csv(talk.users)}" placeholder="2,3"></label><label>Sprechmodus<select data-button-talk-mode><option value="">Keine Änderung</option><option value="muted">Stumm</option><option value="ptt">PTT</option><option value="open">Offen</option></select></label>` : ''}
    ${show('route_edit') ? `<label>Hören: hinzufügen<input data-route-listen-add value="${csv(route.listen_add)}"></label><label>Hören: entfernen<input data-route-listen-remove value="${csv(route.listen_remove)}"></label><label>Hören: umschalten<input data-route-listen-toggle value="${csv(route.listen_toggle)}"></label><label>Sprechen: hinzufügen<input data-route-tx-add value="${csv(route.tx_add)}"></label><label>Sprechen: entfernen<input data-route-tx-remove value="${csv(route.tx_remove)}"></label><label>Sprechen: umschalten<input data-route-tx-toggle value="${csv(route.tx_toggle)}"></label>` : ''}
  </div>`;
}
function talkerGainEditorHtml(cfg) {
  const users = mergedUsers().filter((id) => id !== cfg.user_id);
  if (!users.length) return '<p class="muted">Noch keine anderen Sprechstellen.</p>';
  return `<div class="table-wrap"><table><thead><tr><th>Sprecher</th><th>Gain</th></tr></thead><tbody>${users.map((id) => `<tr><td>${esc(clientLabel(id))}</td><td><input data-editor-talker="${id}" type="number" min="0" max="4" step="0.05" value="${cfg.talker_vol?.[id] ?? 1}"></td></tr>`).join('')}</tbody></table></div>`;
}
function lockoutHtml(lockout = {}, caps = {}) {
  const cfg = { ...defaultLockout(), ...lockout };
  const items = [
    ['lock-channels', 'allow_channels', 'Kanäle'], ['lock-volumes', 'allow_volumes', 'Lautstärken'], ['lock-codec', 'allow_codec', 'Codec'],
    ['lock-talk-mode', 'allow_talk_mode', 'Sprechmodus'], ['lock-priority', 'allow_priority', 'Priorität'], ['lock-buttons', 'allow_buttons', 'Tasten'],
    ...(caps.supports_ifb ? [['lock-ifb', 'allow_ifb', 'IFB']] : []),
    ...(caps.supports_device_selection ? [['lock-device-selection', 'allow_device_selection', 'Audiogeräte']] : []),
    ...(caps.supports_local_api ? [['lock-local-api', 'allow_local_api', 'Bedienung vor Ort']] : []),
  ];
  return `<div class="pill-list">${items.map(([id, key, label]) => `<label class="check"><input id="${id}" type="checkbox" ${cfg[key] ? 'checked' : ''}> ${label}</label>`).join('')}</div>`;
}
function bindClientEditor(cfg) {
  $('client-role').value = cfg.role || 'client';
  if ($('client-type-default')) {
    $('client-type-default').value = fallbackClientType(cfg.user_id, cfg, session(cfg.user_id) || {}, deviceByUser(cfg.user_id) || {});
    $('client-type-default').onchange = () => {
      clientTypeDefaults[cfg.user_id] = $('client-type-default').value;
      persistClientTypeDefaults();
      clientEditorDirty = false;
      renderClientsPage();
    };
  }
  $('codec').value = cfg.codec || 'pcm16';
  $('opus-profile').value = normalizeOpusProfile(cfg.opus_profile || 'speech_24_standard');
  $('talk-mode').value = cfg.talk_mode || 'ptt';
  $('priority').checked = !!cfg.priority;
  const processing = { ...defaultProcessing(), ...(cfg.processing || {}) };
  const esp32Audio = { ...defaultEsp32Audio(), ...(cfg.esp32_audio || {}) };
  esp32Audio.sidetone = { ...defaultEsp32Audio().sidetone, ...(cfg.esp32_audio?.sidetone || {}) };
  $('processing-mode').value = processing.mode;
  $('processing-engine').value = processing.engine || 'built_in';
  $('processing-pipeline').value = processingPipelinePresetValue(processing.pipeline);
  $('processing-profile').value = processing.profile;
  $('processing-high-pass').checked = processing.high_pass;
  $('processing-noise-gate').checked = processing.noise_gate;
  $('processing-vad').checked = processing.vad;
  $('processing-transient').checked = processing.transient_suppression;
  $('processing-compressor').checked = processing.compressor;
  $('processing-presence').checked = processing.presence;
  if ($('processing-native')) $('processing-native').checked = processing.native_voice_processing;
  $('processing-fallback').checked = processing.fallback_to_builtin !== false;
  const normalization = { ...defaultProcessing().normalization, ...(processing.normalization || {}) };
  $('normalization-enabled').checked = !!normalization.enabled;
  $('normalization-target').value = normalization.target_rms;
  $('normalization-max-boost').value = normalization.max_boost;
  $('normalization-max-attenuation').value = normalization.max_attenuation;
  $('normalization-adaptation-ms').value = normalization.adaptation_ms;
  $('normalization-noise-floor').value = normalization.noise_floor_rms;
  $('processing-deep-filter-backend').value = processing.deep_filter_backend || 'auto';
  $('processing-apple-compute-units').value = processing.apple_compute_units || 'all';
  $('processing-deep-filter-model').value = processing.deep_filter_model || '';
  $('processing-worker-queue').value = processing.worker_queue_frames || 12;
  if ($('esp32-audio-enabled')) {
    $('esp32-audio-enabled').checked = !!esp32Audio.enabled;
    $('esp32-adc-input').value = esp32Audio.adc_input;
    $('esp32-mic-pga').value = esp32Audio.mic_pga_gain_db;
    $('esp32-capture-channel').value = esp32Audio.capture_channel;
    $('esp32-high-pass').checked = !!esp32Audio.high_pass_enabled;
    $('esp32-alc').checked = esp32Audio.alc_enabled !== false;
    $('esp32-noise-gate').checked = esp32Audio.noise_gate_enabled !== false;
    $('esp32-mic-sw-gain').value = esp32Audio.mic_software_gain_percent;
    $('esp32-speaker-sw-gain').value = esp32Audio.speaker_software_gain_percent;
    $('esp32-notification-gain').value = esp32Audio.notification_gain_percent;
    $('esp32-sidetone-mode').value = esp32Audio.sidetone.mode;
    $('esp32-sidetone-gain').value = esp32Audio.sidetone.firmware_gain_percent;
    $('esp32-codec-bypass-gain').value = esp32Audio.sidetone.codec_bypass_gain_percent;
    $('esp32-mic-bypass-gain').value = esp32Audio.sidetone.mic_bypass_gain_percent;
  }
  if ($('stereo-enabled')) $('stereo-enabled').checked = !!cfg.stereo?.enabled;
  if ($('ifb-enabled')) $('ifb-enabled').checked = !!cfg.ifb?.enabled;
  updateOpusProfileVisibility();
  if ($('stereo-enabled')) updateStereoPanVisibility();
  updateDeepFilterModelVisibility();
  $('codec').onchange = updateOpusProfileVisibility;
  $('processing-engine').onchange = updateDeepFilterModelVisibility;
  $('processing-pipeline').onchange = updateDeepFilterModelVisibility;
  $('processing-deep-filter-backend').onchange = updateDeepFilterModelVisibility;
  if ($('stereo-enabled')) $('stereo-enabled').onchange = updateStereoPanVisibility;
  if ($('esp32-audio-enabled')) {
    $('esp32-audio-enabled').onchange = updateEsp32AudioVisibility;
    updateEsp32AudioVisibility();
  }
  if ($('close-client-panel')) $('close-client-panel').onclick = closeClientEditor;
  if ($('add-button-row')) $('add-button-row').onclick = (e) => {
    e.preventDefault();
    const actionTypes = ($('button-action-types')?.value || '').split(',').filter(Boolean);
    $('button-editor').insertAdjacentHTML('beforeend', buttonRowHtml(undefined, actionTypes));
    bindButtonRows();
  };
  editorRoot().querySelectorAll('[data-add-advertised]').forEach((button) => button.onclick = () => {
    const actionTypes = ($('button-action-types')?.value || '').split(',').filter(Boolean);
    if (!$('button-editor')) button.closest('.button-setup').insertAdjacentHTML('beforeend', `<div id="button-editor"></div><button id="add-button-row" type="button">Taste hinzufügen</button>`);
    $('button-editor').insertAdjacentHTML('beforeend', buttonRowHtml({ id: button.dataset.addAdvertised, label: button.dataset.label, mode: 'momentary', actions: [] }, actionTypes));
    bindClientEditor(cfg);
  });
  bindButtonRows();
  bindPanControls();
  $('own-channel').onchange = () => { updateOwnChannelListen(); renderTileOrder(); };
  tileOrderTouched = false;
  tileOrderBase = [...(cfg.channel_order || [])];
  renderTileOrder();
  editorRoot().querySelectorAll('[data-editor-listen],[data-editor-tx]').forEach((el) => el.addEventListener('change', renderTileOrder));
  $('tile-order-reset').onclick = () => { tileOrderBase = []; tileOrderTouched = true; clientEditorDirty = true; renderTileOrder(true); };
  $('client-form').onsubmit = saveClientEditor;
  editorRoot().querySelectorAll('input,select,textarea').forEach((el) => {
    el.addEventListener('input', () => { clientEditorDirty = true; });
    el.addEventListener('change', () => { clientEditorDirty = true; });
  });
  $('delete-client').onclick = async () => {
    const id = Number($('user-id').value);
    if (id) { await api(`/clients/${id}`, { method: 'DELETE' }); selectedUser = null; clientEditorDirty = false; await refresh(); }
  };
}
// --- Tile order -------------------------------------------------------------
let tileOrderTouched = false;
let tileOrderBase = [];
function tileOrderChannels() {
  const ids = new Set();
  editorRoot().querySelectorAll('[data-editor-listen],[data-editor-tx]').forEach((el) => {
    if (el.checked) ids.add(Number(el.dataset.editorListen ?? el.dataset.editorTx));
  });
  if ($('own-channel') && $('own-channel').value !== '') ids.add(Number($('own-channel').value));
  return sortedChannels([...ids]);
}
function currentTileOrder() {
  return [...editorRoot().querySelectorAll('#tile-order [data-order-ch]')].map((el) => Number(el.dataset.orderCh));
}
function renderTileOrder(reset = false) {
  const list = $('tile-order');
  if (!list) return;
  const shown = reset ? [] : currentTileOrder();
  const base = shown.length ? shown : tileOrderBase;
  const ids = tileOrderChannels();
  const position = new Map(base.map((id, index) => [id, index]));
  ids.sort((a, b) => (position.has(a) ? position.get(a) : 1e6) - (position.has(b) ? position.get(b) : 1e6) || a - b);
  list.innerHTML = ids.length ? ids.map((ch) => `<li draggable="true" data-order-ch="${ch}"><span class="drag-handle" aria-hidden="true">⋮⋮</span><span class="tile-order-name">${esc(channelLabel(ch))}</span><button type="button" data-order-up title="Nach oben">↑</button><button type="button" data-order-down title="Nach unten">↓</button></li>`).join('') : '<li class="muted">Setze oben Hören oder Sprechen, dann erscheinen hier die Tasten.</li>';
  const touched = () => { tileOrderTouched = true; clientEditorDirty = true; };
  list.querySelectorAll('[data-order-up]').forEach((button) => button.onclick = () => {
    const li = button.closest('li');
    if (li.previousElementSibling) { li.parentNode.insertBefore(li, li.previousElementSibling); touched(); }
  });
  list.querySelectorAll('[data-order-down]').forEach((button) => button.onclick = () => {
    const li = button.closest('li');
    if (li.nextElementSibling) { li.parentNode.insertBefore(li.nextElementSibling, li); touched(); }
  });
  let dragged = null;
  list.querySelectorAll('li[data-order-ch]').forEach((li) => {
    li.ondragstart = (e) => { dragged = li; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
    li.ondragend = () => { li.classList.remove('dragging'); dragged = null; };
    li.ondragover = (e) => {
      e.preventDefault();
      if (!dragged || dragged === li) return;
      const rect = li.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      li.parentNode.insertBefore(dragged, after ? li.nextSibling : li);
      touched();
    };
  });
}
function updateOwnChannelListen() {
  const own = $('own-channel').value;
  editorRoot().querySelectorAll('[data-editor-listen]').forEach((el) => {
    const isOwn = el.dataset.editorListen === own;
    if (el.disabled && !isOwn) { el.disabled = false; el.removeAttribute('title'); }
    if (isOwn) { el.checked = true; el.disabled = true; el.title = 'Eigener Kanal: wird immer gehört'; }
  });
}
function updateOpusProfileVisibility() { $('opus-profile-field').classList.toggle('hide', $('codec').value !== 'opus'); }
function updateStereoPanVisibility() { if ($('stereo-pan-wrap') && $('stereo-enabled')) $('stereo-pan-wrap').classList.toggle('hide', !$('stereo-enabled').checked); }
function updateDeepFilterModelVisibility() {
  const pipeline = $('processing-pipeline').value || '';
  const usesDeepFilter = $('processing-engine').value === 'deepfilternet' || pipeline.split(',').includes('deepfilternet');
  $('deep-filter-backend-field').classList.toggle('hide', !usesDeepFilter);
  $('apple-compute-units-field').classList.toggle('hide', !usesDeepFilter || $('processing-deep-filter-backend').value === 'tract');
  $('deep-filter-model-field').classList.toggle('hide', !usesDeepFilter);
}
function updateEsp32AudioVisibility() {
  if (!$('esp32-audio-enabled') || !$('esp32-audio-fields')) return;
  const enabled = $('esp32-audio-enabled').checked;
  $('esp32-audio-fields').classList.toggle('muted-fields', !enabled);
  editorRoot().querySelectorAll('#esp32-audio-fields input,#esp32-audio-fields select').forEach((el) => el.disabled = !enabled);
}
function bindButtonRows() {
  editorRoot().querySelectorAll('[data-remove-button]').forEach((button) => button.onclick = () => button.closest('.button-row').remove());
  editorRoot().querySelectorAll('[data-button-mode]').forEach((select) => {
    const row = select.closest('.button-row');
    const id = row.querySelector('[data-button-id]').value;
    const cfg = (desired(selectedUser)?.buttons || []).find((button) => button.id === id);
    if (cfg) select.value = cfg.mode || 'momentary';
  });
  editorRoot().querySelectorAll('[data-button-alert-kind]').forEach((select) => {
    const row = select.closest('.button-row');
    const id = row.querySelector('[data-button-id]').value;
    const cfg = (desired(selectedUser)?.buttons || []).find((button) => button.id === id);
    const alert = (cfg?.actions || []).find((action) => action.type === 'alert');
    if (alert) select.value = (alert.targets || [])[0]?.kind || '';
  });
  editorRoot().querySelectorAll('[data-button-talk-mode]').forEach((select) => {
    const row = select.closest('.button-row');
    const id = row.querySelector('[data-button-id]').value;
    const cfg = (desired(selectedUser)?.buttons || []).find((button) => button.id === id);
    const talk = (cfg?.actions || []).find((action) => action.type === 'set_talk_mode');
    if (talk) select.value = talk.mode || '';
  });
}
function clampPanUi(value) {
  let next = Math.max(-100, Math.min(100, Number(value) || 0));
  if (Math.abs(next) <= 3) next = 0;
  return Math.round(next);
}
function bindPanControls() {
  editorRoot().querySelectorAll('[data-pan]').forEach((slider) => {
    const number = editorRoot().querySelector(`[data-pan-number="${slider.dataset.pan}"]`);
    slider.oninput = () => { const value = clampPanUi(slider.value); slider.value = value; number.value = value; };
  });
  editorRoot().querySelectorAll('[data-pan-number]').forEach((input) => {
    const slider = editorRoot().querySelector(`[data-pan="${input.dataset.panNumber}"]`);
    input.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); input.value = clampPanUi(Number(input.value) - 1); slider.value = input.value; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); input.value = clampPanUi(Number(input.value) + 1); slider.value = input.value; }
    };
    input.onchange = () => { const value = clampPanUi(input.value); input.value = value; slider.value = value; };
  });
}
function checkedNumbers(selector, attr) {
  return sortedChannels([...editorRoot().querySelectorAll(selector)].filter((el) => el.checked).map((el) => Number(el.dataset[attr])));
}
function numberMap(selector, attr, skipDefault = true) {
  const out = {};
  editorRoot().querySelectorAll(selector).forEach((el) => {
    const value = Number(el.value);
    const id = Number(el.dataset[attr]);
    if (Number.isFinite(value) && (!skipDefault || value !== 1)) out[id] = value;
  });
  return out;
}
function readPanMap() {
  const out = {};
  if (!$('stereo-enabled') || !$('stereo-enabled').checked) return out;
  editorRoot().querySelectorAll('[data-pan-number]').forEach((el) => {
    const value = clampPanUi(el.value);
    if (value !== 0) out[el.dataset.panNumber] = value / 100;
  });
  return out;
}
function readButtons() {
  const actionTypes = ($('button-action-types')?.value || '').split(',').filter(Boolean);
  const actionVisible = (type, selector) => actionTypes.includes(type) && !!selector;
  return [...editorRoot().querySelectorAll('.button-row')].map((row) => {
    const id = row.querySelector('[data-button-id]').value.trim();
    const original = (shownClient(selectedUser)?.buttons || []).find((button) => button.id === id) || {};
    const actions = (original.actions || []).filter((action) => !actionTypes.includes(action.type));
    const txChannels = row.querySelector('[data-button-tx-channels]');
    const txUsers = row.querySelector('[data-button-tx-users]');
    if (actionVisible('transmit', txChannels && txUsers)) {
      const channels = parseCsv(txChannels.value, { allowZero: true });
      const users = parseCsv(txUsers.value);
      if (channels.length || users.length) actions.push({ type: 'transmit', channels, users, duck: !!row.querySelector('[data-button-tx-duck]')?.checked });
    }
    const alertKindInput = row.querySelector('[data-button-alert-kind]');
    if (actionVisible('alert', alertKindInput)) {
      const alertKind = alertKindInput.value;
      const alertId = Number(row.querySelector('[data-button-alert-id]')?.value);
      const alertIdValid = Number.isInteger(alertId) && (alertKind === 'channel' ? alertId >= 0 : alertId > 0);
      if (alertKind && alertIdValid) actions.push({ type: 'alert', targets: [{ kind: alertKind, id: alertId }], message: row.querySelector('[data-button-alert-message]')?.value.trim() || null });
    }
    const presetInput = row.querySelector('[data-button-preset]');
    if (actionVisible('apply_preset', presetInput)) {
      const presetId = presetInput.value.trim();
      if (presetId) actions.push({ type: 'apply_preset', preset_id: presetId });
    }
    const talkModeInput = row.querySelector('[data-button-talk-mode]');
    if (actionVisible('set_talk_mode', talkModeInput)) {
      const talkMode = talkModeInput.value;
      const talkUsers = parseCsv(row.querySelector('[data-button-talk-users]')?.value);
      if (talkMode && talkUsers.length) actions.push({ type: 'set_talk_mode', users: talkUsers, mode: talkMode });
    }
    const routeInput = row.querySelector('[data-route-listen-add]');
    if (actionVisible('route_edit', routeInput)) {
      const route = {
        users: [],
        listen_add: parseCsv(row.querySelector('[data-route-listen-add]')?.value, { allowZero: true }),
        listen_remove: parseCsv(row.querySelector('[data-route-listen-remove]')?.value, { allowZero: true }),
        listen_toggle: parseCsv(row.querySelector('[data-route-listen-toggle]')?.value, { allowZero: true }),
        tx_add: parseCsv(row.querySelector('[data-route-tx-add]')?.value, { allowZero: true }),
        tx_remove: parseCsv(row.querySelector('[data-route-tx-remove]')?.value, { allowZero: true }),
        tx_toggle: parseCsv(row.querySelector('[data-route-tx-toggle]')?.value, { allowZero: true }),
      };
      if (Object.entries(route).some(([key, value]) => key !== 'users' && value.length)) actions.push({ type: 'route_edit', ...route });
    }
    const color = buttonColor(row.querySelector('[data-button-color]').value);
    return { id, label: row.querySelector('[data-button-label]').value.trim() || id, color, mode: row.querySelector('[data-button-mode]').value, exclusive: !!row.querySelector('[data-button-exclusive]')?.checked, actions };
  }).filter((button) => button.id);
}
function lockoutBody() {
  const existing = shownClient(selectedUser)?.lockout || defaultLockout();
  const checked = (id, key) => $(id) ? $(id).checked : existing[key];
  return {
    allow_channels: checked('lock-channels', 'allow_channels'),
    allow_volumes: checked('lock-volumes', 'allow_volumes'),
    allow_codec: checked('lock-codec', 'allow_codec'),
    allow_talk_mode: checked('lock-talk-mode', 'allow_talk_mode'),
    allow_priority: checked('lock-priority', 'allow_priority'),
    allow_buttons: checked('lock-buttons', 'allow_buttons'),
    allow_ifb: checked('lock-ifb', 'allow_ifb'),
    allow_device_selection: checked('lock-device-selection', 'allow_device_selection'),
    allow_local_api: checked('lock-local-api', 'allow_local_api'),
  };
}
function processingBody(existing = {}) {
  const model = $('processing-deep-filter-model').value.trim();
  return {
    mode: $('processing-mode').value,
    engine: $('processing-engine').value,
    pipeline: processingPipelineFromPreset($('processing-pipeline').value),
    profile: $('processing-profile').value,
    high_pass: $('processing-high-pass').checked,
    noise_gate: $('processing-noise-gate').checked,
    vad: $('processing-vad').checked,
    transient_suppression: $('processing-transient').checked,
    compressor: $('processing-compressor').checked,
    presence: $('processing-presence').checked,
    native_voice_processing: $('processing-native') ? $('processing-native').checked : existing.native_voice_processing !== false,
    fallback_to_builtin: $('processing-fallback').checked,
    deep_filter_model: model || null,
    deep_filter_backend: $('processing-deep-filter-backend').value,
    apple_compute_units: $('processing-apple-compute-units').value,
    worker_queue_frames: Math.max(1, Number($('processing-worker-queue').value) || 12),
    normalization: {
      enabled: $('normalization-enabled').checked,
      target_rms: Math.max(0.02, Math.min(0.4, Number($('normalization-target').value) || 0.14)),
      max_boost: Math.max(1, Math.min(16, Number($('normalization-max-boost').value) || 4)),
      max_attenuation: Math.max(1, Math.min(32, Number($('normalization-max-attenuation').value) || 8)),
      adaptation_ms: Math.max(20, Math.min(5000, Number($('normalization-adaptation-ms').value) || 250)),
      noise_floor_rms: Math.max(0, Math.min(0.2, Number($('normalization-noise-floor').value) || 0.012)),
    },
  };
}
function esp32AudioBody(existing = defaultEsp32Audio()) {
  if (!$('esp32-audio-enabled')) return existing;
  return {
    enabled: $('esp32-audio-enabled').checked,
    adc_input: $('esp32-adc-input').value,
    mic_pga_gain_db: Number($('esp32-mic-pga').value),
    capture_channel: $('esp32-capture-channel').value,
    mic_software_gain_percent: Number($('esp32-mic-sw-gain').value),
    speaker_software_gain_percent: Number($('esp32-speaker-sw-gain').value),
    notification_gain_percent: Number($('esp32-notification-gain').value),
    high_pass_enabled: $('esp32-high-pass').checked,
    alc_enabled: $('esp32-alc').checked,
    noise_gate_enabled: $('esp32-noise-gate').checked,
    sidetone: {
      mode: $('esp32-sidetone-mode').value,
      firmware_gain_percent: Number($('esp32-sidetone-gain').value),
      codec_bypass_gain_percent: Number($('esp32-codec-bypass-gain').value),
      mic_bypass_gain_percent: Number($('esp32-mic-bypass-gain').value),
    },
  };
}
async function saveClientEditor(e) {
  e.preventDefault();
  const id = Number($('user-id').value);
  const existing = shownClient(id);
  const hasButtons = !!$('button-editor');
  const hasTalkerGains = editorRoot().querySelectorAll('[data-editor-talker]').length > 0;
  const hasIfb = !!$('ifb-enabled');
  const hasStereo = !!$('stereo-enabled');
  const body = {
    client_uid: $('client-uid').value.trim() || null,
    role: $('client-role').value,
    name: $('client-name').value.trim(),
    own_channel: $('own-channel').value === '' ? null : Number($('own-channel').value),
    on_air_channel: $('on-air-channel').value === '' ? null : Number($('on-air-channel').value),
    channel_order: tileOrderTouched ? currentTileOrder() : (existing.channel_order || []),
    listen: checkedNumbers('[data-editor-listen]', 'editorListen'),
    tx: checkedNumbers('[data-editor-tx]', 'editorTx'),
    vol: numberMap('[data-editor-vol]', 'editorVol', false),
    talker_vol: hasTalkerGains ? numberMap('[data-editor-talker]', 'editorTalker') : existing.talker_vol || {},
    codec: $('codec').value,
    opus_profile: $('opus-profile').value,
    talk_mode: $('talk-mode').value,
    priority: $('priority').checked,
    priority_channels: checkedNumbers('[data-editor-priority]', 'editorPriority'),
    buttons: hasButtons ? readButtons() : existing.buttons || [],
    ifb: hasIfb ? { enabled: $('ifb-enabled').checked, program: checkedNumbers('[data-ifb-program]', 'ifbProgram'), interrupt: checkedNumbers('[data-ifb-interrupt]', 'ifbInterrupt'), duck_gain: duckDbToGain($('ifb-duck-db').value) } : existing.ifb || defaultClient(id).ifb,
    lockout: lockoutBody(),
    stereo: hasStereo ? { enabled: $('stereo-enabled').checked, channel_pan: readPanMap() } : existing.stereo || defaultClient(id).stereo,
    processing: processingBody(existing.processing || defaultProcessing()),
    esp32_audio: esp32AudioBody(existing.esp32_audio || defaultEsp32Audio()),
  };
  try {
    await api(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    selectedUser = id;
    clientEditorDirty = false;
    await refresh();
  } catch (err) {
    showError(err);
  }
}
function showError(err) { window.alert(err.message || String(err)); }

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selectedUser) closeClientEditor(); });
refresh().catch(showError);
// Pause auto-refresh while the operator types into a page form (e.g. the channel form),
// otherwise the 1 s re-render wipes the input.
function pageFormBusy() {
  const active = document.activeElement;
  if (active && root().contains(active) && active.matches('input[type=text], input[type=number], textarea, select')) return true;
  const channelId = document.getElementById('channel-id');
  const channelName = document.getElementById('channel-name');
  return Boolean((channelId && channelId.value) || (channelName && channelName.value));
}
refreshTimer = window.setInterval(() => {
  if (!modalRoot().innerHTML && !clientEditorDirty && !editingAntenna && !(page === 'clients' && selectedUser) && !pageFormBusy() && Date.now() - lastTableScroll > 400) refresh().catch(console.warn);
}, 1000);
