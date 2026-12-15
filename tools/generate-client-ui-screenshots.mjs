#!/usr/bin/env node

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import {
  access,
  copyFile,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile
} from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const tmp = path.join(tmpdir(), `intercom-client-ui-shots-${process.pid}`);
const outDir = path.join(root, 'docs/assets/client-ui');

const chromeCandidates = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  'google-chrome',
  'chromium',
  'chromium-browser'
].filter(Boolean);

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function isFilePath(candidate) {
  return path.isAbsolute(candidate) || candidate.includes('/') || candidate.includes('\\');
}

async function canRun(candidate) {
  return new Promise(resolve => {
    const child = spawn(candidate, ['--version'], { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('exit', code => resolve(code === 0));
  });
}

async function findChrome() {
  for (const candidate of chromeCandidates) {
    if (isFilePath(candidate) && !(await exists(candidate))) {
      continue;
    }
    if (await canRun(candidate)) {
      return candidate;
    }
  }
  throw new Error('Chrome or Chromium was not found. Set CHROME_BIN to a headless-capable browser.');
}

function json(value) {
  return JSON.stringify(value, null, 2);
}

// Channels of the sample show. `own` is the own channel of the station shown;
// `callers` hold their talk key to it.
function sampleRosters(own, ownName, callers = []) {
  const member = (user_id, name, own_channel, active = false) => ({
    user_id, name, present: true, transmitting: active, keyed: active, own_channel, talks_to: [own]
  });
  const rosters = [
    { channel_id: 1, name: 'Programm', members: [] },
    { channel_id: 2, name: 'Bildtechnik', members: [member(20, 'Bildtechnik', 2)] },
    { channel_id: 3, name: 'Kameras', members: [member(22, 'Kamera 1', 5, true)] },
    { channel_id: 4, name: 'Regie', members: [member(10, 'Regie', 4)] },
    { channel_id: 5, name: 'Kamera 1', members: [member(22, 'Kamera 1', 5)] },
    { channel_id: 6, name: 'PA', members: [] }
  ].filter(roster => roster.channel_id !== own);
  return [...rosters, {
    channel_id: own,
    name: ownName,
    members: callers.map(([id, name, channel]) => member(id, name, channel, true))
  }];
}

function baseClientState(overrides = {}) {
  return {
    build: {
      version: '2026.5.4',
      release_tag: 'v2026.5.4',
      git_sha: 'docs',
      build_timestamp: '2026-05-06T00:00:00Z',
      dirty: false
    },
    server_connection: 'connected',
    user_id: 10,
    client_uid: 'docs-client',
    name: 'Regie',
    listen: [1, 3, 4],
    tx: [2, 3, 5],
    own_channel: 4,
    channel_order: [3, 4, 2, 5, 1, 6],
    keyed_channels: [],
    latched_channels: [],
    vol: { 1: 0.4, 2: 1.0, 4: 1.0 },
    talker_vol: {},
    codec: 'pcm48',
    opus_profile: 'speech_48_high',
    talk_mode: 'ptt',
    regular_talk_active: false,
    priority: true,
    priority_channels: [4],
    processing: { preset: 'voice', engine: 'built_in', pipeline: [] },
    channel_rosters: sampleRosters(4, 'Regie', [[20, 'Bildtechnik', 2]]),
    emergency: null,
    supported_codecs: ['pcm16', 'pcm24', 'pcm48', 'opus'],
    buttons: [
      {
        id: '1',
        label: 'Regie',
        color: '#215fd1',
        mode: 'momentary',
        actions: [{ type: 'transmit', channels: [4], users: [] }]
      },
      {
        id: '2',
        label: 'Kameras',
        color: '#137a45',
        mode: 'momentary',
        actions: [{ type: 'transmit', channels: [3], users: [] }]
      },
      {
        id: '3',
        label: 'Programm',
        color: '#6f42c1',
        mode: 'latching',
        actions: [{ type: 'transmit', channels: [1], users: [] }]
      },
      {
        id: '4',
        label: 'PA',
        color: '#b42318',
        mode: 'momentary',
        actions: [{ type: 'transmit', channels: [6], users: [] }]
      },
      {
        id: '5',
        label: 'SloMo',
        color: '#8a5a00',
        mode: 'momentary',
        actions: [{ type: 'alert', targets: [{ kind: 'channel', id: 2 }] }]
      },
      {
        id: '6',
        label: 'Technik',
        color: '#006d77',
        mode: 'momentary',
        actions: [{ type: 'alert', targets: [{ kind: 'user', id: 40 }] }]
      }
    ],
    active_buttons: ['3'],
    active_direct_calls: [
      {
        caller: 20,
        caller_name: 'Bildtechnik',
        target: 10,
        target_name: 'Regie',
        active: true,
        duck: true
      }
    ],
    last_direct_caller: 20,
    direct_call_history: [],
    active_alerts: [
      {
        id: 42,
        sender: 20,
        sender_name: 'Bildtechnik',
        target: { kind: 'user', id: 10 },
        message: 'Bildtechnik ist bereit.',
        active: true,
        acknowledged_by: [],
        created_at_ms: 1710000000000
      }
    ],
    recent_alerts: [],
    advertised_buttons: [],
    ifb: {
      enabled: true,
      program: [1],
      interrupt: [4],
      duck_gain: 0.18
    },
    lockout: {},
    stereo: { enabled: false },
    mic_gain: 1.15,
    speaker_gain: 0.9,
    requested_input_backend: 'auto',
    active_input_backend: 'voice_processing',
    input_backend_note: null,
    macos_microphone_mode: {
      preferred: 'voiceIsolation',
      active: 'voiceIsolation',
      voice_isolation_active: true,
      system_ui_available: true,
      note: null
    },
    playback: {
      available_samples: 1920,
      capacity_samples: 9600,
      underflows: 0,
      overflows: 0
    },
    ...overrides
  };
}

const controlStates = {
  tauri: baseClientState({
    user_id: 10,
    name: 'Regie',
    regular_talk_active: false,
    active_buttons: [],
    active_direct_calls: [],
    ifb: { enabled: false, program: [], interrupt: [], duck_gain: 0.18 }
  }),
  desktop: baseClientState({
    user_id: 11,
    name: 'AL',
    listen: [1, 3, 7],
    tx: [2, 3, 4, 5],
    own_channel: 7,
    channel_rosters: sampleRosters(7, 'AL', [[20, 'Bildtechnik', 2]]),
    ifb: { enabled: true, program: [1], interrupt: [7], duck_gain: 0.18 },
    regular_talk_active: false,
    latched_channels: [4],
    active_buttons: [],
    active_direct_calls: [],
    active_alerts: [],
    last_direct_caller: null
  }),
  pi: baseClientState({
    user_id: 23,
    name: 'Kamera 2',
    listen: [3, 8],
    tx: [3, 4],
    own_channel: 8,
    channel_rosters: sampleRosters(8, 'Kamera 2', [[10, 'Regie', 4]]),
    ifb: { enabled: false, program: [], interrupt: [], duck_gain: 0.18 },
    regular_talk_active: false,
    active_buttons: [],
    active_direct_calls: [],
    active_alerts: [],
    last_direct_caller: null,
    mic_gain: undefined,
    speaker_gain: undefined,
    active_input_backend: 'raw',
    macos_microphone_mode: undefined,
    playback: {
      available_samples: 960,
      capacity_samples: 4800,
      underflows: 1,
      overflows: 0
    }
  })
};

// Leave room for the channel keys on the phone.
controlStates.tauri.buttons = controlStates.tauri.buttons.slice(0, 3);

const mobileSettings = {
  app_title: 'Intercom Suite',
  server_host: '192.0.2.84',
  server: '192.0.2.84:40000',
  control: 'ws://192.0.2.84:40001',
  admin: 'http://192.0.2.84:40002',
  advanced_endpoints: false,
  user_id: null,
  codec: 'opus',
  opus_profile: 'speech_48_high',
  listen_channel: 2,
  tx_channel: 4,
  mic_gain: 1.15,
  speaker_gain: 0.9,
  button_count: 6,
  buttons: [],
  button_keys: [],
  local_ui_bind: '127.0.0.1:41002',
  local_ui_token: null,
  disable_local_ui: false,
  window_mode: 'native',
  ui_open_delay_ms: 750,
  input_transient_suppression: true,
  input_backend: 'auto',
  input_device: null,
  output_device: null,
  server_profiles: [
    {
      id: 'studio',
      name: 'Studio',
      server_host: '192.0.2.84',
      server: '192.0.2.84:40000',
      control: 'ws://192.0.2.84:40001',
      admin: 'http://192.0.2.84:40002',
      auth: 'none',
      discovered: true,
      last_connected_ms: 1710000000000
    },
    {
      id: 'truck',
      name: 'Ü-Wagen',
      server_host: '192.0.2.120',
      server: '192.0.2.120:40000',
      control: 'ws://192.0.2.120:40001',
      admin: 'http://192.0.2.120:40002',
      auth: 'required',
      discovered: false,
      last_connected_ms: null
    }
  ]
};

const bridgeState = {
  config: {
    app_title: 'Intercom Bridge App',
    server_host: '192.0.2.84',
    server: '192.0.2.84:40000',
    control: 'ws://192.0.2.84:40001',
    admin: 'http://192.0.2.84:40002/admin/api/state',
    advanced_endpoints: false,
    bridge_bin: null,
    routes: [
      {
        id: 'program-in',
        name: 'Programmton',
        user_id: 90,
        mode: 'input',
        tx_channels: [1],
        listen_channels: [],
        codec: 'pcm48',
        opus_profile: 'speech_48_high',
        stereo: false,
        input_device: 'BlackHole 2ch',
        output_device: null,
        input_gain: 1,
        output_gain: 1,
        enabled: true,
        note: 'Programmton aus dem Bildmischer'
      },
      {
        id: 'pa-out',
        name: 'PA-Ausgang',
        user_id: 91,
        mode: 'output',
        tx_channels: [],
        listen_channels: [6],
        codec: 'pcm48',
        opus_profile: 'speech_48_high',
        stereo: true,
        input_device: null,
        output_device: 'USB Audio Interface',
        input_gain: 1,
        output_gain: 0.85,
        enabled: true,
        note: 'Ton für die Hallen-PA'
      }
    ]
  },
  bridge_bin: '/Applications/Intercom Suite/bridge',
  routes: [
    { id: 'program-in', running: true, pid: 4242, started_at_ms: 1710000000000, exit: null },
    { id: 'pa-out', running: false, pid: null, started_at_ms: null, exit: null }
  ],
  input_devices: ['Standardeingang des Systems', 'BlackHole 2ch', 'USB Audio Interface'],
  output_devices: ['Standardausgang des Systems', 'USB Audio Interface', 'Kopfhörer'],
  channels: [
    { id: 1, name: 'Programm' },
    { id: 2, name: 'Produktion' },
    { id: 4, name: 'Regie' },
    { id: 6, name: 'PA' }
  ],
  discovery_warnings: []
};

function mobileMockScript() {
  return `window.__TAURI__ = { core: { invoke: async (command) => {
    const settings = ${json(mobileSettings)};
    if (command === 'mobile_load_settings' || command === 'mobile_default_settings') return settings;
    if (command === 'mobile_status') return { phase: 'stopped', running: false, local_ui_url: null, last_error: null };
    if (command === 'mobile_discover_servers') return settings.server_profiles;
    if (command === 'mobile_select_server') return settings;
    if (command === 'mobile_forget_server') return settings;
    if (command === 'mobile_save_settings') return { ok: true };
    return { ok: true };
  } } };`;
}

function settingsMockScript() {
  return `window.__TAURI__ = { core: { invoke: async (command) => {
    const settings = ${json(mobileSettings)};
    if (command === 'load_native_settings' || command === 'default_native_settings') return settings;
    if (command === 'save_native_settings') return { ok: true };
    return settings;
  } } };`;
}

function controlsMockScript() {
  return `(() => {
    const states = ${json(controlStates)};
    function scenario() {
      return new URLSearchParams(window.location.search).get('scenario') || 'tauri';
    }
    window.intercomClientApi = {
      name: 'docs',
      capabilities: {
        setup: scenario() === 'tauri',
        runtimeSettings: scenario() !== 'tauri',
        gain: scenario() !== 'pi',
        macosMicrophoneModes: scenario() === 'desktop'
      },
      request: async (path, opts = {}) => {
        if (path === '/state') return structuredClone(states[scenario()] || states.tauri);
        if (opts.method === 'POST' || opts.method === 'PUT') return { ok: true };
        return { ok: true };
      },
      setup: () => {}
    };
  })();`;
}

function extractRawString(source, name) {
  const match = source.match(new RegExp(`const ${name}: &str = r#\"([\\s\\S]*?)\"#;`));
  if (!match) throw new Error(`Could not extract ${name} from bridge app source.`);
  return match[1];
}

async function prepareHarness() {
  await removeTree(tmp);
  await mkdir(path.join(tmp, 'controls'), { recursive: true });
  await mkdir(path.join(tmp, 'mobile'), { recursive: true });
  await mkdir(path.join(tmp, 'settings'), { recursive: true });
  await mkdir(path.join(tmp, 'bridge'), { recursive: true });
  await mkdir(outDir, { recursive: true });

  const shared = path.join(root, 'clients/shared-ui/talking');
  await copyFile(path.join(shared, 'client-controls.html'), path.join(tmp, 'controls/client-controls.html'));
  await copyFile(path.join(shared, 'client-controls.css'), path.join(tmp, 'controls/client-controls.css'));
  await copyFile(path.join(shared, 'client-controls.js'), path.join(tmp, 'controls/client-controls.js'));
  await writeFile(path.join(tmp, 'controls/client-api.js'), controlsMockScript());

  const appAssets = path.join(root, 'clients/app/tauri-assets');
  const mobileHtml = await readFile(path.join(appAssets, 'mobile.html'), 'utf8');
  await writeFile(
    path.join(tmp, 'mobile/mobile.html'),
    mobileHtml.replace('<script src="mobile.js"></script>', '<script src="mobile-mock.js"></script>\n    <script src="mobile.js"></script>')
  );
  await copyFile(path.join(appAssets, 'mobile.css'), path.join(tmp, 'mobile/mobile.css'));
  await copyFile(path.join(appAssets, 'mobile.js'), path.join(tmp, 'mobile/mobile.js'));
  await writeFile(path.join(tmp, 'mobile/mobile-mock.js'), mobileMockScript());

  const settingsHtml = await readFile(path.join(appAssets, 'settings.html'), 'utf8');
  await writeFile(
    path.join(tmp, 'settings/settings.html'),
    settingsHtml.replace('<script src="settings.js"></script>', '<script src="settings-mock.js"></script>\n    <script src="settings.js"></script>')
  );
  await copyFile(path.join(appAssets, 'mobile.css'), path.join(tmp, 'settings/mobile.css'));
  for (const page of ['mobile', 'settings']) {
    await mkdir(path.join(tmp, page, 'branding'), { recursive: true });
    await copyFile(path.join(appAssets, 'branding/redline-logo.png'), path.join(tmp, page, 'branding/redline-logo.png'));
  }
  await copyFile(path.join(appAssets, 'settings.css'), path.join(tmp, 'settings/settings.css'));
  await copyFile(path.join(appAssets, 'settings.js'), path.join(tmp, 'settings/settings.js'));
  await writeFile(path.join(tmp, 'settings/settings-mock.js'), settingsMockScript());

  const bridgeSource = await readFile(path.join(root, 'clients/bridge-app/src/lib.rs'), 'utf8');
  await writeFile(path.join(tmp, 'bridge/index.html'), extractRawString(bridgeSource, 'INDEX_HTML'));
  await writeFile(path.join(tmp, 'bridge/style.css'), extractRawString(bridgeSource, 'STYLE_CSS'));
  await writeFile(path.join(tmp, 'bridge/app.js'), extractRawString(bridgeSource, 'APP_JS'));
}

async function removeTree(target) {
  try {
    await rm(target, { recursive: true, force: true });
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTEMPTY') throw error;
  }
}

function contentType(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (file.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

async function serveFile(res, file) {
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': contentType(file), 'cache-control': 'no-store' });
    res.end(body);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(String(error.message || error));
  }
}

function startServer() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/api/state') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(json(bridgeState));
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end('{"ok":true}');
      return;
    }

    let file;
    if (url.pathname === '/style.css') file = path.join(tmp, 'bridge/style.css');
    else if (url.pathname === '/app.js') file = path.join(tmp, 'bridge/app.js');
    else if (url.pathname === '/bridge/' || url.pathname === '/bridge') file = path.join(tmp, 'bridge/index.html');
    else {
      const normalized = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
      file = path.join(tmp, normalized);
      if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
    }
    await serveFile(res, file);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function run(command, args, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`${command} timed out after ${timeoutMs}ms\n${stdout}\n${stderr}`));
    }, timeoutMs);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} exited ${code}\n${stdout}\n${stderr}`));
    });
  });
}

async function capture(chrome, url, output, width, height) {
  const profile = path.join(tmp, `chrome-${path.basename(output, '.png')}`);
  await mkdir(profile, { recursive: true });
  await rm(output, { force: true });
  await runUntilScreenshot(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--run-all-compositor-stages-before-draw',
    '--timeout=3000',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    `--screenshot=${output}`,
    url
  ], output, 20000);
  const info = await stat(output);
  if (!info.size) throw new Error(`Chrome wrote an empty screenshot: ${output}`);
}

function runUntilScreenshot(command, args, output, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;

    async function maybeDone() {
      if (settled) return;
      try {
        const info = await stat(output);
        if (info.size > 0) {
          settled = true;
          child.kill('SIGTERM');
          resolve({ stdout, stderr });
        }
      } catch {
        // Screenshot not written yet.
      }
    }

    const poller = setInterval(maybeDone, 250);
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new Error(`${command} timed out after ${timeoutMs}ms\n${stdout}\n${stderr}`));
    }, timeoutMs);

    child.stdout.on('data', chunk => {
      stdout += chunk;
      maybeDone();
    });
    child.stderr.on('data', chunk => {
      stderr += chunk;
      maybeDone();
    });
    child.on('error', error => {
      if (settled) return;
      settled = true;
      clearInterval(poller);
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', async code => {
      clearInterval(poller);
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      try {
        const info = await stat(output);
        if (info.size > 0) {
          resolve({ stdout, stderr });
        } else {
          reject(new Error(`${command} exited ${code} before writing ${output}\n${stdout}\n${stderr}`));
        }
      } catch {
        reject(new Error(`${command} exited ${code} before writing ${output}\n${stdout}\n${stderr}`));
      }
    });
  });
}

async function main() {
  await prepareHarness();
  const chrome = await findChrome();
  const server = await startServer();
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const shots = [
      ['mobile-setup.png', `${base}/mobile/mobile.html`, 500, 844],
      ['tauri-operator-console.png', `${base}/controls/client-controls.html?scenario=tauri`, 500, 844],
      ['native-settings.png', `${base}/settings/settings.html`, 980, 980],
      ['desktop-operator-console.png', `${base}/controls/client-controls.html?scenario=desktop`, 1280, 900],
      ['pi-operator-console.png', `${base}/controls/client-controls.html?scenario=pi`, 900, 760],
      ['bridge-app.png', `${base}/bridge/`, 1280, 900]
    ];
    for (const [name, url, width, height] of shots) {
      const output = path.join(outDir, name);
      await capture(chrome, url, output, width, height);
      console.log(`wrote ${path.relative(root, output)}`);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    await removeTree(tmp);
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
