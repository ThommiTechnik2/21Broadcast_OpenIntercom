//! Radio antennas: infrastructure devices that report their health over the
//! control WebSocket. They are kept apart from talk clients on purpose.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::extract::{Path as AxumPath, State};
use axum::Json;
use common::{AntennaRadioState, AntennaReport, ControlResponse, EnrollmentStatus};
use serde::{Deserialize, Serialize};

use crate::{
    save_admin_state, unix_time_ms, AdminApiError, EnrollmentPolicy, OkResponse,
    PersistedAdminState, ServerState,
};

/// Antennas report every 2 s; three missed reports mean offline.
const OFFLINE_AFTER: Duration = Duration::from_secs(6);
const IDENTIFY_DURATION: Duration = Duration::from_secs(15);
/// How often a steady antenna refreshes its stored "last seen" time.
const LAST_SEEN_SAVE_INTERVAL_MS: u64 = 60_000;
const MAX_UID_LEN: usize = 64;
const MAX_NAME_LEN: usize = 48;
const MAX_LOCATION_LEN: usize = 80;
/// The control port accepts unknown devices, so cap the approval queue.
const MAX_PENDING: usize = 32;
const MAX_BELTPACKS: usize = 64;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub(crate) struct AntennaConfig {
    pub antenna_uid: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub status: EnrollmentStatus,
    #[serde(default)]
    pub last_seen_ms: u64,
}

#[derive(Debug)]
pub(crate) struct RuntimeAntenna {
    report: AntennaReport,
    last_seen: Instant,
    identify_until: Option<Instant>,
}

impl RuntimeAntenna {
    fn online(&self, now: Instant) -> bool {
        now.saturating_duration_since(self.last_seen) <= OFFLINE_AFTER
    }

    fn identifying(&self, now: Instant) -> bool {
        self.identify_until.is_some_and(|until| now < until)
    }
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AntennaState {
    Connected,
    RadioFault,
    NoRadio,
    Offline,
    Pending,
    Rejected,
}

#[derive(Debug, Serialize)]
pub(crate) struct AntennaView {
    antenna_uid: String,
    name: String,
    location: String,
    enrollment: EnrollmentStatus,
    state: AntennaState,
    online: bool,
    identify: bool,
    last_seen_age_ms: Option<u64>,
    /// Last report, only while the antenna is online.
    report: Option<AntennaReport>,
}

#[derive(Debug, Default, Deserialize)]
pub(crate) struct AntennaPatch {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    location: Option<String>,
    #[serde(default)]
    status: Option<EnrollmentStatus>,
}

pub(crate) async fn apply_report(
    state: &ServerState,
    mut report: AntennaReport,
) -> ControlResponse {
    let uid = report.antenna_uid.trim().to_string();
    if uid.is_empty() || uid.len() > MAX_UID_LEN || uid.chars().any(char::is_control) {
        return ControlResponse::Error {
            message: "ungültige Antennen-UID".to_string(),
        };
    }
    report.antenna_uid = uid.clone();
    report.beltpacks.truncate(MAX_BELTPACKS);

    let now_ms = unix_time_ms();
    let mut admin_state = state.admin_state.write().await;
    let (config, save) = match find(&mut admin_state, &uid) {
        Some(config) => {
            let save = now_ms.saturating_sub(config.last_seen_ms) >= LAST_SEEN_SAVE_INTERVAL_MS;
            if save {
                config.last_seen_ms = now_ms;
            }
            (config.clone(), save)
        }
        None => {
            if state.enrollment_policy == EnrollmentPolicy::PreconfiguredOnly {
                return ControlResponse::Error {
                    message: "Antenne unbekannt: Der Server lässt nur vorbereitete Geräte zu (preconfigured-only)".to_string(),
                };
            }
            let pending = admin_state
                .antennas
                .iter()
                .filter(|antenna| antenna.status == EnrollmentStatus::Pending)
                .count();
            if pending >= MAX_PENDING {
                return ControlResponse::Error {
                    message: "Es warten schon zu viele Antennen auf Freigabe".to_string(),
                };
            }
            let config = AntennaConfig {
                antenna_uid: uid.clone(),
                name: String::new(),
                location: String::new(),
                status: EnrollmentStatus::Pending,
                last_seen_ms: now_ms,
            };
            admin_state.antennas.push(config.clone());
            tracing::info!(antenna_uid = %uid, "new antenna is waiting for approval");
            (config, true)
        }
    };
    let snapshot = save.then(|| admin_state.clone());

    // Still holding the admin lock, so a concurrent delete cannot leave a
    // runtime entry behind.
    let now = Instant::now();
    let identify = {
        let mut antennas = state.antennas.write().await;
        let identify_until = antennas
            .get(&uid)
            .and_then(|antenna| antenna.identify_until)
            .filter(|until| now < *until);
        antennas.insert(
            uid,
            RuntimeAntenna {
                report,
                last_seen: now,
                identify_until,
            },
        );
        identify_until.is_some()
    };
    drop(admin_state);

    if let Some(snapshot) = snapshot {
        if let Err(err) = save_admin_state(state, &snapshot).await {
            tracing::warn!(%err, "could not save antenna state");
        }
    }
    ControlResponse::Antenna {
        enrollment: config.status,
        name: config.name,
        location: config.location,
        identify,
    }
}

pub(crate) async fn snapshot(state: &ServerState, configs: &[AntennaConfig]) -> Vec<AntennaView> {
    let now = Instant::now();
    let now_ms = unix_time_ms();
    let antennas = state.antennas.read().await;
    let mut views = configs
        .iter()
        .map(|config| {
            let runtime = antennas.get(&config.antenna_uid);
            let live = runtime.filter(|antenna| antenna.online(now));
            AntennaView {
                antenna_uid: config.antenna_uid.clone(),
                name: config.name.clone(),
                location: config.location.clone(),
                enrollment: config.status,
                state: antenna_state(config.status, live.map(|antenna| &antenna.report)),
                online: live.is_some(),
                identify: live.is_some_and(|antenna| antenna.identifying(now)),
                last_seen_age_ms: match runtime {
                    Some(antenna) => Some(
                        now.saturating_duration_since(antenna.last_seen)
                            .as_millis()
                            .try_into()
                            .unwrap_or(u64::MAX),
                    ),
                    None => (config.last_seen_ms > 0)
                        .then(|| now_ms.saturating_sub(config.last_seen_ms)),
                },
                report: live.map(|antenna| antenna.report.clone()),
            }
        })
        .collect::<Vec<_>>();
    views.sort_by_cached_key(|view| (view.name.to_lowercase(), view.antenna_uid.clone()));
    views
}

fn antenna_state(status: EnrollmentStatus, live: Option<&AntennaReport>) -> AntennaState {
    match (status, live) {
        (EnrollmentStatus::Pending, _) => AntennaState::Pending,
        (EnrollmentStatus::Rejected, _) => AntennaState::Rejected,
        (EnrollmentStatus::Enrolled, None) => AntennaState::Offline,
        (EnrollmentStatus::Enrolled, Some(report)) => match report.radio.state {
            AntennaRadioState::Ok => AntennaState::Connected,
            AntennaRadioState::NotInstalled => AntennaState::NoRadio,
            AntennaRadioState::Fault | AntennaRadioState::Unknown => AntennaState::RadioFault,
        },
    }
}

fn find<'a>(admin_state: &'a mut PersistedAdminState, uid: &str) -> Option<&'a mut AntennaConfig> {
    admin_state
        .antennas
        .iter_mut()
        .find(|antenna| antenna.antenna_uid == uid)
}

fn unknown_antenna(uid: &str) -> AdminApiError {
    AdminApiError::BadRequest(format!("unknown antenna {uid}"))
}

fn clean_text(value: &str, max_chars: usize) -> String {
    value
        .trim()
        .chars()
        .filter(|ch| !ch.is_control())
        .take(max_chars)
        .collect()
}

pub(crate) async fn patch_handler(
    State(state): State<Arc<ServerState>>,
    AxumPath(uid): AxumPath<String>,
    Json(body): Json<AntennaPatch>,
) -> Result<Json<AntennaConfig>, AdminApiError> {
    let (updated, snapshot) = {
        let mut admin_state = state.admin_state.write().await;
        let config = find(&mut admin_state, &uid).ok_or_else(|| unknown_antenna(&uid))?;
        if let Some(name) = body.name {
            config.name = clean_text(&name, MAX_NAME_LEN);
        }
        if let Some(location) = body.location {
            config.location = clean_text(&location, MAX_LOCATION_LEN);
        }
        if let Some(status) = body.status {
            config.status = status;
        }
        (config.clone(), admin_state.clone())
    };
    save_admin_state(&state, &snapshot).await?;
    Ok(Json(updated))
}

pub(crate) async fn delete_handler(
    State(state): State<Arc<ServerState>>,
    AxumPath(uid): AxumPath<String>,
) -> Result<Json<OkResponse>, AdminApiError> {
    let snapshot = {
        let mut admin_state = state.admin_state.write().await;
        find(&mut admin_state, &uid).ok_or_else(|| unknown_antenna(&uid))?;
        admin_state
            .antennas
            .retain(|antenna| antenna.antenna_uid != uid);
        state.antennas.write().await.remove(&uid);
        admin_state.clone()
    };
    save_admin_state(&state, &snapshot).await?;
    Ok(Json(OkResponse { ok: true }))
}

pub(crate) async fn identify_handler(
    State(state): State<Arc<ServerState>>,
    AxumPath(uid): AxumPath<String>,
) -> Result<Json<OkResponse>, AdminApiError> {
    let now = Instant::now();
    let mut antennas = state.antennas.write().await;
    let antenna = antennas
        .get_mut(&uid)
        .filter(|antenna| antenna.online(now))
        .ok_or_else(|| AdminApiError::BadRequest(format!("antenna {uid} is not online")))?;
    antenna.identify_until = Some(now + IDENTIFY_DURATION);
    Ok(Json(OkResponse { ok: true }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use common::{AntennaRadioStatus, ControlMessage};

    fn report(uid: &str, radio: AntennaRadioState) -> AntennaReport {
        AntennaReport {
            antenna_uid: uid.to_string(),
            radio: AntennaRadioStatus {
                state: radio,
                ..AntennaRadioStatus::default()
            },
            ..AntennaReport::default()
        }
    }

    async fn views(state: &ServerState) -> Vec<AntennaView> {
        let configs = state.admin_state.read().await.antennas.clone();
        snapshot(state, &configs).await
    }

    #[tokio::test]
    async fn new_antenna_waits_for_approval_and_never_becomes_a_client() {
        let state = Arc::new(ServerState::default());
        let response = apply_report(&state, report("ant-1", AntennaRadioState::Ok)).await;
        assert!(matches!(
            response,
            ControlResponse::Antenna {
                enrollment: EnrollmentStatus::Pending,
                ..
            }
        ));
        assert_eq!(views(&state).await[0].state, AntennaState::Pending);
        assert!(state.sessions.read().await.is_empty());
        assert!(state.admin_state.read().await.devices.is_empty());

        let patch = AntennaPatch {
            name: Some(" Halle Nord ".to_string()),
            location: Some("Traverse".to_string()),
            status: Some(EnrollmentStatus::Enrolled),
        };
        let _ = patch_handler(
            State(Arc::clone(&state)),
            AxumPath("ant-1".to_string()),
            Json(patch),
        )
        .await
        .unwrap();
        let ControlResponse::Antenna {
            enrollment, name, ..
        } = apply_report(&state, report("ant-1", AntennaRadioState::Ok)).await
        else {
            panic!("expected antenna response");
        };
        assert_eq!(enrollment, EnrollmentStatus::Enrolled);
        assert_eq!(name, "Halle Nord");
        assert_eq!(views(&state).await[0].state, AntennaState::Connected);
    }

    #[tokio::test]
    async fn radio_fault_and_missing_reports_are_different_states() {
        let state = ServerState::default();
        apply_report(&state, report("ant-1", AntennaRadioState::Fault)).await;
        state.admin_state.write().await.antennas[0].status = EnrollmentStatus::Enrolled;
        assert_eq!(views(&state).await[0].state, AntennaState::RadioFault);

        state
            .antennas
            .write()
            .await
            .get_mut("ant-1")
            .unwrap()
            .last_seen = Instant::now() - OFFLINE_AFTER - Duration::from_secs(1);
        let view = views(&state).await.remove(0);
        assert_eq!(view.state, AntennaState::Offline);
        assert!(view.report.is_none());
        assert!(view.last_seen_age_ms.unwrap() >= 7_000);
    }

    #[tokio::test]
    async fn identify_is_delivered_with_the_next_report() {
        let state = Arc::new(ServerState::default());
        let identify = |state: &Arc<ServerState>| {
            identify_handler(State(Arc::clone(state)), AxumPath("ant-1".to_string()))
        };
        assert!(identify(&state).await.is_err());
        apply_report(&state, report("ant-1", AntennaRadioState::Ok)).await;
        let _ = identify(&state).await.unwrap();
        assert!(matches!(
            apply_report(&state, report("ant-1", AntennaRadioState::Ok)).await,
            ControlResponse::Antenna { identify: true, .. }
        ));
    }

    #[tokio::test]
    async fn rejects_bad_uids_and_caps_the_approval_queue() {
        let state = ServerState::default();
        for uid in ["", "  ", &"x".repeat(MAX_UID_LEN + 1)] {
            let response = apply_report(&state, report(uid, AntennaRadioState::Ok)).await;
            assert!(matches!(response, ControlResponse::Error { .. }));
        }
        for index in 0..=MAX_PENDING {
            apply_report(
                &state,
                report(&format!("ant-{index}"), AntennaRadioState::Ok),
            )
            .await;
        }
        assert_eq!(views(&state).await.len(), MAX_PENDING);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn simultaneous_antennas_are_all_saved() {
        let path = std::env::temp_dir().join(format!(
            "intercom-antennas-{}-{}.json",
            std::process::id(),
            unix_time_ms()
        ));
        let state = Arc::new(ServerState::new_with_admin_state(
            PersistedAdminState::default(),
            Some(path.clone()),
            EnrollmentPolicy::Auto,
        ));
        let tasks = (0..16).map(|index| {
            let state = Arc::clone(&state);
            tokio::spawn(async move {
                let uid = format!("ant-{index}");
                apply_report(&state, report(&uid, AntennaRadioState::Ok)).await
            })
        });
        for task in tasks.collect::<Vec<_>>() {
            task.await.unwrap();
        }
        let saved = crate::load_admin_state(&path).await.unwrap();
        let _ = tokio::fs::remove_file(path).await;
        assert_eq!(saved.antennas.len(), 16);
    }

    #[test]
    fn minimal_and_future_reports_parse() {
        let message = r#"{"type":"antenna_status","report":{"antenna_uid":"a","radio":{"state":"warming_up"}}}"#;
        let ControlMessage::AntennaStatus { report } = serde_json::from_str(message).unwrap()
        else {
            panic!("expected antenna status");
        };
        assert_eq!(report.radio.state, AntennaRadioState::Unknown);
    }
}
