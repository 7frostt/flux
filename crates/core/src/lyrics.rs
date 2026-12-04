//! Lyrics: time-synced from LRCLIB (duration-strict matching + ranked multi-candidate
//! support), otherwise plain text from LRCLIB or YouTube Music.

use std::collections::HashSet;

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::source::{Source, Track};

/// Bump when the stored `Lyrics` schema/matching quality improves so old cached rows refresh once.
pub const LYRICS_SCHEMA_VERSION: u8 = 3;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Word {
    pub at: f64,
    pub text: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Line {
    /// Seconds from the start of the song.
    pub at: f64,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub words: Option<Vec<Word>>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct LyricCandidate {
    pub id: Option<i64>,
    pub track_name: String,
    pub artist_name: String,
    pub album_name: Option<String>,
    pub duration: Option<f64>,
    pub lines: Vec<Line>,
    pub source: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Lyrics {
    /// Present when the lyrics are time-synced.
    pub lines: Option<Vec<Line>>,
    pub plain: Option<String>,
    /// Where they came from, for credit: "LRCLIB" or "YouTube Music".
    pub source: String,
    /// Ranked synced candidates so the user can switch versions when LRCLIB has multiple matches.
    #[serde(default)]
    pub candidates: Vec<LyricCandidate>,
    #[serde(default)]
    pub version: u8,
}

/// Identifies Flux to LRCLIB, as its API asks, without naming the user.
const USER_AGENT: &str = "Flux/0.2 (open-source desktop music player)";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrclibRecord {
    id: Option<i64>,
    track_name: Option<String>,
    artist_name: Option<String>,
    album_name: Option<String>,
    duration: Option<f64>,
    instrumental: Option<bool>,
    plain_lyrics: Option<String>,
    synced_lyrics: Option<String>,
}

/// Parse LRC text: `[mm:ss.xx]`, `[mm:ss.xxx]`, `[mm:ss:xx]`, optional `[offset:±ms]` header,
/// multiple timestamps per line, and optional enhanced inline `<mm:ss.xx>` word timestamps.
pub fn parse_lrc(text: &str) -> Vec<Line> {
    let mut offset_ms: f64 = 0.0;
    let mut raw_lines: Vec<(f64, String, Option<Vec<Word>>)> = Vec::new();

    for raw in text.lines() {
        let mut rest = raw.trim();
        let mut stamps = Vec::new();
        while let Some(stripped) = rest.strip_prefix('[') {
            let Some(end) = stripped.find(']') else { break };
            let tag = &stripped[..end];
            rest = stripped[end + 1..].trim_start();
            if let Some(t) = parse_stamp(tag) {
                stamps.push(t);
            } else if let Some(ms) = parse_offset_tag(tag) {
                offset_ms = ms;
            }
        }
        if stamps.is_empty() {
            continue;
        }
        let (clean_text, inline_words) = parse_inline_words(rest);
        for at in stamps {
            let words = inline_words.as_ref().map(|ws| {
                ws.iter()
                    .map(|w| Word {
                        at: w.at,
                        text: w.text.clone(),
                    })
                    .collect()
            });
            raw_lines.push((at, clean_text.clone(), words));
        }
    }

    // Standard LRC spec: positive `[offset:500]` shifts lyrics 500ms earlier (`at - 0.5`).
    let shift_secs = offset_ms / 1000.0;
    let mut out: Vec<Line> = raw_lines
        .into_iter()
        .map(|(at, text, words)| Line {
            at: (at - shift_secs).max(0.0),
            text,
            words: words.map(|ws| {
                ws.into_iter()
                    .map(|w| Word {
                        at: (w.at - shift_secs).max(0.0),
                        text: w.text,
                    })
                    .collect()
            }),
        })
        .collect();

    out.sort_by(|a, b| a.at.total_cmp(&b.at));
    out
}

fn parse_offset_tag(tag: &str) -> Option<f64> {
    let (key, val) = tag.split_once(':')?;
    if !key.trim().eq_ignore_ascii_case("offset") {
        return None;
    }
    let ms: f64 = val.trim().parse().ok()?;
    ms.is_finite().then_some(ms)
}

/// Explicit fractional LRC timestamp parser:
/// - `.50` -> `0.50s` (500ms), `.050` -> `0.05s` (50ms), `.5` -> `0.50s` (500ms)
/// - Supports `[mm:ss.xx]`, `[mm:ss.xxx]`, `[mm:ss:xx]`, `[mm:ss,xx]`, and `[mm:ss]`.
fn parse_stamp(tag: &str) -> Option<f64> {
    let tag = tag.trim();
    let (m_str, rest) = tag.split_once(':')?;
    let minutes: f64 = m_str.trim().parse::<u64>().ok()? as f64;
    let (sec_str, frac_str) = if let Some(pair) = rest.split_once('.') {
        (pair.0, Some(pair.1))
    } else if let Some(pair) = rest.split_once(':') {
        (pair.0, Some(pair.1))
    } else if let Some(pair) = rest.split_once(',') {
        (pair.0, Some(pair.1))
    } else {
        (rest, None)
    };
    let secs: f64 = sec_str.trim().parse::<u64>().ok()? as f64;
    if secs >= 60.0 {
        return None;
    }
    let frac: f64 = match frac_str {
        Some(f) => {
            let digits: String = f.trim().chars().take_while(|c| c.is_ascii_digit()).collect();
            if digits.is_empty() {
                0.0
            } else {
                format!("0.{digits}").parse::<f64>().ok()?
            }
        }
        None => 0.0,
    };
    Some(minutes * 60.0 + secs + frac)
}

/// Strip/extract optional enhanced LRC inline word timestamps (`<mm:ss.xx> word`).
fn parse_inline_words(rest: &str) -> (String, Option<Vec<Word>>) {
    if !rest.contains('<') {
        return (rest.to_string(), None);
    }
    let mut words = Vec::new();
    let mut clean_parts = Vec::new();
    let mut cur = rest;
    let mut pending_at: Option<f64> = None;

    while let Some(lt) = cur.find('<') {
        let before = cur[..lt].trim();
        if !before.is_empty() {
            clean_parts.push(before.to_string());
            if let Some(at) = pending_at.take() {
                for tok in before.split_whitespace() {
                    words.push(Word { at, text: tok.to_string() });
                }
            }
        }
        let after_lt = &cur[lt + 1..];
        let Some(gt) = after_lt.find('>') else {
            clean_parts.push(cur[lt..].trim().to_string());
            cur = "";
            break;
        };
        let tag = &after_lt[..gt];
        if let Some(t) = parse_stamp(tag) {
            pending_at = Some(t);
        } else {
            clean_parts.push(cur[lt..lt + 1 + gt + 1].to_string());
        }
        cur = &after_lt[gt + 1..];
    }
    let tail = cur.trim();
    if !tail.is_empty() {
        clean_parts.push(tail.to_string());
        if let Some(at) = pending_at.take() {
            for tok in tail.split_whitespace() {
                words.push(Word { at, text: tok.to_string() });
            }
        }
    }

    let clean_text = clean_parts.join(" ").split_whitespace().collect::<Vec<_>>().join(" ");
    let parsed_words = if words.len() >= 2 { Some(words) } else { None };
    (clean_text, parsed_words)
}

/// Returns true if the text inside `(...)` or `[...]` is YouTube/streaming video noise.
fn is_noise_tag(inner: &str) -> bool {
    let low = inner.trim().to_lowercase();
    if low.is_empty() {
        return true;
    }
    const NOISE_TERMS: &[&str] = &[
        "official",
        "video",
        "audio",
        "lyric",
        "lyrics",
        "visualizer",
        "visualiser",
        "hd",
        "hq",
        "4k",
        "8k",
        "mv",
        "m/v",
        "feat.",
        "feat ",
        "ft.",
        "ft ",
        "featuring",
        "explicit",
        "clean",
        "full song",
        "clip",
        "premiere",
        "vevo",
        "topic",
        "prod.",
        "prod ",
        "with lyrics",
        "music video",
    ];
    NOISE_TERMS.iter().any(|term| {
        if *term == "hd" || *term == "hq" || *term == "4k" || *term == "8k" || *term == "mv" {
            low == *term || low.split(|c: char| !c.is_alphanumeric()).any(|tok| tok == *term)
        } else {
            low.contains(term)
        }
    })
}

/// Strip YouTube/streaming noise like `(Official Video)`, `[HD]`, `(Lyrics)`, `feat. ...` from a title.
pub fn clean_title(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let chars: Vec<char> = raw.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c == '(' || c == '[' {
            let close = if c == '(' { ')' } else { ']' };
            if let Some(rel_end) = chars[i + 1..].iter().position(|&ch| ch == close) {
                let end = i + 1 + rel_end;
                let inner: String = chars[i + 1..end].iter().collect();
                if is_noise_tag(&inner) {
                    i = end + 1;
                    continue;
                }
            }
        }
        out.push(c);
        i += 1;
    }

    // Strip trailing unbracketed `feat. ...`, `ft. ...`, `featuring ...`
    let low = out.to_lowercase();
    let mut cut_at = out.len();
    for marker in [" feat. ", " feat ", " ft. ", " ft ", " featuring "] {
        if let Some(pos) = low.find(marker) {
            cut_at = cut_at.min(pos);
        }
    }
    let trimmed = out[..cut_at].trim();
    // Collapse multiple spaces and strip stray trailing separators (`-`, `|`)
    let collapsed = trimmed.split_whitespace().collect::<Vec<_>>().join(" ");
    let cleaned = collapsed
        .trim_end_matches(|c: char| c == '-' || c == '|' || c == '–' || c == '—')
        .trim()
        .to_string();
    if cleaned.is_empty() {
        raw.trim().to_string()
    } else {
        cleaned
    }
}

/// Strip YouTube auto-generated `- Topic` and `VEVO` noise from artist names.
pub fn clean_artist(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    for suffix in [" - Topic", " - topic", " – Topic", "VEVO"] {
        if let Some(stripped) = s.strip_suffix(suffix) {
            s = stripped.trim().to_string();
        }
    }
    if s.is_empty() {
        raw.trim().to_string()
    } else {
        s
    }
}

fn norm_compare(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace())
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn to_candidate(r: &LrclibRecord) -> Option<LyricCandidate> {
    let lines = r
        .synced_lyrics
        .as_deref()
        .map(parse_lrc)
        .filter(|l| !l.is_empty())?;
    Some(LyricCandidate {
        id: r.id,
        track_name: r.track_name.clone().unwrap_or_default(),
        artist_name: r.artist_name.clone().unwrap_or_default(),
        album_name: r.album_name.clone().filter(|a| !a.trim().is_empty()),
        duration: r.duration,
        lines,
        source: "LRCLIB".into(),
    })
}

/// Score a synced candidate: lower is better.
/// Prioritizes duration within ±3s, then closest absolute duration difference, then title/artist match.
fn candidate_score(
    cand: &LyricCandidate,
    target_duration: f64,
    norm_title: &str,
    norm_artist: &str,
    from_exact_get: bool,
) -> (u8, i64, u8, u8) {
    let diff = if target_duration > 0.0 {
        cand.duration.map(|d| (d - target_duration).abs()).unwrap_or(999.0)
    } else {
        0.0
    };

    // Tier 0: within ±3.0s (preferred duration-strict band)
    // Tier 1: within ±8.0s (acceptable alternate intro/outro)
    // Tier 2: everything else
    let duration_tier = if target_duration <= 0.0 || diff <= 3.0 {
        0
    } else if diff <= 8.0 {
        1
    } else {
        2
    };

    let cand_title = norm_compare(&cand.track_name);
    let cand_artist = norm_compare(&cand.artist_name);
    let title_mismatch = if norm_title.is_empty()
        || cand_title == norm_title
        || cand_title.contains(norm_title)
        || norm_title.contains(&cand_title)
    {
        0
    } else {
        1
    };
    let artist_mismatch = if norm_artist.is_empty()
        || cand_artist == norm_artist
        || cand_artist.contains(norm_artist)
        || norm_artist.contains(&cand_artist)
    {
        0
    } else {
        1
    };

    // Slightly favor exact `/api/get` matches when duration diff is essentially tied.
    let diff_tenths = (diff * 10.0).round() as i64 - if from_exact_get { 2 } else { 0 };
    (duration_tier, diff_tenths.max(-2), title_mismatch, artist_mismatch)
}

async fn lrclib_get(
    http: &reqwest::Client,
    title: &str,
    artist: &str,
    duration_secs: f64,
) -> Option<LrclibRecord> {
    let mut q: Vec<(&str, String)> = vec![
        ("track_name", title.to_string()),
        ("artist_name", artist.to_string()),
    ];
    if duration_secs > 0.0 {
        q.push(("duration", format!("{}", duration_secs.round() as u64)));
    }
    let res = http
        .get("https://lrclib.net/api/get")
        .header("User-Agent", USER_AGENT)
        .query(&q)
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    res.json::<LrclibRecord>().await.ok()
}

async fn lrclib_search(
    http: &reqwest::Client,
    title: &str,
    artist: &str,
) -> Vec<LrclibRecord> {
    // Primary structured search using cleaned track_name + artist_name
    let res = http
        .get("https://lrclib.net/api/search")
        .header("User-Agent", USER_AGENT)
        .query(&[("track_name", title), ("artist_name", artist)])
        .send()
        .await;

    if let Ok(resp) = res {
        if resp.status().is_success() {
            if let Ok(list) = resp.json::<Vec<LrclibRecord>>().await {
                if list.iter().any(|r| r.synced_lyrics.as_deref().is_some_and(|s| !s.trim().is_empty())) {
                    return list;
                }
                // Keep plain results as fallback, but try free-text `q` if no synced hit came back.
                let fallback = lrclib_search_q(http, title, artist).await;
                if !fallback.is_empty() {
                    let mut merged = fallback;
                    merged.extend(list);
                    return merged;
                }
                return list;
            }
        }
    }

    lrclib_search_q(http, title, artist).await
}

async fn lrclib_search_q(http: &reqwest::Client, title: &str, artist: &str) -> Vec<LrclibRecord> {
    let combined = if artist.is_empty() {
        title.to_string()
    } else {
        format!("{title} {artist}")
    };
    let Ok(res) = http
        .get("https://lrclib.net/api/search")
        .header("User-Agent", USER_AGENT)
        .query(&[("q", combined.as_str())])
        .send()
        .await
    else {
        return Vec::new();
    };
    if !res.status().is_success() {
        return Vec::new();
    }
    res.json::<Vec<LrclibRecord>>().await.unwrap_or_default()
}

async fn lrclib(
    http: &reqwest::Client,
    t: &Track,
    duration_override: Option<f64>,
) -> Result<Option<Lyrics>> {
    let raw_artist = t.artists.first().map(String::as_str).unwrap_or("");
    let cleaned_title = clean_title(&t.title);
    let cleaned_artist = clean_artist(raw_artist);

    let duration = duration_override
        .filter(|&d| d.is_finite() && d > 0.0)
        .or_else(|| t.duration.filter(|&d| d > 0).map(|d| d as f64))
        .unwrap_or(0.0);

    // Run exact `/api/get` and `/api/search` concurrently so we get both the exact duration match
    // and alternative synced candidates in a single round-trip.
    let (exact_rec, search_recs) = tokio::join!(
        lrclib_get(http, &cleaned_title, &cleaned_artist, duration),
        lrclib_search(http, &cleaned_title, &cleaned_artist),
    );

    let norm_title = norm_compare(&cleaned_title);
    let norm_artist = norm_compare(&cleaned_artist);

    let mut scored: Vec<((u8, i64, u8, u8), LyricCandidate)> = Vec::new();
    let mut seen_ids: HashSet<i64> = HashSet::new();
    let mut seen_fingerprints: HashSet<String> = HashSet::new();
    let mut best_plain: Option<String> = None;
    let mut instrumental = false;

    let mut ingest = |rec: &LrclibRecord, is_exact: bool| {
        if rec.instrumental == Some(true) && is_exact {
            instrumental = true;
        }
        if best_plain.is_none() {
            if let Some(p) = rec.plain_lyrics.as_ref().filter(|s| !s.trim().is_empty()) {
                best_plain = Some(p.clone());
            }
        }
        if let Some(cand) = to_candidate(rec) {
            if let Some(id) = cand.id {
                if !seen_ids.insert(id) {
                    return;
                }
            }
            // Deduplicate identical synced lyric scripts (same first 3 timestamps + line count)
            let fp = format!(
                "{}:{:.1}:{:.1}:{:.1}",
                cand.lines.len(),
                cand.lines.first().map(|l| l.at).unwrap_or(0.0),
                cand.lines.get(cand.lines.len() / 2).map(|l| l.at).unwrap_or(0.0),
                cand.lines.last().map(|l| l.at).unwrap_or(0.0),
            );
            if !seen_fingerprints.insert(fp) {
                return;
            }
            let score = candidate_score(&cand, duration, &norm_title, &norm_artist, is_exact);
            scored.push((score, cand));
        }
    };

    if let Some(ref rec) = exact_rec {
        ingest(rec, true);
    }
    for rec in &search_recs {
        ingest(rec, false);
    }

    scored.sort_by_key(|(score, _)| *score);

    // Keep up to 8 ranked synced candidates for the switcher UI.
    let candidates: Vec<LyricCandidate> = scored
        .into_iter()
        .take(8)
        .map(|(_, c)| c)
        .collect();

    if let Some(best) = candidates.first() {
        return Ok(Some(Lyrics {
            lines: Some(best.lines.clone()),
            plain: best_plain,
            source: "LRCLIB".into(),
            candidates,
            version: LYRICS_SCHEMA_VERSION,
        }));
    }

    if instrumental {
        return Ok(Some(Lyrics {
            lines: None,
            plain: Some("♪ Instrumental ♪".into()),
            source: "LRCLIB".into(),
            candidates: Vec::new(),
            version: LYRICS_SCHEMA_VERSION,
        }));
    }

    if let Some(plain) = best_plain {
        return Ok(Some(Lyrics {
            lines: None,
            plain: Some(plain),
            source: "LRCLIB".into(),
            candidates: Vec::new(),
            version: LYRICS_SCHEMA_VERSION,
        }));
    }

    Ok(None)
}

/// Find lyrics for `track`: LRCLIB (duration-strict synced + candidates), then YouTube Music plain lyrics.
pub async fn fetch(
    http: &reqwest::Client,
    source: &Source,
    track: &Track,
) -> Result<Option<Lyrics>> {
    fetch_with_duration(http, source, track, None).await
}

pub async fn fetch_with_duration(
    http: &reqwest::Client,
    source: &Source,
    track: &Track,
    duration_override: Option<f64>,
) -> Result<Option<Lyrics>> {
    match lrclib(http, track, duration_override).await {
        Ok(Some(l)) => return Ok(Some(l)),
        Ok(None) => {}
        Err(e) => log::warn!("lrclib {}: {e:#}", track.id),
    }
    Ok(source.yt_lyrics(&track.id).await?.map(|plain| Lyrics {
        lines: None,
        plain: Some(plain),
        source: "YouTube Music".into(),
        candidates: Vec::new(),
        version: LYRICS_SCHEMA_VERSION,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_lrc_with_multiple_stamps() {
        let l = parse_lrc("[00:25.81] Kendime geldim\n[01:02.00][02:10.50]Nakarat\n[ar:Duman]\nno stamp");
        assert_eq!(l.len(), 3);
        assert_eq!(l[0], Line { at: 25.81, text: "Kendime geldim".into(), words: None });
        assert_eq!(l[1].at, 62.0);
        assert_eq!(l[2].text, "Nakarat");
        assert!((l[2].at - 130.5).abs() < 1e-9);
    }

    #[test]
    fn parses_fractional_timestamps_and_offset_tag() {
        let l = parse_lrc("[offset:500]\n[00:10.50] Half second\n[00:12.050] Fifty ms\n[00:14:25] Colon frac");
        assert_eq!(l.len(), 3);
        assert!((l[0].at - 10.0).abs() < 1e-9);
        assert!((l[1].at - 11.55).abs() < 1e-9);
        assert!((l[2].at - 13.75).abs() < 1e-9);
    }

    #[test]
    fn strips_video_and_feat_noise_from_titles() {
        assert_eq!(clean_title("A Thousand Years (Official Music Video) [HD]"), "A Thousand Years");
        assert_eq!(clean_title("Blinding Lights (Official Audio)"), "Blinding Lights");
        assert_eq!(clean_title("Starboy (Lyrics) feat. Daft Punk"), "Starboy");
        assert_eq!(clean_title("Midnight City (Acoustic)"), "Midnight City (Acoustic)");
        assert_eq!(clean_artist("Christina Perri - Topic"), "Christina Perri");
    }

    #[test]
    fn prefers_candidate_closest_to_duration_within_3s() {
        let make = |id, dur| LyricCandidate {
            id: Some(id),
            track_name: "Song".into(),
            artist_name: "Artist".into(),
            album_name: None,
            duration: Some(dur),
            lines: vec![Line { at: 1.0, text: "hi".into(), words: None }],
            source: "LRCLIB".into(),
        };
        let far = make(1, 240.0);
        let close = make(2, 211.0);
        let s_far = candidate_score(&far, 210.0, "song", "artist", false);
        let s_close = candidate_score(&close, 210.0, "song", "artist", false);
        assert!(s_close < s_far);
    }
}
