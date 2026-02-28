/* ================================================================
   Douyin Video Downloader — Content Script
   Runs on douyin.com pages to detect video elements and extract info.
   ================================================================ */

(function () {
    'use strict';

    // ── Send page title to background ──────────────────────────────────

    function sendTitle() {
        const title = document.title?.replace(/\s*-\s*抖音.*$/, '').trim() || 'Douyin Video';
        chrome.runtime.sendMessage({ type: 'SET_TITLE', title });
    }

    // ── Watch for video elements ───────────────────────────────────────

    function scanForVideos() {
        const videos = document.querySelectorAll('video');
        const urls = [];

        videos.forEach(video => {
            // Check src attribute
            if (video.src && !video.src.startsWith('blob:')) {
                urls.push(video.src);
            }
            if (video.currentSrc && !video.currentSrc.startsWith('blob:')) {
                urls.push(video.currentSrc);
            }

            // Check source elements
            video.querySelectorAll('source').forEach(source => {
                if (source.src && !source.src.startsWith('blob:')) {
                    urls.push(source.src);
                }
            });
        });

        if (urls.length > 0) {
            chrome.runtime.sendMessage({
                type: 'VIDEO_FROM_CONTENT',
                urls: urls,
                title: document.title?.replace(/\s*-\s*抖音.*$/, '').trim() || '',
            });
        }
    }

    // ── Intercept XHR/fetch to catch API responses with video URLs ─────

    function interceptNetwork() {
        // Intercept XMLHttpRequest
        const origOpen = XMLHttpRequest.prototype.open;
        const origSend = XMLHttpRequest.prototype.send;

        XMLHttpRequest.prototype.open = function (method, url) {
            this._douyinUrl = url;
            return origOpen.apply(this, arguments);
        };

        XMLHttpRequest.prototype.send = function () {
            if (this._douyinUrl && this._douyinUrl.includes('aweme/v1/web/aweme/detail')) {
                this.addEventListener('load', function () {
                    try {
                        const data = JSON.parse(this.responseText);
                        extractFromApiResponse(data);
                    } catch (e) { /* ignore */ }
                });
            }
            return origSend.apply(this, arguments);
        };

        // Intercept fetch
        const origFetch = window.fetch;
        window.fetch = function (...args) {
            const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';

            return origFetch.apply(this, args).then(response => {
                if (url.includes('aweme/v1/web/aweme/detail')) {
                    const cloned = response.clone();
                    cloned.json().then(data => {
                        extractFromApiResponse(data);
                    }).catch(() => { });
                }
                return response;
            });
        };
    }

    function extractFromApiResponse(data) {
        try {
            const aweme = data?.aweme_detail;
            if (!aweme) return;

            const video = aweme.video;
            if (!video) return;

            const urls = [];

            // play_addr
            const playAddr = video.play_addr;
            if (playAddr?.url_list) {
                urls.push(...playAddr.url_list);
            }

            // download_addr
            const downloadAddr = video.download_addr;
            if (downloadAddr?.url_list) {
                urls.push(...downloadAddr.url_list);
            }

            // bit_rate (different quality options)
            if (video.bit_rate) {
                for (const br of video.bit_rate) {
                    if (br.play_addr?.url_list) {
                        urls.push(...br.play_addr.url_list);
                    }
                }
            }

            if (urls.length > 0) {
                chrome.runtime.sendMessage({
                    type: 'VIDEO_FROM_CONTENT',
                    urls: urls.filter(u => u && !u.startsWith('blob:')),
                    title: aweme.desc || document.title?.replace(/\s*-\s*抖音.*$/, '').trim() || '',
                });
            }
        } catch (e) {
            console.log('[Douyin DL] Error parsing API response:', e);
        }
    }

    // ── Inject download button on video cards ──────────────────────────

    function injectDownloadButton() {
        // Find the main video player container
        const playerContainers = document.querySelectorAll(
            '.xgplayer, [class*="video-player"], [class*="player-container"]'
        );

        playerContainers.forEach(container => {
            if (container.querySelector('.douyin-dl-btn')) return; // Already injected

            const btn = document.createElement('button');
            btn.className = 'douyin-dl-btn';
            btn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
      `;
            btn.title = 'Download Video (Douyin DL)';
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                // Open popup or trigger download
                chrome.runtime.sendMessage({ type: 'TRIGGER_DOWNLOAD' });
            });
            container.style.position = 'relative';
            container.appendChild(btn);
        });
    }

    // ── Initialize ─────────────────────────────────────────────────────

    // Wait for page to settle
    setTimeout(() => {
        sendTitle();
        scanForVideos();
        interceptNetwork();
        injectDownloadButton();
    }, 2000);

    // Re-scan periodically (SPA navigation)
    const observer = new MutationObserver(() => {
        setTimeout(() => {
            sendTitle();
            scanForVideos();
            injectDownloadButton();
        }, 1000);
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
    });

    // Also scan on URL changes (SPA)
    let lastUrl = location.href;
    setInterval(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            setTimeout(() => {
                sendTitle();
                scanForVideos();
            }, 2000);
        }
    }, 1000);
})();
