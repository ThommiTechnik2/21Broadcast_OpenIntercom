//! Key images (120x120) and the touch strip (800x100) of the Stream Deck+.

use std::convert::Infallible;

use embedded_graphics::mono_font::iso_8859_1::{FONT_6X13, FONT_9X18_BOLD};
use embedded_graphics::mono_font::{MonoFont, MonoTextStyle};
use embedded_graphics::pixelcolor::Rgb888;
use embedded_graphics::prelude::*;
use embedded_graphics::primitives::{PrimitiveStyle, PrimitiveStyleBuilder, Rectangle};
use embedded_graphics::text::{Alignment, Baseline, Text, TextStyleBuilder};
use image::{DynamicImage, Rgb, RgbImage};

use crate::logic;

pub const KEY_SIZE: u32 = 120;
pub const STRIP_WIDTH: u32 = 800;
pub const STRIP_HEIGHT: u32 = 100;
const SEGMENT: i32 = 200;
const BAR_WIDTH: i32 = 114;

pub const BG: Rgb888 = Rgb888::new(0x1f, 0x29, 0x37);
pub const BG_EMPTY: Rgb888 = Rgb888::new(0x0b, 0x0f, 0x14);
pub const WHITE: Rgb888 = Rgb888::new(0xff, 0xff, 0xff);
pub const MUTED_TEXT: Rgb888 = Rgb888::new(0x8a, 0x97, 0xa6);
pub const LIVE: Rgb888 = Rgb888::new(0xdc, 0x26, 0x26);
pub const CALL: Rgb888 = Rgb888::new(0xfa, 0xcc, 0x15);
pub const CALL_DIM: Rgb888 = Rgb888::new(0x71, 0x5c, 0x0a);
pub const INK: Rgb888 = Rgb888::new(0x14, 0x20, 0x2e);
pub const LISTEN: Rgb888 = Rgb888::new(0x03, 0x69, 0xa1);
pub const REACHABLE: Rgb888 = Rgb888::new(0x43, 0xe0, 0x6b);
pub const OFF: Rgb888 = Rgb888::new(0xff, 0x8a, 0x3d);
pub const LOWER: Rgb888 = Rgb888::new(0xc0, 0x84, 0xfc);

/// Everything a key image depends on; equal looks are not redrawn.
#[derive(Debug, Clone, PartialEq)]
pub struct KeyLook {
    pub title: String,
    pub sub: String,
    pub bg: Rgb888,
    pub fg: Rgb888,
    pub border: Option<Rgb888>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SegmentLook {
    pub name: String,
    pub state: String,
    pub listening: bool,
    /// Not monitored, but its calls come through: green level.
    pub reachable: bool,
    /// The dial sets the key in the lower row.
    pub lower: bool,
    pub own: bool,
    pub incoming: bool,
    /// Listen level in dB, see `logic::DB_OFF`.
    pub db: i32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct StripLook {
    pub segments: Vec<Option<SegmentLook>>,
    pub page: String,
    pub banner: Option<String>,
}

struct Canvas<'a>(&'a mut RgbImage);

impl OriginDimensions for Canvas<'_> {
    fn size(&self) -> Size {
        Size::new(self.0.width(), self.0.height())
    }
}

impl DrawTarget for Canvas<'_> {
    type Color = Rgb888;
    type Error = Infallible;

    fn draw_iter<I>(&mut self, pixels: I) -> Result<(), Self::Error>
    where
        I: IntoIterator<Item = Pixel<Self::Color>>,
    {
        let (w, h) = (self.0.width() as i32, self.0.height() as i32);
        for Pixel(point, color) in pixels {
            if (0..w).contains(&point.x) && (0..h).contains(&point.y) {
                self.0.put_pixel(
                    point.x as u32,
                    point.y as u32,
                    Rgb([color.r(), color.g(), color.b()]),
                );
            }
        }
        Ok(())
    }
}

fn text(
    canvas: &mut Canvas,
    value: &str,
    at: Point,
    font: &'static MonoFont<'static>,
    color: Rgb888,
) {
    let style = MonoTextStyle::new(font, color);
    let layout = TextStyleBuilder::new()
        .alignment(Alignment::Center)
        .baseline(Baseline::Middle)
        .build();
    let _ = Text::with_text_style(value, at, style, layout).draw(canvas);
}

fn fill(canvas: &mut Canvas, rect: Rectangle, color: Rgb888) {
    let _ = rect
        .into_styled(PrimitiveStyle::with_fill(color))
        .draw(canvas);
}

fn frame(canvas: &mut Canvas, rect: Rectangle, color: Rgb888, width: u32) {
    let style = PrimitiveStyleBuilder::new()
        .stroke_color(color)
        .stroke_width(width)
        .build();
    let _ = rect.into_styled(style).draw(canvas);
}

/// Word-wraps to at most `lines` lines of `width` characters.
pub fn wrap(value: &str, width: usize, lines: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for word in value.split_whitespace() {
        let mut word: String = word.chars().take(width).collect();
        match out.last_mut() {
            Some(line) if line.chars().count() + 1 + word.chars().count() <= width => {
                line.push(' ');
                line.push_str(&word);
            }
            _ => {
                if out.len() == lines {
                    let last = out.last_mut().expect("lines > 0");
                    if last.chars().count() < width {
                        last.push('.');
                    }
                    break;
                }
                out.push(std::mem::take(&mut word));
            }
        }
    }
    out
}

pub fn key_image(look: &KeyLook) -> DynamicImage {
    let mut img = RgbImage::new(KEY_SIZE, KEY_SIZE);
    let mut canvas = Canvas(&mut img);
    let full = Rectangle::new(Point::zero(), Size::new(KEY_SIZE, KEY_SIZE));
    fill(&mut canvas, full, look.bg);
    if let Some(border) = look.border {
        frame(&mut canvas, full, border, 8);
    }
    let lines = wrap(&look.title, 12, 3);
    let line_height = 20;
    let block = line_height * lines.len() as i32;
    let center = if look.sub.is_empty() { 60 } else { 50 };
    let top = center - block / 2 + line_height / 2;
    for (i, line) in lines.iter().enumerate() {
        text(
            &mut canvas,
            line,
            Point::new(60, top + i as i32 * line_height),
            &FONT_9X18_BOLD,
            look.fg,
        );
    }
    if !look.sub.is_empty() {
        let sub: String = look.sub.chars().take(18).collect();
        text(&mut canvas, &sub, Point::new(60, 96), &FONT_6X13, look.fg);
    }
    DynamicImage::ImageRgb8(img)
}

pub fn strip_image(look: &StripLook) -> DynamicImage {
    let mut img = RgbImage::new(STRIP_WIDTH, STRIP_HEIGHT);
    let mut canvas = Canvas(&mut img);
    fill(
        &mut canvas,
        Rectangle::new(Point::zero(), Size::new(STRIP_WIDTH, STRIP_HEIGHT)),
        BG_EMPTY,
    );
    for (i, segment) in look.segments.iter().enumerate() {
        let x = i as i32 * SEGMENT;
        let area = Rectangle::new(
            Point::new(x + 3, 3),
            Size::new(SEGMENT as u32 - 6, STRIP_HEIGHT - 6),
        );
        let Some(seg) = segment else {
            continue;
        };
        fill(&mut canvas, area, if seg.listening { LISTEN } else { BG });
        if seg.incoming {
            frame(&mut canvas, area, CALL, 4);
        } else if seg.lower {
            frame(&mut canvas, area, LOWER, 4);
        } else if seg.own {
            frame(&mut canvas, area, WHITE, 2);
        }
        let name: String = seg.name.chars().take(20).collect();
        text(
            &mut canvas,
            &name,
            Point::new(x + 100, 24),
            &FONT_9X18_BOLD,
            WHITE,
        );
        text(
            &mut canvas,
            &seg.state,
            Point::new(x + 100, 48),
            &FONT_6X13,
            WHITE,
        );
        // Level bar from off to the maximum, a tick marks 0 dB.
        let width =
            |db: i32| ((db - logic::DB_OFF) * BAR_WIDTH / (logic::DB_MAX - logic::DB_OFF)).max(0);
        let bar = |from: i32, y: i32, width: i32, height: u32| {
            Rectangle::new(
                Point::new(x + 14 + from, y),
                Size::new(width as u32, height),
            )
        };
        fill(&mut canvas, bar(0, 64, BAR_WIDTH, 12), INK);
        fill(
            &mut canvas,
            bar(0, 64, width(seg.db), 12),
            if seg.reachable { REACHABLE } else { WHITE },
        );
        fill(&mut canvas, bar(width(0) - 1, 61, 2, 18), CALL);
        text(
            &mut canvas,
            &logic::db_text(seg.db),
            Point::new(x + 162, 70),
            &FONT_9X18_BOLD,
            if seg.db == logic::DB_OFF { OFF } else { WHITE },
        );
        if seg.lower {
            text(
                &mut canvas,
                "untere Reihe",
                Point::new(x + 100, 86),
                &FONT_6X13,
                LOWER,
            );
        }
    }
    if !look.page.is_empty() {
        text(
            &mut canvas,
            &look.page,
            Point::new(780, 10),
            &FONT_6X13,
            MUTED_TEXT,
        );
    }
    if let Some(banner) = &look.banner {
        let band = Rectangle::new(Point::new(0, 82), Size::new(STRIP_WIDTH, 18));
        fill(&mut canvas, band, CALL);
        let banner: String = banner.chars().take(120).collect();
        text(&mut canvas, &banner, Point::new(400, 91), &FONT_6X13, INK);
    }
    DynamicImage::ImageRgb8(img)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wraps_words() {
        assert_eq!(
            wrap("Kamera Produktion", 12, 3),
            vec!["Kamera", "Produktion"]
        );
        assert_eq!(wrap("Regie", 12, 3), vec!["Regie"]);
        assert_eq!(wrap("a b c d e f", 1, 2), vec!["a", "b"]);
    }

    #[test]
    fn renders_sizes() {
        let key = key_image(&KeyLook {
            title: "AL-Funk".into(),
            sub: "> AL".into(),
            bg: CALL,
            fg: INK,
            border: Some(LIVE),
        });
        assert_eq!((key.width(), key.height()), (KEY_SIZE, KEY_SIZE));
        let strip = strip_image(&StripLook {
            segments: vec![None; 4],
            page: "1/2".into(),
            banner: Some("Rufer".into()),
        });
        assert_eq!((strip.width(), strip.height()), (STRIP_WIDTH, STRIP_HEIGHT));
    }
}

#[cfg(test)]
mod preview {
    use super::*;

    /// `DECK_PREVIEW_DIR=/tmp/x cargo test -p deck preview` writes PPM previews.
    #[test]
    fn preview() {
        let Ok(dir) = std::env::var("DECK_PREVIEW_DIR") else {
            return;
        };
        let save = |name: &str, img: DynamicImage| {
            let rgb = img.to_rgb8();
            let mut out = format!("P6\n{} {}\n255\n", rgb.width(), rgb.height()).into_bytes();
            out.extend_from_slice(rgb.as_raw());
            std::fs::write(format!("{dir}/{name}.ppm"), out).unwrap();
        };
        let key = |title: &str, sub: &str, bg, fg| {
            key_image(&KeyLook {
                title: title.into(),
                sub: sub.into(),
                bg,
                fg,
                border: None,
            })
        };
        save("k1", key("Kamera Produktion", "", BG, WHITE));
        save("k2", key("AL-Funk", "> AL", CALL, INK));
        save("k3", key("Regie", "GERASTET", LIVE, WHITE));
        save("k4", key("Bildtechnik", "SPRICHT", LIVE, WHITE));
        let on_air = |sub: &str, bg, border| {
            key_image(&KeyLook {
                title: "ON AIR".into(),
                sub: sub.into(),
                bg,
                fg: WHITE,
                border,
            })
        };
        save("k5", on_air("aus", BG_EMPTY, None));
        save("k6", on_air("AUF SENDUNG", LIVE, Some(WHITE)));
        save("k7", on_air("unterbrochen", BG, Some(LIVE)));
        let seg = |name: &str, state: &str, listening, own, incoming, db| {
            let lower = name == "Grafik";
            Some(SegmentLook {
                reachable: lower,
                lower,
                name: name.into(),
                state: state.into(),
                listening,
                own,
                incoming,
                db,
            })
        };
        save(
            "strip",
            strip_image(&StripLook {
                segments: vec![
                    seg("BiMi", "eigener Kanal", true, true, false, 0),
                    seg("Regie", "hören", true, false, false, logic::DB_OFF),
                    seg("Ton", "> Client 3", true, false, true, 3),
                    seg("Grafik", "", false, false, false, -12),
                ],
                page: "1/3".into(),
                banner: None,
            }),
        );
    }
}
