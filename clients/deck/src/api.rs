//! Minimal HTTP client for the Pi client's local API (127.0.0.1 only, so a
//! plain blocking TCP request is enough and keeps dependencies small).

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

use anyhow::{bail, Context};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Clone)]
pub struct LocalApi {
    host: String,
    port: u16,
    token: Option<String>,
}

impl LocalApi {
    pub fn parse(url: &str, token: Option<String>) -> anyhow::Result<Self> {
        let rest = url
            .strip_prefix("http://")
            .context("local API URL must start with http://")?;
        let authority = rest.split('/').next().unwrap_or(rest);
        let (host, port) = match authority.rsplit_once(':') {
            Some((host, port)) => (host.to_string(), port.parse().context("invalid port")?),
            None => (authority.to_string(), 80),
        };
        if host.is_empty() {
            bail!("local API URL has no host");
        }
        Ok(Self {
            host,
            port,
            token: token.filter(|token| !token.is_empty()),
        })
    }

    pub fn get_state(&self) -> anyhow::Result<(ClientState, Value)> {
        let body = self.request("GET", "/state", None)?;
        let raw: Value = serde_json::from_str(&body).context("invalid /state JSON")?;
        let state = serde_json::from_value(raw.clone()).context("unexpected /state shape")?;
        Ok((state, raw))
    }

    pub fn post(&self, path: &str) -> anyhow::Result<()> {
        self.request("POST", path, None).map(|_| ())
    }

    pub fn put_json(&self, path: &str, body: &Value) -> anyhow::Result<()> {
        self.request("PUT", path, Some(&body.to_string()))
            .map(|_| ())
    }

    fn request(&self, method: &str, path: &str, body: Option<&str>) -> anyhow::Result<String> {
        let mut stream = TcpStream::connect((self.host.as_str(), self.port))
            .with_context(|| format!("connect {}:{}", self.host, self.port))?;
        stream.set_read_timeout(Some(Duration::from_secs(2)))?;
        stream.set_write_timeout(Some(Duration::from_secs(2)))?;
        let body = body.unwrap_or("");
        let auth = self
            .token
            .as_deref()
            .map(|token| format!("Authorization: Bearer {token}\r\n"))
            .unwrap_or_default();
        write!(
            stream,
            "{method} {path} HTTP/1.1\r\nHost: {}:{}\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{auth}\r\n{body}",
            self.host,
            self.port,
            body.len()
        )?;
        let mut response = Vec::new();
        stream.read_to_end(&mut response)?;
        parse_response(&response)
    }
}

fn parse_response(response: &[u8]) -> anyhow::Result<String> {
    let text = String::from_utf8_lossy(response);
    let (head, body) = text
        .split_once("\r\n\r\n")
        .context("malformed HTTP response")?;
    let status: u16 = head
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .and_then(|code| code.parse().ok())
        .context("missing HTTP status")?;
    let chunked = head.lines().any(|line| {
        line.to_ascii_lowercase()
            .starts_with("transfer-encoding: chunked")
    });
    let body = if chunked {
        decode_chunked(body)
    } else {
        body.to_string()
    };
    if !(200..300).contains(&status) {
        bail!("HTTP {status}: {}", body.trim());
    }
    Ok(body)
}

fn decode_chunked(mut body: &str) -> String {
    let mut out = String::new();
    while let Some((size, rest)) = body.split_once("\r\n") {
        let Ok(size) = usize::from_str_radix(size.trim(), 16) else {
            break;
        };
        if size == 0 || rest.len() < size {
            break;
        }
        out.push_str(&rest[..size]);
        body = rest[size..].trim_start_matches("\r\n");
    }
    out
}

/// The part of `/state` the deck needs. Unknown fields are ignored.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct ClientState {
    pub user_id: u16,
    pub listen: Vec<u16>,
    pub tx: Vec<u16>,
    pub vol: HashMap<u16, f32>,
    pub talker_vol: HashMap<u16, f32>,
    pub talk_mode: String,
    pub regular_talk_active: bool,
    pub keyed_channels: Vec<u16>,
    pub latched_channels: Vec<u16>,
    pub own_channel: Option<u16>,
    /// Set when the station has an ON AIR key.
    pub on_air_channel: Option<u16>,
    /// ON AIR is pressed, as confirmed by the server.
    pub on_air: bool,
    /// The microphone is on air right now, not interrupted by a talk key.
    pub on_air_live: bool,
    pub channel_order: Vec<u16>,
    pub channel_rosters: Vec<Roster>,
    pub ifb: Ifb,
    /// Channels switched off on this deck, so that they can be switched on
    /// again. Filled in by the deck, not part of `/state`.
    #[serde(skip)]
    pub switched_off: Vec<u16>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Ifb {
    pub enabled: bool,
    pub program: Vec<u16>,
    pub interrupt: Vec<u16>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Roster {
    pub channel_id: u16,
    pub name: Option<String>,
    pub members: Vec<Member>,
}

#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
#[serde(default)]
pub struct Member {
    pub user_id: u16,
    pub name: String,
    pub present: bool,
    pub transmitting: bool,
    pub keyed: bool,
    pub own_channel: Option<u16>,
    /// Where a station may talk, only sent on its own channel.
    pub talks_to: Vec<u16>,
}

/// Body for `PUT /config`, built from the raw `/state` so every field the
/// operator did not touch is sent back unchanged.
pub fn config_body(
    raw: &Value,
    listen: &[u16],
    vol: &HashMap<u16, f32>,
    talker_vol: &HashMap<u16, f32>,
) -> Value {
    let field = |name: &str, default: Value| raw.get(name).cloned().unwrap_or(default);
    let gains = |values: &HashMap<u16, f32>| {
        values
            .iter()
            .map(|(id, gain)| (id.to_string(), json!(gain)))
            .collect::<serde_json::Map<String, Value>>()
    };
    json!({
        "listen": listen,
        "tx": field("tx", json!([])),
        "vol": gains(vol),
        "talker_vol": gains(talker_vol),
        "codec": field("codec", json!("pcm16")),
        "opus_profile": field("opus_profile", json!("speech_24_standard")),
        "talk_mode": field("talk_mode", json!("ptt")),
        "priority": field("priority", json!(false)),
        "priority_channels": field("priority_channels", json!([])),
        "ifb": field("ifb", json!({ "enabled": false, "program": [], "interrupt": [], "duck_gain": 0.125 })),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_url_and_response() {
        let api = LocalApi::parse("http://127.0.0.1:41001", None).unwrap();
        assert_eq!((api.host.as_str(), api.port), ("127.0.0.1", 41001));
        let ok = parse_response(b"HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\n{}").unwrap();
        assert_eq!(ok, "{}");
        let chunked = parse_response(
            b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2\r\n{}\r\n0\r\n\r\n",
        )
        .unwrap();
        assert_eq!(chunked, "{}");
        assert!(parse_response(b"HTTP/1.1 403 Forbidden\r\n\r\nlocked").is_err());
    }

    #[test]
    fn parses_state_with_string_volume_keys() {
        let raw = json!({ "user_id": 2, "tx": [1, 4], "vol": { "4": 0.5 }, "talker_vol": { "7": 0.25 }, "own_channel": 4 });
        let state: ClientState = serde_json::from_value(raw.clone()).unwrap();
        assert_eq!(state.vol.get(&4), Some(&0.5));
        let body = config_body(&raw, &[1, 4], &state.vol, &state.talker_vol);
        assert_eq!(body["listen"], json!([1, 4]));
        assert_eq!(body["vol"]["4"], json!(0.5));
        assert_eq!(body["talker_vol"]["7"], json!(0.25));
        assert_eq!(body["tx"], json!([1, 4]));
    }
}
