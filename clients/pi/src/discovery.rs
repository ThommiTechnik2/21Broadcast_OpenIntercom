//! Finds the GreenLine server by mDNS when no address is configured.

use std::collections::BTreeMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::time::{Duration, Instant};

use anyhow::Context;
use client_core::DEFAULT_AUDIO_PORT;
use mdns_sd::{ResolvedService, ServiceDaemon, ServiceEvent};

const SERVICE_TYPE: &str = "_intercom-suite._tcp.local.";
/// Time for further servers to answer before the only one found is used.
const SETTLE: Duration = Duration::from_secs(3);
/// After power-up the usual server may need longer than this station. Wait
/// this long for it before another server is used.
const WAIT_FOR_USUAL: Duration = Duration::from_secs(60);
const REMIND: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoundServer {
    pub audio: SocketAddr,
    pub control: SocketAddr,
}

pub fn wanted(server_host: &str) -> bool {
    let host = server_host.trim();
    host.is_empty() || host.eq_ignore_ascii_case("auto")
}

/// Blocks until a server is found. Never guesses between several servers.
pub fn find_server() -> anyhow::Result<FoundServer> {
    let usual = std::fs::read_to_string(usual_server_path())
        .ok()
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty());
    let daemon = ServiceDaemon::new().context("start mDNS search")?;
    let events = daemon
        .browse(SERVICE_TYPE)
        .context("search the network for GreenLine servers")?;
    tracing::info!(usual = ?usual, "no server address set; searching the network");

    let mut servers = BTreeMap::<String, FoundServer>::new();
    let mut first_found = None;
    let mut last_reminder = Instant::now();
    let name = loop {
        match events.recv_timeout(Duration::from_millis(250)) {
            Ok(ServiceEvent::ServiceResolved(service)) => {
                if let Some(server) = found_server(&service, &local_networks()) {
                    tracing::info!(name = %service.fullname, control = %server.control, "found server");
                    servers.insert(service.fullname.clone(), server);
                    first_found.get_or_insert_with(Instant::now);
                }
            }
            Ok(ServiceEvent::ServiceRemoved(_, name)) => {
                servers.remove(&name);
            }
            Ok(_) => {}
            // Timeout: look at what is there. The sender lives in `daemon`.
            Err(_) => {}
        }
        let waited = first_found.map_or(Duration::ZERO, |at: Instant| at.elapsed());
        if let Some(name) = choose(&servers, usual.as_deref(), waited) {
            break name;
        }
        if last_reminder.elapsed() >= REMIND {
            last_reminder = Instant::now();
            if servers.len() > 1 {
                tracing::warn!(
                    servers = ?servers,
                    "several servers found; set GREENLINE_SERVER to the right address"
                );
            } else {
                tracing::warn!(found = servers.len(), usual = ?usual, "still searching for the server");
            }
        }
    };
    let _ = daemon.shutdown();

    if usual.as_deref() != Some(name.as_str()) {
        if let Err(err) = remember(&name) {
            tracing::warn!("could not remember the server: {err:#}");
        }
    }
    let server = servers[&name].clone();
    tracing::info!(%name, control = %server.control, audio = %server.audio, "using server");
    Ok(server)
}

fn choose(
    servers: &BTreeMap<String, FoundServer>,
    usual: Option<&str>,
    waited: Duration,
) -> Option<String> {
    if let Some(usual) = usual.filter(|usual| servers.contains_key(*usual)) {
        return Some(usual.to_string());
    }
    let wait = if usual.is_some() {
        WAIT_FOR_USUAL
    } else {
        SETTLE
    };
    (servers.len() == 1 && waited >= wait).then(|| servers.keys().next().cloned())?
}

fn found_server(
    service: &ResolvedService,
    networks: &[(Ipv4Addr, Ipv4Addr)],
) -> Option<FoundServer> {
    let addresses = service
        .addresses
        .iter()
        .filter_map(|address| match address.to_ip_addr() {
            IpAddr::V4(ip) => Some(ip),
            IpAddr::V6(_) => None,
        })
        .collect::<Vec<_>>();
    let ip = IpAddr::V4(reachable_address(addresses, networks)?);
    let audio_port = service
        .get_property_val_str("audio_port")
        .and_then(|port| port.parse().ok())
        .unwrap_or(DEFAULT_AUDIO_PORT);
    Some(FoundServer {
        audio: SocketAddr::new(ip, audio_port),
        control: SocketAddr::new(ip, service.port),
    })
}

/// A server with several network ports announces several addresses. Prefer
/// the one in a network this station is part of.
fn reachable_address(
    mut addresses: Vec<Ipv4Addr>,
    networks: &[(Ipv4Addr, Ipv4Addr)],
) -> Option<Ipv4Addr> {
    addresses.retain(|ip| !ip.is_loopback() && !ip.is_unspecified());
    addresses.sort_unstable();
    let shares_network = |ip: &&Ipv4Addr| {
        networks.iter().any(|(own, mask)| {
            u32::from(**ip) & u32::from(*mask) == u32::from(*own) & u32::from(*mask)
        })
    };
    addresses
        .iter()
        .find(shares_network)
        .or_else(|| addresses.first())
        .copied()
}

fn local_networks() -> Vec<(Ipv4Addr, Ipv4Addr)> {
    if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|interface| match interface.addr {
            if_addrs::IfAddr::V4(v4) if !v4.ip.is_loopback() => Some((v4.ip, v4.netmask)),
            _ => None,
        })
        .collect()
}

fn usual_server_path() -> PathBuf {
    client_core::default_client_identity_path().with_file_name("last-server")
}

fn remember(name: &str) -> anyhow::Result<()> {
    let path = usual_server_path();
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    std::fs::write(&path, format!("{name}\n")).with_context(|| format!("write {}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn servers(names: &[&str]) -> BTreeMap<String, FoundServer> {
        let server = FoundServer {
            audio: "10.0.0.2:40000".parse().unwrap(),
            control: "10.0.0.2:40001".parse().unwrap(),
        };
        names
            .iter()
            .map(|name| (name.to_string(), server.clone()))
            .collect()
    }

    #[test]
    fn searches_only_without_an_address() {
        assert!(wanted(""));
        assert!(wanted(" auto "));
        assert!(!wanted("192.168.1.10"));
        assert!(!wanted("greenline.local"));
    }

    #[test]
    fn takes_the_only_server_after_a_short_wait() {
        assert_eq!(choose(&servers(&[]), None, SETTLE), None);
        assert_eq!(choose(&servers(&["a"]), None, Duration::ZERO), None);
        assert_eq!(choose(&servers(&["a"]), None, SETTLE).unwrap(), "a");
    }

    #[test]
    fn never_guesses_between_servers() {
        let long = Duration::from_secs(3600);
        assert_eq!(choose(&servers(&["a", "b"]), None, long), None);
        assert_eq!(choose(&servers(&["a", "b"]), Some("c"), long), None);
    }

    #[test]
    fn prefers_the_usual_server_and_gives_it_time_to_boot() {
        let now = Duration::ZERO;
        assert_eq!(choose(&servers(&["a", "b"]), Some("b"), now).unwrap(), "b");
        assert_eq!(choose(&servers(&["a"]), Some("b"), SETTLE), None);
        assert_eq!(
            choose(&servers(&["a"]), Some("b"), WAIT_FOR_USUAL).unwrap(),
            "a"
        );
    }

    #[test]
    fn picks_the_address_in_the_own_network() {
        let ip = |text: &str| text.parse::<Ipv4Addr>().unwrap();
        let networks = [(ip("192.168.10.7"), ip("255.255.255.0"))];
        let addresses = vec![ip("127.0.0.1"), ip("10.1.1.5"), ip("192.168.10.2")];
        assert_eq!(
            reachable_address(addresses, &networks),
            Some(ip("192.168.10.2"))
        );
        assert_eq!(reachable_address(vec![ip("127.0.0.1")], &networks), None);
        assert_eq!(
            reachable_address(vec![ip("10.1.1.5")], &networks),
            Some(ip("10.1.1.5"))
        );
    }
}
