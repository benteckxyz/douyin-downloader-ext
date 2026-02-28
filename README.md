# 🎶 Douyin Video Downloader — Chrome/Edge Extension

A lightweight Chrome/Edge extension that captures and downloads videos from **Douyin (抖音)** with one click.

## ✨ Features

- 🔍 **Auto-detect** video streams as they load on Douyin pages
- ⬇️ **One-click download** directly from the browser
- 🎬 **Original quality** — downloads the actual video stream, no re-encoding
- 🔔 **Badge counter** shows number of detected videos
- 🌙 **Dark premium UI** popup with download buttons
- 🛡️ **Privacy-first** — no data sent to any server, everything runs locally

## 📦 Installation

1. **Download** or clone this repository
2. Open **Chrome** → `chrome://extensions` (or **Edge** → `edge://extensions`)
3. Enable **Developer mode** (toggle in top-right corner)
4. Click **Load unpacked** → select this folder
5. The 🎶 icon will appear in your toolbar

## 🚀 How to Use

1. Navigate to any Douyin video page (e.g. `https://www.douyin.com/video/...`)
2. **Play the video** — the extension will automatically intercept video streams
3. Click the 🎶 extension icon in the toolbar
4. You'll see the detected video streams with a **Download** button
5. Click **Download** → choose where to save

## 🛠️ How It Works

| Component | Purpose |
|---|---|
| `background.js` | Intercepts network requests to video CDNs (`douyinvod.com`, `bytevclk.com`, etc.) |
| `content.js` | Intercepts XHR/fetch API responses, scans `<video>` elements, injects download button on the player |
| `popup.html/js` | Shows detected videos with download buttons in a sleek dark UI |

The extension works by passively listening to network traffic when you browse Douyin. When a video loads, the CDN requests are captured and stored. You can then download the original video file directly.

## 📋 Requirements

- Chrome 88+ or Edge 88+ (Manifest V3 support)
- No additional software needed

## ⚠️ Note

- You need to **play the video** on the page for the extension to detect the stream
- Douyin may require a VPN or Chinese IP to access videos depending on your region
- This extension is for personal use only

## 📄 License

MIT
