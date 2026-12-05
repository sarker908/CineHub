/* CineHub HTML5 Player Experiment
 * Isolated test module. Remove this file and its script tag to roll back.
 * Accepts direct MP4/WebM URLs and HLS (.m3u8) URLs. Embed URLs are not direct media URLs.
 */
(() => {
    'use strict';

    const STYLE_ID = 'ch-html5-test-style';
    const UI_ID = 'ch-html5-test-ui';
    let video = null;
    let hls = null;
    let savedEmbedUrl = '';
    let nativeTrackHandler = null;

    const $ = (selector, root = document) => root.querySelector(selector);

    function addStyles() {
        if ($('#' + STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${UI_ID}{margin:12px 0 14px;padding:12px;background:#101014;border:1px solid rgba(255,255,255,.12);border-radius:10px}
            #${UI_ID} .ch-test-switch{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
            #${UI_ID} button{cursor:pointer}
            #${UI_ID} .ch-test-mode{border:1px solid rgba(255,255,255,.18);background:#1b1b22;color:#ddd;padding:8px 13px;border-radius:7px;font:inherit;font-size:12px}
            #${UI_ID} .ch-test-mode.active{background:#a71924;border-color:#c52b37;color:#fff}
            #${UI_ID} .ch-test-controls{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
            #${UI_ID} input{flex:1;min-width:180px;background:#08080b;border:1px solid #393943;color:#fff;padding:10px 12px;border-radius:7px;font:inherit;font-size:12px}
            #${UI_ID} .ch-test-load{background:#c52230;color:#fff;border:0;padding:10px 16px;border-radius:7px;font:inherit;font-size:12px}
            #${UI_ID} .ch-test-audio{display:flex;align-items:center;gap:9px;margin-top:10px;color:#aaa;font-size:12px}
            #${UI_ID} select{background:#17171d;color:#fff;border:1px solid #444;padding:7px 10px;border-radius:6px;max-width:220px}
            #${UI_ID} .ch-test-note{margin:9px 0 0;color:#92929d;font-size:11px;line-height:1.5}
            #ch-html5-test-stage{background:#000;aspect-ratio:16/9;width:100%;display:flex;align-items:center;justify-content:center}
            #ch-html5-test-stage video{width:100%;height:100%;max-height:70vh;background:#000}
            #ch-html5-test-status{color:#aaa;font-size:12px;margin-top:8px;min-height:16px}
            @media(max-width:600px){#${UI_ID}{padding:9px}#${UI_ID} .ch-test-controls{display:grid;grid-template-columns:1fr}#${UI_ID} .ch-test-controls input{width:100%;box-sizing:border-box}}
        `;
        document.head.appendChild(style);
    }

    function destroyMedia() {
        if (hls) {
            try { hls.destroy(); } catch (_) {}
            hls = null;
        }
        if (video) {
            if (nativeTrackHandler && video.audioTracks) {
                try { video.audioTracks.removeEventListener('addtrack', nativeTrackHandler); } catch (_) {}
                try { video.audioTracks.removeEventListener('change', nativeTrackHandler); } catch (_) {}
            }
            video.pause();
            video.removeAttribute('src');
            video.load();
            video = null;
        }
    }

    function setStatus(message) {
        const el = $('#ch-html5-test-status');
        if (el) el.textContent = message;
    }

    function renderAudioOptions(tracks, selected, onSelect) {
        const select = $('#ch-html5-test-audio-select');
        const label = $('#ch-html5-test-audio-label');
        if (!select || !label) return;
        select.innerHTML = '';
        if (!tracks || tracks.length < 2) {
            select.disabled = true;
            const option = document.createElement('option');
            option.textContent = tracks && tracks.length === 1 ? 'Only one audio track' : 'No switchable tracks detected';
            option.value = '';
            select.appendChild(option);
            label.style.display = 'flex';
            return;
        }
        tracks.forEach((track, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            option.textContent = track.label || track.name || track.lang || track.language || `Audio ${index + 1}`;
            select.appendChild(option);
        });
        select.disabled = false;
        select.value = String(Math.max(0, selected || 0));
        select.onchange = () => onSelect(Number(select.value));
        label.style.display = 'flex';
    }

    function inspectNativeAudioTracks() {
        if (!video) return;
        const list = video.audioTracks;
        if (!list) {
            renderAudioOptions([], 0, () => {});
            setStatus('This browser does not expose the video file’s internal audio tracks.');
            return;
        }
        const refresh = () => {
            const tracks = Array.from({ length: list.length }, (_, i) => list[i]);
            const selected = tracks.findIndex(track => track.enabled);
            renderAudioOptions(tracks, selected < 0 ? 0 : selected, index => {
                for (let i = 0; i < list.length; i++) list[i].enabled = i === index;
            });
            if (tracks.length > 1) setStatus('Native audio tracks detected. Select a language above.');
            else setStatus('Video loaded. No alternate audio tracks are exposed by this browser.');
        };
        nativeTrackHandler = refresh;
        try {
            list.addEventListener('addtrack', refresh);
            list.addEventListener('change', refresh);
        } catch (_) {}
        video.addEventListener('loadedmetadata', refresh, { once: true });
        refresh();
    }

    function loadMedia(url) {
        destroyMedia();
        const stage = $('#ch-html5-test-stage');
        if (!stage) return;
        stage.innerHTML = '<video id="ch-html5-test-video" controls playsinline preload="metadata"></video>';
        video = $('#ch-html5-test-video');
        renderAudioOptions([], 0, () => {});
        setStatus('Loading direct media URL…');

        if (/\.m3u8(?:$|[?#])/i.test(url) && window.Hls && window.Hls.isSupported()) {
            hls = new window.Hls({ enableWorker: true });
            hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
                const tracks = hls.audioTracks || [];
                renderAudioOptions(tracks, hls.audioTrack, index => { hls.audioTrack = index; });
                setStatus(tracks.length > 1 ? 'HLS audio tracks detected.' : 'HLS loaded. No alternate audio tracks found.');
                video.play().catch(() => {});
            });
            hls.on(window.Hls.Events.ERROR, (_, data) => {
                if (data && data.fatal) setStatus('HLS playback error: ' + (data.details || data.type || 'unknown error'));
            });
            hls.loadSource(url);
            hls.attachMedia(video);
        } else {
            video.src = url;
            video.addEventListener('error', () => {
                setStatus('Could not play this URL. Check that it is a direct MP4/WebM or supported HLS URL, not an embed page.');
            }, { once: true });
            video.addEventListener('loadedmetadata', () => {
                inspectNativeAudioTracks();
                setStatus('Video loaded. Audio-track switching depends on browser support and the file format.');
            }, { once: true });
            video.play().catch(() => {});
        }
    }

    function ensureUI() {
        const playerWrap = $('#player-wrap');
        const iframeOuter = $('.player-iframe-wrap-outer', playerWrap || document);
        const topBar = $('.player-top-bar', playerWrap || document);
        if (!playerWrap || !iframeOuter || !topBar || $('#' + UI_ID)) return;
        addStyles();

        const ui = document.createElement('section');
        ui.id = UI_ID;
        ui.innerHTML = `
            <div class="ch-test-switch" role="group" aria-label="Playback mode">
                <button type="button" class="ch-test-mode active" data-mode="streamtape">Streamtape Player</button>
                <button type="button" class="ch-test-mode" data-mode="html5">HTML5 File Player (Test)</button>
            </div>
            <div class="ch-test-html5" style="display:none">
                <div class="ch-test-controls">
                    <input id="ch-html5-test-url" type="url" placeholder="Paste a direct .mp4, .webm or .m3u8 URL">
                    <button type="button" class="ch-test-load" id="ch-html5-test-load">Load Video</button>
                </div>
                <div class="ch-test-audio" id="ch-html5-test-audio-label">
                    <label for="ch-html5-test-audio-select">Audio track</label>
                    <select id="ch-html5-test-audio-select" disabled><option>No tracks detected yet</option></select>
                </div>
                <div id="ch-html5-test-stage" style="display:none"></div>
                <div id="ch-html5-test-status" role="status">Paste a direct video-file URL to test HTML5 playback.</div>
                <p class="ch-test-note">This is a separate test player. Streamtape embed links cannot be used here. MP4 alternate-audio switching depends on browser support; HLS audio renditions are handled through hls.js.</p>
            </div>
        `;
        topBar.insertAdjacentElement('afterend', ui);

        const streamBtn = $('[data-mode="streamtape"]', ui);
        const html5Btn = $('[data-mode="html5"]', ui);
        const html5Panel = $('.ch-test-html5', ui);

        function setMode(mode) {
            const isHtml5 = mode === 'html5';
            streamBtn.classList.toggle('active', !isHtml5);
            html5Btn.classList.toggle('active', isHtml5);
            html5Panel.style.display = isHtml5 ? 'block' : 'none';
            iframeOuter.style.display = isHtml5 ? 'none' : '';
            if (isHtml5) {
                const iframe = $('#active-player-iframe', iframeOuter);
                if (iframe && iframe.src && iframe.src !== 'about:blank') {
                    savedEmbedUrl = iframe.src;
                    iframe.src = 'about:blank';
                }
            } else if (savedEmbedUrl) {
                const iframe = $('#active-player-iframe', iframeOuter);
                if (iframe) iframe.src = savedEmbedUrl;
                savedEmbedUrl = '';
            }
            if (!isHtml5) destroyMedia();
        }

        streamBtn.addEventListener('click', () => setMode('streamtape'));
        html5Btn.addEventListener('click', () => setMode('html5'));
        $('#ch-html5-test-load', ui).addEventListener('click', () => {
            const raw = $('#ch-html5-test-url', ui).value.trim();
            let parsed;
            try { parsed = new URL(raw); } catch (_) { setStatus('Enter a valid direct video URL.'); return; }
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
                setStatus('Only HTTP or HTTPS media URLs are supported.');
                return;
            }
            $('#ch-html5-test-stage', ui).style.display = 'flex';
            loadMedia(parsed.href);
        });
        $('#ch-html5-test-url', ui).addEventListener('keydown', event => {
            if (event.key === 'Enter') $('#ch-html5-test-load', ui).click();
        });
    }

    function boot() {
        ensureUI();
        const observer = new MutationObserver(() => {
            if (!$('#' + UI_ID)) ensureUI();
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    window.CineHubHTML5Test = { load: loadMedia, destroy: destroyMedia };
})();
