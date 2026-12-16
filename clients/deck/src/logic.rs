//! Operating rules, mirroring the talk/listen tiles of the shared client UI.

use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use crate::api::{ClientState, Member};

pub const SHORT_TAP: Duration = Duration::from_millis(250);
pub const DOUBLE_TAP: Duration = Duration::from_millis(400);
pub const KEYS: usize = 8;
pub const ENCODERS: usize = 4;
/// A dial left alone this long goes back to the key right above it.
pub const DIAL_RETURN: Duration = Duration::from_secs(10);
/// Same range as the knobs of the client UI; one step below the lowest is off.
pub const DB_MAX: i32 = 6;
pub const DB_MIN: i32 = -40;
pub const DB_OFF: i32 = DB_MIN - 1;
/// Clicks following each other this quickly count as a fast turn.
pub const FAST_TURN: Duration = Duration::from_millis(60);
const FAST_STEP: i32 = 3;

/// Channels sorted by the admin tile order; unlisted ones follow by ID.
pub fn ordered_channels(ids: impl IntoIterator<Item = u16>, order: &[u16]) -> Vec<u16> {
    let mut ids: Vec<u16> = ids
        .into_iter()
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let position: HashMap<u16, usize> = order.iter().enumerate().map(|(i, ch)| (*ch, i)).collect();
    ids.sort_by_key(|ch| (position.get(ch).copied().unwrap_or(usize::MAX), *ch));
    ids
}

/// Talk keys: one per channel the station may talk on.
pub fn talk_channels(state: &ClientState) -> Vec<u16> {
    ordered_channels(state.tx.iter().copied(), &state.channel_order)
}

/// Listen controls: listened or talk channels, the IFB lines and the own
/// channel. A channel switched off here stays, otherwise there would be no way
/// to get the program back. Without an admin order the own channel leads, like in the client UI.
pub fn listen_channels(state: &ClientState) -> Vec<u16> {
    let ids = state
        .listen
        .iter()
        .chain(&state.tx)
        .chain(&state.ifb.program)
        .chain(&state.ifb.interrupt)
        .chain(&state.switched_off)
        .copied()
        .chain(state.own_channel);
    let mut ordered = ordered_channels(ids, &state.channel_order);
    if let (Some(own), true) = (state.own_channel, state.channel_order.is_empty()) {
        ordered.retain(|ch| *ch != own);
        ordered.insert(0, own);
    }
    ordered
}

pub fn channel_name(state: &ClientState, id: u16) -> String {
    state
        .channel_rosters
        .iter()
        .find(|roster| roster.channel_id == id)
        .and_then(|roster| roster.name.clone())
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| format!("Ch {id}"))
}

pub fn member_name(member: &Member) -> String {
    if member.name.trim().is_empty() {
        format!("Client {}", member.user_id)
    } else {
        member.name.clone()
    }
}

/// Others who keyed this channel (talk pressed, latched or a button).
pub fn incoming(state: &ClientState, channel: u16) -> Vec<Member> {
    state
        .channel_rosters
        .iter()
        .find(|roster| roster.channel_id == channel)
        .map(|roster| {
            roster
                .members
                .iter()
                .filter(|m| (m.keyed || m.transmitting) && m.user_id != state.user_id)
                .cloned()
                .collect()
        })
        .unwrap_or_default()
}

/// Stations whose own channel this is, i.e. who the talk key reaches.
fn owners(state: &ClientState, channel: u16) -> impl Iterator<Item = &Member> {
    state
        .channel_rosters
        .iter()
        .filter(move |roster| roster.channel_id == channel)
        .flat_map(|roster| &roster.members)
        .filter(move |m| m.own_channel == Some(channel) && m.user_id != state.user_id)
}

/// Whether the station of this channel is heard when it calls, even without
/// listening to its channel.
pub fn calls_reach_me(state: &ClientState, channel: u16) -> bool {
    owners(state, channel)
        .flat_map(|m| &m.talks_to)
        .any(|ch| Some(*ch) == state.own_channel || state.listen.contains(ch))
}

/// Program sound in the ear, dimmed by the IFB.
pub fn is_program(state: &ClientState, channel: u16) -> bool {
    state.ifb.enabled && state.ifb.program.contains(&channel)
}

/// Who lights the dial of a channel. A call to another station is not our
/// business, so its dial only shows the station itself, e.g. a 4-wire talking
/// on its line. On conferences everyone counts. Program sound runs all the
/// time and is nobody calling, so it stays dark.
pub fn talkers(state: &ClientState, channel: u16) -> Vec<Member> {
    if is_program(state, channel) {
        return Vec::new();
    }
    let owners: HashSet<u16> = owners(state, channel).map(|m| m.user_id).collect();
    let mut talkers = incoming(state, channel);
    talkers.retain(|m| owners.is_empty() || owners.contains(&m.user_id));
    talkers
}

/// Calls on the own channel: shown on the caller's talk key when this
/// station has one for the caller's own channel, otherwise "unmapped".
#[derive(Debug, Default)]
pub struct Calls {
    pub by_key: HashMap<u16, Vec<Member>>,
    pub unmapped: Vec<Member>,
}

pub fn call_routing(state: &ClientState) -> Calls {
    let mut calls = Calls::default();
    let Some(own) = state.own_channel else {
        return calls;
    };
    for member in incoming(state, own) {
        match member.own_channel {
            Some(theirs) if theirs != own && state.tx.contains(&theirs) => {
                calls.by_key.entry(theirs).or_default().push(member)
            }
            _ => calls.unmapped.push(member),
        }
    }
    calls
}

pub fn muted(state: &ClientState) -> bool {
    state.talk_mode == "muted"
}

/// Channels this station is talking on right now.
pub fn active_talk(
    state: &ClientState,
    held: &HashSet<u16>,
    released: &HashSet<u16>,
) -> HashSet<u16> {
    let mut out = HashSet::new();
    if muted(state) {
        return out;
    }
    if state.talk_mode == "open" || (state.talk_mode == "ptt" && state.regular_talk_active) {
        out.extend(state.tx.iter().copied());
    }
    let keyed = state
        .keyed_channels
        .iter()
        .filter(|ch| !released.contains(ch));
    for ch in keyed.chain(&state.latched_channels).chain(held) {
        if state.tx.contains(ch) {
            out.insert(*ch);
        }
    }
    out
}

/// Hold = talk, double short tap = latch, tap while latched = unlatch.
#[derive(Debug, Default)]
pub struct KeyGesture {
    pressed_at: Option<Instant>,
    last_tap: Option<Instant>,
    unlatching: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Down,
    Up,
    Toggle,
}

impl Action {
    pub fn path(self) -> &'static str {
        match self {
            Action::Down => "down",
            Action::Up => "up",
            Action::Toggle => "toggle",
        }
    }
}

impl KeyGesture {
    pub fn press(&mut self, now: Instant, latched: bool) -> Vec<Action> {
        if latched {
            self.unlatching = true;
            self.last_tap = None;
            return vec![Action::Toggle];
        }
        self.unlatching = false;
        self.pressed_at = Some(now);
        vec![Action::Down]
    }

    pub fn release(&mut self, now: Instant) -> Vec<Action> {
        if std::mem::take(&mut self.unlatching) {
            return Vec::new();
        }
        let short = self
            .pressed_at
            .take()
            .is_some_and(|at| now.saturating_duration_since(at) <= SHORT_TAP);
        let mut actions = vec![Action::Up];
        if !short {
            self.last_tap = None;
        } else if self
            .last_tap
            .is_some_and(|at| now.saturating_duration_since(at) < DOUBLE_TAP)
        {
            self.last_tap = None;
            actions.push(Action::Toggle);
        } else {
            self.last_tap = Some(now);
        }
        actions
    }
}

/// What a key shows: a channel, the page switch when there are more talk
/// channels than keys, or ON AIR.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeySlot {
    Channel(u16),
    NextPage { page: usize, pages: usize },
    OnAir,
    Empty,
}

/// ON AIR keeps the corner at the lower right on every page, so that it is
/// found without looking.
pub fn key_slots(channels: &[u16], on_air: bool, page: usize) -> Vec<KeySlot> {
    let keys = KEYS - usize::from(on_air);
    let mut slots: Vec<KeySlot>;
    if channels.len() <= keys {
        slots = channels.iter().map(|ch| KeySlot::Channel(*ch)).collect();
        slots.resize(keys, KeySlot::Empty);
    } else {
        let per_page = keys - 1;
        let pages = channels.len().div_ceil(per_page);
        let page = page % pages;
        slots = channels
            .iter()
            .skip(page * per_page)
            .take(per_page)
            .map(|ch| KeySlot::Channel(*ch))
            .collect();
        slots.resize(per_page, KeySlot::Empty);
        slots.push(KeySlot::NextPage { page, pages });
    }
    if on_air {
        slots.push(KeySlot::OnAir);
    }
    slots
}

/// The keys of a station.
pub fn station_keys(state: &ClientState, page: usize) -> Vec<KeySlot> {
    key_slots(&talk_channels(state), state.on_air_channel.is_some(), page)
}

/// Channels without a talk key: listen only and the own channel.
pub fn keyless_channels(state: &ClientState) -> Vec<u16> {
    let talk = talk_channels(state);
    let mut channels = listen_channels(state);
    channels.retain(|ch| !talk.contains(ch));
    channels
}

/// Which channel each dial sets. Normally the upper key row above the dials;
/// a push moves one dial to the key below, a swipe all of them to the channels
/// without a key. Left alone they return to the upper row.
#[derive(Debug, Default)]
pub struct Dials {
    /// Last use of every dial that is on the lower row.
    lower: [Option<Instant>; ENCODERS],
    /// 0 = the keys, from 1 on the channels without a key.
    page: usize,
    page_used: Option<Instant>,
}

impl Dials {
    pub fn pages(state: &ClientState) -> usize {
        1 + keyless_channels(state).len().div_ceil(ENCODERS)
    }

    pub fn page(&self) -> usize {
        self.page
    }

    pub fn is_lower(&self, dial: usize) -> bool {
        self.page == 0 && self.lower.get(dial).is_some_and(Option::is_some)
    }

    pub fn channel(&self, state: &ClientState, key_page: usize, dial: usize) -> Option<u16> {
        if dial >= ENCODERS {
            return None;
        }
        if self.page > 0 {
            return keyless_channels(state)
                .get((self.page - 1) * ENCODERS + dial)
                .copied();
        }
        let row = if self.is_lower(dial) { ENCODERS } else { 0 };
        key_channel(state, key_page, dial + row)
    }

    /// Back to the upper row when nobody used a dial for a while.
    pub fn expire(&mut self, state: &ClientState, now: Instant) {
        let idle = |at: Instant| now.saturating_duration_since(at) >= DIAL_RETURN;
        for used in &mut self.lower {
            if used.is_some_and(idle) {
                *used = None;
            }
        }
        if self.page >= Self::pages(state) || self.page_used.is_some_and(idle) {
            self.reset();
        }
    }

    /// The dial or its part of the strip was used, so the time starts again.
    pub fn touch(&mut self, dial: usize, now: Instant) {
        if self.page > 0 {
            self.page_used = Some(now);
        } else if let Some(Some(used)) = self.lower.get_mut(dial) {
            *used = now;
        }
    }

    pub fn push(&mut self, state: &ClientState, key_page: usize, dial: usize, now: Instant) {
        if self.page > 0 || dial >= ENCODERS {
            return;
        }
        let below = key_channel(state, key_page, dial + ENCODERS);
        self.lower[dial] = match self.lower[dial] {
            None if below.is_some() => Some(now),
            _ => None,
        };
    }

    pub fn swipe(&mut self, state: &ClientState, forward: bool, now: Instant) {
        let pages = Self::pages(state);
        let step = if forward { 1 } else { pages - 1 };
        let page = (self.page + step) % pages;
        self.reset();
        if page > 0 {
            self.page = page;
            self.page_used = Some(now);
        }
    }

    pub fn reset(&mut self) {
        *self = Self::default();
    }
}

fn key_channel(state: &ClientState, key_page: usize, key: usize) -> Option<u16> {
    match station_keys(state, key_page).get(key) {
        Some(KeySlot::Channel(channel)) => Some(*channel),
        _ => None,
    }
}

/// What one dial sets. The calls of a station arrive on our own channel, so
/// its dial has to set the station as well as its channel.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Gain {
    Talker(u16),
    Channel(u16),
}

pub fn gains(state: &ClientState, channel: u16) -> Vec<Gain> {
    owners(state, channel)
        .map(|m| Gain::Talker(m.user_id))
        .chain([Gain::Channel(channel)])
        .collect()
}

/// The level shown for a channel, the same one as in the client UI.
pub fn volume(state: &ClientState, channel: u16) -> f32 {
    match gains(state, channel)[0] {
        Gain::Talker(user) => state.talker_vol.get(&user),
        Gain::Channel(channel) => state.vol.get(&channel),
    }
    .copied()
    .unwrap_or(1.0)
}

pub fn gain_to_db(gain: f32) -> i32 {
    if gain <= 0.0 {
        return DB_OFF;
    }
    ((20.0 * gain.log10()).round() as i32).clamp(DB_MIN, DB_MAX)
}

pub fn db_to_gain(db: i32) -> f32 {
    if db <= DB_OFF {
        return 0.0;
    }
    let gain = 10_f32.powf(db.min(DB_MAX) as f32 / 20.0);
    (gain * 10_000.0).round() / 10_000.0
}

pub fn db_text(db: i32) -> String {
    match db {
        DB_OFF => "AUS".into(),
        1.. => format!("+{db} dB"),
        _ => format!("{db} dB"),
    }
}

/// One dB per click, three when turned fast. A turn stops at the lowest level;
/// off takes one more click, so that nobody loses a caller by accident.
pub fn step_db(db: i32, detents: i8, fast: bool) -> i32 {
    let step = i32::from(detents) * if fast { FAST_STEP } else { 1 };
    let lowest = if db > DB_MIN { DB_MIN } else { DB_OFF };
    (db + step).clamp(lowest, DB_MAX)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::Roster;

    fn member(user_id: u16, own: Option<u16>) -> Member {
        Member {
            user_id,
            name: format!("U{user_id}"),
            present: true,
            transmitting: true,
            keyed: true,
            own_channel: own,
            talks_to: Vec::new(),
        }
    }

    fn state() -> ClientState {
        ClientState {
            user_id: 2,
            listen: vec![1, 3],
            tx: vec![2, 3, 5],
            talk_mode: "ptt".into(),
            own_channel: Some(4),
            channel_rosters: vec![Roster {
                channel_id: 4,
                name: Some("BiMi".into()),
                members: vec![member(3, Some(2)), member(9, None), member(2, Some(4))],
            }],
            ..Default::default()
        }
    }

    #[test]
    fn orders_by_admin_order_then_id() {
        assert_eq!(ordered_channels([5, 1, 3, 2], &[3, 5]), vec![3, 5, 1, 2]);
        let mut s = state();
        assert_eq!(listen_channels(&s), vec![4, 1, 2, 3, 5]);
        s.channel_order = vec![5, 4];
        assert_eq!(listen_channels(&s), vec![5, 4, 1, 2, 3]);
        assert_eq!(talk_channels(&s), vec![5, 2, 3]);
    }

    #[test]
    fn calls_light_the_callers_key() {
        let calls = call_routing(&state());
        assert_eq!(calls.by_key.get(&2).map(|m| m[0].user_id), Some(3));
        // No own channel known -> stays on the own channel; self is ignored.
        assert_eq!(
            calls.unmapped.iter().map(|m| m.user_id).collect::<Vec<_>>(),
            vec![9]
        );
    }

    #[test]
    fn calls_to_other_stations_stay_dark() {
        let mut s = state();
        let quiet = |user_id, own| Member {
            keyed: false,
            transmitting: false,
            ..member(user_id, own)
        };
        let roster = |channel_id, members| Roster {
            channel_id,
            name: None,
            members,
        };
        s.channel_rosters = vec![
            // AL (3) calls Regie (1).
            roster(1, vec![quiet(1, Some(1)), member(3, Some(2))]),
            // Exp. (15) talks on its own line while Regie talks to it.
            roster(15, vec![member(15, Some(15)), member(1, Some(1))]),
            // Camera 1 (31) talks on the conference.
            roster(50, vec![member(31, Some(31))]),
        ];
        let ids = |channel| {
            talkers(&s, channel)
                .iter()
                .map(|m| m.user_id)
                .collect::<Vec<_>>()
        };
        assert!(ids(1).is_empty());
        assert_eq!(ids(15), vec![15]);
        assert_eq!(ids(50), vec![31]);
    }

    #[test]
    fn program_sound_is_not_a_call() {
        let mut s = state();
        s.channel_rosters = vec![Roster {
            channel_id: 64,
            name: None,
            members: vec![member(64, Some(64))],
        }];
        s.ifb.program = vec![64];
        assert_eq!(talkers(&s, 64).len(), 1);
        s.ifb.enabled = true;
        assert!(talkers(&s, 64).is_empty());
    }

    #[test]
    fn gesture_hold_double_tap_and_unlatch() {
        let t0 = Instant::now();
        let ms = |n| t0 + Duration::from_millis(n);
        let mut g = KeyGesture::default();
        // Hold.
        assert_eq!(g.press(t0, false), vec![Action::Down]);
        assert_eq!(g.release(ms(800)), vec![Action::Up]);
        // Two short taps -> latch.
        g.press(ms(1000), false);
        assert_eq!(g.release(ms(1100)), vec![Action::Up]);
        g.press(ms(1200), false);
        assert_eq!(g.release(ms(1300)), vec![Action::Up, Action::Toggle]);
        // Tap while latched -> unlatch, release does nothing.
        assert_eq!(g.press(ms(2000), true), vec![Action::Toggle]);
        assert!(g.release(ms(2100)).is_empty());
        // Two slow taps are not a double tap.
        g.press(ms(3000), false);
        g.release(ms(3100));
        g.press(ms(3600), false);
        assert_eq!(g.release(ms(3700)), vec![Action::Up]);
    }

    #[test]
    fn active_talk_respects_mute_release_and_latch() {
        let mut s = state();
        s.keyed_channels = vec![2];
        s.latched_channels = vec![3];
        let none = HashSet::new();
        assert_eq!(active_talk(&s, &none, &none), HashSet::from([2, 3]));
        // A just-released key wins over a stale poll.
        assert_eq!(
            active_talk(&s, &none, &HashSet::from([2])),
            HashSet::from([3])
        );
        s.talk_mode = "muted".into();
        assert!(active_talk(&s, &HashSet::from([5]), &none).is_empty());
    }

    #[test]
    fn pages_keys() {
        let few = [1, 2, 3];
        assert_eq!(key_slots(&few, false, 0)[2], KeySlot::Channel(3));
        assert_eq!(key_slots(&few, false, 0)[7], KeySlot::Empty);
        let many: Vec<u16> = (1..=10).collect();
        let first = key_slots(&many, false, 0);
        assert_eq!(first[6], KeySlot::Channel(7));
        assert_eq!(first[7], KeySlot::NextPage { page: 0, pages: 2 });
        assert_eq!(key_slots(&many, false, 1)[0], KeySlot::Channel(8));
    }

    #[test]
    fn on_air_keeps_its_place() {
        let few: Vec<u16> = (1..=7).collect();
        let keys = key_slots(&few, true, 0);
        assert_eq!(keys[6], KeySlot::Channel(7));
        assert_eq!(keys[7], KeySlot::OnAir);
        let many: Vec<u16> = (1..=8).collect();
        for page in 0..2 {
            let keys = key_slots(&many, true, page);
            assert_eq!(keys.len(), KEYS);
            assert_eq!(keys[6], KeySlot::NextPage { page, pages: 2 });
            assert_eq!(keys[7], KeySlot::OnAir);
        }
        assert_eq!(key_slots(&many, true, 1)[0], KeySlot::Channel(7));
        // The dial below ON AIR has no second channel.
        let mut s = busy();
        s.on_air_channel = Some(64);
        let mut d = Dials::default();
        d.push(&s, 0, 3, Instant::now());
        assert_eq!(d.channel(&s, 0, 3), Some(4));
    }

    /// Ten talk keys (two key pages), own channel 40 and listen only 16, 17.
    fn busy() -> ClientState {
        ClientState {
            user_id: 40,
            own_channel: Some(40),
            tx: (1..=10).collect(),
            listen: vec![16, 17, 40],
            ..Default::default()
        }
    }

    fn all(dials: &Dials, state: &ClientState, key_page: usize) -> Vec<Option<u16>> {
        (0..ENCODERS)
            .map(|dial| dials.channel(state, key_page, dial))
            .collect()
    }

    #[test]
    fn push_moves_a_dial_to_the_lower_row_and_back() {
        let s = busy();
        let t0 = Instant::now();
        let at = |secs| t0 + Duration::from_secs(secs);
        let mut d = Dials::default();
        assert_eq!(all(&d, &s, 0), [Some(1), Some(2), Some(3), Some(4)]);
        d.push(&s, 0, 0, t0);
        assert_eq!(all(&d, &s, 0), [Some(5), Some(2), Some(3), Some(4)]);
        // Turning starts the ten seconds again.
        d.touch(0, at(8));
        d.expire(&s, at(17));
        assert_eq!(d.channel(&s, 0, 0), Some(5));
        d.expire(&s, at(18));
        assert_eq!(d.channel(&s, 0, 0), Some(1));
        // A second push goes back at once.
        d.push(&s, 0, 1, at(20));
        assert!(d.is_lower(1));
        d.push(&s, 0, 1, at(21));
        assert_eq!(d.channel(&s, 0, 1), Some(2));
        // Below dial 4 is the page key, there is nothing to set.
        d.push(&s, 0, 3, at(22));
        assert_eq!(d.channel(&s, 0, 3), Some(4));
        // The dials follow the keys to their second page.
        assert_eq!(all(&d, &s, 1), [Some(8), Some(9), Some(10), None]);
    }

    #[test]
    fn swipe_reaches_channels_without_a_key() {
        let s = busy();
        let t0 = Instant::now();
        let mut d = Dials::default();
        d.push(&s, 0, 0, t0);
        d.swipe(&s, true, t0);
        assert_eq!(all(&d, &s, 0), [Some(40), Some(16), Some(17), None]);
        d.push(&s, 0, 0, t0);
        assert!(!d.is_lower(0));
        d.expire(&s, t0 + DIAL_RETURN);
        assert_eq!(all(&d, &s, 0), [Some(1), Some(2), Some(3), Some(4)]);
        d.swipe(&s, false, t0);
        assert_eq!(d.page(), 1);
        d.swipe(&s, false, t0);
        assert_eq!(d.page(), 0);
        // Nothing to swipe to when every channel has a key.
        let mut plain = busy();
        plain.listen.clear();
        plain.own_channel = None;
        d.swipe(&plain, true, t0);
        assert_eq!(d.page(), 0);
    }

    #[test]
    fn switched_off_channels_stay_within_reach() {
        let mut s = busy();
        assert_eq!(keyless_channels(&s), vec![40, 16, 17]);
        // The program line is known from the IFB, even after a restart.
        s.ifb.program = vec![16];
        s.listen = vec![40];
        assert_eq!(keyless_channels(&s), vec![40, 16]);
        s.switched_off = vec![17];
        assert_eq!(keyless_channels(&s), vec![40, 16, 17]);
    }

    #[test]
    fn dial_sets_the_station_and_its_channel() {
        let mut s = busy();
        let mut caller = member(20, Some(2));
        caller.talks_to = vec![40];
        s.channel_rosters = vec![Roster {
            channel_id: 2,
            name: None,
            members: vec![caller, member(5, Some(5))],
        }];
        assert_eq!(gains(&s, 2), vec![Gain::Talker(20), Gain::Channel(2)]);
        assert_eq!(gains(&s, 3), vec![Gain::Channel(3)]);
        s.talker_vol.insert(20, 0.5);
        s.vol.insert(3, 0.7);
        assert_eq!((volume(&s, 2), volume(&s, 3)), (0.5, 0.7));
        assert!(calls_reach_me(&s, 2));
        assert!(!calls_reach_me(&s, 3));
    }

    #[test]
    fn dials_turn_in_db() {
        assert_eq!(step_db(0, -1, false), -1);
        assert_eq!(step_db(0, -2, true), -6);
        assert_eq!(step_db(5, 3, false), DB_MAX);
        // Stops at the lowest level first, the next click is off.
        assert_eq!(step_db(-38, -5, true), DB_MIN);
        assert_eq!(step_db(DB_MIN, -1, true), DB_OFF);
        assert_eq!(step_db(DB_OFF, -1, false), DB_OFF);
        assert_eq!(step_db(DB_OFF, 1, false), DB_MIN);
        for db in DB_OFF..=DB_MAX {
            assert_eq!(gain_to_db(db_to_gain(db)), db);
        }
        assert_eq!(db_to_gain(0), 1.0);
        assert_eq!(
            [DB_OFF, -12, 0, 3].map(db_text),
            ["AUS", "-12 dB", "0 dB", "+3 dB"]
        );
    }
}
