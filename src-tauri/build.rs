fn main() {
    #[cfg(target_os = "windows")]
    {
        if let Ok(manifest_dir) = std::env::var("CARGO_MANIFEST_DIR") {
            let mpv_dir = std::path::Path::new(&manifest_dir).join("..").join("mpv");
            if mpv_dir.join("mpv.lib").exists() {
                println!("cargo:rustc-link-search=native={}", mpv_dir.display());
            }
        }
    }
    tauri_build::build()
}
