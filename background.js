/* ================================================================
   Douyin Video Downloader — Background Service Worker
   Intercepts video requests and stores URLs for download.
   ================================================================ */

// Store intercepted video URLs per tab
const videoStore = new Map(); // tabId -> { urls: Set, title: string }

// Video CDN patterns to capture
const VIDEO_CDN_PATTERNS = [
    /douyinvod\.com.*\.(mp4|m4s|flv)/i,
    /v\d+-web\.douyinvod\.com/i,
    /bytevclk\.com.*video/i,
    /bytecdn\.cn.*video/i,
    /amemv\.com.*\.(mp4|m4s)/i,
    /pstatp\.com.*\.(mp4|m4s)/i,
    /ixigua\.com.*\.(mp4|m4s)/i,
    /douyinvod\.com\/[a-f0-9]+\//i,
];

// Mime types that indicate video
const VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/x-flv', 'application/octet-stream'];

// ── Listen for web requests to video CDNs ────────────────────────────

chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
        const url = details.url;
        const tabId = details.tabId;

        if (tabId < 0) return; // Not from a tab

        // Check if URL matches video patterns
        const isVideo = VIDEO_CDN_PATTERNS.some(pattern => pattern.test(url));

        if (isVideo) {
            if (!videoStore.has(tabId)) {
                videoStore.set(tabId, { urls: new Set(), title: '' });
            }

            const store = videoStore.get(tabId);

            // Normalize URL (remove range params for deduplication)
            const cleanUrl = url.split('?')[0];

            // Only add if it looks like a full video (not a tiny segment)
            if (!store.urls.has(cleanUrl)) {
                store.urls.add(cleanUrl);

                // Also store the full URL with params (may need for auth)
                store.fullUrls = store.fullUrls || new Map();
                store.fullUrls.set(cleanUrl, url);

                console.log(`[Douyin DL] Captured video URL for tab ${tabId}:`, url.substring(0, 100));

                // Update badge
                chrome.action.setBadgeText({ text: String(store.urls.size), tabId });
                chrome.action.setBadgeBackgroundColor({ color: '#FE2C55', tabId });
            }
        }
    },
    {
        urls: [
            "*://*.douyinvod.com/*",
            "*://*.bytevclk.com/*",
            "*://*.bytecdn.cn/*",
            "*://*.amemv.com/*",
            "*://*.pstatp.com/*",
            "*://*.ixigua.com/*",
            "*://*.douyincdn.com/*",
        ]
    }
);

// Also listen for responses to check content-type
chrome.webRequest.onHeadersReceived.addListener(
    (details) => {
        const url = details.url;
        const tabId = details.tabId;

        if (tabId < 0) return;

        // Check content-type header for video
        const contentType = details.responseHeaders?.find(
            h => h.name.toLowerCase() === 'content-type'
        )?.value || '';

        if (VIDEO_MIMES.some(mime => contentType.includes(mime))) {
            // Check size (skip tiny responses like error pages)
            const contentLength = details.responseHeaders?.find(
                h => h.name.toLowerCase() === 'content-length'
            )?.value;

            const size = parseInt(contentLength || '0');

            // Only track videos larger than 100KB (skip tiny segments/trackers)
            if (size > 100000 || !contentLength) {
                if (!videoStore.has(tabId)) {
                    videoStore.set(tabId, { urls: new Set(), title: '' });
                }

                const store = videoStore.get(tabId);
                const cleanUrl = url.split('?')[0];

                if (!store.urls.has(cleanUrl)) {
                    store.urls.add(cleanUrl);
                    store.fullUrls = store.fullUrls || new Map();
                    store.fullUrls.set(cleanUrl, url);
                    store.sizes = store.sizes || new Map();
                    if (size) store.sizes.set(cleanUrl, size);

                    console.log(`[Douyin DL] Video response (${contentType}, ${size} bytes):`, url.substring(0, 100));

                    chrome.action.setBadgeText({ text: String(store.urls.size), tabId });
                    chrome.action.setBadgeBackgroundColor({ color: '#FE2C55', tabId });
                }
            }
        }
    },
    {
        urls: ["<all_urls>"]
    },
    ["responseHeaders"]
);

// ── Clean up when tab closes ─────────────────────────────────────────

chrome.tabs.onRemoved.addListener((tabId) => {
    videoStore.delete(tabId);
});

// ── Reset when navigating to a new URL ───────────────────────────────

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.url) {
        videoStore.delete(tabId);
        chrome.action.setBadgeText({ text: '', tabId });
    }
});

// ── Message handler for popup / content script ───────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'GET_VIDEOS') {
        const tabId = message.tabId;
        const store = videoStore.get(tabId);

        if (store && store.urls.size > 0) {
            const videos = [];
            for (const cleanUrl of store.urls) {
                const fullUrl = store.fullUrls?.get(cleanUrl) || cleanUrl;
                const size = store.sizes?.get(cleanUrl) || 0;
                videos.push({ cleanUrl, fullUrl, size });
            }
            sendResponse({ videos, title: store.title || '' });
        } else {
            sendResponse({ videos: [], title: '' });
        }
        return true; // Keep channel open for async
    }

    if (message.type === 'SET_TITLE') {
        const tabId = sender.tab?.id;
        if (tabId && videoStore.has(tabId)) {
            videoStore.get(tabId).title = message.title;
        }
    }

    if (message.type === 'DOWNLOAD_VIDEO') {
        const { url, filename } = message;
        chrome.downloads.download({
            url: url,
            filename: filename || 'douyin_video.mp4',
            saveAs: true,
        }, (downloadId) => {
            sendResponse({ success: !!downloadId, downloadId });
        });
        return true; // Keep channel open
    }

    if (message.type === 'VIDEO_FROM_CONTENT') {
        // Content script found video URLs
        const tabId = sender.tab?.id;
        if (tabId) {
            if (!videoStore.has(tabId)) {
                videoStore.set(tabId, { urls: new Set(), title: '' });
            }
            const store = videoStore.get(tabId);
            for (const url of (message.urls || [])) {
                const cleanUrl = url.split('?')[0];
                if (!store.urls.has(cleanUrl)) {
                    store.urls.add(cleanUrl);
                    store.fullUrls = store.fullUrls || new Map();
                    store.fullUrls.set(cleanUrl, url);
                }
            }
            if (message.title) store.title = message.title;

            chrome.action.setBadgeText({ text: String(store.urls.size), tabId });
            chrome.action.setBadgeBackgroundColor({ color: '#FE2C55', tabId });
        }
    }
});
