//! GreenLine Stream Deck+ bridge.
//!
//! Runs next to the Pi client and drives it through its local API:
//! - 8 keys = talk keys in the admin tile order: hold to talk, double-tap to
//!   latch, tap a latched key to close it. A call on the own channel lights
//!   the caller's key yellow (blinking while they speak); holding it replies.
//!   A station with an on-air line has ON AIR at the lower right: one press on,
//!   one press off.
//! - 4 encoders = listen level of the upper key row; a push moves one to the
//!   key below until it is pushed again or left alone for ten seconds.
//! - touch strip = names and levels for the encoders, tap a segment = listen
//!   on/off; swipe for the channels without a talk key.

mod api;
mod logic;
mod render;

use std::collections::{HashMap, HashSet};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::Context;
use clap::Parser;
use elgato_streamdeck::images::ImageRect;
use elgato_streamdeck::info::Kind;
use elgato_streamdeck::{DeviceStateUpdate, StreamDeck};
use serde_json::Value;
use tracing_subscriber::EnvFilter;

use api::{config_body, ClientState, LocalApi};
use logic::{Action, Dials, Gain, KeyGesture, KeySlot};
use render::{KeyLook, SegmentLook, StripLook};

#[derive(Debug, Parser)]
struct Args {
    /// Local API of the Pi client.
    #[arg(long, default_value = "http://127.0.0.1:41001")]
    local_api: String,
    #[arg(long, env = "INTERCOM_LOCAL_API_TOKEN")]
    local_api_token: Option<String>,
    /// Key and strip brightness in percent.
    #[arg(long, default_value_t = 60)]
    brightness: u8,
    /// How often the client state is polled.
    #[arg(long, default_value_t = 250)]
    poll_ms: u64,
}

/// Local changes win over a stale poll for this long.
const OVERRIDE_TTL: Duration = Duration::from_millis(1500);
/// Encoder turns are collected and sent once per this interval.
const CONFIG_DEBOUNCE: Duration = Duration::from_millis(150);
const BLINK: u128 = 400;

enum Command {
    Post(String),
    PutConfig(Value),
}

#[derive(Default)]
struct Shared {
    state: Option<(ClientState, Value)>,
    error: Option<String>,
}

fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("deck=info".parse()?))
        .init();
    let args = Args::parse();
    let api = LocalApi::parse(&args.local_api, args.local_api_token.clone())?;
    let shared = Arc::new(Mutex::new(Shared::default()));

    {
        let api = api.clone();
        let shared = shared.clone();
        let poll = Duration::from_millis(args.poll_ms.max(50));
        thread::spawn(move || loop {
            let result = api.get_state();
            {
                let mut shared = shared.lock().unwrap();
                match result {
                    Ok(state) => {
                        shared.state = Some(state);
                        shared.error = None;
                    }
                    Err(err) => shared.error = Some(format!("{err:#}")),
                }
            }
            thread::sleep(poll);
        });
    }

    // One sender thread keeps actions in order: an "up" never overtakes
    // its "down".
    let (commands, rx) = mpsc::channel::<Command>();
    {
        let api = api.clone();
        thread::spawn(move || {
            for command in rx {
                let result = match &command {
                    Command::Post(path) => api.post(path),
                    Command::PutConfig(body) => api.put_json("/config", body),
                };
                if let Err(err) = result {
                    tracing::warn!("local API: {err:#}");
                }
            }
        });
    }

    loop {
        if let Err(err) = run_deck(&args, &shared, &commands) {
            tracing::warn!("stream deck: {err:#}; retrying in 2 s");
        }
        thread::sleep(Duration::from_secs(2));
    }
}

fn run_deck(args: &Args, shared: &Mutex<Shared>, commands: &Sender<Command>) -> anyhow::Result<()> {
    let hid = elgato_streamdeck::new_hidapi().context("open HID")?;
    let devices = elgato_streamdeck::list_devices(&hid);
    let (kind, serial) = devices
        .iter()
        .find(|(kind, _)| *kind == Kind::Plus)
        .or_else(|| devices.first())
        .cloned()
        .context("no Stream Deck found (USB connected? udev rule installed?)")?;
    if kind != Kind::Plus {
        tracing::warn!("{kind:?} found; this bridge is laid out for the Stream Deck+");
    }
    // The reader API needs an Arc; the device is only used from this thread.
    #[allow(clippy::arc_with_non_send_sync)]
    let deck = Arc::new(StreamDeck::connect(&hid, kind, &serial).context("connect Stream Deck")?);
    tracing::info!(?kind, serial, "Stream Deck connected");
    deck.set_brightness(args.brightness.min(100))?;
    deck.clear_all_button_images()?;
    let reader = deck.get_reader();
    let started = Instant::now();
    let mut ui = Ui::default();

    loop {
        let updates = reader.read(Some(Duration::from_millis(40)))?;
        let (mut snapshot, error) = {
            let shared = shared.lock().unwrap();
            (shared.state.clone(), shared.error.clone())
        };
        let now = Instant::now();
        if error.is_some() {
            // Nobody knows whether the microphone is still on air.
            if let Some((state, _)) = &mut snapshot {
                state.on_air = false;
                state.on_air_live = false;
            }
        }
        if let Some((state, raw)) = &snapshot {
            ui.dials.expire(state, now);
            for update in updates {
                // Fresh for every event, so that no step of a fast turn is lost.
                let view = ui.view(state, now);
                ui.handle(update, &view, raw, now, commands);
            }
        }
        ui.flush_config(now, commands);
        let view = snapshot.as_ref().map(|(state, _)| ui.view(state, now));
        ui.render(&deck, kind, view.as_ref(), error.as_deref(), now, started)?;
    }
}

#[derive(Default)]
struct Ui {
    gestures: HashMap<u16, KeyGesture>,
    held: HashSet<u16>,
    released: HashMap<u16, Instant>,
    latched: HashMap<u16, (bool, Instant)>,
    listen: Option<(Vec<u16>, Instant)>,
    switched_off: HashSet<u16>,
    /// What the last ON AIR press asked for.
    on_air: Option<(bool, Instant)>,
    gains: HashMap<Gain, (f32, Instant)>,
    pressed_slots: HashMap<u8, KeySlot>,
    key_page: usize,
    dials: Dials,
    last_twist: HashMap<u8, Instant>,
    pending_config: Option<(Value, Instant)>,
    last_keys: Vec<Option<KeyLook>>,
    last_strip: Option<StripLook>,
}

impl Ui {
    /// The polled state with this deck's own recent changes laid over it.
    fn view(&self, state: &ClientState, now: Instant) -> ClientState {
        let fresh = |at: &Instant| now.saturating_duration_since(*at) < OVERRIDE_TTL;
        let mut view = state.clone();
        // Channels the server no longer has stay away.
        view.switched_off = self
            .switched_off
            .iter()
            .copied()
            .filter(|ch| view.channel_rosters.iter().any(|r| r.channel_id == *ch))
            .collect();
        for (channel, (latched, at)) in &self.latched {
            if fresh(at) {
                view.latched_channels.retain(|ch| ch != channel);
                if *latched {
                    view.latched_channels.push(*channel);
                }
            }
        }
        if let Some((listen, at)) = &self.listen {
            if fresh(at) {
                view.listen = listen.clone();
            }
        }
        for (target, (gain, at)) in &self.gains {
            if fresh(at) {
                match *target {
                    Gain::Talker(user) => view.talker_vol.insert(user, *gain),
                    Gain::Channel(channel) => view.vol.insert(channel, *gain),
                };
            }
        }
        view
    }

    fn released_recently(&self, now: Instant) -> HashSet<u16> {
        self.released
            .iter()
            .filter(|(ch, at)| {
                now.saturating_duration_since(**at) < OVERRIDE_TTL && !self.held.contains(ch)
            })
            .map(|(ch, _)| *ch)
            .collect()
    }

    fn handle(
        &mut self,
        update: DeviceStateUpdate,
        view: &ClientState,
        raw: &Value,
        now: Instant,
        commands: &Sender<Command>,
    ) {
        match update {
            DeviceStateUpdate::ButtonDown(key) => {
                let slots = logic::station_keys(view, self.key_page);
                match slots.get(key as usize).copied().unwrap_or(KeySlot::Empty) {
                    KeySlot::Channel(channel) if !logic::muted(view) => {
                        let latched = view.latched_channels.contains(&channel);
                        let actions = self
                            .gestures
                            .entry(channel)
                            .or_default()
                            .press(now, latched);
                        // A toggle on press always closes a latched key.
                        self.apply(channel, &actions, false, now, commands);
                        self.pressed_slots.insert(key, KeySlot::Channel(channel));
                    }
                    KeySlot::NextPage { page, pages } => {
                        self.key_page = (page + 1) % pages;
                        self.dials.reset();
                    }
                    KeySlot::OnAir => self.press_on_air(view, now, commands),
                    _ => {}
                }
            }
            DeviceStateUpdate::ButtonUp(key) => {
                if let Some(KeySlot::Channel(channel)) = self.pressed_slots.remove(&key) {
                    let actions = self.gestures.entry(channel).or_default().release(now);
                    // A toggle on release is the double tap: latch.
                    self.apply(channel, &actions, true, now, commands);
                }
            }
            DeviceStateUpdate::EncoderTwist(encoder, detents) => {
                self.dials.touch(encoder as usize, now);
                let fast = self
                    .last_twist
                    .insert(encoder, now)
                    .is_some_and(|last| now.saturating_duration_since(last) < logic::FAST_TURN);
                if let Some(channel) = self.encoder_channel(view, encoder) {
                    let db = logic::gain_to_db(logic::volume(view, channel));
                    let gain = logic::db_to_gain(logic::step_db(db, detents, fast));
                    for target in logic::gains(view, channel) {
                        self.gains.insert(target, (gain, now));
                    }
                    self.queue_config(view, raw, now);
                }
            }
            DeviceStateUpdate::EncoderDown(encoder) => {
                self.dials.push(view, self.key_page, encoder as usize, now);
            }
            DeviceStateUpdate::TouchScreenPress(x, _) => {
                self.dials.touch((x / 200) as usize, now);
                if let Some(channel) = self.encoder_channel(view, (x / 200) as u8) {
                    self.toggle_listen(view, raw, channel, now);
                }
            }
            DeviceStateUpdate::TouchScreenSwipe((from, _), (to, _)) => {
                self.dials.swipe(view, to < from, now);
            }
            _ => {}
        }
    }

    fn apply(
        &mut self,
        channel: u16,
        actions: &[Action],
        latch: bool,
        now: Instant,
        commands: &Sender<Command>,
    ) {
        for action in actions {
            match action {
                Action::Down => {
                    self.held.insert(channel);
                    self.released.remove(&channel);
                }
                Action::Up => {
                    self.held.remove(&channel);
                    self.released.insert(channel, now);
                }
                Action::Toggle => {
                    self.latched.insert(channel, (latch, now));
                }
            }
            let _ = commands.send(Command::Post(format!(
                "/channels/{channel}/{}",
                action.path()
            )));
        }
    }

    /// The next press counts from the last one, even if the poll has not shown
    /// its result yet.
    fn press_on_air(&mut self, view: &ClientState, now: Instant, commands: &Sender<Command>) {
        let pressed = match self.on_air {
            Some((on, at)) if now.saturating_duration_since(at) < OVERRIDE_TTL => on,
            _ => view.on_air,
        };
        if !pressed && logic::muted(view) {
            return;
        }
        self.on_air = Some((!pressed, now));
        let path = if pressed { "/on-air/off" } else { "/on-air/on" };
        let _ = commands.send(Command::Post(path.into()));
    }

    fn encoder_channel(&self, view: &ClientState, encoder: u8) -> Option<u16> {
        self.dials.channel(view, self.key_page, encoder as usize)
    }

    fn toggle_listen(&mut self, view: &ClientState, raw: &Value, channel: u16, now: Instant) {
        if view.own_channel == Some(channel) {
            return; // the own channel is always listened
        }
        let mut listen = view.listen.clone();
        if let Some(index) = listen.iter().position(|ch| *ch == channel) {
            if logic::is_program(view, channel) {
                return; // no stray touch may cut the program; the dial still can
            }
            listen.remove(index);
            self.switched_off.insert(channel);
        } else {
            listen.push(channel);
            listen.sort_unstable();
        }
        self.listen = Some((listen, now));
        let view = self.view(view, now);
        self.queue_config(&view, raw, now);
    }

    fn queue_config(&mut self, view: &ClientState, raw: &Value, now: Instant) {
        let view = self.view(view, now);
        let at = self.pending_config.as_ref().map_or(now, |(_, at)| *at);
        self.pending_config = Some((
            config_body(raw, &view.listen, &view.vol, &view.talker_vol),
            at,
        ));
    }

    fn flush_config(&mut self, now: Instant, commands: &Sender<Command>) {
        if let Some((_, at)) = &self.pending_config {
            if now.saturating_duration_since(*at) >= CONFIG_DEBOUNCE {
                let (body, _) = self.pending_config.take().expect("checked");
                let _ = commands.send(Command::PutConfig(body));
            }
        }
    }

    fn render(
        &mut self,
        deck: &StreamDeck,
        kind: Kind,
        view: Option<&ClientState>,
        error: Option<&str>,
        now: Instant,
        started: Instant,
    ) -> anyhow::Result<()> {
        let keys = kind.key_count() as usize;
        self.last_keys.resize(keys, None);
        let blink_on =
            (now.saturating_duration_since(started).as_millis() / BLINK).is_multiple_of(2);
        let mut changed = false;
        for (index, look) in self
            .key_looks(view, keys, blink_on, now)
            .into_iter()
            .enumerate()
        {
            if self.last_keys[index].as_ref() != Some(&look) {
                deck.set_button_image(index as u8, render::key_image(&look))?;
                self.last_keys[index] = Some(look);
                changed = true;
            }
        }
        if changed {
            deck.flush()?;
        }
        if kind.lcd_strip_size().is_some() {
            let strip = self.strip_look(view, error);
            if self.last_strip.as_ref() != Some(&strip) {
                let rect = ImageRect::from_image(render::strip_image(&strip))?;
                deck.write_lcd(0, 0, &rect)?;
                self.last_strip = Some(strip);
            }
        }
        Ok(())
    }

    fn key_looks(
        &self,
        view: Option<&ClientState>,
        keys: usize,
        blink_on: bool,
        now: Instant,
    ) -> Vec<KeyLook> {
        let blank = |title: &str, sub: &str| KeyLook {
            title: title.into(),
            sub: sub.into(),
            bg: render::BG_EMPTY,
            fg: render::MUTED_TEXT,
            border: None,
        };
        let Some(view) = view else {
            let mut looks = vec![blank("GreenLine", "offline")];
            looks.resize(keys, blank("", ""));
            return looks;
        };
        let active = logic::active_talk(view, &self.held, &self.released_recently(now));
        let calls = logic::call_routing(view);
        let muted = logic::muted(view);
        let mut looks: Vec<KeyLook> = logic::station_keys(view, self.key_page)
            .into_iter()
            .map(|slot| match slot {
                KeySlot::Channel(channel) => {
                    let title = logic::channel_name(view, channel);
                    let latched = view.latched_channels.contains(&channel);
                    if active.contains(&channel) {
                        KeyLook {
                            title,
                            sub: if latched { "GERASTET" } else { "SPRICHT" }.into(),
                            bg: render::LIVE,
                            fg: render::WHITE,
                            border: None,
                        }
                    } else if let Some(callers) = calls.by_key.get(&channel) {
                        let speaking = callers.iter().any(|m| m.transmitting);
                        let names: Vec<String> = callers.iter().map(logic::member_name).collect();
                        KeyLook {
                            title,
                            sub: format!("> {}", names.join(", ")),
                            bg: if speaking && !blink_on {
                                render::CALL_DIM
                            } else {
                                render::CALL
                            },
                            fg: render::INK,
                            border: None,
                        }
                    } else {
                        KeyLook {
                            title,
                            sub: if muted { "stumm".into() } else { String::new() },
                            bg: render::BG,
                            fg: if muted {
                                render::MUTED_TEXT
                            } else {
                                render::WHITE
                            },
                            border: None,
                        }
                    }
                }
                KeySlot::NextPage { page, pages } => {
                    blank("mehr", &format!("{}/{} >", page + 1, pages))
                }
                // Red only as reported by the server, never on the press alone.
                KeySlot::OnAir => {
                    let live = view.on_air_live && active.is_empty();
                    let (sub, bg, fg, border) = if live {
                        (
                            "AUF SENDUNG",
                            render::LIVE,
                            render::WHITE,
                            Some(render::WHITE),
                        )
                    } else if view.on_air {
                        (
                            "unterbrochen",
                            render::BG,
                            render::WHITE,
                            Some(render::LIVE),
                        )
                    } else if muted {
                        ("stumm", render::BG_EMPTY, render::MUTED_TEXT, None)
                    } else {
                        ("aus", render::BG_EMPTY, render::WHITE, None)
                    };
                    KeyLook {
                        title: "ON AIR".into(),
                        sub: sub.into(),
                        bg,
                        fg,
                        border,
                    }
                }
                KeySlot::Empty => blank("", ""),
            })
            .collect();
        looks.resize(keys, blank("", ""));
        looks
    }

    fn strip_look(&self, view: Option<&ClientState>, error: Option<&str>) -> StripLook {
        let Some(view) = view else {
            return StripLook {
                segments: vec![None; logic::ENCODERS],
                page: String::new(),
                banner: Some(format!(
                    "Keine Verbindung zum Pi-Client{}",
                    error.map(|e| format!(": {e}")).unwrap_or_default()
                )),
            };
        };
        let pages = Dials::pages(view);
        let calls = logic::call_routing(view);
        let segments = (0..logic::ENCODERS)
            .map(|dial| {
                self.dials
                    .channel(view, self.key_page, dial)
                    .map(|channel| {
                        let own = view.own_channel == Some(channel);
                        let listening = own || view.listen.contains(&channel);
                        let reachable = !listening && logic::calls_reach_me(view, channel);
                        let incoming = if own {
                            calls.unmapped.clone()
                        } else {
                            logic::talkers(view, channel)
                        };
                        let state = if let Some(first) = incoming.first() {
                            format!("> {}", logic::member_name(first))
                        } else if own {
                            "eigener Kanal".into()
                        } else if listening {
                            "hören".into()
                        } else if reachable {
                            String::new()
                        } else {
                            "nicht mitgehört".into()
                        };
                        SegmentLook {
                            name: logic::channel_name(view, channel),
                            state,
                            listening,
                            reachable,
                            lower: self.dials.is_lower(dial),
                            own,
                            incoming: !incoming.is_empty(),
                            db: logic::gain_to_db(logic::volume(view, channel)),
                        }
                    })
            })
            .collect();
        let banner = (!calls.unmapped.is_empty()).then(|| {
            let names: Vec<String> = calls.unmapped.iter().map(logic::member_name).collect();
            format!("> {} ruft auf Deinem eigenen Kanal", names.join(", "))
        });
        StripLook {
            segments,
            page: if pages > 1 {
                format!("{}/{}", self.dials.page() + 1, pages)
            } else {
                String::new()
            },
            banner,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Tapping the program line on the touch strip and tapping it again.
    #[test]
    fn tapping_the_strip_twice_brings_a_channel_back() {
        let raw = json!({
            "user_id": 12, "own_channel": 12, "tx": [1], "listen": [12, 17],
            "channel_rosters": [{ "channel_id": 17, "members": [] }],
        });
        let mut state: ClientState = serde_json::from_value(raw.clone()).unwrap();
        let (commands, _rx) = mpsc::channel();
        let mut ui = Ui::default();
        let now = Instant::now();
        ui.dials.swipe(&state, true, now);
        let mut tap = |state: &ClientState, at: Instant| {
            let view = ui.view(state, at);
            let dial = (0..4)
                .find(|dial| ui.encoder_channel(&view, *dial) == Some(17))
                .expect("17 has a dial");
            let update = DeviceStateUpdate::TouchScreenPress(u16::from(dial) * 200 + 50, 50);
            ui.handle(update, &view, &raw, at, &commands);
            ui.view(state, at).listen
        };
        assert_eq!(tap(&state, now), vec![12]);
        // The client has taken it over by the second tap.
        state.listen = vec![12];
        assert_eq!(tap(&state, now + Duration::from_secs(3)), vec![12, 17]);
        // The program can be switched on, but not off.
        state.ifb.enabled = true;
        state.ifb.program = vec![17];
        assert_eq!(tap(&state, now + Duration::from_secs(6)), vec![12, 17]);
        state.listen = vec![12, 17];
        assert_eq!(tap(&state, now + Duration::from_secs(9)), vec![12, 17]);
    }
}
