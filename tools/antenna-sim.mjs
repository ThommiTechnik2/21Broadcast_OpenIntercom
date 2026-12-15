#!/usr/bin/env node
// Simulierte Antennen fuer den Admin-Test ohne Hardware. Braucht Node 22+.
//   node tools/antenna-sim.mjs --count 3
// Tasten: 1-9 Antenne waehlen, f Funkstoerung an/aus, o offline/online, q Ende
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    server: { type: 'string', default: 'ws://127.0.0.1:40001' },
    count: { type: 'string', default: '3' },
  },
});
const count = Math.min(9, Math.max(1, Number(values.count) || 1));
const started = Date.now();

const antennas = Array.from({ length: count }, (_, index) => ({
  uid: `sim-antenna-${index + 1}`,
  ip: `192.0.2.${11 + index}`, // Adressbereich fuer Dokumentation, nie echt
  beltpacks: (index * 2 + 1) % 5,
  fault: false,
  off: false,
  ws: null,
  line: 'startet',
}));
let selected = 0;

function report(antenna) {
  return {
    type: 'antenna_status',
    report: {
      antenna_uid: antenna.uid,
      firmware: 'sim-0.1.0',
      uptime_s: Math.round((Date.now() - started) / 1000),
      ip: antenna.ip,
      radio: antenna.fault
        ? { state: 'fault' }
        : { state: 'ok', last_rx_ms: 10, temperature_c: 38 + Math.random() * 4 },
      beltpacks: antenna.fault ? [] : Array.from({ length: antenna.beltpacks }, (_, n) => ({
        client_uid: `sim-beltpack-${antenna.uid.at(-1)}${n + 1}`,
        rssi_dbm: -50 - Math.round(Math.random() * 20),
        loss_percent: Math.random(),
      })),
    },
  };
}

function displayText(antenna, reply) {
  if (reply.type === 'error') return `FEHLER: ${reply.message}`;
  if (reply.type !== 'antenna') return `unerwartete Antwort: ${reply.type}`;
  const status = reply.enrollment === 'pending' ? 'NICHT FREIGEGEBEN'
    : reply.enrollment === 'rejected' ? 'ABGELEHNT'
      : antenna.fault ? 'FUNKSTÖRUNG' : 'VERBUNDEN';
  const name = reply.name || antenna.uid;
  const place = reply.location ? ` (${reply.location})` : '';
  return `${name}${place}: ${status}${reply.identify ? '  *** BLINKT ***' : ''}`;
}

function tick(antenna) {
  if (antenna.off) return;
  if (antenna.ws?.readyState === WebSocket.OPEN) {
    antenna.ws.send(JSON.stringify(report(antenna)));
    return;
  }
  if (antenna.ws?.readyState === WebSocket.CONNECTING) return;
  const ws = new WebSocket(values.server);
  antenna.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify(report(antenna)));
  ws.onmessage = (event) => { antenna.line = displayText(antenna, JSON.parse(event.data)); draw(); };
  ws.onerror = () => {};
  ws.onclose = () => {
    if (antenna.ws !== ws) return;
    antenna.ws = null;
    antenna.line = antenna.off ? 'ausgeschaltet' : `KEIN SERVER (${values.server})`;
    draw();
  };
}

let lastPlain = '';
function draw() {
  const lines = antennas.map((antenna, index) => `${index === selected ? '>' : ' '} ${index + 1}  ${antenna.line}`);
  if (!process.stdout.isTTY) {
    const text = lines.join('\n');
    if (text !== lastPlain) console.log(text + '\n');
    lastPlain = text;
    return;
  }
  process.stdout.write(`\x1b[2J\x1b[HGreenLine Antennen-Simulation\n\n${lines.join('\n')}\n\n1-${count} wählen   f Funkstörung   o offline/online   q Ende\n`);
}

if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.on('data', (data) => {
    const key = data.toString();
    const antenna = antennas[selected];
    if (key === 'q' || key === '\u0003') {
      process.stdin.setRawMode(false);
      process.exit(0);
    }
    if (key >= '1' && key <= String(count)) selected = Number(key) - 1;
    if (key === 'f') { antenna.fault = !antenna.fault; tick(antenna); }
    if (key === 'o') {
      antenna.off = !antenna.off;
      if (antenna.off) { antenna.line = 'ausgeschaltet'; antenna.ws?.close(); } else tick(antenna);
    }
    draw();
  });
}

antennas.forEach(tick);
setInterval(() => antennas.forEach(tick), 2000);
