// CampusX Pre-Hydration Chunk Recovery Guard
// Prevents Webpack's dead-<script> tag timeout trap and auto-recovers stalled/failed chunks.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var STORAGE_KEY = 'campusx_chunk_auto_reload_v2';
  var MAX_RELOADS = 2;
  var WINDOW_MS = 30000;
  var retriedSrcs = {};

  function triggerSafeReload() {
    try {
      var now = Date.now();
      var raw = window.sessionStorage.getItem(STORAGE_KEY);
      var state = raw ? JSON.parse(raw) : { count: 0, ts: now };
      if (!state || typeof state.ts !== 'number' || now - state.ts > WINDOW_MS) {
        state = { count: 0, ts: now };
      }
      if (state.count >= MAX_RELOADS) return;
      state.count += 1;
      state.ts = now;
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      window.location.reload();
    } catch (_err) {
      // Ignore storage restrictions
    }
  }

  function isChunkErrorLike(value) {
    if (!value) return false;
    var name = typeof value === 'object' && value.name ? String(value.name) : '';
    var msg =
      typeof value === 'string'
        ? value
        : typeof value === 'object' && value.message
        ? String(value.message)
        : '';
    return (
      name === 'ChunkLoadError' ||
      /ChunkLoadError|Loading chunk|CSS_CHUNK_LOAD_FAILED/i.test(msg)
    );
  }

  function retryChunkScript(scriptEl) {
    if (!scriptEl || scriptEl.tagName !== 'SCRIPT') return;
    var src = scriptEl.getAttribute('src') || '';
    if (src.indexOf('/_next/static/chunks/') === -1) return;
    var baseSrc = src.split('?')[0];
    if (scriptEl.parentNode) {
      scriptEl.parentNode.removeChild(scriptEl);
    }
    var attempts = retriedSrcs[baseSrc] || 0;
    if (attempts >= 2) {
      triggerSafeReload();
      return;
    }
    retriedSrcs[baseSrc] = attempts + 1;
    var fresh = document.createElement('script');
    fresh.src = baseSrc + '?retry=' + Date.now();
    fresh.async = true;
    document.head.appendChild(fresh);
  }

  // 1. Capture-phase listener removes failed Next.js chunk <script> tags immediately
  // and re-injects a fresh request so Webpack never attaches to a dead DOM node.
  window.addEventListener(
    'error',
    function (event) {
      var target = event && event.target;
      if (target && target.tagName === 'SCRIPT') {
        var src = target.getAttribute('src') || '';
        if (src.indexOf('/_next/static/chunks/') !== -1) {
          retryChunkScript(target);
        }
        return;
      }

      if (isChunkErrorLike(event && (event.error || event.message))) {
        triggerSafeReload();
      }
    },
    true
  );

  // 2. Recover cleanly if an unhandled ChunkLoadError promise rejection fires
  window.addEventListener('unhandledrejection', function (event) {
    if (isChunkErrorLike(event && event.reason)) {
      if (typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
      triggerSafeReload();
    }
  });

  // 3. Stalled-hydration watchdog: if any <script async> chunk failed BEFORE this
  // guard executed (leaving the page frozen on "Loading CampusX..."), re-fetch any
  // missing app chunks cleanly after 6s, and fall back to a single clean reload at 14s.
  function rescueStalledChunks() {
    var loadingEl = document.querySelector('[data-campusx-loading="true"]');
    if (!loadingEl) return;

    var loadedChunkIds = {};
    var queue = window.webpackChunk_N_E;
    if (Array.isArray(queue)) {
      for (var i = 0; i < queue.length; i++) {
        var entry = queue[i];
        if (Array.isArray(entry) && Array.isArray(entry[0])) {
          for (var j = 0; j < entry[0].length; j++) {
            loadedChunkIds[String(entry[0][j])] = true;
          }
        }
      }
    }

    var scripts = document.querySelectorAll('script[src*="/_next/static/chunks/app/"]');
    var retriedAny = false;
    for (var k = 0; k < scripts.length; k++) {
      var s = scripts[k];
      var src = s.getAttribute('src') || '';
      var match = src.match(/\/_next\/static\/chunks\/(app\/[^?]+)\.js/);
      if (match && match[1] && !loadedChunkIds[match[1]]) {
        retryChunkScript(s);
        retriedAny = true;
      }
    }
    if (!retriedAny) {
      // If chunks appear queued but React still hasn't hydrated, retry page once
      triggerSafeReload();
    }
  }

  window.setTimeout(rescueStalledChunks, 7000);
  window.setTimeout(function () {
    if (document.querySelector('[data-campusx-loading="true"]')) {
      triggerSafeReload();
    }
  }, 16000);
})();
