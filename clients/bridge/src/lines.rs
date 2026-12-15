//! 4-wire lines: opens one multichannel device once and registers every
//! device channel as its own station, like the ports of an intercom matrix.
//! Cameras on the same channel therefore hear each other but not themselves.
//!
//! Channels and talk mode of a line are set in the admin, never here.

use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use anyhow::{anyhow, bail, Context};
use client_core::{
    load_or_create_client_uid, run_control_connection, send_control_request, supported_codecs,
    AudioSettings, ClientConfig, ClientTelemetryCounters, ControlRequest, PlaybackBuffer,
};
use common::{
    ClientCapabilities, ClientRole, Codec, ControlMessage, ControlResponse, EnrollmentStatus,
    OpusProfile, TalkMode, FRAME_MS, MIX_SAMPLES_PER_FRAME, MIX_SAMPLE_RATE,
};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample, SampleFormat, SampleRate, SizedSample, StreamConfig};
use tokio::net::UdpSocket;
use tokio::sync::mpsc;

use crate::{Args, BridgeCliMode, BridgeStatusConfig};

const ENROLL_RETRY: Duration = Duration::from_secs(10);
/// Without audio callbacks for this long the device is gone.
const DEVICE_TIMEOUT: Duration = Duration::from_secs(3);
/// Keeps the line open between words.
const VOX_HOLD: Duration = Duration::from_millis(500);

/// Device channel (counted from 1) and the station it belongs to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Line {
    pub device_channel: usize,
    pub user_id: u16,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LineList(Vec<Line>);

/// Parses `1-8=11-18,10=30`.
pub fn parse_lines(text: &str) -> anyhow::Result<LineList> {
    let mut lines = Vec::new();
    for part in text.split(',').map(str::trim).filter(|p| !p.is_empty()) {
        let (device, station) = part.split_once('=').with_context(|| {
            format!("`{part}`: write device channels = stations, like 1-8=11-18")
        })?;
        let device = parse_range(device)?;
        let station = parse_range(station)?;
        if device.len() != station.len() {
            bail!(
                "`{part}`: {} device channels but {} stations",
                device.len(),
                station.len()
            );
        }
        lines.extend(device.zip(station).map(|(device_channel, user_id)| Line {
            device_channel: usize::from(device_channel),
            user_id,
        }));
    }
    if lines.is_empty() {
        bail!("no lines given");
    }
    let mut channels = HashSet::new();
    let mut stations = HashSet::new();
    for line in &lines {
        if !channels.insert(line.device_channel) {
            bail!("device channel {} is used twice", line.device_channel);
        }
        if !stations.insert(line.user_id) {
            bail!("station {} is used twice", line.user_id);
        }
    }
    Ok(LineList(lines))
}

fn parse_range(text: &str) -> anyhow::Result<std::ops::Range<u16>> {
    let (first, last) = text.split_once('-').unwrap_or((text, text));
    let number = |value: &str| {
        value
            .trim()
            .parse::<u16>()
            .ok()
            .filter(|number| (1..u16::MAX).contains(number))
            .with_context(|| format!("`{value}` is not a valid number"))
    };
    let (first, last) = (number(first)?, number(last)?);
    if last < first {
        bail!("`{text}`: the first number must not be larger than the last");
    }
    Ok(first..last + 1)
}

/// Voice operated switch: a line without signal sends nothing at all.
#[derive(Debug, Clone)]
pub struct Vox {
    threshold: f32,
    hold_left: u32,
}

impl Vox {
    pub fn new(threshold_db: f32) -> Self {
        Self {
            threshold: 10_f32.powf(threshold_db / 20.0),
            hold_left: 0,
        }
    }

    pub fn is_open(&mut self, frame: &[i16]) -> bool {
        let power = frame
            .iter()
            .map(|sample| (f32::from(*sample) / 32_768.0).powi(2))
            .sum::<f32>()
            / frame.len().max(1) as f32;
        if power.sqrt() >= self.threshold {
            self.hold_left = VOX_HOLD.as_millis() as u32 / FRAME_MS;
            true
        } else if self.hold_left > 0 {
            self.hold_left -= 1;
            true
        } else {
            false
        }
    }
}

pub async fn run(args: Args, lines: LineList) -> anyhow::Result<()> {
    let LineList(lines) = lines;
    let base_uid =
        load_or_create_client_uid(args.client_uid.as_deref(), args.identity_file.as_deref())?;

    let mut inputs = Vec::new();
    let mut outputs = Vec::new();
    let mut prepared = Vec::new();
    for line in &lines {
        let telemetry = ClientTelemetryCounters::default();
        let (mic_tx, mic_rx) = mpsc::channel::<Vec<i16>>(8);
        let playback = Arc::new(Mutex::new(PlaybackBuffer::new(
            MIX_SAMPLES_PER_FRAME * 20,
            MIX_SAMPLES_PER_FRAME * 4,
        )));
        inputs.push(LineInput {
            index: line.device_channel - 1,
            frame: Vec::new(),
            tx: mic_tx,
            telemetry: telemetry.clone(),
        });
        outputs.push(LineOutput {
            index: line.device_channel - 1,
            playback: Arc::clone(&playback),
            resampled: Vec::new(),
            position: 0,
        });
        prepared.push((*line, mic_rx, playback, telemetry));
    }

    let settings = Arc::new(AudioSettings::new(args.input_gain, args.output_gain));
    let alive = Arc::new(DeviceWatch::new());
    let needed = lines.iter().map(|line| line.device_channel).max();
    let needed = u16::try_from(needed.unwrap_or(1)).context("device channel too large")?;
    let (input_stream, input_name) =
        open_input(&args, needed, inputs, Arc::clone(&settings), &alive)?;
    let (output_stream, output_name) = open_output(&args, needed, outputs, settings, &alive)?;
    input_stream.play()?;
    output_stream.play()?;
    alive.reset();
    tracing::info!(lines = lines.len(), server = %args.server, "4-wire lines started");

    let mut tasks = tokio::task::JoinSet::new();
    for (line, mic_rx, playback, telemetry) in prepared {
        let status = BridgeStatusConfig {
            mode: BridgeCliMode::Duplex,
            input_device: Some(format!("{input_name} #{}", line.device_channel)),
            output_device: Some(format!("{output_name} #{}", line.device_channel)),
            input_gain: args.input_gain,
            output_gain: args.output_gain,
            note: args.note.clone(),
        };
        let config = line_config(line, &base_uid, args.codec.into(), args.opus_profile.into());
        tasks.spawn(run_line(LineTask {
            line,
            config: Arc::new(Mutex::new(config)),
            server: args.server,
            control: args.control.clone(),
            mic_rx,
            playback,
            telemetry,
            vox: Vox::new(args.vox_db),
            status,
        }));
    }

    tokio::select! {
        Some(result) = tasks.join_next() => result.context("line task panicked")??,
        () = alive.wait_until_silent() => bail!("audio device stopped delivering audio"),
        _ = tokio::signal::ctrl_c() => tracing::info!("bridge shutting down"),
    }
    Ok(())
}

struct LineTask {
    line: Line,
    config: Arc<Mutex<ClientConfig>>,
    server: std::net::SocketAddr,
    control: String,
    mic_rx: mpsc::Receiver<Vec<i16>>,
    playback: Arc<Mutex<PlaybackBuffer>>,
    telemetry: ClientTelemetryCounters,
    vox: Vox,
    status: BridgeStatusConfig,
}

async fn run_line(task: LineTask) -> anyhow::Result<()> {
    let config = task.config;
    let (control_tx, control_rx) = mpsc::channel::<ControlRequest>(16);
    let mut tasks = tokio::task::JoinSet::new();
    tasks.spawn(run_control_connection(
        task.control,
        control_rx,
        Arc::clone(&config),
        None,
    ));
    enroll(&control_tx, &config, task.line).await?;

    let socket = Arc::new(UdpSocket::bind("0.0.0.0:0").await?);
    socket.connect(task.server).await?;
    tasks.spawn(crate::run_registration(
        Arc::clone(&socket),
        Arc::clone(&config),
    ));
    tasks.spawn(crate::run_capture_sender(
        Arc::clone(&socket),
        Arc::clone(&config),
        task.mic_rx,
        task.telemetry.clone(),
        Some(task.vox),
    ));
    tasks.spawn(crate::run_playback_receiver(
        socket,
        Arc::clone(&config),
        Arc::clone(&task.playback),
        task.telemetry.clone(),
    ));
    tasks.spawn(crate::run_bridge_status(
        control_tx.clone(),
        Arc::clone(&config),
        task.status,
    ));
    tasks.spawn(crate::run_bridge_telemetry(
        control_tx,
        config,
        task.playback,
        task.telemetry,
        Instant::now(),
    ));
    match tasks.join_next().await {
        Some(result) => result.context("line task panicked")?,
        None => Ok(()),
    }
}

/// Registers the line. A problem with one line must not stop the others, so
/// this keeps trying and says what is wrong.
async fn enroll(
    control_tx: &mpsc::Sender<ControlRequest>,
    config: &Arc<Mutex<ClientConfig>>,
    line: Line,
) -> anyhow::Result<()> {
    let station = line.user_id;
    loop {
        let client_uid = config.lock().unwrap().client_uid.clone();
        let hello = ControlMessage::Hello {
            user_id: station,
            requested_user_id: Some(station),
            client_uid,
            codecs: supported_codecs(),
            buttons: Vec::new(),
            capabilities: ClientCapabilities::bridge(),
            role: ClientRole::Bridge,
        };
        match send_control_request(control_tx, hello).await? {
            ControlResponse::Hello {
                user_id,
                enrollment: EnrollmentStatus::Enrolled,
                preconfigured,
                ..
            } if user_id == station => {
                if preconfigured {
                    tracing::info!(station, channel = line.device_channel, "line connected");
                } else {
                    tracing::warn!(
                        station,
                        "station has no settings yet; assign its channels in the admin"
                    );
                }
                return Ok(());
            }
            ControlResponse::Hello {
                user_id,
                enrollment: EnrollmentStatus::Enrolled,
                ..
            } => tracing::error!(
                station,
                assigned = user_id,
                "station is taken by another device; release it in the admin under Geräte-Anmeldung"
            ),
            ControlResponse::Hello { enrollment, .. } => {
                tracing::warn!(station, ?enrollment, "waiting for approval in the admin");
            }
            ControlResponse::Error { message } => {
                tracing::warn!(station, %message, "line could not register");
            }
            other => tracing::warn!(station, ?other, "unexpected hello response"),
        }
        tokio::time::sleep(ENROLL_RETRY).await;
    }
}

fn line_config(
    line: Line,
    base_uid: &str,
    codec: Codec,
    opus_profile: OpusProfile,
) -> ClientConfig {
    ClientConfig {
        user_id: line.user_id,
        client_uid: format!("{base_uid}-line-{}", line.user_id),
        talk_mode: TalkMode::Muted,
        codec,
        opus_profile,
        ..crate::base_config()
    }
}

/// Notices when the device stops calling back, e.g. because it was unplugged.
struct DeviceWatch {
    started: Instant,
    input: AtomicU64,
    output: AtomicU64,
}

impl DeviceWatch {
    fn new() -> Self {
        Self {
            started: Instant::now(),
            input: AtomicU64::new(0),
            output: AtomicU64::new(0),
        }
    }

    fn now(&self) -> u64 {
        self.started.elapsed().as_millis() as u64
    }

    fn reset(&self) {
        self.input.store(self.now(), Ordering::Relaxed);
        self.output.store(self.now(), Ordering::Relaxed);
    }

    fn silent_for(&self) -> Duration {
        let last = self
            .input
            .load(Ordering::Relaxed)
            .min(self.output.load(Ordering::Relaxed));
        Duration::from_millis(self.now().saturating_sub(last))
    }

    async fn wait_until_silent(&self) {
        while self.silent_for() < DEVICE_TIMEOUT {
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
    }
}

struct LineInput {
    index: usize,
    frame: Vec<i16>,
    tx: mpsc::Sender<Vec<i16>>,
    telemetry: ClientTelemetryCounters,
}

/// Splits the interleaved device signal into one frame stream per line.
struct LineSplitter {
    lines: Vec<LineInput>,
    channels: usize,
    rate: u32,
    settings: Arc<AudioSettings>,
}

impl LineSplitter {
    fn push<T>(&mut self, data: &[T])
    where
        T: SizedSample,
        i16: FromSample<T>,
    {
        let frame_len = self.rate as usize * FRAME_MS as usize / 1_000;
        let gain = self.settings.mic_gain();
        for line in &mut self.lines {
            for frame in data.chunks_exact(self.channels) {
                line.frame
                    .push(apply_gain(i16::from_sample(frame[line.index]), gain));
                if line.frame.len() < frame_len {
                    continue;
                }
                let samples = common::resample_linear(&line.frame, self.rate, MIX_SAMPLE_RATE);
                line.frame.clear();
                if line.tx.try_send(samples).is_err() {
                    line.telemetry.record_tx_queue_drop();
                }
            }
        }
    }
}

struct LineOutput {
    index: usize,
    playback: Arc<Mutex<PlaybackBuffer>>,
    resampled: Vec<i16>,
    position: usize,
}

/// Writes every line to its own device channel; unused channels stay silent.
struct LineJoiner {
    lines: Vec<LineOutput>,
    channels: usize,
    rate: u32,
    settings: Arc<AudioSettings>,
}

impl LineJoiner {
    fn fill<T>(&mut self, data: &mut [T])
    where
        T: SizedSample + FromSample<i16>,
    {
        data.fill(T::from_sample(0_i16));
        let gain = self.settings.speaker_gain();
        for line in &mut self.lines {
            for frame in data.chunks_exact_mut(self.channels) {
                if line.position >= line.resampled.len() {
                    let mut playback = line.playback.lock().unwrap();
                    let mix = (0..MIX_SAMPLES_PER_FRAME)
                        .map(|_| {
                            let (left, right) = playback.pop_stereo().unwrap_or((0, 0));
                            ((i32::from(left) + i32::from(right)) / 2) as i16
                        })
                        .collect::<Vec<_>>();
                    drop(playback);
                    line.resampled = common::resample_linear(&mix, MIX_SAMPLE_RATE, self.rate);
                    line.position = 0;
                }
                let sample = line.resampled.get(line.position).copied().unwrap_or(0);
                line.position += 1;
                frame[line.index] = T::from_sample(apply_gain(sample, gain));
            }
        }
    }
}

fn apply_gain(sample: i16, gain: f32) -> i16 {
    (f32::from(sample) * gain)
        .clamp(f32::from(i16::MIN), f32::from(i16::MAX))
        .round() as i16
}

const FORMATS: [SampleFormat; 4] = [
    SampleFormat::I32,
    SampleFormat::F32,
    SampleFormat::I16,
    SampleFormat::U16,
];

/// Device settings to try, best first.
fn stream_candidates(
    ranges: Vec<cpal::SupportedStreamConfigRange>,
    needed: u16,
    forced_channels: Option<u16>,
) -> anyhow::Result<Vec<(StreamConfig, SampleFormat)>> {
    let config = |channels, rate| StreamConfig {
        channels,
        sample_rate: SampleRate(rate),
        buffer_size: cpal::BufferSize::Default,
    };
    if let Some(channels) = forced_channels {
        if channels < needed {
            bail!("--device-channels {channels} is less than device channel {needed}");
        }
        return Ok(FORMATS
            .iter()
            .map(|format| (config(channels, MIX_SAMPLE_RATE), *format))
            .collect());
    }
    let most = ranges.iter().map(|range| range.channels()).max();
    let mut found = ranges
        .iter()
        .filter(|range| range.channels() >= needed)
        .filter_map(|range| {
            let format = FORMATS.iter().position(|f| *f == range.sample_format())?;
            let rate = MIX_SAMPLE_RATE.clamp(range.min_sample_rate().0, range.max_sample_rate().0);
            let key = (rate != MIX_SAMPLE_RATE, range.channels(), format);
            Some((key, (config(range.channels(), rate), FORMATS[format])))
        })
        .collect::<Vec<_>>();
    found.sort_by_key(|(key, _)| *key);
    if found.is_empty() {
        bail!(
            "device offers {} channels, but channel {needed} is needed \
             (for cards with more than 32 channels set --device-channels)",
            most.unwrap_or(0)
        );
    }
    Ok(found.into_iter().map(|(_, candidate)| candidate).collect())
}

fn open_first<S>(
    candidates: Vec<(StreamConfig, SampleFormat)>,
    mut build: impl FnMut(&StreamConfig, SampleFormat) -> anyhow::Result<S>,
) -> anyhow::Result<S> {
    let mut last_error = anyhow!("no usable device format");
    for (config, format) in candidates {
        match build(&config, format) {
            Ok(stream) => {
                tracing::info!(
                    channels = config.channels,
                    rate = config.sample_rate.0,
                    ?format,
                    "opened audio device"
                );
                return Ok(stream);
            }
            Err(err) => last_error = err,
        }
    }
    Err(last_error)
}

fn open_input(
    args: &Args,
    needed: u16,
    lines: Vec<LineInput>,
    settings: Arc<AudioSettings>,
    alive: &Arc<DeviceWatch>,
) -> anyhow::Result<(cpal::Stream, String)> {
    let host = cpal::default_host();
    let device = crate::select_device(
        host.input_devices().context("list input devices")?,
        args.input_device.as_deref(),
        "input",
        || host.default_input_device(),
    )?;
    let name = device.name().unwrap_or_else(|_| "input".to_string());
    let ranges = device
        .supported_input_configs()
        .map_or_else(|_| Vec::new(), Iterator::collect);
    let candidates = stream_candidates(ranges, needed, args.device_channels)
        .with_context(|| format!("input device `{name}`"))?;
    // Shared, because a rejected format hands nothing back.
    let splitter = Arc::new(Mutex::new(LineSplitter {
        lines,
        channels: 1,
        rate: MIX_SAMPLE_RATE,
        settings,
    }));
    let stream = open_first(candidates, |config, format| {
        {
            let mut splitter = splitter.lock().unwrap();
            splitter.channels = usize::from(config.channels);
            splitter.rate = config.sample_rate.0;
        }
        let splitter = Arc::clone(&splitter);
        let alive = Arc::clone(alive);
        match format {
            SampleFormat::I32 => input_stream::<i32>(&device, config, splitter, alive),
            SampleFormat::F32 => input_stream::<f32>(&device, config, splitter, alive),
            SampleFormat::I16 => input_stream::<i16>(&device, config, splitter, alive),
            SampleFormat::U16 => input_stream::<u16>(&device, config, splitter, alive),
            other => bail!("unsupported input sample format: {other:?}"),
        }
    })
    .with_context(|| format!("open input device `{name}`"))?;
    Ok((stream, name))
}

fn input_stream<T>(
    device: &cpal::Device,
    config: &StreamConfig,
    splitter: Arc<Mutex<LineSplitter>>,
    alive: Arc<DeviceWatch>,
) -> anyhow::Result<cpal::Stream>
where
    T: SizedSample,
    i16: FromSample<T>,
{
    Ok(device.build_input_stream(
        config,
        move |data: &[T], _| {
            alive.input.store(alive.now(), Ordering::Relaxed);
            splitter.lock().unwrap().push(data);
        },
        |err| tracing::error!(%err, "bridge input stream error"),
        None,
    )?)
}

fn open_output(
    args: &Args,
    needed: u16,
    lines: Vec<LineOutput>,
    settings: Arc<AudioSettings>,
    alive: &Arc<DeviceWatch>,
) -> anyhow::Result<(cpal::Stream, String)> {
    let host = cpal::default_host();
    let device = crate::select_device(
        host.output_devices().context("list output devices")?,
        args.output_device.as_deref(),
        "output",
        || host.default_output_device(),
    )?;
    let name = device.name().unwrap_or_else(|_| "output".to_string());
    let ranges = device
        .supported_output_configs()
        .map_or_else(|_| Vec::new(), Iterator::collect);
    let candidates = stream_candidates(ranges, needed, args.device_channels)
        .with_context(|| format!("output device `{name}`"))?;
    let joiner = Arc::new(Mutex::new(LineJoiner {
        lines,
        channels: 1,
        rate: MIX_SAMPLE_RATE,
        settings,
    }));
    let stream = open_first(candidates, |config, format| {
        {
            let mut joiner = joiner.lock().unwrap();
            joiner.channels = usize::from(config.channels);
            joiner.rate = config.sample_rate.0;
        }
        let joiner = Arc::clone(&joiner);
        let alive = Arc::clone(alive);
        match format {
            SampleFormat::I32 => output_stream::<i32>(&device, config, joiner, alive),
            SampleFormat::F32 => output_stream::<f32>(&device, config, joiner, alive),
            SampleFormat::I16 => output_stream::<i16>(&device, config, joiner, alive),
            SampleFormat::U16 => output_stream::<u16>(&device, config, joiner, alive),
            other => bail!("unsupported output sample format: {other:?}"),
        }
    })
    .with_context(|| format!("open output device `{name}`"))?;
    Ok((stream, name))
}

fn output_stream<T>(
    device: &cpal::Device,
    config: &StreamConfig,
    joiner: Arc<Mutex<LineJoiner>>,
    alive: Arc<DeviceWatch>,
) -> anyhow::Result<cpal::Stream>
where
    T: SizedSample + FromSample<i16>,
{
    Ok(device.build_output_stream(
        config,
        move |data: &mut [T], _| {
            alive.output.store(alive.now(), Ordering::Relaxed);
            joiner.lock().unwrap().fill(data);
        },
        |err| tracing::error!(%err, "bridge output stream error"),
        None,
    )?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(device_channel: usize, user_id: u16) -> Line {
        Line {
            device_channel,
            user_id,
        }
    }

    #[test]
    fn parses_ranges_and_single_lines() {
        assert_eq!(
            parse_lines("1-3=11-13, 10=30").unwrap().0,
            vec![line(1, 11), line(2, 12), line(3, 13), line(10, 30)]
        );
    }

    #[test]
    fn rejects_wrong_line_lists() {
        for wrong in [
            "",
            "1-8",
            "1-8=11-17",
            "0=11",
            "3-1=11-13",
            "1=11,1=12",
            "1=11,2=11",
            "a=b",
        ] {
            assert!(parse_lines(wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn vox_opens_on_signal_and_closes_after_the_hold() {
        let mut vox = Vox::new(-40.0);
        let silence = [0_i16; MIX_SAMPLES_PER_FRAME];
        let noise = [100_i16; MIX_SAMPLES_PER_FRAME]; // about -50 dBFS
        let voice = [3_000_i16; MIX_SAMPLES_PER_FRAME]; // about -21 dBFS
        assert!(!vox.is_open(&silence));
        assert!(!vox.is_open(&noise));
        assert!(vox.is_open(&voice));
        let open = (0..1_000).take_while(|_| vox.is_open(&noise)).count();
        assert_eq!(open, 500 / FRAME_MS as usize);
    }

    #[test]
    fn every_line_gets_only_its_own_device_channel() {
        let mut receivers = Vec::new();
        let lines = [0, 2]
            .map(|index| {
                let (tx, rx) = mpsc::channel(8);
                receivers.push(rx);
                LineInput {
                    index,
                    frame: Vec::new(),
                    tx,
                    telemetry: ClientTelemetryCounters::default(),
                }
            })
            .into();
        let mut splitter = LineSplitter {
            lines,
            channels: 4,
            rate: MIX_SAMPLE_RATE,
            settings: Arc::new(AudioSettings::new(1.0, 1.0)),
        };
        let data = [100_i16, 200, 300, 400].repeat(MIX_SAMPLES_PER_FRAME);
        // Callbacks do not line up with 20 ms frames.
        for part in data.chunks(4 * 100) {
            splitter.push(part);
        }
        assert_eq!(
            receivers[0].try_recv().unwrap(),
            vec![100; MIX_SAMPLES_PER_FRAME]
        );
        assert_eq!(
            receivers[1].try_recv().unwrap(),
            vec![300; MIX_SAMPLES_PER_FRAME]
        );
    }

    #[test]
    fn every_line_plays_on_its_own_device_channel() {
        let lines = [(1, 500_i16), (3, 700)]
            .map(|(index, value)| {
                let mut playback = PlaybackBuffer::new(MIX_SAMPLES_PER_FRAME * 4, 0);
                playback.push(&vec![value; MIX_SAMPLES_PER_FRAME]);
                LineOutput {
                    index,
                    playback: Arc::new(Mutex::new(playback)),
                    resampled: Vec::new(),
                    position: 0,
                }
            })
            .into();
        let mut joiner = LineJoiner {
            lines,
            channels: 4,
            rate: MIX_SAMPLE_RATE,
            settings: Arc::new(AudioSettings::new(1.0, 1.0)),
        };
        let mut data = vec![99_i16; 4 * 480];
        joiner.fill(&mut data);
        assert!(data.chunks(4).all(|frame| frame == [0, 500, 0, 700]));
    }

    #[test]
    fn prefers_48_khz_and_the_smallest_fitting_device_layout() {
        let range = |channels, rate, format| {
            cpal::SupportedStreamConfigRange::new(
                channels,
                SampleRate(rate),
                SampleRate(rate),
                cpal::SupportedBufferSize::Unknown,
                format,
            )
        };
        let ranges = vec![
            range(2, 48_000, SampleFormat::I32),
            range(8, 44_100, SampleFormat::I32),
            range(16, 48_000, SampleFormat::I16),
            range(8, 48_000, SampleFormat::I16),
            range(8, 48_000, SampleFormat::I32),
        ];
        let best = &stream_candidates(ranges.clone(), 8, None).unwrap()[0];
        assert_eq!((best.0.channels, best.0.sample_rate.0), (8, 48_000));
        assert_eq!(best.1, SampleFormat::I32);
        assert!(stream_candidates(ranges, 17, None).is_err());
        let forced = stream_candidates(Vec::new(), 8, Some(64)).unwrap();
        assert!(forced.iter().all(|(config, _)| config.channels == 64));
        assert!(stream_candidates(Vec::new(), 8, Some(4)).is_err());
    }

    #[test]
    fn lines_have_their_own_identity_and_start_without_channels() {
        let config = line_config(line(3, 13), "box", Codec::Pcm48, OpusProfile::default());
        assert_eq!(config.client_uid, "box-line-13");
        assert_eq!(config.role, ClientRole::Bridge);
        assert!(config.listen.is_empty() && config.tx.is_empty());
        assert!(config.active_tx_targets().is_empty());
    }
}
