/**
 * iSales AI Chat Widget Loader
 *
 * Usage:
 * <script>
 *   window.iSalesWidget = window.iSalesWidget || [];
 *   window.iSalesWidget.push(['init', { apiKey: 'your-api-key' }]);
 * </script>
 * <script async src="https://widget.isales.ai/widget/v1/loader.js"></script>
 *
 * The same file is published to every channel (v1, v1.0, v1.0.0). It loads the widget of exactly
 * its own version, so that a loader never runs with files of another release.
 */

(function (window, document) {
  'use strict';

  // The page has included the loader twice
  if (window.iSalesWidgetLoader) return;

  // Filled in by scripts/release-files.js
  const PLACEHOLDER = /^\{/;
  const VERSION = PLACEHOLDER.test('1.1.1') ? 'dev' : '1.1.1';
  const BUILD_TIME = '2026-12-23T16:01:16.622Z';
  // On our CDN: { base, integrity } of the exact version
  const RELEASE = /* RELEASE */ null;

  const TIMEOUT = 15000;
  const CSS_TIMEOUT = 5000;
  const ATTEMPTS = 3;
  const RETRY_DELAY = 1000;
  const UPDATE_INTERVAL = 5 * 60 * 1000;
  const PUBLIC_REPO = 'iSales-AI/isales-widget';

  /** Directory this file was loaded from. Works for every CDN and for self-hosted copies. */
  const OWN_BASE = (function () {
    const script =
      document.currentScript || document.querySelector('script[src*="/loader.js"]') || {};
    try {
      return new URL('.', script.src).href;
    } catch (_error) {
      return null;
    }
  })();

  /** Where to take a file from, in order of preference. */
  function getSources(file, custom) {
    const sources = [];
    const add = (url, integrity) => {
      if (url && !sources.some((source) => source.url === url)) sources.push({ url, integrity });
    };
    add(custom);
    if (RELEASE) add(RELEASE.base + file, RELEASE.integrity[file]);
    if (OWN_BASE) add(OWN_BASE + file);
    if (VERSION !== 'dev') {
      add(`https://cdn.jsdelivr.net/gh/${PUBLIC_REPO}@main/versions/v${VERSION}/${file}`);
      add(`https://raw.githack.com/${PUBLIC_REPO}/main/versions/v${VERSION}/${file}`);
    }
    add(`https://cdn.jsdelivr.net/gh/${PUBLIC_REPO}@main/latest/${file}`);
    return sources;
  }

  // Performance monitoring
  function trackPerformance(event, value) {
    window.iSalesWidgetMetrics = window.iSalesWidgetMetrics || {};
    window.iSalesWidgetMetrics[event] = value || performance.now();
  }

  /** Try the sources one after another, then once more from the start. */
  function loadScript(sources) {
    return new Promise((resolve, reject) => {
      let done = false;

      const tryNext = (index, attempt) => {
        if (done) return;
        if (index === sources.length) {
          if (attempt === ATTEMPTS) {
            done = true;
            reject(new Error(`Failed to load the widget from ${sources.length} sources`));
          } else {
            setTimeout(() => tryNext(0, attempt + 1), RETRY_DELAY * attempt);
          }
          return;
        }

        const { url, integrity } = sources[index];
        const script = document.createElement('script');
        let failed = false;
        const fail = () => {
          if (failed) return;
          failed = true;
          clearTimeout(timeout);
          tryNext(index + 1, attempt);
        };
        const timeout = setTimeout(fail, TIMEOUT);

        script.onerror = () => {
          script.remove();
          fail();
        };
        // Also counts if a slow source answers after its timeout
        script.onload = () => {
          clearTimeout(timeout);
          if (done) return;
          done = true;
          trackPerformance(attempt > 1 ? 'script_loaded_retry' : 'script_loaded_first');
          // The widget takes monitoring.js and html2canvas.min.js from the same directory
          window.__iSalesWidgetBase = new URL('.', script.src).href;
          resolve();
        };
        script.src = url;
        script.async = true;
        script.crossOrigin = 'anonymous';
        if (integrity) script.integrity = integrity;
        document.head.appendChild(script);
      };

      tryNext(0, 1);
    });
  }

  /** The widget starts even without its styles, so this never fails. */
  function loadCSS(sources) {
    return new Promise((resolve) => {
      const tryNext = (index) => {
        if (index === sources.length) {
          resolve();
          return;
        }
        const { url, integrity } = sources[index];
        const link = document.createElement('link');
        let settled = false;
        const settle = (next) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          next();
        };
        const timeout = setTimeout(() => settle(() => tryNext(index + 1)), CSS_TIMEOUT);

        link.onload = () =>
          settle(() => {
            trackPerformance('css_loaded_fresh');
            resolve();
          });
        link.onerror = () => {
          link.remove();
          settle(() => tryNext(index + 1));
        };
        link.rel = 'stylesheet';
        link.href = url;
        link.crossOrigin = 'anonymous';
        if (integrity) link.integrity = integrity;
        document.head.appendChild(link);
      };
      tryNext(0);
    });
  }

  /**
   * One request to our error tracker when the widget could not be loaded at all. No SDK: the page
   * may have its own Sentry, which must not be touched.
   */
  function reportLoadFailure(error) {
    if (VERSION === 'dev') return;
    try {
      const eventId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
        byte.toString(16).padStart(2, '0')
      ).join('');
      const event = {
        platform: 'javascript',
        level: 'error',
        environment: 'production',
        release: VERSION,
        tags: { component: 'widget-loader', error_type: 'load_failure' },
        exception: { values: [{ type: 'Error', value: error.message }] },
        request: { url: location.origin + location.pathname },
      };
      fetch(
        'https://o1095910.ingest.us.sentry.io/api/4511648628801536/envelope/?sentry_version=7&sentry_key=0eb219e66f0cf24cc925bb03e51b8661',
        {
          method: 'POST',
          keepalive: true,
          body: [{ event_id: eventId }, { type: 'event' }, event].map(JSON.stringify).join('\n'),
        }
      ).catch(() => {});
    } catch (_error) {
      // Reporting is optional
    }
  }

  /**
   * Inject critical CSS to prevent flash
   */
  function injectCriticalCSS() {
    if (document.getElementById('isales-critical-css')) return;

    const style = document.createElement('style');
    style.id = 'isales-critical-css';

    // Add !important to critical CSS rules to prevent host site interference
    style.textContent = `
      /* Widget-scoped critical CSS - Comprehensive floating button support */
      /* CRITICAL: Enhanced host site isolation */
      #isales-widget-root {
        /* Critical positioning and isolation */
        all: initial !important;
        position: fixed !important;
        z-index: 2147483647 !important; /* Maximum z-index */
        isolation: isolate !important;
        transform: none !important;
        filter: none !important;
        backdrop-filter: none !important;
        clip-path: none !important;
        mask: none !important;
        opacity: 1 !important;
        visibility: visible !important;
        box-sizing: border-box !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
        outline: none !important;
        display: block !important;
        content: normal !important;

        /* Essential Brand Colors */
        --isw-brand-primary: #0057ff;
        --isw-brand-secondary: #10b981;
        --isw-brand-accent: #ffc421;

        /* Surface Colors - Light Mode */
        --isw-surface-primary: #ffffff;
        --isw-surface-secondary: #f9fafb;
        --isw-surface-tertiary: #f3f4f6;
        --isw-surface-elevated: #ffffff;
        --isw-surface-overlay: rgba(255, 255, 255, 0.95);

        /* Text Colors */
        --isw-text-primary: #1f2937;
        --isw-text-secondary: #6b7280;
        --isw-text-tertiary: #9ca3af;
        --isw-text-inverse: #ffffff;
        --isw-text-accent: var(--isw-brand-primary);
        --isw-text-muted: #737376;

        /* Border Colors */
        --isw-border-subtle: #e5e7eb;
        --isw-border-default: #d1d5db;
        --isw-border-strong: #9ca3af;

        /* Interactive Colors - CRITICAL for floating button */
        --isw-interactive-primary: var(--isw-brand-primary);
        --isw-interactive-primary-hover: #2640cc;
        --isw-interactive-secondary: var(--isw-brand-secondary);
        --isw-interactive-secondary-hover: #059669;
        --isw-interactive-danger: #ef4444;
        --isw-interactive-danger-hover: #dc2626;
        --isw-interactive-success: #10b981;
        --isw-interactive-warning: #f59e0b;

        /* Shadow System */
        --isw-shadow-color: rgba(0, 0, 0, 0.1);
        --isw-shadow-color-prominent: rgba(26, 26, 26, 0.12);
        --isw-shadow-subtle: 0 1px 2px var(--isw-shadow-color);
        --isw-shadow-default: 0 4px 6px -1px var(--isw-shadow-color);
        --isw-shadow-prominent: 0 10px 15px -3px var(--isw-shadow-color);
        --isw-shadow-floating: 0px 1px 6px 0px rgba(0, 0, 0, 0.06), 0px 2px 32px 0px rgba(0, 0, 0, 0.16);

        /* Border Radius */
        --isw-radius-sm: 0.375rem;
        --isw-radius-md: 0.5rem;
        --isw-radius-lg: 0.75rem;
        --isw-radius-xl: 1rem;
        --isw-radius-full: 9999px;
        --isw-radius-button: 8px;

        /* Typography */
        --isw-font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;

        /* Transitions - CRITICAL for animations */
        --isw-transition-fast: 0.15s cubic-bezier(0.4, 0, 0.2, 1);
        --isw-transition-normal: 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        --isw-transition-slow: 0.3s cubic-bezier(0.4, 0, 0.2, 1);

        /* Floating Button Critical Variables */
        --isw-floating-size: 48px;
        --isw-floating-icon-size: 32px;
        --isw-floating-social-size: 48px;
        --isw-floating-social-icon-size: 24px;
        --isw-floating-bg-primary: var(--isw-interactive-primary);
        --isw-floating-bg-secondary: var(--isw-interactive-secondary);
        --isw-floating-bg-danger: var(--isw-interactive-danger);
        --isw-floating-hover-primary: var(--isw-interactive-primary-hover);
        --isw-floating-hover-secondary: var(--isw-interactive-secondary-hover);
        --isw-floating-hover-danger: var(--isw-interactive-danger-hover);
        --isw-floating-text: var(--isw-text-inverse);
        --isw-floating-shadow: var(--isw-shadow-floating);

        /* Badge Variables */
        --isw-badge-bg: var(--isw-interactive-danger);
        --isw-badge-text: var(--isw-text-inverse);
        --isw-badge-border: var(--isw-surface-primary);

        /* Tooltip Variables */
        --isw-tooltip-bg: var(--isw-surface-tertiary);
        --isw-tooltip-text: var(--isw-text-primary);
        --isw-tooltip-shadow: var(--isw-shadow-prominent);

        /* Base font properties */
        font-family: var(--isw-font-family) !important;
        font-size: 14px !important;
        line-height: 1.5 !important;
        color: var(--isw-text-primary) !important;
        -webkit-font-smoothing: antialiased !important;
        -moz-osx-font-smoothing: grayscale !important;
      }

      /* Dark theme overrides */
      #isales-widget-root[data-theme="dark"] {
        --isw-surface-primary: #111827;
        --isw-surface-secondary: #1f2937;
        --isw-surface-tertiary: #374151;
        --isw-text-primary: #f9fafb;
        --isw-text-secondary: #d1d5db;
        --isw-text-tertiary: #9ca3af;
        --isw-text-inverse: #111827;
        --isw-border-subtle: #374151;
        --isw-border-default: #4b5563;
        --isw-shadow-color: rgba(0, 0, 0, 0.3);
        --isw-tooltip-bg: #374151;
      }

      /* CRITICAL: Floating Button Container */
      #isales-widget-root .isw-floating-button-container {
        position: fixed !important;
        z-index: 999995 !important;
        transition: all var(--isw-transition-slow) ease-out !important;
        display: block !important;
      }
      #isales-widget-root .isw-floating-button-container-visible {
        transform: scale(1) !important;
        opacity: 1 !important;
      }
      #isales-widget-root .isw-floating-button-container-hidden {
        transform: scale(0) !important;
        opacity: 0 !important;
      }
      #isales-widget-root .isw-floating-button-bottom-right {
        bottom: 24px !important;
        right: 24px !important;
      }
      #isales-widget-root .isw-floating-button-bottom-left {
        bottom: 24px !important;
        left: 24px !important;
      }

      /* CRITICAL: Main Floating Button */
      #isales-widget-root .isw-main-button {
        width: var(--isw-floating-size) !important;
        height: var(--isw-floating-size) !important;
        border-radius: var(--isw-radius-full) !important;
        background-color: var(--isw-floating-bg-primary) !important;
        color: var(--isw-floating-text) !important;
        position: relative !important;
        box-shadow: var(--isw-floating-shadow) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        transition: all var(--isw-transition-normal) !important;
        cursor: pointer !important;
        border: none !important;
        outline: none !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      #isales-widget-root .isw-main-button:hover {
        background-color: var(--isw-floating-hover-primary) !important;
        transform: scale(1.1) !important;
        box-shadow: 0px 4px 12px rgba(0, 0, 0, 0.15), 0px 8px 40px rgba(0, 0, 0, 0.25) !important;
      }
      #isales-widget-root .isw-main-button:active {
        transform: scale(0.95) !important;
      }

      /* CRITICAL: Icon Animation System */
      #isales-widget-root .isw-icon-animation-container {
        position: relative !important;
        width: var(--isw-floating-icon-size) !important;
        height: var(--isw-floating-icon-size) !important;
        display: block !important;
      }
      #isales-widget-root .isw-main-icon, 
      #isales-widget-root .isw-arrow-icon {
        position: absolute !important;
        inset: 0 !important;
        width: var(--isw-floating-icon-size) !important;
        height: var(--isw-floating-icon-size) !important;
        color: var(--isw-floating-text) !important;
        transition: all var(--isw-transition-slow) !important;
        display: block !important;
      }
      #isales-widget-root .isw-main-icon-visible, 
      #isales-widget-root .isw-arrow-icon-visible {
        opacity: 1 !important;
        transform: rotate(0deg) !important;
      }
      #isales-widget-root .isw-main-icon-hidden {
        opacity: 0 !important;
        transform: rotate(90deg) !important;
      }
      #isales-widget-root .isw-arrow-icon-hidden {
        opacity: 0 !important;
        transform: rotate(-90deg) !important;
      }

      /* CRITICAL: Main Content Area Pseudo-Elements */
      #isales-widget-root .isw-main-content-area::before {
        content: "" !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        z-index: -2 !important;
        background: linear-gradient(155deg, #233c68 5%, #0057ff 32%, #ffffff 70%) !important;
        pointer-events: none !important;
        border-radius: 18px 18px 0 0 !important;
        opacity: 1 !important;
        display: block !important;
      }
      #isales-widget-root .isw-main-content-area::after {
        content: "" !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        z-index: -1 !important;
        background: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='2' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E") !important;
        mix-blend-mode: color-burn !important;
        filter: contrast(130%) brightness(120%) !important;
        opacity: 0.2 !important;
        pointer-events: none !important;
        border-radius: 18px 18px 0 0 !important;
        display: block !important;
      }

      /* CRITICAL: Unread Badge */
      #isales-widget-root .isw-unread-badge {
        position: absolute !important;
        top: -8px !important;
        right: -8px !important;
        background-color: var(--isw-badge-bg) !important;
        color: var(--isw-badge-text) !important;
        border-radius: var(--isw-radius-full) !important;
        min-width: 24px !important;
        height: 24px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        padding: 0 6px !important;
        border: 2px solid var(--isw-badge-border) !important;
        box-shadow: var(--isw-shadow-default) !important;
        font-family: var(--isw-font-family) !important;
      }

      /* CRITICAL: Widget Loading States */
      #isales-widget-root.isw-loading {
        visibility: hidden !important;
        opacity: 0 !important;
        transition: opacity 0.2s ease-in-out, visibility 0.2s ease-in-out !important;
      }
      #isales-widget-root:not(.isw-loading) {
        visibility: visible !important;
        opacity: 1 !important;
      }

      /* Critical reset for widget isolation - scoped to widget only */
      #isales-widget-root *,
      #isales-widget-root *::before,
      #isales-widget-root *::after {
        box-sizing: border-box; /* Removed !important to allow override if needed */
        /* Removed margin: 0 !important - components manage their own spacing */
        /* Removed padding: 0 !important - components manage their own spacing */
      }
      #isales-widget-root button {
        cursor: pointer !important;
        background: none !important;
        border: none !important;
        font: inherit !important;
        color: inherit !important;
      }

      /* Responsive adjustments */
      @media (max-width: 640px) {
        #isales-widget-root .isw-floating-button-bottom-right,
        #isales-widget-root .isw-floating-button-bottom-left {
          bottom: 16px !important;
          right: 16px !important;
          left: auto !important;
        }
      }

      /* Accessibility */
      @media (prefers-reduced-motion: reduce) {
        #isales-widget-root .isw-floating-button-container,
        #isales-widget-root .isw-main-button,
        #isales-widget-root .isw-social-button,
        #isales-widget-root .isw-main-icon,
        #isales-widget-root .isw-arrow-icon {
          transition: none !important;
        }
        #isales-widget-root .isw-main-button:hover,
        #isales-widget-root .isw-social-button:hover {
          transform: none !important;
        }
      }
    `;

    // Inject at the very beginning of head to ensure highest priority
    if (document.head.firstChild) {
      document.head.insertBefore(style, document.head.firstChild);
    } else {
      document.head.appendChild(style);
    }
  }

  /**
   * Apply theme early to prevent flash
   */
  function applyEarlyTheme(config) {
    if (!config) return;

    // Inject critical CSS first
    injectCriticalCSS();

    // Create root element early if it doesn't exist
    let root = document.getElementById('isales-widget-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'isales-widget-root';
      root.style.position = 'fixed';
      root.style.zIndex = '999999';
      document.body.appendChild(root);
    }

    // Apply theme attribute
    const theme = config.theme || 'auto';
    if (theme === 'auto') {
      const prefersDark =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      root.setAttribute('data-theme', theme);
    }

    // Apply primary color if provided
    if (config.primaryColor) {
      root.style.setProperty('--isw-primary-color', config.primaryColor);
    }

    // Add loading state class to prevent layout shifts
    root.classList.add('isw-loading');

    // Enhanced CSS load detection for better reliability
    const removeLoadingState = () => {
      root.classList.remove('isw-loading');
      trackPerformance('widget_visible');
    };

    const checkCSSLoaded = (attempts = 0) => {
      const maxAttempts = 60; // Reduced for better performance
      const timeoutAttempts = 40; // Show widget after 2 seconds max

      try {
        // Enhanced CSS detection - check for critical pseudo-element styles
        const testElement = document.createElement('div');
        testElement.className = 'isw-main-content-area';
        testElement.style.position = 'absolute';
        testElement.style.left = '-9999px';
        testElement.style.visibility = 'hidden';
        root.appendChild(testElement);

        // Check if pseudo-element styles are applied
        const computedStyle = window.getComputedStyle(testElement, '::before');
        const hasBackground = computedStyle.background && computedStyle.background !== 'none';
        const hasContent = computedStyle.content && computedStyle.content !== 'none';

        root.removeChild(testElement);

        if (hasBackground || hasContent || attempts > timeoutAttempts) {
          // CSS is loaded with pseudo-elements working, or fallback timeout
          removeLoadingState();
          if (attempts > timeoutAttempts) {
            console.warn('[iSales Widget] CSS detection timeout - showing widget anyway');
          }
        } else if (attempts < maxAttempts) {
          // Check again with shorter interval for better responsiveness
          setTimeout(() => checkCSSLoaded(attempts + 1), 50);
        } else {
          // Final fallback - show widget even if detection fails
          console.warn('[iSales Widget] CSS detection failed - showing widget anyway');
          removeLoadingState();
        }
      } catch (error) {
        console.warn('[iSales Widget] CSS detection error:', error);
        removeLoadingState();
      }
    };

    // Start checking after a small delay to allow CSS to start loading
    setTimeout(() => checkCSSLoaded(0), 100);
  }

  const bodyReady = () =>
    new Promise((resolve) => {
      if (document.body) resolve();
      else document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
    });

  // Commands given before the widget has loaded, in order
  let queue = [];
  let loading = null;
  let core = null;

  function execute({ command, args, resolve, reject }) {
    try {
      const result = core[command](...args);
      if (resolve) resolve(result);
    } catch (error) {
      if (reject) reject(error);
      else console.error(`[iSales Widget Loader] Command '${command}' failed:`, error);
    }
  }

  async function load(config) {
    trackPerformance('load_start');
    const startTime = performance.now();
    const cdn = config.cdn || {};
    const styles = loadCSS(getSources('widget.css', cdn.cssUrl));
    const script = loadScript(getSources('widget.js', cdn.widgetUrl));
    bodyReady().then(() => {
      // Apply theme early to prevent flash
      if (!core) applyEarlyTheme(config);
    });

    try {
      await script;
      await styles;
      await bodyReady();
      if (!window.iSalesWidgetCore) throw new Error('The widget script has not started');
    } catch (error) {
      trackPerformance('load_error', performance.now() - startTime);
      console.error('[iSales Widget Loader] Failed to load the widget:', error);
      reportLoadFailure(error);
      // The page may call init() again
      loading = null;
      const failed = queue.filter((item) => item.reject);
      queue = queue.filter((item) => !item.reject);
      failed.forEach((item) => item.reject(error));
      if (typeof config.onError === 'function') config.onError(error);
      return;
    }

    adoptWidget(window.iSalesWidgetCore);
    queue.splice(0).forEach(execute);
    trackPerformance('total_load_time', performance.now() - startTime);
    trackPerformance('init_complete');
    core.on('open', () => (isOpen = true));
    core.on('close', () => (isOpen = false));
  }

  /** From now on the page works with the widget itself. The loader's own methods stay there too. */
  function adoptWidget(api) {
    core = api;
    Object.keys(loaderAPI).forEach((name) => {
      if (!(name in core) && name !== '_isLoaderAPI') core[name] = loaderAPI[name];
    });
    window.iSalesWidget = core;
  }

  /** Forward to the widget, or remember until it has loaded. */
  const command =
    (name) =>
    (...args) => {
      if (core) return core[name](...args);
      queue.push({ command: name, args });
    };

  const commandWithResult =
    (name) =>
    (...args) => {
      if (core) return Promise.resolve(core[name](...args));
      const result = new Promise((resolve, reject) => {
        queue.push({ command: name, args, resolve, reject });
      });
      // The error is already in the console: do not report it to the page as unhandled as well
      result.catch(() => {});
      return result;
    };

  const enqueueInit = commandWithResult('init');
  function init(config) {
    if (!config || !config.apiKey) return Promise.reject(new Error('Widget requires apiKey'));
    const result = enqueueInit(config);
    if (!core && !loading) loading = load(config);
    return result;
  }

  // --- Updates -------------------------------------------------------------------------------

  let isOpen = false;
  let hasInput = false;
  let isReloadPlanned = false;
  let updateTimer = null;

  const isAutoUpdateEnabled = () => window.iSalesWidgetAutoUpdate === true;

  /**
   * Every page view already gets the current version of the channel. A page that stays open for
   * long is reloaded only if the site has asked for it, and only when the visitor cannot lose
   * anything: the tab is in the background, nothing was typed and the chat is closed.
   */
  function reloadWhenIdle(version) {
    if (isReloadPlanned) return;
    const key = 'isw_reloaded_for';
    const tryReload = () => {
      if (!isAutoUpdateEnabled() || !document.hidden || hasInput || isOpen) return;
      document.removeEventListener('visibilitychange', tryReload);
      try {
        // A CDN may still serve the old loader: once per version is enough
        if (sessionStorage.getItem(key) === version) return;
        sessionStorage.setItem(key, version);
      } catch (_error) {
        return;
      }
      location.reload();
    };
    isReloadPlanned = true;
    document.addEventListener('visibilitychange', tryReload);
    tryReload();
  }

  function enableAutoUpdate() {
    window.iSalesWidgetAutoUpdate = true;
    if (updateTimer) return;
    updateTimer = setInterval(checkForUpdates, UPDATE_INTERVAL);
    document.addEventListener('input', () => (hasInput = true), { capture: true, passive: true });
  }

  function disableAutoUpdate() {
    window.iSalesWidgetAutoUpdate = false;
  }

  /** Compare with the manifest of the channel. An exact version never has updates. */
  async function checkForUpdates() {
    try {
      if (!OWN_BASE) throw new Error('Unknown channel');
      // A query instead of request headers: those would need a CORS preflight
      const response = await fetch(`${OWN_BASE}manifest.json?t=${Date.now()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const manifest = await response.json();
      const hasUpdate = VERSION !== 'dev' && manifest.version !== VERSION;
      if (hasUpdate) {
        trackPerformance('update_available');
        if (isAutoUpdateEnabled()) reloadWhenIdle(manifest.version);
      }
      return { hasUpdate, currentVersion: VERSION, latestVersion: manifest.version, manifest };
    } catch (error) {
      trackPerformance('version_check_error');
      return { hasUpdate: false, currentVersion: VERSION, error: error.message };
    }
  }

  // --- Public API ----------------------------------------------------------------------------

  const getHealth = () => ({
    version: VERSION,
    buildTime: BUILD_TIME,
    status: core ? 'loaded' : loading ? 'loading' : 'idle',
    timestamp: Date.now(),
  });

  const loaderAPI = {
    // Tells the widget not to replace window.iSalesWidget before the queue is processed
    _isLoaderAPI: true,
    _version: VERSION,
    _buildTime: BUILD_TIME,

    init,
    push: (...commands) => {
      commands.forEach((item) => {
        const [name, ...args] = Array.isArray(item) ? item : [];
        const method = loaderAPI[name];
        if (typeof method !== 'function') {
          console.warn('[iSales Widget Loader] Unknown command:', name);
          return;
        }
        const result = method(...args);
        if (result && typeof result.catch === 'function') result.catch(() => {});
      });
    },

    getMetrics: () => window.iSalesWidgetMetrics || {},
    getHealth,
    checkForUpdates,
    getCurrentVersion: () => VERSION,
    getBuildTime: () => BUILD_TIME,
    enableAutoUpdate,
    disableAutoUpdate,
    isAutoUpdateEnabled,
  };

  [
    'open',
    'close',
    'toggle',
    'addMessage',
    'identify',
    'track',
    'on',
    'off',
    'onReady',
    'destroy',
    'goBack',
    'goForward',
    'refreshPage',
    'navigateTo',
    'scrollToElement',
    'sendCustomEvent',
    'setWidgetMode',
    'setSuggestedQuestions',
  ].forEach((name) => {
    loaderAPI[name] = command(name);
  });

  ['sendMessage', 'captureElement', 'captureViewport', 'loadReactCalendly'].forEach((name) => {
    loaderAPI[name] = commandWithResult(name);
  });

  window.iSalesWidgetLoader = loaderAPI;
  window.iSalesWidgetHealth = getHealth();

  const existing = window.iSalesWidget;
  if (existing && existing._isActualWidget) {
    // widget.js is already on the page
    adoptWidget(existing);
  } else {
    window.iSalesWidget = loaderAPI;
    if (Array.isArray(existing)) loaderAPI.push(...existing);
  }

  if (isAutoUpdateEnabled()) enableAutoUpdate();
})(window, document);
