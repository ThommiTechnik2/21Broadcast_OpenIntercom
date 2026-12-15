use clap::Parser;

fn main() -> anyhow::Result<()> {
    desktop::init_tracing()?;
    let args = desktop::Args::parse();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()?;
    let result = runtime.block_on(desktop::run(args));
    // The command loop waits for keyboard input on a thread that cannot be
    // cancelled. Dropping the runtime would wait for it until the next Return.
    runtime.shutdown_background();
    let _ = crossterm::terminal::disable_raw_mode();
    result
}
