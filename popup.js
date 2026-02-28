/* ================================================================
   Douyin Video Downloader — Popup Logic
   Shows detected video URLs and provides download buttons.
   ================================================================ */

const $content = document.getElementById('content');
const $status = document.getElementById('status');
const $statusDot = document.getElementById('status-dot');
const $statusText = document.getElementById('status-text');

function humanSize(bytes) {
    if (!bytes) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return `${bytes.toFixed(1)} ${units[i]}`;
}

function sanitizeFilename(name) {
    return name.replace(/[<>:"/\\|?*]/g, '_').substring(0, 80) || 'douyin_video';
}

async function init() {
    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab) {
        showNotDouyin();
        return;
    }

    // Check if on Douyin
    if (!tab.url?.includes('douyin.com')) {
        showNotDouyin();
        return;
    }

    // Ask background for detected videos
    chrome.runtime.sendMessage({ type: 'GET_VIDEOS', tabId: tab.id }, (response) => {
        if (chrome.runtime.lastError) {
            showEmpty();
            return;
        }

        if (!response || !response.videos || response.videos.length === 0) {
            showEmpty();
            return;
        }

        showVideos(response.videos, response.title);
    });
}

function showNotDouyin() {
    $status.remove();
    $content.innerHTML = `
    <div class="not-douyin">
      <div class="not-douyin__icon">🌐</div>
      <div class="not-douyin__title">Not a Douyin Page</div>
      <div class="not-douyin__desc">
        Open a video on <strong>douyin.com</strong> to use this extension.
        <br>The extension will automatically detect videos.
      </div>
    </div>
  `;
}

function showEmpty() {
    $statusDot.className = 'status__dot waiting';
    $statusText.textContent = 'Waiting for video...';

    const emptyHtml = `
    <div class="empty">
      <div class="empty__icon">📺</div>
      <div class="empty__title">No Videos Detected Yet</div>
      <div class="empty__desc">
        Play the video on the page first.<br>
        The extension captures video streams<br>
        as they load in your browser.
      </div>
    </div>
  `;

    // Insert after status
    const existingEmpty = $content.querySelector('.empty');
    if (!existingEmpty) {
        $content.insertAdjacentHTML('beforeend', emptyHtml);
    }
}

function showVideos(videos, title) {
    $statusDot.className = 'status__dot active';
    $statusText.textContent = `${videos.length} video stream${videos.length > 1 ? 's' : ''} detected`;

    // Remove empty state if present
    const empty = $content.querySelector('.empty');
    if (empty) empty.remove();

    // Create video list
    let listHtml = '<div class="video-list">';

    // Deduplicate and sort by size (largest first)
    const seen = new Set();
    const uniqueVideos = videos.filter(v => {
        // Use a simplified key for dedup
        const key = v.cleanUrl.replace(/\?.*$/, '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).sort((a, b) => (b.size || 0) - (a.size || 0));

    uniqueVideos.forEach((video, index) => {
        const filename = sanitizeFilename(title || 'douyin_video') + '.mp4';
        const sizeText = video.size ? humanSize(video.size) : 'Unknown size';

        // Determine quality label from URL
        let quality = 'Video';
        if (video.fullUrl.includes('720p') || video.fullUrl.includes('720')) quality = '720p';
        if (video.fullUrl.includes('1080p') || video.fullUrl.includes('1080')) quality = '1080p';
        if (video.fullUrl.includes('2160') || video.fullUrl.includes('4k')) quality = '4K';

        listHtml += `
      <div class="video-item">
        <div class="video-item__header">
          <span class="video-item__icon">🎬</span>
          <div class="video-item__info">
            <div class="video-item__name">${quality} Stream #${index + 1}</div>
            <div class="video-item__size">${sizeText}</div>
          </div>
        </div>
        <button class="video-item__btn" data-url="${encodeURIComponent(video.fullUrl)}" data-filename="${encodeURIComponent(filename)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Download
        </button>
      </div>
    `;
    });

    listHtml += '</div>';

    // Remove old list
    const existingList = $content.querySelector('.video-list');
    if (existingList) existingList.remove();

    $content.insertAdjacentHTML('beforeend', listHtml);

    // Add click handlers
    $content.querySelectorAll('.video-item__btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const url = decodeURIComponent(btn.dataset.url);
            const filename = decodeURIComponent(btn.dataset.filename);

            btn.textContent = 'Starting...';
            btn.disabled = true;

            chrome.runtime.sendMessage({
                type: 'DOWNLOAD_VIDEO',
                url: url,
                filename: filename,
            }, (resp) => {
                if (resp?.success) {
                    btn.innerHTML = '✓ Downloaded';
                    btn.style.background = '#00D26A';
                } else {
                    btn.textContent = 'Failed — Try again';
                    btn.disabled = false;
                }
            });
        });
    });
}

// Init
init();
