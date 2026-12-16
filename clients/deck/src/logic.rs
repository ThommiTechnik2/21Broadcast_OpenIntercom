//! Operating rules, mirroring the talk/listen tiles of the shared client UI.

use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use crate::api::{ClientState, Member};

pub const SHORT_TAP: Duration = Duration::from_millis(250);
pub const DOUBLE_TAP: Duration = Duration::from_millis(400);
pub const KEYS: usize = 8;
pub const ENCODERS: usize = 4;
pub const VOLUME_STEP: f32 = 0.05;
pub const VOLUME_MAX: f32 = 2.0;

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

/// Listen controls: listened or talk channels plus the own channel. Without
/// an admin order the own channel leads, like in the client UI.
pub fn listen_channels(state: &ClientState) -> Vec<u16> {
    let ids = state
        .listen
        .iter()
        .chain(&state.tx)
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

/// Who lights the dial of a channel. A call to another station is not our
/// business, so its dial only shows the station itself, e.g. a 4-wire talking
/// on its line. On conferences everyone counts. Program sound runs all the
/// time and is nobody calling, so it stays dark.
pub fn talkers(state: &ClientState, channel: u16) -> Vec<Member> {
    if state.ifb.enabled && state.ifb.program.contains(&channel) {
        return Vec::new();
    }
    let owners: HashSet<u16> = state
        .channel_rosters
        .iter()
        .filter(|roster| roster.channel_id == channel)
        .flat_map(|roster| &roster.members)
        .filter(|m| m.own_channel == Some(channel) && m.user_id != state.user_id)
        .map(|m| m.user_id)
        .collect();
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

/// What a key shows: a channel, or the page switch when there are more talk
/// channels than keys.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeySlot {
    Channel(u16),
    NextPage { page: usize, pages: usize },
    Empty,
}

pub fn key_slots(channels: &[u16], page: usize) -> Vec<KeySlot> {
    if channels.len() <= KEYS {
        let mut slots: Vec<KeySlot> = channels.iter().map(|ch| KeySlot::Channel(*ch)).collect();
        slots.resize(KEYS, KeySlot::Empty);
        return slots;
    }
    let per_page = KEYS - 1;
    let pages = channels.len().div_ceil(per_page);
    let page = page % pages;
    let mut slots: Vec<KeySlot> = channels
        .iter()
        .skip(page * per_page)
        .take(per_page)
        .map(|ch| KeySlot::Channel(*ch))
        .collect();
    slots.resize(per_page, KeySlot::Empty);
    slots.push(KeySlot::NextPage { page, pages });
    slots
}

pub fn encoder_pages(channels: &[u16]) -> usize {
    channels.len().div_ceil(ENCODERS).max(1)
}

pub fn encoder_slots(channels: &[u16], page: usize) -> Vec<Option<u16>> {
    let page = page % encoder_pages(channels);
    let mut slots: Vec<Option<u16>> = channels
        .iter()
        .skip(page * ENCODERS)
        .take(ENCODERS)
        .map(|ch| Some(*ch))
        .collect();
    slots.resize(ENCODERS, None);
    slots
}

pub fn volume(state: &ClientState, channel: u16) -> f32 {
    state.vol.get(&channel).copied().unwrap_or(1.0)
}

pub fn step_volume(current: f32, detents: i8) -> f32 {
    let next = current + VOLUME_STEP * f32::from(detents);
    // Snap to the step grid so repeated turns do not accumulate float noise.
    ((next / VOLUME_STEP).round() * VOLUME_STEP).clamp(0.0, VOLUME_MAX)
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
    fn pages_keys_and_encoders() {
        let few = [1, 2, 3];
        assert_eq!(key_slots(&few, 0)[2], KeySlot::Channel(3));
        assert_eq!(key_slots(&few, 0)[7], KeySlot::Empty);
        let many: Vec<u16> = (1..=10).collect();
        let first = key_slots(&many, 0);
        assert_eq!(first[6], KeySlot::Channel(7));
        assert_eq!(first[7], KeySlot::NextPage { page: 0, pages: 2 });
        assert_eq!(key_slots(&many, 1)[0], KeySlot::Channel(8));
        assert_eq!(encoder_pages(&many), 3);
        assert_eq!(encoder_slots(&many, 2), vec![Some(9), Some(10), None, None]);
    }

    #[test]
    fn volume_steps_and_clamps() {
        assert!((step_volume(1.0, 2) - 1.1).abs() < 1e-6);
        assert_eq!(step_volume(0.02, -3), 0.0);
        assert_eq!(step_volume(1.98, 5), VOLUME_MAX);
    }
}
