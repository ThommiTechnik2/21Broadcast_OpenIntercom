const clientApi = window.intercomClientApi;
const $ = id => document.getElementById(id);

let state = null;
let draft = null;
let dirty = false;
let heldButtons = new Set();
let expandedChannels = new Set();
let regularTalkDown = false;
let selectedChannelId = null;
let suppressNextChannelClick = false;
const CHANNEL_VIEW_STORAGE_KEY = 'intercom.operator.showAllChannels';
// The server reports calls twice a second, so looking more often shows nothing new.
const REFRESH_INTERVAL_MS = clientApi?.refreshIntervalMs ?? 500;
const ACTION_REFRESH_DELAY_MS = 350;
const USER_IDLE_REFRESH_DELAY_MS = 500;
const SYNTHETIC_TOUCH_POINTER_IGNORE_MS = 900;
let showAllChannels = readChannelViewPreference();
let refreshInFlight = false;
let actionInFlight = 0;
let refreshTimer = null;
let refreshPending = false;
let userInteracting = false;
let userIdleTimer = null;
let renderKeys = {};
let derivedState = emptyDerivedState();
// Volume changes not yet confirmed by the server, so a poll cannot turn a
// knob back while it is being moved.
const pendingGains = new Map();
let knobDragging = false;
let gainSaveTimer = null;
let gainSaveInFlight = false;

function emptyDerivedState() {
  return {
    rosterByChannel: new Map(),
    memberNameById: new Map(),
    channelIds: [],
    rosterKey: ''
  };
}

function readChannelViewPreference() {
  try {
    return localStorage.getItem(CHANNEL_VIEW_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeChannelViewPreference(value) {
  try {
    localStorage.setItem(CHANNEL_VIEW_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Local storage can be unavailable in locked-down embedded webviews.
  }
}

function setShowAllChannels(value) {
  showAllChannels = !!value;
  writeChannelViewPreference(showAllChannels);
  if ($('show-all-channels')) $('show-all-channels').checked = showAllChannels;
  if (!state) return;
  rememberedRouteChannels.clear();
  invalidateRenderKey('routes');
  invalidateRenderKey('channels');
  renderChannels();
  updateRenderKey('channels', channelRenderKey());
  renderStatus();
}

function message(text, kind = 'ok') {
  const el = $('message');
  if (!el) return;
  el.className = kind;
  el.textContent = text || '';
}

async function api(path, opts = {}) {
  if (!clientApi?.request) {
    throw new Error('Die Verbindung zur Bedienung ist nicht geladen.');
  }
  return clientApi.request(path, opts);
}

function refreshSoon(delay = ACTION_REFRESH_DELAY_MS) {
  refreshPending = true;
  if (refreshTimer !== null) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null;
    if (refreshInFlight || userInteracting) {
      refreshSoon(100);
      return;
    }
    refreshPending = false;
    pollRefresh();
  }, delay);
}

function sendAction(path, opts = {}, refreshAfter = true) {
  actionInFlight += 1;
  const run = () => {
    api(path, opts)
      .then(() => {
        if (refreshAfter) refreshSoon();
      })
      .catch(err => {
        message(String(err), 'error');
        refreshSoon(0);
      })
      .finally(() => {
        actionInFlight = Math.max(0, actionInFlight - 1);
      });
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(run);
  } else {
    window.setTimeout(run, 0);
  }
}

function markUserInteracting() {
  userInteracting = true;
  if (userIdleTimer !== null) window.clearTimeout(userIdleTimer);
  userIdleTimer = null;
}

function markUserIdleSoon() {
  if (userIdleTimer !== null) window.clearTimeout(userIdleTimer);
  userIdleTimer = window.setTimeout(() => {
    userIdleTimer = null;
    userInteracting = false;
    if (refreshPending) refreshSoon(0);
  }, USER_IDLE_REFRESH_DELAY_MS);
}

function sectionKey(value) {
  return String(value ?? '');
}

function invalidateRenderKey(name) {
  delete renderKeys[name];
}

function renderIfChanged(name, value, renderFn) {
  const key = sectionKey(value);
  if (renderKeys[name] === key) return;
  renderKeys[name] = key;
  renderFn();
}

function monotonicNow() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function updateRenderKey(name, value) {
  renderKeys[name] = sectionKey(value);
}

function channelRenderKey() {
  return [
    showAllChannels ? 'all' : 'assigned',
    listKey(state.listen),
    listKey(state.tx),
    volumeKey(state.vol),
    buttonsKey(state.buttons),
    listKey(state.active_buttons),
    ifbKey(state.ifb),
    derivedState.rosterKey,
    listKey([...expandedChannels].sort((a, b) => a - b))
  ].join('|');
}

function alertsRenderKey() {
  return `${alertsKey(state.active_alerts)}|${emergencyKey(state.emergency)}`;
}

function codecsRenderKey() {
  return `${listKey(state.supported_codecs)}|${state.codec || ''}|${lockoutKey(state.lockout)}`;
}

function cueRenderKey() {
  return [
    ifbKey(state.ifb),
    callsKey(state.active_direct_calls),
    state.last_direct_caller || '',
    derivedState.rosterKey
  ].join('|');
}

function listKey(values) {
  return (values || []).join(',');
}

function volumeKey(values) {
  return Object.entries(values || {})
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([key, value]) => `${key}:${value}`)
    .join(',');
}

function ifbKey(ifb = {}) {
  return [
    ifb.enabled ? 1 : 0,
    listKey(ifb.program),
    listKey(ifb.interrupt),
    ifb.duck_gain ?? ''
  ].join(':');
}

function lockoutKey(lockout = {}) {
  return [
    lockout.allow_local_api,
    lockout.allow_channels,
    lockout.allow_volumes,
    lockout.allow_codec,
    lockout.allow_talk_mode,
    lockout.allow_priority,
    lockout.allow_buttons,
    lockout.allow_ifb
  ].join(',');
}

function buttonsKey(buttons = []) {
  return buttons.map(button => [
    button.id,
    button.label,
    button.mode,
    button.color,
    (button.actions || []).map(action => [
      action.type,
      listKey(action.channels),
      listKey(action.users),
      listKey(action.targets),
      action.message || ''
    ].join(':')).join(';')
  ].join(':')).join('|');
}

function alertsKey(alerts = []) {
  return alerts.map(alert => [
    alert.id,
    alert.sender,
    alert.sender_name,
    alert.target,
    alert.message
  ].join(':')).join('|');
}

function emergencyKey(emergency = {}) {
  return emergency?.active
    ? [emergency.source, emergency.source_name, emergency.mute_others, listKey(emergency.recipients)].join(':')
    : '';
}

function callsKey(calls = []) {
  return calls.map(call => [
    call.caller,
    call.caller_name,
    call.target,
    call.target_name,
    call.active,
    call.duck
  ].join(':')).join('|');
}

function rebuildDerivedState() {
  if (!state) {
    derivedState = emptyDerivedState();
    return;
  }
  const rosterByChannel = new Map();
  const memberNameById = new Map();
  const channelIds = [];
  const rosterParts = [];
  const expanded = expandedChannels;
  for (const roster of state.channel_rosters || []) {
    const channelId = Number(roster.channel_id);
    if (!Number.isInteger(channelId)) continue;
    const members = roster.members || [];
    rosterByChannel.set(channelId, roster);
    channelIds.push(channelId);

    let presentCount = 0;
    const activeMembers = [];
    const expandedMembers = [];
    for (const member of members) {
      const userId = Number(member.user_id);
      const name = String(member.name || '').trim();
      if (Number.isInteger(userId) && name && !memberNameById.has(userId)) {
        memberNameById.set(userId, name);
      }
      if (member.present) presentCount += 1;
      if (member.transmitting || member.keyed) activeMembers.push(`${userId}:${name}:${member.keyed ? 1 : 0}:${member.transmitting ? 1 : 0}`);
      if (expanded.has(channelId)) {
        expandedMembers.push(`${userId}:${name}:${member.present ? 1 : 0}:${member.transmitting ? 1 : 0}`);
      }
    }
    rosterParts.push([
      channelId,
      roster.name || '',
      members.length,
      presentCount,
      activeMembers.join(','),
      expandedMembers.join(',')
    ].join(':'));
  }
  channelIds.sort((a, b) => a - b);
  rosterParts.sort();
  derivedState = {
    rosterByChannel,
    memberNameById,
    channelIds,
    rosterKey: rosterParts.join('|')
  };
}

function settingsModalVisible() {
  return capability('runtimeSettings', true) && $('settings-modal')?.hidden === false;
}

function channelSettingsModalVisible() {
  return $('channel-settings-modal')?.hidden === false;
}

function capability(name, fallback = true) {
  return clientApi?.capabilities?.[name] ?? fallback;
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value ?? '';
}

function csv(values) {
  return (values || []).join(',') || '-';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sortedNumbers(values, { allowZero = false } = {}) {
  const minimum = allowZero ? 0 : 1;
  return [...new Set((values || []).map(Number).filter(v => Number.isInteger(v) && v >= minimum))]
    .sort((a, b) => a - b);
}

function sortedChannels(values) {
  return sortedNumbers(values, { allowZero: true });
}

function codecName(codec) {
  return {
    pcm16: 'PCM wenig CPU-Last',
    pcm24: 'PCM ausgewogen',
    pcm48: 'PCM hohe Qualität',
    opus: 'Opus'
  }[codec] || codec || '-';
}

function normalizeOpusProfile(profile) {
  return {
    speech_low: 'speech_16_low',
    speech_standard: 'speech_24_standard',
    speech_high: 'speech_48_high',
    music_high: 'music_48'
  }[profile] || profile || 'speech_24_standard';
}

function backendName(value) {
  if (value === 'voice_processing') return 'Sprachbearbeitung';
  if (value === 'raw') return 'unbearbeitet';
  if (value === 'auto') return 'automatisch';
  return value || '-';
}

function levelText(level) {
  const n = Number(level);
  if (!Number.isFinite(n) || n <= 0) return '-';
  return `${(20 * Math.log10(n)).toFixed(1)} dBFS`;
}

function locks() {
  return state?.lockout || {};
}

function allowed(key) {
  return locks()[key] !== false && locks().allow_local_api !== false;
}

function lockedLabels() {
  const l = locks();
  const labels = [];
  if (l.allow_local_api === false) labels.push('Bedienung vor Ort');
  if (l.allow_channels === false) labels.push('Kanäle');
  if (l.allow_volumes === false) labels.push('Lautstärken');
  if (l.allow_codec === false) labels.push('Codec');
  if (l.allow_talk_mode === false) labels.push('Sprechmodus');
  if (l.allow_priority === false) labels.push('Priorität');
  if (l.allow_buttons === false) labels.push('Tasten');
  if (l.allow_ifb === false) labels.push('IFB');
  return labels;
}

function setControl(id, enabled, title = 'Vom Admin gesperrt') {
  const el = $(id);
  if (!el) return;
  el.disabled = !enabled;
  el.title = enabled ? '' : title;
}

function setControls(selector, enabled, title = 'Vom Admin gesperrt') {
  document.querySelectorAll(selector).forEach(el => {
    el.disabled = !enabled;
    el.title = enabled ? '' : title;
  });
}

function regularTalkActive() {
  return state?.talk_mode === 'open' || (state?.talk_mode === 'ptt' && state?.regular_talk_active);
}

function transmitActions(button) {
  return (button.actions || []).filter(action => action.type === 'transmit');
}

// Mirrors the server: while an exclusive button is active, only exclusive
// buttons transmit; the regular route and other buttons are suppressed.
function transmittingButtons() {
  const active = new Set(state?.active_buttons || []);
  const buttons = (state?.buttons || []).filter(button => active.has(button.id));
  const exclusive = buttons.filter(button => button.exclusive);
  return exclusive.length ? exclusive : buttons;
}

function exclusiveButtonActive() {
  return transmittingButtons().some(button => button.exclusive);
}

function activeTalkChannels() {
  const channels = new Set();
  if (regularTalkActive() && !exclusiveButtonActive()) {
    for (const ch of state.tx || []) channels.add(ch);
  }
  if (state?.talk_mode !== 'muted' && !exclusiveButtonActive()) {
    const keys = [...(state?.keyed_channels || []), ...(state?.latched_channels || []), ...heldChannels];
    for (const ch of keys) {
      if ((state.tx || []).includes(ch)) channels.add(ch);
    }
  }
  for (const button of transmittingButtons()) {
    for (const action of transmitActions(button)) {
      for (const ch of action.channels || []) channels.add(ch);
    }
  }
  return channels;
}

function activeTalkUsers() {
  const users = new Set();
  for (const button of transmittingButtons()) {
    for (const action of transmitActions(button)) {
      for (const user of action.users || []) users.add(user);
    }
  }
  for (const user of replyTargets) users.add(user);
  return [...users].sort((a, b) => a - b);
}

function channelNames(ids) {
  return sortedChannels(ids).map(channelName);
}

function talkTargetText(channels, users = []) {
  const names = [
    ...channelNames(channels),
    ...users.map(user => `${displayNameForUser(user)} (direkt)`)
  ];
  return names.join(', ');
}

function allRouteChannels() {
  const ids = new Set([...(state?.listen || []), ...(state?.tx || [])]);
  for (const button of state?.buttons || []) {
    for (const action of transmitActions(button)) {
      for (const ch of action.channels || []) ids.add(ch);
    }
  }
  const ifb = state?.ifb || {};
  for (const ch of ifb.program || []) ids.add(ch);
  for (const ch of ifb.interrupt || []) ids.add(ch);
  return [...ids].sort((a, b) => a - b);
}

function allConfiguredChannels() {
  return derivedState.channelIds;
}

function displayedChannels() {
  const assigned = allRouteChannels();
  if (!showAllChannels) return assigned;
  return sortedChannels([...new Set([...assigned, ...allConfiguredChannels()])]);
}

function rosterForChannel(id) {
  return derivedState.rosterByChannel.get(Number(id));
}

function rosterNameForUser(id) {
  const userId = Number(id);
  if (userId === Number(state?.user_id) && state?.name) return state.name;
  return derivedState.memberNameById.get(userId) || '';
}

function displayNameForUser(id, preferredName) {
  const name = String(preferredName || rosterNameForUser(id) || '').trim();
  return name || `Sprechstelle ${id}`;
}

function assignedClientLabel() {
  const userId = state?.user_id ?? '-';
  const name = String(state?.name || '').trim();
  return name ? `${userId} – ${name}` : `Sprechstelle ${userId}`;
}

function directCallName(call, side) {
  return displayNameForUser(call[side], call[`${side}_name`]);
}

function directCallSummary() {
  return (state?.active_direct_calls || [])
    .filter(call => call.active)
    .map(call => {
      const caller = directCallName(call, 'caller');
      const target = directCallName(call, 'target');
      return `${caller} -> ${target}${call.duck ? ' (absenken)' : ''}`;
    })
    .join(',') || '-';
}

function buttonActionSummary(button) {
  return (button.actions || [])
    .map(action => {
      if (action.type === 'transmit') {
        const target = talkTargetText(action.channels || [], action.users || []);
        return `${button.exclusive ? 'nur ' : ''}→ ${target || 'niemand'}`;
      }
      if (action.type === 'alert') return `Meldung an ${(action.targets || []).length}`;
      return action.type;
    })
    .join(' | ') || 'keine Aktionen';
}

function normalizeButtonColor(value) {
  const color = String(value || '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color) ? color : '';
}

function readableTextColor(color) {
  let hex = color.slice(1);
  if (hex.length === 3) hex = hex.split('').map(ch => ch + ch).join('');
  const value = Number.parseInt(hex, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 >= 145 ? '#17212b' : '#ffffff';
}

function applyButtonColor(button, config) {
  const color = normalizeButtonColor(config.color);
  if (!color) return;
  button.style.setProperty('--button-bg', color);
  button.style.setProperty('--button-border', color);
  button.style.setProperty('--button-ink', readableTextColor(color));
}

function bindPressHold(button, press, release) {
  let activePointerId = null;
  let activeTouchId = null;
  let lastTouchAt = 0;
  const finish = event => {
    if (activePointerId === null) return;
    if (event?.pointerId !== undefined && event.pointerId !== activePointerId) return;
    event?.preventDefault?.();
    activePointerId = null;
    document.removeEventListener('pointerup', finish, true);
    document.removeEventListener('pointercancel', finish, true);
    window.removeEventListener('blur', finish, true);
    window.removeEventListener('pagehide', finish, true);
    release();
  };
  const finishTouch = event => {
    if (activeTouchId === null) return;
    if (event?.changedTouches && ![...event.changedTouches].some(touch => touch.identifier === activeTouchId)) return;
    event?.preventDefault?.();
    lastTouchAt = monotonicNow();
    activeTouchId = null;
    document.removeEventListener('touchend', finishTouch, true);
    document.removeEventListener('touchcancel', finishTouch, true);
    window.removeEventListener('blur', finishTouch, true);
    window.removeEventListener('pagehide', finishTouch, true);
    release();
  };
  button.onpointerdown = event => {
    if (event.button && event.button !== 0) return;
    if (event.pointerType === 'touch' && monotonicNow() - lastTouchAt < SYNTHETIC_TOUCH_POINTER_IGNORE_MS) return;
    if (button.disabled || activePointerId !== null || activeTouchId !== null) return;
    event.preventDefault();
    activePointerId = event.pointerId;
    button.setPointerCapture?.(event.pointerId);
    document.addEventListener('pointerup', finish, true);
    document.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', finish, true);
    window.addEventListener('pagehide', finish, true);
    press();
  };
  button.addEventListener('touchstart', event => {
    if (button.disabled || activePointerId !== null || activeTouchId !== null) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    event.preventDefault();
    lastTouchAt = monotonicNow();
    activeTouchId = touch.identifier;
    document.addEventListener('touchend', finishTouch, true);
    document.addEventListener('touchcancel', finishTouch, true);
    window.addEventListener('blur', finishTouch, true);
    window.addEventListener('pagehide', finishTouch, true);
    press();
  }, { passive: false });
  button.onpointerup = finish;
  button.onpointercancel = finish;
}

function syncDockPadding() {
  const shell = document.querySelector('.phone-shell');
  const dock = document.querySelector('.bottom-dock');
  if (!shell || !dock) return;
  shell.style.setProperty('--dock-height', `${Math.ceil(dock.getBoundingClientRect().height)}px`);
}

function draftFromState() {
  const ifb = state?.ifb || { enabled: false, program: [], interrupt: [], duck_gain: 0.125 };
  return {
    listen: sortedChannels(state?.listen),
    tx: sortedChannels(state?.tx),
    vol: { ...(state?.vol || {}) },
    talker_vol: { ...(state?.talker_vol || {}) },
    ifb: {
      enabled: !!ifb.enabled,
      program: sortedChannels(ifb.program),
      interrupt: sortedChannels(ifb.interrupt),
      duck_gain: ifb.duck_gain ?? 0.125
    }
  };
}

function cloneDraftFromState() {
  draft = draftFromState();
}

function ensureDraft() {
  if (!draft) cloneDraftFromState();
  return draft;
}

function markDirty() {
  dirty = true;
}

function addNumberTo(list, value, { allowZero = false } = {}) {
  const n = Number(value);
  const minimum = allowZero ? 0 : 1;
  if (Number.isInteger(n) && n >= minimum && !list.includes(n)) list.push(n);
  list.sort((a, b) => a - b);
  markDirty();
}

function addChannelTo(list, value) {
  addNumberTo(list, value, { allowZero: true });
}

function removeNumberFrom(list, value) {
  const n = Number(value);
  const index = list.indexOf(n);
  if (index >= 0) list.splice(index, 1);
  markDirty();
}

function channelName(id) {
  const roster = rosterForChannel(id);
  const name = String(roster?.name || '').trim();
  return name || `Kanal ${id}`;
}

const channelIcons = {
  listen: '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h2a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2v-4Z"/><path d="M20 14h-2a2 2 0 0 0-2 2v3a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2v-4Z"/></svg>',
  tx: '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/><path d="M8 22h8"/></svg>'
};

function channelIconTag(kind, label, extraClass = '') {
  const classes = ['tag', 'icon-tag', kind, extraClass].filter(Boolean).join(' ');
  return `<span class="${classes}" title="${label}" aria-label="${label}">${channelIcons[kind] || ''}</span>`;
}

function channelStatusTags(listening, regularTx, activeTalk) {
  const tags = [];
  if (listening) tags.push(channelIconTag('listen', 'Wird gehört'));
  if (regularTx) {
    tags.push(channelIconTag('tx', activeTalk ? 'Spricht' : 'Sprechen möglich', activeTalk ? 'talking' : ''));
  } else if (activeTalk) {
    tags.push(channelIconTag('tx', 'Spricht', 'talking'));
  }
  return tags.join('');
}

function allDraftChannels() {
  const d = ensureDraft();
  const ids = new Set([
    ...d.listen,
    ...d.tx,
    ...Object.keys(d.vol).map(Number),
    ...d.ifb.program,
    ...d.ifb.interrupt
  ]);
  for (const button of state?.buttons || []) {
    for (const action of transmitActions(button)) {
      for (const ch of action.channels || []) ids.add(ch);
    }
  }
  return sortedChannels([...ids]);
}

async function refresh() {
  try {
    state = await api('/state');
    applyPendingGains();
    rebuildDerivedState();
    render();
  } catch (err) {
    // Without an answer nobody knows whether the microphone is still on air.
    if (state?.on_air) {
      state.on_air = false;
      state.on_air_live = false;
      render();
    }
    setText('status-tag', 'Serverfehler');
    const statusTag = $('status-tag');
    if (statusTag) statusTag.className = 'tag error';
    message(String(err), 'error');
  }
}

async function pollRefresh() {
  if (refreshInFlight || userInteracting) return;
  refreshInFlight = true;
  try {
    await refresh();
  } finally {
    refreshInFlight = false;
  }
}

function render() {
  if (!state) return;
  renderStatus();
  renderIfChanged('alerts', alertsRenderKey(), renderAlerts);
  renderIfChanged('cue', cueRenderKey(), renderCuePanel);
  // Rebuilding the tiles would pull the knob out from under the pointer.
  if (!knobDragging) renderIfChanged('routes', routeRenderKey(), renderRoutePanel);
  renderIfChanged('channels', channelRenderKey(), renderChannels);
  if (!dirty && settingsModalVisible()) fillForms();
  renderIfChanged('codecs', codecsRenderKey(), renderCodecs);
  if (!heldButtons.size) {
    renderIfChanged('buttons', [state.buttons, state.active_buttons, state.lockout], renderButtons);
  }
  if ($('stats-modal')?.hidden === false) renderIfb();
  renderTalkControls();
  renderCapabilityPanels();
  if (settingsModalVisible() || channelSettingsModalVisible()) renderLockout();
}

function renderStatus() {
  const statusTag = $('status-tag');
  const activeChannels = [...activeTalkChannels()];
  if (statusTag) {
    const connection = state.server_connection || 'reconnecting';
    statusTag.textContent = serverConnectionLabel(connection);
    statusTag.className = `tag ${serverConnectionClass(connection)}`;
  }
  setText('operator-state', activeChannels.length ? 'Spricht' : onAirLive() ? 'ON AIR' : state.talk_mode === 'muted' ? 'Stumm' : 'Bereit');
  setText('client-title', state.name ? `${state.user_id} ${state.name}` : `Sprechstelle ${state.user_id}`);
  setText('identity-card-value', assignedClientLabel());
  setText(
    'connection-label',
    state.talk_mode === 'muted'
      ? 'Sprechtasten gesperrt (stumm)'
      : activeChannels.length || activeTalkUsers().length
        ? `Spricht zu ${talkTargetText(activeChannels, activeTalkUsers())}`
        : onAirLive()
          ? 'Mikrofon geht auf Sendung'
          : state.talk_mode === 'open'
          ? 'Mikrofon offen auf allen Sprechkanälen'
          : 'Sprechtaste halten · doppelt tippen zum Rasten'
  );
  setText('user', state.user_id);
  setText('name-label', state.name || '-');
  setText('listen-label', csv(state.listen));
  setText('tx-label', csv(state.tx));
  setText('playback-label', `${state.playback?.available_samples ?? 0}/${state.playback?.capacity_samples ?? 0}`);
  setText('playback-drops-label', `U ${state.playback?.underflows ?? 0} / O ${state.playback?.overflows ?? 0}`);
  const telemetry = state.telemetry || {};
  const runtime = telemetry.runtime || {};
  const audio = telemetry.audio || {};
  const playbackTelemetry = telemetry.playback || {};
  const transportTelemetry = telemetry.client_transport || {};
  setText('telemetry-runtime-label', telemetry.runtime ? `${runtime.client_kind || 'client'} ${runtime.phase || 'running'}` : '-');
  setText('telemetry-audio-label', telemetry.audio ? `${audio.backend || '-'} ${levelText(audio.input?.rms)}` : '-');
  setText('telemetry-transport-label', telemetry.client_transport ? `RX ${transportTelemetry.udp_rx_packets || 0} TX ${transportTelemetry.tx_packets || 0} verworfen ${(transportTelemetry.malformed_packets || 0) + (transportTelemetry.decode_errors || 0) + (transportTelemetry.packet_encode_errors || 0) + (transportTelemetry.tx_queue_drops || 0) + (transportTelemetry.tx_send_failures || 0)}` : `U/O ${playbackTelemetry.underflows || 0}/${playbackTelemetry.overflows || 0}`);
  setText('codec-label', codecName(state.codec));
  setText('supported-label', (state.supported_codecs || []).map(codecName).join(', ') || '-');
  setText('active-buttons-label', csv(state.active_buttons));
  setText('active-calls-label', directCallSummary());
  setText('last-caller-label', state.last_direct_caller || '-');
  setText('input-backend-label', `${backendName(state.active_input_backend)} (angefordert: ${backendName(state.requested_input_backend)})`);
  setText('lockout-label', lockedLabels().join(', ') || 'nichts');
  setText('route-summary', `${(state.listen || []).length} gehört / ${activeChannels.length} sprechen`);
  setText('button-summary', `${(state.buttons || []).length} verfügbar`);
  const channelViewToggle = $('channel-view-toggle');
  if (channelViewToggle) {
    channelViewToggle.textContent = showAllChannels ? 'Alle' : 'Zugewiesen';
    channelViewToggle.title = showAllChannels ? 'Alle Kanäle des Servers werden gezeigt' : 'Nur zugewiesene Kanäle werden gezeigt';
    channelViewToggle.setAttribute('aria-pressed', showAllChannels ? 'true' : 'false');
  }

  const lockout = lockedLabels();
  const strip = $('lockout-strip');
  if (strip) strip.hidden = !lockout.length;
  setText('lockout-summary', lockout.join(', '));
}

function serverConnectionLabel(connection) {
  if (connection === 'connected') return 'Server verbunden';
  if (connection === 'disconnected') return 'Server getrennt';
  return 'Verbinde neu';
}

function serverConnectionClass(connection) {
  if (connection === 'connected') return 'connected';
  if (connection === 'disconnected') return 'error';
  return 'warning';
}

function renderChannels() {
  const box = $('channel-list');
  if (!box) return;
  box.innerHTML = '';
  const talking = activeTalkChannels();
  const ids = displayedChannels();
  if (!ids.length) {
    box.innerHTML = `<span class="muted">${showAllChannels ? 'Keine Kanäle auf dem Server.' : 'Keine Kanäle zugewiesen.'}</span>`;
    return;
  }
  for (const id of ids) {
    const listening = (state.listen || []).includes(id);
    const regularTx = (state.tx || []).includes(id);
    const activeTalk = talking.has(id);
    const roster = rosterForChannel(id);
    const item = document.createElement('div');
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `channel-row ${expandedChannels.has(id) ? 'expanded' : ''}`;
    row.setAttribute('aria-expanded', expandedChannels.has(id) ? 'true' : 'false');
    row.innerHTML = `<div><div class="channel-name">${escapeHtml(channelName(id))}</div><div class="muted">${state.vol?.[id] && state.vol[id] !== 1 ? `Gain ${state.vol[id]}` : 'Gain normal'}${roster?.members?.length ? ` | ${roster.members.length} anwesend` : ''}</div></div><div class="channel-tags">${channelStatusTags(listening, regularTx, activeTalk)}</div>`;
    row.title = 'Klicken zeigt die Teilnehmer. Lange drücken oder Rechtsklick öffnet die Kanaleinstellungen.';
    row.onclick = () => {
      if (suppressNextChannelClick) {
        suppressNextChannelClick = false;
        return;
      }
      expandedChannels.has(id) ? expandedChannels.delete(id) : expandedChannels.add(id);
      invalidateRenderKey('channels');
      renderChannels();
      updateRenderKey('channels', channelRenderKey());
    };
    bindChannelSettingsGesture(row, id);
    item.appendChild(row);
    if (expandedChannels.has(id)) {
      const foldout = document.createElement('div');
      foldout.className = 'channel-foldout';
      const members = roster?.members || [];
      foldout.innerHTML = members.length
        ? members.map(member => `<div class="member-row"><span><span class="member-name">${member.name || 'Sprechstelle'} ${member.user_id}</span> <span class="muted">${member.present ? 'anwesend' : 'offline'}</span></span><span class="channel-tags">${member.transmitting ? '<span class="tag talk">sendet</span>' : ''}${!member.present ? '<span class="tag offline">offline</span>' : ''}</span></div>`).join('')
        : '<span class="muted">Niemand anwesend.</span>';
      item.appendChild(foldout);
    }
    box.appendChild(item);
  }
}

// Channels switched off here keep their key, so that they can be switched on
// again, as long as the server has them.
const rememberedRouteChannels = new Set();

function routeTileChannels() {
  const own = ownChannel();
  // The own channel needs no key: it is always listened to, and calls on it
  // light the caller's key.
  const ids = new Set([...displayedChannels(), ...[...rememberedRouteChannels].filter(rosterForChannel)]);
  return orderedChannels([...ids].filter(id => {
    // Apps start out listening to channel 0 until the server sends their
    // channels; without a roster the server does not have it.
    if (id === 0 && !rosterForChannel(0)) return false;
    return id !== own || (state?.tx || []).includes(id);
  }));
}

// --- Reply (auto-reverse) ------------------------------------------------------
// Someone without a key here calls on my own channel: its tile appears, and
// holding it talks straight back to them as a direct call. The
// callers are captured on press, so letting go of their key mid-answer does
// not cut the reply.
const replyTargets = new Set();

// Callers on my own channel, split into those whose own channel I have a
// talk tile for (lit there) and the rest (lit on my own tile).
function callRouting() {
  const own = ownChannel();
  const byTile = new Map();
  const unmapped = [];
  if (own === null) return { byTile, unmapped };
  const tx = new Set((state?.tx || []).map(Number));
  for (const member of incomingTalkers(own)) {
    const theirs = member.own_channel === null || member.own_channel === undefined ? null : Number(member.own_channel);
    if (theirs !== null && theirs !== own && tx.has(theirs)) {
      if (!byTile.has(theirs)) byTile.set(theirs, []);
      byTile.get(theirs).push(member);
    } else {
      unmapped.push(member);
    }
  }
  return { byTile, unmapped };
}

function replyTile(subline) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'route-tile listen-tile';
  tile.innerHTML = `<span class="route-tile-name">Antworten</span><span class="route-tile-sub">${escapeHtml(subline)}</span>`;
  tile.classList.toggle('live', replyTargets.size > 0);
  let targets = [];
  bindPressHold(tile, () => {
    if (state?.talk_mode === 'muted') return;
    targets = callRouting().unmapped.map(member => Number(member.user_id));
    if (!targets.length) return;
    for (const user of targets) {
      replyTargets.add(user);
      queueClientAction(`/calls/${user}/down`);
    }
    tile.classList.add('live');
    renderStatus();
  }, () => {
    for (const user of targets) {
      replyTargets.delete(user);
      queueClientAction(`/calls/${user}/up`);
    }
    targets = [];
    tile.classList.remove('live');
    render();
  });
  return tile;
}

// Strictly ordered POSTs, shared with the channel talk keys, so an "up" can
// never overtake its "down".
function queueClientAction(path) {
  actionInFlight += 1;
  channelActionChain = channelActionChain
    .then(() => api(path, { method: 'POST' }))
    .catch(err => message(String(err), 'error'))
    .finally(() => {
      actionInFlight = Math.max(0, actionInFlight - 1);
      refreshSoon();
    });
}

// Tile order set per client in the admin; channels not listed follow by ID.
function orderedChannels(ids) {
  const order = (state?.channel_order || []).map(Number);
  const position = new Map(order.map((id, index) => [id, index]));
  return sortedChannels(ids).sort((a, b) =>
    (position.has(a) ? position.get(a) : 1e6) - (position.has(b) ? position.get(b) : 1e6));
}

// The station's own channel ("panel address"): always listened, set in admin.
function ownChannel() {
  const value = state?.own_channel;
  return value === null || value === undefined ? null : Number(value);
}

function routeRenderKey() {
  return [
    channelRenderKey(),
    listKey([...activeTalkChannels()].sort((a, b) => a - b)),
    listKey(state.latched_channels),
    String(ownChannel()),
    listKey([...replyTargets]),
    listKey(state.channel_order),
    volumeKey(state.talker_vol),
    ownersKey(),
    state.talk_mode || '',
    lockoutKey(state.lockout)
  ].join('#');
}

// Others who keyed this channel (talk pressed, latched or a transmit button),
// whether or not they are speaking right now. `transmitting` = voice active.
function incomingTalkers(id) {
  const self = Number(state?.user_id);
  return (rosterForChannel(id)?.members || [])
    .filter(member => (member.keyed || member.transmitting) && Number(member.user_id) !== self);
}

function isProgramChannel(id) {
  return !!state?.ifb?.enabled && (state.ifb.program || []).map(Number).includes(Number(id));
}

// Who lights the key of a channel besides the calls to me. A call to another
// station is not my business, so its key only shows the station itself, e.g. a
// 4-wire talking on its line. On conferences everyone counts.
// Program sound runs all the time and is nobody calling, so it stays dark.
function talkersOnKey(id) {
  if (isProgramChannel(id)) return [];
  const owners = channelOwners(id);
  return incomingTalkers(id)
    .filter(member => !owners.length || owners.includes(Number(member.user_id)));
}

function renderRoutePanel() {
  const box = $('channel-keys');
  if (!box) return;
  box.innerHTML = '';
  const own = ownChannel();
  const talking = activeTalkChannels();
  const canTalk = state.talk_mode !== 'muted' && locks().allow_local_api !== false;
  const tx = new Set((state.tx || []).map(Number));
  const calls = callRouting();
  const ids = routeTileChannels();
  for (const id of ids) {
    const target = keyGainTarget(id);
    const listening = id === own || (state.listen || []).includes(id);
    // Riedel-style: a call on my own channel lights the caller's key; holding
    // it answers. Talk on the channel itself shows whether listened to or not:
    // what you are not monitoring is exactly what you must not miss.
    const callers = calls.byTile.get(id) || [];
    const others = id === own ? [] : talkersOnKey(id)
      .filter(member => !callers.some(caller => caller.user_id === member.user_id));
    const incoming = [...callers, ...others];
    const latched = latchedChannel(id);
    // The calls of a station arrive on my own channel, so not listening to its
    // channel is the normal case. Listening means overhearing calls to it.
    const callsOnly = own !== null && channelBelongsToStation(id);
    const subline = incoming.length
      ? `▶ ${incoming.map(talkerName).join(', ')}`
      : latched ? 'gerastet'
        : callsOnly ? (listening ? 'Mithören' : '')
          : !listening ? 'aus' : tx.has(id) ? '' : 'nur Hören';
    const tile = tx.has(id)
      ? talkKeyTile(id, canTalk, subline)
      : routeTile(id, 'listen', allowed('allow_channels'), subline);
    tile.classList.toggle('selected', listening);
    tile.classList.toggle('reachable', !listening && callsOnly && callsReachMe(id));
    tile.classList.toggle('calling', callers.length > 0);
    tile.classList.toggle('incoming', incoming.length > 0);
    tile.classList.toggle('speaking', incoming.some(member => member.transmitting));
    if (tx.has(id)) {
      tile.classList.toggle('live', talking.has(id));
      tile.classList.toggle('latched', latched);
      tile.setAttribute('aria-pressed', latched ? 'true' : 'false');
      tile.title = state.talk_mode === 'muted'
        ? 'Stumm'
        : latched ? 'Gerastet – antippen zum Schließen' : 'Halten zum Sprechen, doppelt tippen zum Rasten';
    } else {
      tile.setAttribute('aria-pressed', listening ? 'true' : 'false');
      tile.title = listening ? 'Nur Hören – antippen: nicht mehr hören' : 'Nur Hören – antippen: mithören';
    }
    box.appendChild(panelKey(tile, target, channelName(id), id === own ? null : id));
  }
  // Last, so that it cannot push another key under a finger.
  if (calls.unmapped.length || replyTargets.size) {
    const subline = calls.unmapped.length
      ? `▶ ${calls.unmapped.map(talkerName).join(', ')}`
      : '';
    const tile = replyTile(subline);
    tile.classList.add('selected', 'own');
    tile.classList.toggle('calling', calls.unmapped.length > 0);
    tile.classList.toggle('speaking', calls.unmapped.some(member => member.transmitting));
    tile.title = 'Halten, um dem Rufer zu antworten';
    box.appendChild(panelKey(tile, [{ kind: 'vol', id: own }], channelName(own), null));
  } else if (!ids.length) {
    box.innerHTML = '<span class="muted">Keine Kanäle zugewiesen.</span>';
  }
  const summary = $('talk-target-summary');
  if (summary) {
    summary.textContent = talking.size ? 'LIVE' : '';
    summary.className = talking.size ? 'tag live-tag' : 'muted';
  }
}

// --- Volume knobs ----------------------------------------------------------
// One knob per key, like on a hardware panel: turning sets how loud I hear
// this key, a tap switches listening to the channel on and off.
const GAIN_MAX_DB = 6; // Server and UI limit the gain to 2.0.
const GAIN_MIN_DB = -40; // One step below is off.
const GAIN_OFF_DB = GAIN_MIN_DB - 1;
const KNOB_PIXELS_PER_DB = 4;
const KNOB_WHEEL_PIXELS_PER_DB = 40;
const GAIN_SAVE_INTERVAL_MS = 200;
const GAIN_CONFIRM_MS = 2500;
const KNOB_TAP_PIXELS = 4;
const KNOB_DOUBLE_TAP_MS = 300;
let knobTap = null; // Outlives a rebuild of the keys between two taps.

function gainToDb(gain) {
  const value = Number(gain ?? 1);
  if (!(value > 0)) return GAIN_OFF_DB;
  return Math.max(GAIN_MIN_DB, Math.min(GAIN_MAX_DB, Math.round(20 * Math.log10(value))));
}

function dbToGain(db) {
  if (db <= GAIN_OFF_DB) return 0;
  return Math.min(2, Number((10 ** (db / 20)).toFixed(4)));
}

function dbText(db) {
  if (db <= GAIN_OFF_DB) return 'aus';
  return `${db > 0 ? '+' : ''}${db} dB`;
}

// Stations whose own channel this is, i.e. who the talk key reaches.
function channelOwners(id) {
  const self = Number(state?.user_id);
  return (rosterForChannel(id)?.members || [])
    .filter(member => member.own_channel !== null && member.own_channel !== undefined
      && Number(member.own_channel) === Number(id) && Number(member.user_id) !== self)
    .map(member => Number(member.user_id));
}

// A 4-wire talks on its own channel instead, so there listening is needed.
function channelBelongsToStation(id) {
  const self = Number(state?.user_id);
  const owners = (rosterForChannel(id)?.members || [])
    .filter(member => Number(member.own_channel ?? -1) === Number(id) && Number(member.user_id) !== self);
  return owners.length > 0 && !owners.some(member => member.talks_on_own_channel);
}

// Whether I hear the station of this key when it calls me, even without
// listening to its channel: it talks to my own channel or to one I listen to.
function callsReachMe(id) {
  const heard = new Set([ownChannel(), ...(state?.listen || []).map(Number)]);
  const owners = channelOwners(id);
  return (rosterForChannel(id)?.members || [])
    .some(member => owners.includes(Number(member.user_id))
      && (member.talks_to || []).some(ch => heard.has(Number(ch))));
}

function ownersKey() {
  return displayedChannels().map(id => `${id}:${channelOwners(id).join(',')}:${channelBelongsToStation(id)}:${callsReachMe(id)}`).join(';');
}

// What the knob of a channel key sets: the stations it reaches, whose calls
// arrive on my own channel, and whatever else is said on the channel.
function keyGainTarget(id) {
  return [
    ...channelOwners(id).map(user => ({ kind: 'talker_vol', id: user })),
    { kind: 'vol', id: Number(id) }
  ];
}

function targetKey(target) {
  return target.map(({ kind, id }) => `${kind}:${id}`).join(',');
}

function targetDb(target) {
  return gainToDb(state?.[target[0].kind]?.[target[0].id]);
}

function applyPendingGains() {
  const now = monotonicNow();
  for (const [key, pending] of pendingGains) {
    if (now > pending.until) {
      pendingGains.delete(key);
      continue;
    }
    state[pending.kind] = { ...(state[pending.kind] || {}), [pending.id]: pending.gain };
  }
}

// `listenId`: the channel a tap on the knob switches, or null.
function panelKey(tile, target, name, listenId) {
  const key = document.createElement('div');
  key.className = 'panel-key';
  key.dataset.gainTarget = targetKey(target);
  const leds = document.createElement('span');
  leds.className = 'key-leds';
  leds.setAttribute('aria-hidden', 'true');
  leds.innerHTML = '<i></i>'.repeat(8);
  tile.prepend(leds);
  key.appendChild(tile);
  key.appendChild(volumeKnob(target, name, listenId));
  showKeyGain(key, targetDb(target));
  return key;
}

function showKeyGain(key, db) {
  const knob = key.querySelector('.volume-knob');
  // 0 dB points straight up, so any change is visible at a glance.
  const position = db <= 0 ? 0.5 * (1 - db / GAIN_OFF_DB) : 0.5 * (1 + db / GAIN_MAX_DB);
  knob.style.setProperty('--turn', `${-135 + position * 270}deg`);
  knob.setAttribute('aria-valuenow', String(db));
  knob.setAttribute('aria-valuetext', dbText(db));
  key.querySelector('.knob-value').textContent = dbText(db);
  key.classList.toggle('gain-off', db <= GAIN_OFF_DB);
  key.classList.toggle('gain-changed', db !== 0);
  const lit = db <= GAIN_OFF_DB ? 0 : Math.max(1, Math.round(position * 8));
  key.querySelectorAll('.key-leds i').forEach((led, index) => led.classList.toggle('lit', index < lit));
}

function setTargetDb(target, db) {
  const next = Math.max(GAIN_OFF_DB, Math.min(GAIN_MAX_DB, Math.round(db)));
  if (!state || next === targetDb(target)) return;
  const gain = dbToGain(next);
  // Kept until sent, then a little longer until the server's state shows it.
  for (const { kind, id } of target) pendingGains.set(`${kind}:${id}`, { kind, id, gain, until: Infinity });
  applyPendingGains();
  // Update in place: a rebuild would drop keyboard focus and the drag.
  const wanted = targetKey(target);
  document.querySelectorAll('.panel-key').forEach(key => {
    if (key.dataset.gainTarget === wanted) showKeyGain(key, next);
  });
  if (!knobDragging) updateRenderKey('routes', routeRenderKey());
  scheduleGainSave();
}

// Marks every knob as a listening level.
const HEADPHONES_ICON = '<svg class="knob-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15v-2a8 8 0 0 1 16 0v2" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="2.5" y="13.5" width="5.5" height="8" rx="2" fill="currentColor"/><rect x="16" y="13.5" width="5.5" height="8" rx="2" fill="currentColor"/></svg>';

function volumeKnob(target, name, listenId) {
  const canTurn = allowed('allow_volumes') && locks().allow_local_api !== false;
  const canToggle = listenId !== null && allowed('allow_channels') && locks().allow_local_api !== false;
  const enabled = canTurn || canToggle;
  const what = `Hörlautstärke ${name}`;
  const wrap = document.createElement('div');
  wrap.className = 'knob-wrap';
  wrap.innerHTML = `<div class="volume-knob" role="slider"><span class="knob-cap"></span>${HEADPHONES_ICON}</div><span class="knob-value" aria-hidden="true"></span>`;
  const knob = wrap.firstElementChild;
  knob.tabIndex = enabled ? 0 : -1;
  knob.title = !enabled
    ? 'Lautstärken vom Admin gesperrt'
    : [what, canTurn && 'ziehen oder Mausrad: lauter/leiser', canToggle && 'antippen: Mithören an/aus', canTurn && 'Doppelklick: 0 dB'].filter(Boolean).join(' – ');
  knob.setAttribute('aria-label', what);
  knob.setAttribute('aria-valuemin', String(GAIN_OFF_DB));
  knob.setAttribute('aria-valuemax', String(GAIN_MAX_DB));
  if (!enabled) {
    knob.setAttribute('aria-disabled', 'true');
    return wrap;
  }

  let drag = null;
  const toggleListening = () => {
    if (canToggle) toggleRoute('listen', listenId);
  };
  const tap = () => {
    const key = targetKey(target);
    const second = knobTap?.key === key;
    if (knobTap) window.clearTimeout(knobTap.timer);
    if (knobTap && !second) knobTap.run();
    knobTap = null;
    if (second) {
      if (canTurn) setTargetDb(target, 0);
      return;
    }
    const run = () => {
      knobTap = null;
      toggleListening();
    };
    knobTap = { key, run, timer: window.setTimeout(run, KNOB_DOUBLE_TAP_MS) };
  };
  const endDrag = event => {
    if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;
    const tapped = event?.type === 'pointerup' && !drag.moved;
    drag = null;
    knobDragging = false;
    knob.classList.remove('turning');
    window.removeEventListener('blur', endDrag);
    if (tapped) tap();
    invalidateRenderKey('routes');
    refreshSoon();
  };
  knob.addEventListener('pointerdown', event => {
    if (event.button || drag) return;
    event.preventDefault();
    knob.focus({ preventScroll: true });
    knob.setPointerCapture?.(event.pointerId);
    drag = { pointerId: event.pointerId, y: event.clientY, db: targetDb(target) };
    knobDragging = true;
    knob.classList.add('turning');
    window.addEventListener('blur', endDrag);
  });
  knob.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const distance = drag.y - event.clientY;
    if (Math.abs(distance) >= KNOB_TAP_PIXELS) drag.moved = true;
    if (canTurn && drag.moved) setTargetDb(target, drag.db + distance / KNOB_PIXELS_PER_DB);
  });
  knob.addEventListener('pointerup', endDrag);
  knob.addEventListener('pointercancel', endDrag);
  knob.addEventListener('lostpointercapture', endDrag);
  let wheel = 0;
  knob.addEventListener('wheel', event => {
    if (!canTurn) return;
    event.preventDefault();
    // Mouse wheels may report lines instead of pixels.
    wheel -= event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    const steps = Math.trunc(wheel / KNOB_WHEEL_PIXELS_PER_DB);
    if (!steps) return;
    wheel -= steps * KNOB_WHEEL_PIXELS_PER_DB;
    setTargetDb(target, targetDb(target) + steps);
  }, { passive: false });
  knob.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) toggleListening();
      return;
    }
    if (!canTurn) return;
    const db = targetDb(target);
    const next = {
      ArrowUp: db + 1, ArrowRight: db + 1, ArrowDown: db - 1, ArrowLeft: db - 1,
      PageUp: db + 6, PageDown: db - 6, Home: GAIN_OFF_DB, End: GAIN_MAX_DB
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTargetDb(target, next);
  });
  return wrap;
}

function scheduleGainSave() {
  if (gainSaveTimer !== null || gainSaveInFlight) return;
  gainSaveTimer = window.setTimeout(saveGains, GAIN_SAVE_INTERVAL_MS);
}

// One request at a time; changes made meanwhile go out with the next one.
async function saveGains() {
  gainSaveTimer = null;
  gainSaveInFlight = true;
  const sent = new Map(pendingGains);
  let failed = false;
  try {
    // Built from the live state, not the draft: an open settings form with
    // unsaved edits must stay untouched.
    await api('/config', { method: 'PUT', body: JSON.stringify(configBody(draftFromState(), false)) });
    for (const pending of sent.values()) pending.until = monotonicNow() + GAIN_CONFIRM_MS;
  } catch (err) {
    failed = true;
    for (const [key, pending] of sent) if (pendingGains.get(key) === pending) pendingGains.delete(key);
    message(String(err), 'error');
  } finally {
    gainSaveInFlight = false;
  }
  const changed = [...pendingGains].some(([key, pending]) => sent.get(key) !== pending);
  if (changed) scheduleGainSave();
  else refreshSoon(failed ? 0 : ACTION_REFRESH_DELAY_MS);
}

function talkerName(member) {
  return displayNameForUser(member.user_id, member.name);
}

// --- Per-channel talk keys -------------------------------------------------
// Hold = talk on this channel only, double-tap = latch, tap while latched =
// unlatch. Actions are sent strictly in order so a fast "up" can never
// overtake its "down" and leave a channel stuck open.
const heldChannels = new Set();
const lastChannelTap = new Map();
let channelActionChain = Promise.resolve();

function latchedChannel(id) {
  return (state?.latched_channels || []).includes(id);
}

function sendChannelAction(id, action) {
  queueClientAction(`/channels/${id}/${action}`);
}

function setLatchedLocally(id, latched) {
  const list = new Set(state.latched_channels || []);
  latched ? list.add(id) : list.delete(id);
  state.latched_channels = [...list].sort((a, b) => a - b);
}

function talkKeyTile(id, enabled, subline) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'route-tile tx-tile';
  tile.disabled = !enabled;
  tile.innerHTML = `<span class="route-tile-name">${escapeHtml(channelName(id))}</span>${subline ? `<span class="route-tile-sub">${escapeHtml(subline)}</span>` : ''}`;
  let pressStartedAt = 0;
  let unlatching = false;
  bindPressHold(tile, () => {
    if (latchedChannel(id)) {
      unlatching = true;
      lastChannelTap.delete(id);
      setLatchedLocally(id, false);
      sendChannelAction(id, 'toggle');
      render();
      return;
    }
    unlatching = false;
    pressStartedAt = monotonicNow();
    heldChannels.add(id);
    tile.classList.add('live');
    sendChannelAction(id, 'down');
    renderTalkControls();
    renderStatus();
  }, () => {
    if (unlatching) {
      unlatching = false;
      return;
    }
    heldChannels.delete(id);
    // Optimistic: the key is up now, even if the last poll still says keyed.
    if (state?.keyed_channels) state.keyed_channels = state.keyed_channels.filter(ch => ch !== id);
    sendChannelAction(id, 'up');
    const now = monotonicNow();
    if (now - pressStartedAt > TALK_SHORT_TAP_MS) {
      lastChannelTap.delete(id);
    } else if (now - (lastChannelTap.get(id) || 0) < TALK_DOUBLE_TAP_MS) {
      lastChannelTap.delete(id);
      setLatchedLocally(id, true);
      sendChannelAction(id, 'toggle');
    } else {
      lastChannelTap.set(id, now);
    }
    // The red was set by hand on press; a short press may never have been
    // seen by a poll, so render() would keep this tile as is. Clear it here.
    tile.classList.toggle('live', activeTalkChannels().has(id));
    render();
  });
  return tile;
}

function routeTile(id, kind, enabled, subline = '') {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = `route-tile ${kind}-tile`;
  tile.disabled = !enabled;
  tile.innerHTML = `<span class="route-tile-name">${escapeHtml(channelName(id))}</span>${subline ? `<span class="route-tile-sub">${escapeHtml(subline)}</span>` : ''}`;
  tile.onclick = () => {
    if (suppressNextChannelClick) {
      suppressNextChannelClick = false;
      return;
    }
    toggleRoute(kind, id);
  };
  bindChannelSettingsGesture(tile, id);
  return tile;
}

function toggleRoute(kind, id) {
  if (!state || !allowed('allow_channels')) return;
  if (kind === 'listen' && id === ownChannel()) return;
  cloneDraftFromState();
  const list = draft[kind];
  if (list.includes(id)) rememberedRouteChannels.add(id);
  list.includes(id) ? removeNumberFrom(list, id) : addChannelTo(list, id);
  state[kind] = [...list];
  render();
  saveRouteSelection();
}

async function saveRouteSelection() {
  actionInFlight += 1;
  try {
    await api('/config', { method: 'PUT', body: JSON.stringify(configBody()) });
    dirty = false;
    message('');
  } catch (err) {
    message(String(err), 'error');
  } finally {
    actionInFlight = Math.max(0, actionInFlight - 1);
    refreshSoon();
  }
}

function bindChannelSettingsGesture(row, id) {
  let timer = null;
  const clear = () => {
    if (timer) window.clearTimeout(timer);
    timer = null;
  };
  row.addEventListener('contextmenu', event => {
    event.preventDefault();
    clear();
    openChannelSettings(id);
  });
  row.addEventListener('pointerdown', event => {
    if (event.button && event.button !== 0) return;
    clear();
    timer = window.setTimeout(() => {
      suppressNextChannelClick = true;
      row.setPointerCapture?.(event.pointerId);
      openChannelSettings(id);
    }, 550);
  });
  row.addEventListener('pointerup', clear);
  row.addEventListener('pointercancel', clear);
  row.addEventListener('pointerleave', clear);
}

function openChannelSettings(id) {
  selectedChannelId = Number(id);
  if (!dirty) cloneDraftFromState();
  ensureDraft();
  renderChannelSettings();
  openModal('channel-settings-modal');
}

function renderChannelSettings() {
  if (selectedChannelId === null) return;
  const d = ensureDraft();
  setText('channel-settings-title', channelName(selectedChannelId));
  setText('channel-settings-legend', `Kanal ${selectedChannelId}`);
  if ($('channel-listen-toggle')) $('channel-listen-toggle').checked = d.listen.includes(selectedChannelId);
  if ($('channel-tx-toggle')) $('channel-tx-toggle').checked = d.tx.includes(selectedChannelId);
  if ($('channel-gain-input')) $('channel-gain-input').value = d.vol[selectedChannelId] ?? 1;
  setControl('channel-listen-toggle', allowed('allow_channels'), 'Kanäle vom Admin gesperrt');
  setControl('channel-tx-toggle', allowed('allow_channels'), 'Kanäle vom Admin gesperrt');
  setControl('channel-gain-input', allowed('allow_volumes'), 'Lautstärken vom Admin gesperrt');
  setControl('channel-settings-remove', allowed('allow_channels'), 'Kanäle vom Admin gesperrt');
  setControl('channel-settings-save', locks().allow_local_api !== false, 'Bedienung vor Ort vom Admin gesperrt');
}

async function saveChannelSettings() {
  if (selectedChannelId === null) return;
  const d = ensureDraft();
  const ch = selectedChannelId;
  $('channel-listen-toggle')?.checked ? addChannelTo(d.listen, ch) : removeNumberFrom(d.listen, ch);
  $('channel-tx-toggle')?.checked ? addChannelTo(d.tx, ch) : removeNumberFrom(d.tx, ch);
  d.vol[ch] = Number($('channel-gain-input')?.value ?? d.vol[ch] ?? 1);
  await saveConfig();
  closeModal('channel-settings-modal');
}

async function removeSelectedChannel() {
  if (selectedChannelId === null) return;
  const d = ensureDraft();
  const ch = selectedChannelId;
  removeNumberFrom(d.listen, ch);
  removeNumberFrom(d.tx, ch);
  delete d.vol[ch];
  removeNumberFrom(d.ifb.program, ch);
  removeNumberFrom(d.ifb.interrupt, ch);
  await saveConfig();
  closeModal('channel-settings-modal');
}

function renderAlerts() {
  const alerts = state.active_alerts || [];
  const emergency = state.emergency;
  const show = alerts.length || emergency?.active;
  const panel = $('alerts-panel');
  if (panel) panel.hidden = !show;
  setText('alerts-summary', emergency?.active ? 'Notruf' : alerts.length ? `${alerts.length} aktiv` : '');
  const box = $('alerts');
  if (!box) return;
  box.innerHTML = '';
  if (emergency?.active) {
    const row = document.createElement('div');
    row.className = 'alert-row';
    const source = escapeHtml(displayNameForUser(emergency.source, emergency.source_name));
    row.innerHTML = `<div><div class="channel-name">Notruf von ${source}</div><div class="muted">${emergency.mute_others ? 'Normaler Ton stumm' : 'Normaler Ton abgesenkt'} bei ${csv(emergency.recipients)}.</div></div>`;
    box.appendChild(row);
  }
  for (const alert of alerts) {
    const row = document.createElement('div');
    row.className = 'alert-row';
    const sender = escapeHtml(displayNameForUser(alert.sender, alert.sender_name));
    const message = escapeHtml(alert.message || 'Ruf');
    row.innerHTML = `<div><div class="channel-name">Meldung von ${sender}</div><div class="muted">${message}</div></div><button type="button" data-ack="${alert.id}">Quittieren</button>`;
    box.appendChild(row);
  }
  box.querySelectorAll('[data-ack]').forEach(button => {
    button.onclick = () => ackAlert(button.dataset.ack);
  });
}

async function ackAlert(id) {
  if (state?.active_alerts) state.active_alerts = state.active_alerts.filter(alert => String(alert.id) !== String(id));
  renderAlerts();
  updateRenderKey('alerts', alertsRenderKey());
  sendAction(`/alerts/${id}/ack`, { method: 'POST' });
}

function activeIfbSources() {
  const ifb = state.ifb || {};
  const sources = [];
  for (const ch of ifb.interrupt || []) {
    const roster = rosterForChannel(ch);
    for (const member of roster?.members || []) {
      if (member.transmitting && member.user_id !== state.user_id) {
        sources.push(`${member.name || 'Sprechstelle'} ${member.user_id} auf Kanal ${ch}`);
      }
    }
  }
  return sources;
}

function renderCuePanel() {
  const ifb = state.ifb || {};
  const ifbSources = activeIfbSources();
  const activeCalls = (state.active_direct_calls || []).filter(call => call.active);
  const hasReply = !!state.last_direct_caller;
  const show = (ifb.enabled && ifbSources.length) || activeCalls.length || hasReply;
  const panel = $('cue-panel');
  if (panel) panel.hidden = !show;
  setText('cue-summary', ifbSources.length ? 'Unterbrechung aktiv' : activeCalls.length ? 'Direktruf' : hasReply ? 'Antwort möglich' : '');
  const box = $('cue-list');
  if (!box) return;
  box.innerHTML = '';
  for (const source of ifbSources) {
    const row = document.createElement('div');
    row.className = 'cue-row';
    row.innerHTML = `<div><div class="channel-name">Unterbrechung: ${source}</div><div class="muted">Programm ${csv(ifb.program)} wird auf ${ifb.duck_gain ?? 0.125} abgesenkt.</div></div><span class="tag talk">IFB</span>`;
    box.appendChild(row);
  }
  for (const call of activeCalls) {
    const row = document.createElement('div');
    row.className = 'cue-row';
    const fromSelf = Number(call.caller) === Number(state.user_id);
    const otherName = escapeHtml(fromSelf ? directCallName(call, 'target') : directCallName(call, 'caller'));
    const title = fromSelf ? `Ruf an ${otherName}` : `Ruf von ${otherName}`;
    const replyButton = !fromSelf && Number(state.last_direct_caller) === Number(call.caller)
      ? '<button data-reply-direct-call type="button">Antworten</button>'
      : '<span class="tag talk">Ruf</span>';
    row.innerHTML = `<div><div class="channel-name">${title}</div><div class="muted">${call.duck ? 'Übriger Ton abgesenkt' : 'Normaler Mix'}.</div></div>${replyButton}`;
    box.appendChild(row);
  }
  if (hasReply && !activeCalls.some(call => Number(call.caller) === Number(state.last_direct_caller))) {
    const row = document.createElement('div');
    row.className = 'cue-row';
    const caller = escapeHtml(displayNameForUser(state.last_direct_caller));
    row.innerHTML = `<div><div class="channel-name">Antwort an ${caller}</div><div class="muted">Antippen schaltet die direkte Antwort ein und aus.</div></div><button data-reply-direct-call type="button">Antworten</button>`;
    box.appendChild(row);
  }
  box.querySelectorAll('[data-reply-direct-call]').forEach(button => {
    button.onclick = () => {
      button.classList.toggle('active');
      sendAction('/reply/toggle', { method: 'POST' });
    };
  });
}

function fillForms() {
  cloneDraftFromState();
  const codecInput = $('codec-input');
  const opusProfileInput = $('opus-profile-input');
  const talkModeInput = $('talk-mode-input');
  if (codecInput) codecInput.value = state.codec;
  if (opusProfileInput) opusProfileInput.value = normalizeOpusProfile(state.opus_profile);
  if (talkModeInput) talkModeInput.value = state.talk_mode || 'ptt';
  updateOpusProfileVisibility();
  if ($('priority-input')) $('priority-input').checked = !!state.priority;
  if ($('mic-gain-input')) $('mic-gain-input').value = state.mic_gain ?? 1;
  if ($('speaker-gain-input')) $('speaker-gain-input').value = state.speaker_gain ?? 1;
  if ($('show-all-channels')) $('show-all-channels').checked = showAllChannels;
  if ($('ifb-enabled')) $('ifb-enabled').checked = !!draft.ifb.enabled;
  if ($('ifb-duck-gain')) $('ifb-duck-gain').value = draft.ifb.duck_gain;
  showGainValues();
  renderConfigEditor();
}

function showGainValues() {
  if ($('mic-gain-value') && $('mic-gain-input')) {
    $('mic-gain-value').textContent = Number($('mic-gain-input').value).toFixed(2);
  }
  if ($('speaker-gain-value') && $('speaker-gain-input')) {
    $('speaker-gain-value').textContent = Number($('speaker-gain-input').value).toFixed(2);
  }
}

function showIfbDuckGain() {
  if ($('ifb-duck-gain-value') && $('ifb-duck-gain')) {
    $('ifb-duck-gain-value').textContent = Number($('ifb-duck-gain').value).toFixed(2);
  }
}

function renderConfigEditor() {
  renderRouteEditor();
  renderTalkerGainEditor();
  renderIfbEditor();
  showIfbDuckGain();
}

function renderRouteEditor() {
  const d = ensureDraft();
  const box = $('route-editor');
  if (!box) return;
  const channels = allDraftChannels();
  if (!channels.length) {
    box.innerHTML = '<span class="muted">Keine Kanäle eingerichtet.</span>';
    return;
  }
  box.innerHTML = '';
  for (const ch of channels) {
    const row = document.createElement('div');
    row.className = 'config-row';
    row.innerHTML = `<div class="config-row-head"><span class="config-title">Kanal ${ch}</span><button data-route-remove="${ch}" type="button">Entfernen</button></div><div class="config-controls"><label class="pill-toggle"><input data-route-listen="${ch}" type="checkbox" ${d.listen.includes(ch) ? 'checked' : ''}> Hören</label><label class="pill-toggle"><input data-route-tx="${ch}" type="checkbox" ${d.tx.includes(ch) ? 'checked' : ''}> Sprechen</label><label>Hör-Gain<input data-route-gain="${ch}" type="number" min="0" max="2" step="0.05" value="${d.vol[ch] ?? 1}"></label></div>`;
    box.appendChild(row);
  }
  box.querySelectorAll('[data-route-listen]').forEach(input => {
    input.onchange = () => {
      const ch = Number(input.dataset.routeListen);
      input.checked ? addChannelTo(d.listen, ch) : removeNumberFrom(d.listen, ch);
      renderRouteEditor();
    };
  });
  box.querySelectorAll('[data-route-tx]').forEach(input => {
    input.onchange = () => {
      const ch = Number(input.dataset.routeTx);
      input.checked ? addChannelTo(d.tx, ch) : removeNumberFrom(d.tx, ch);
      renderRouteEditor();
    };
  });
  box.querySelectorAll('[data-route-gain]').forEach(input => {
    input.oninput = () => {
      d.vol[input.dataset.routeGain] = Number(input.value);
      markDirty();
    };
  });
  box.querySelectorAll('[data-route-remove]').forEach(button => {
    button.onclick = () => {
      const ch = Number(button.dataset.routeRemove);
      removeNumberFrom(d.listen, ch);
      removeNumberFrom(d.tx, ch);
      delete d.vol[ch];
      removeNumberFrom(d.ifb.program, ch);
      removeNumberFrom(d.ifb.interrupt, ch);
      renderConfigEditor();
    };
  });
}

function renderTalkerGainEditor() {
  const d = ensureDraft();
  const box = $('talker-gain-editor');
  if (!box) return;
  const talkers = sortedNumbers(Object.keys(d.talker_vol));
  if (!talkers.length) {
    box.innerHTML = '<span class="muted">Kein eigener Gain pro Sprecher.</span>';
    return;
  }
  box.innerHTML = '';
  for (const id of talkers) {
    const row = document.createElement('div');
    row.className = 'config-row';
    row.innerHTML = `<div class="config-row-head"><span class="config-title">Sprecher ${id}</span><button data-talker-remove="${id}" type="button">Entfernen</button></div><label>Gain<input data-talker-gain="${id}" type="number" min="0" max="2" step="0.05" value="${d.talker_vol[id] ?? 1}"></label>`;
    box.appendChild(row);
  }
  box.querySelectorAll('[data-talker-gain]').forEach(input => {
    input.oninput = () => {
      d.talker_vol[input.dataset.talkerGain] = Number(input.value);
      markDirty();
    };
  });
  box.querySelectorAll('[data-talker-remove]').forEach(button => {
    button.onclick = () => {
      delete d.talker_vol[button.dataset.talkerRemove];
      markDirty();
      renderTalkerGainEditor();
    };
  });
}

function renderIfbEditor() {
  const d = ensureDraft();
  const box = $('ifb-editor');
  if (!box) return;
  const channels = sortedChannels([...d.ifb.program, ...d.ifb.interrupt]);
  if (!channels.length) {
    box.innerHTML = '<span class="muted">Keine IFB-Kanäle für Programm oder Unterbrechung.</span>';
    return;
  }
  box.innerHTML = '';
  for (const ch of channels) {
    const row = document.createElement('div');
    row.className = 'config-row';
    row.innerHTML = `<div class="config-row-head"><span class="config-title">Kanal ${ch}</span><button data-ifb-remove="${ch}" type="button">Entfernen</button></div><div class="config-controls"><label class="pill-toggle"><input data-ifb-program="${ch}" type="checkbox" ${d.ifb.program.includes(ch) ? 'checked' : ''}> Programm</label><label class="pill-toggle"><input data-ifb-interrupt="${ch}" type="checkbox" ${d.ifb.interrupt.includes(ch) ? 'checked' : ''}> Unterbrechung</label></div>`;
    box.appendChild(row);
  }
  box.querySelectorAll('[data-ifb-program]').forEach(input => {
    input.onchange = () => {
      const ch = Number(input.dataset.ifbProgram);
      input.checked ? addChannelTo(d.ifb.program, ch) : removeNumberFrom(d.ifb.program, ch);
      renderIfbEditor();
    };
  });
  box.querySelectorAll('[data-ifb-interrupt]').forEach(input => {
    input.onchange = () => {
      const ch = Number(input.dataset.ifbInterrupt);
      input.checked ? addChannelTo(d.ifb.interrupt, ch) : removeNumberFrom(d.ifb.interrupt, ch);
      renderIfbEditor();
    };
  });
  box.querySelectorAll('[data-ifb-remove]').forEach(button => {
    button.onclick = () => {
      const ch = Number(button.dataset.ifbRemove);
      removeNumberFrom(d.ifb.program, ch);
      removeNumberFrom(d.ifb.interrupt, ch);
      renderIfbEditor();
    };
  });
}

function configBody(d = ensureDraft(), useForm = settingsModalVisible()) {
  // The runtime form only holds current values while its dialog is open
  // (it is never shown in the mobile shell). Otherwise use the live state,
  // so quick route changes cannot reset talk mode, codec, priority or IFB.
  return {
    listen: sortedChannels(d.listen),
    tx: sortedChannels(d.tx),
    vol: d.vol,
    talker_vol: d.talker_vol,
    codec: (useForm && $('codec-input')?.value) || state.codec,
    opus_profile: (useForm && $('opus-profile-input')?.value) || normalizeOpusProfile(state.opus_profile),
    talk_mode: (useForm && $('talk-mode-input')?.value) || state.talk_mode,
    priority: useForm ? !!$('priority-input')?.checked : !!state.priority,
    priority_channels: state.priority_channels || [],
    ifb: {
      enabled: useForm ? !!$('ifb-enabled')?.checked : !!d.ifb.enabled,
      program: sortedChannels(d.ifb.program),
      interrupt: sortedChannels(d.ifb.interrupt),
      duck_gain: useForm ? Number($('ifb-duck-gain')?.value ?? d.ifb.duck_gain) : d.ifb.duck_gain
    }
  };
}

async function saveConfig() {
  try {
    await api('/config', { method: 'PUT', body: JSON.stringify(configBody()) });
    dirty = false;
    message('Einstellungen an den Server gesendet');
    await refresh();
  } catch (err) {
    message(String(err), 'error');
  }
}

async function saveGain() {
  try {
    await api('/gain', {
      method: 'POST',
      body: JSON.stringify({
        mic_gain: Number($('mic-gain-input')?.value ?? 1),
        speaker_gain: Number($('speaker-gain-input')?.value ?? 1)
      })
    });
    message('Gain übernommen');
    await refresh();
  } catch (err) {
    message(String(err), 'error');
  }
}

function renderCodecs() {
  const box = $('codecs');
  if (!box) return;
  box.innerHTML = '';
  for (const codec of state.supported_codecs || []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = codecName(codec);
    button.className = codec === state.codec ? 'active' : '';
    button.disabled = !allowed('allow_codec');
    button.onclick = () => {
      state.codec = codec;
      renderCodecs();
      updateRenderKey('codecs', codecsRenderKey());
      renderStatus();
      sendAction('/codec', { method: 'POST', body: JSON.stringify({ codec }) });
    };
    box.appendChild(button);
  }
}

function renderButtons() {
  const box = $('buttons');
  const wrap = $('bottom-special');
  if (!box || !wrap) return;
  box.innerHTML = '';
  const buttons = state.buttons || [];
  box.dataset.count = String(buttons.length);
  wrap.hidden = !buttons.length;
  for (const b of buttons) {
    const active = (state.active_buttons || []).includes(b.id);
    const mode = b.mode || 'momentary';
    const card = document.createElement('div');
    card.className = 'button-card';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `special-talk ${active ? 'active' : ''}`;
    button.innerHTML = `<span class="key-leds" aria-hidden="true">${'<i></i>'.repeat(8)}</span><span>${escapeHtml(b.label || b.id)}</span>`;
    button.title = mode === 'latching' ? 'Antippen schaltet die Aktion um.' : 'Halten löst die Aktion aus, Loslassen beendet das Senden.';
    applyButtonColor(button, b);
    button.disabled = !allowed('allow_buttons');
    const meta = document.createElement('div');
    meta.className = 'button-meta';
    meta.textContent = `${mode === 'latching' ? 'rastend' : 'tastend'} | ${buttonActionSummary(b)}`;
    card.appendChild(button);
    card.appendChild(meta);
    if (mode === 'latching') {
      button.onclick = () => {
        const activeButtons = new Set(state.active_buttons || []);
        activeButtons.has(b.id) ? activeButtons.delete(b.id) : activeButtons.add(b.id);
        state.active_buttons = [...activeButtons];
        button.classList.toggle('active', activeButtons.has(b.id));
        sendAction(`/buttons/${encodeURIComponent(b.id)}/toggle`, { method: 'POST' });
      };
    } else {
      let down = false;
      const press = () => {
        if (down || button.disabled) return;
        down = true;
        heldButtons.add(b.id);
        button.classList.add('active');
        sendAction(`/buttons/${encodeURIComponent(b.id)}/down`, { method: 'POST' }, false);
      };
      const release = () => {
        if (!down) return;
        down = false;
        heldButtons.delete(b.id);
        button.classList.remove('active');
        sendAction(`/buttons/${encodeURIComponent(b.id)}/up`, { method: 'POST' });
      };
      bindPressHold(button, press, release);
    }
    box.appendChild(card);
  }
}

function renderIfb() {
  const ifb = state.ifb || { enabled: false, program: [], interrupt: [], duck_gain: 0.125 };
  const el = $('ifb');
  if (!el) return;
  el.innerHTML = ifb.enabled
    ? `Programm ${csv(ifb.program)} wird auf ${ifb.duck_gain} abgesenkt, solange Unterbrechung ${csv(ifb.interrupt)} aktiv ist`
    : '<span class="muted">Ausgeschaltet</span>';
}

// On air as confirmed by the server, and not interrupted by a talk key here.
function onAirLive() {
  return !!state?.on_air && !!state.on_air_live && !activeTalkChannels().size && !activeTalkUsers().length;
}

function renderOnAir() {
  const button = $('on-air');
  if (!button) return;
  button.hidden = state.on_air_channel == null;
  if (button.hidden) return;
  const muted = state.talk_mode === 'muted';
  const pressed = !!state.on_air;
  const live = onAirLive();
  const sub = live
    ? 'Mikrofon geht raus · antippen zum Schließen'
    : pressed
      ? 'unterbrochen, solange Du intern sprichst'
      : muted ? 'gesperrt (stumm)' : 'aus · antippen, um auf Sendung zu gehen';
  const markup = `<span class="talk-label">ON AIR</span><span class="on-air-sub">${escapeHtml(sub)}</span>`;
  if (button.dataset.markup !== markup) {
    button.innerHTML = markup;
    button.dataset.markup = markup;
  }
  button.classList.toggle('pressed', pressed);
  button.classList.toggle('live', live);
  button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  setControl('on-air', locks().allow_local_api !== false && (pressed || !muted), muted ? 'Mikrofon ist stumm' : 'Bedienung vor Ort vom Admin gesperrt');
}

// Says on or off instead of toggling: what counts is what the key showed when
// it was pressed. It only turns red once the server has confirmed.
function onAirPress() {
  if (!state || state.on_air_channel == null) return;
  sendAction(`/on-air/${state.on_air ? 'off' : 'on'}`, { method: 'POST' });
}

function renderTalkControls() {
  renderOnAir();
  const muted = state.talk_mode === 'muted';
  if ($('mute')) {
    $('mute').textContent = muted ? 'Stumm aufheben' : 'Stumm';
    $('mute').classList.toggle('active', muted);
  }
  if ($('talk')) {
    const talk = $('talk');
    const open = state.talk_mode === 'open';
    const live = regularTalkDown || regularTalkActive();
    const suppressed = live && exclusiveButtonActive();
    const target = talkTargetText(state.tx || []);
    const label = suppressed ? 'Mikrofon offen (unterbrochen)' : 'Mikrofon offen · LIVE';
    const markup = `<span class="talk-label">${escapeHtml(label)}</span><span class="talk-target">${target ? `→ ${escapeHtml(target)} · antippen zum Schließen` : 'antippen zum Schließen'}</span>`;
    if (talk.dataset.markup !== markup) {
      talk.innerHTML = markup;
      talk.dataset.markup = markup;
    }
    // Talking happens on the channel tiles. The big button only appears while
    // the legacy talk mode "open" keeps every talk channel live, to close it.
    talk.hidden = muted || !open;
    talk.title = 'Antippen schließt das offene Mikrofon';
    talk.classList.toggle('active', live && !suppressed);
    talk.classList.toggle('latched', open);
  }
  setControl('mute', allowed('allow_talk_mode'), 'Sprechmodus vom Admin gesperrt');
  setControl('talk', locks().allow_local_api !== false, 'Bedienung vor Ort vom Admin gesperrt');
}

function renderCapabilityPanels() {
  const gainSupported = capability('gain', true) && (state.mic_gain !== undefined || state.speaker_gain !== undefined);
  document.querySelectorAll('[data-requires-gain]').forEach(el => {
    el.hidden = !gainSupported;
  });
  const macosSupported = capability('macosMicrophoneModes', false) && state.macos_microphone_mode !== undefined;
  if ($('macos-mic-mode-row')) $('macos-mic-mode-row').hidden = !macosSupported;
  setText('macos-mic-mode-label', macosSupported ? `Aktueller Modus: ${state.macos_microphone_mode || 'standard'}` : '');
  if ($('settings-open')) $('settings-open').hidden = !capability('runtimeSettings', true);
  if ($('setup-open')) $('setup-open').hidden = !mobileShell();
}

function renderLockout() {
  setControls('#route-editor input,#route-editor button,#route-channel-input,#route-add-listen,#route-add-tx', allowed('allow_channels'), 'Kanäle vom Admin gesperrt');
  setControls('#route-editor [data-route-gain],#talker-gain-editor input,#talker-gain-editor button,#talker-id-input,#talker-gain-input,#talker-add', allowed('allow_volumes'), 'Lautstärken vom Admin gesperrt');
  setControl('codec-input', allowed('allow_codec'));
  setControl('opus-profile-input', allowed('allow_codec'));
  setControl('talk-mode-input', allowed('allow_talk_mode'));
  setControl('priority-input', allowed('allow_priority'));
  setControls('#ifb-enabled,#ifb-channel-input,#ifb-add-program,#ifb-add-interrupt,#ifb-duck-gain,#ifb-editor input,#ifb-editor button', allowed('allow_ifb'), 'IFB vom Admin gesperrt');
  setControl('save-config', locks().allow_local_api !== false);
}

function openModal(id) {
  const el = $(id);
  if (el) el.hidden = false;
}

function closeModal(id) {
  const el = $(id);
  if (el) el.hidden = true;
}

function updateOpusProfileVisibility() {
  const field = $('opus-profile-field');
  const input = $('codec-input');
  if (field && input) field.hidden = input.value !== 'opus';
}

function mobileShell() {
  return capability('setup', false) || sessionStorage.getItem('intercom-mobile-shell') === '1';
}

function openSetup() {
  if (clientApi?.setup) {
    clientApi.setup();
  } else if (mobileShell() && history.length > 1) {
    history.back();
  }
}

function bindEvents() {
  $('on-air')?.addEventListener('click', onAirPress);
  $('stats-open')?.addEventListener('click', () => openModal('stats-modal'));
  $('stats-close')?.addEventListener('click', () => closeModal('stats-modal'));
  $('settings-open')?.addEventListener('click', () => {
    openModal('settings-modal');
    if (!dirty && state) fillForms();
    renderLockout();
  });
  $('settings-close')?.addEventListener('click', () => closeModal('settings-modal'));
  $('channel-settings-close')?.addEventListener('click', () => closeModal('channel-settings-modal'));
  $('channel-settings-save')?.addEventListener('click', event => {
    event.preventDefault();
    saveChannelSettings().catch(err => message(String(err), 'error'));
  });
  $('channel-settings-remove')?.addEventListener('click', event => {
    event.preventDefault();
    removeSelectedChannel().catch(err => message(String(err), 'error'));
  });
  $('setup-open')?.addEventListener('click', openSetup);
  $('channel-view-toggle')?.addEventListener('click', () => {
    setShowAllChannels(!showAllChannels);
  });
  $('show-all-channels')?.addEventListener('change', () => {
    setShowAllChannels(!!$('show-all-channels')?.checked);
  });
  document.querySelectorAll('#settings-form input,#settings-form select').forEach(el => {
    el.addEventListener('input', () => {
      dirty = true;
    });
  });
  document.querySelectorAll('#mic-gain-input,#speaker-gain-input').forEach(el => el.addEventListener('input', showGainValues));
  $('codec-input')?.addEventListener('change', updateOpusProfileVisibility);
  $('ifb-duck-gain')?.addEventListener('input', () => {
    ensureDraft().ifb.duck_gain = Number($('ifb-duck-gain').value);
    showIfbDuckGain();
    markDirty();
  });
  $('route-add-listen')?.addEventListener('click', event => {
    event.preventDefault();
    addChannelTo(ensureDraft().listen, $('route-channel-input').value);
    $('route-channel-input').value = '';
    renderConfigEditor();
  });
  $('route-add-tx')?.addEventListener('click', event => {
    event.preventDefault();
    addChannelTo(ensureDraft().tx, $('route-channel-input').value);
    $('route-channel-input').value = '';
    renderConfigEditor();
  });
  $('talker-add')?.addEventListener('click', event => {
    event.preventDefault();
    const id = Number($('talker-id-input').value);
    if (Number.isInteger(id) && id > 0) {
      ensureDraft().talker_vol[id] = Number($('talker-gain-input').value);
      $('talker-id-input').value = '';
      $('talker-gain-input').value = '1';
      markDirty();
      renderTalkerGainEditor();
    }
  });
  $('ifb-add-program')?.addEventListener('click', event => {
    event.preventDefault();
    addChannelTo(ensureDraft().ifb.program, $('ifb-channel-input').value);
    $('ifb-channel-input').value = '';
    renderIfbEditor();
  });
  $('ifb-add-interrupt')?.addEventListener('click', event => {
    event.preventDefault();
    addChannelTo(ensureDraft().ifb.interrupt, $('ifb-channel-input').value);
    $('ifb-channel-input').value = '';
    renderIfbEditor();
  });
  $('ifb-enabled')?.addEventListener('change', () => {
    ensureDraft().ifb.enabled = $('ifb-enabled').checked;
    markDirty();
  });
  $('save-config')?.addEventListener('click', event => {
    event.preventDefault();
    saveConfig();
  });
  $('save-gain')?.addEventListener('click', event => {
    event.preventDefault();
    saveGain();
  });
  $('macos-mic-mode-open')?.addEventListener('click', event => {
    event.preventDefault();
    sendAction('/macos/microphone-modes', { method: 'POST' }, false);
  });
  $('mute')?.addEventListener('click', () => {
    const muted = state?.talk_mode === 'muted';
    if (state) state.talk_mode = muted ? 'ptt' : 'muted';
    renderTalkControls();
    renderStatus();
    sendAction(muted ? '/unmute' : '/mute', { method: 'POST' });
  });
  const talk = $('talk');
  if (talk) {
    bindPressHold(talk, regularTalkPress, regularTalkRelease);
  }
  window.addEventListener('pointerdown', markUserInteracting, { capture: true, passive: true });
  window.addEventListener('pointerup', markUserIdleSoon, { capture: true, passive: true });
  window.addEventListener('pointercancel', markUserIdleSoon, { capture: true, passive: true });
  window.addEventListener('touchstart', markUserInteracting, { capture: true, passive: true });
  window.addEventListener('touchend', markUserIdleSoon, { capture: true, passive: true });
  window.addEventListener('touchcancel', markUserIdleSoon, { capture: true, passive: true });
  window.addEventListener('resize', syncDockPadding);
  if (window.ResizeObserver) {
    new ResizeObserver(syncDockPadding).observe(document.querySelector('.bottom-dock'));
  }
}

// Talk button: hold = push-to-talk, double-tap = latch (talk mode "open"),
// tap while latched = unlatch (back to push-to-talk).
const TALK_SHORT_TAP_MS = 250;
const TALK_DOUBLE_TAP_MS = 400;
let talkPressStartedAt = 0;
let lastShortTalkTapAt = 0;

function setTalkMode(mode) {
  if (!state || !allowed('allow_talk_mode')) return;
  state.talk_mode = mode;
  render();
  sendAction('/talk-mode', { method: 'POST', body: JSON.stringify({ mode }) });
}

function regularTalkPress() {
  if (state?.talk_mode === 'open') {
    lastShortTalkTapAt = 0;
    setTalkMode('ptt');
    return;
  }
  if (regularTalkDown || state?.talk_mode !== 'ptt') return;
  regularTalkDown = true;
  talkPressStartedAt = monotonicNow();
  renderTalkControls();
  sendAction('/talk/down', { method: 'POST' }, false);
}

function regularTalkRelease() {
  if (!regularTalkDown) return;
  regularTalkDown = false;
  renderTalkControls();
  sendAction('/talk/up', { method: 'POST' });
  const now = monotonicNow();
  if (now - talkPressStartedAt > TALK_SHORT_TAP_MS) {
    lastShortTalkTapAt = 0;
  } else if (now - lastShortTalkTapAt < TALK_DOUBLE_TAP_MS) {
    lastShortTalkTapAt = 0;
    setTalkMode('open');
  } else {
    lastShortTalkTapAt = now;
  }
}

bindEvents();
pollRefresh();
// Nobody is looking at a hidden page, so it does not cost any battery.
setInterval(() => {
  if (!document.hidden) pollRefresh();
}, REFRESH_INTERVAL_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pollRefresh();
});
