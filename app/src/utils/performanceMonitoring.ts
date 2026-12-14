/**
 * PERFORMANCE MONITORING UTILITIES
 *
 * Web Vitals tracking and performance optimizations.
 * Use these to monitor and improve site performance.
 */

interface LayoutShift extends PerformanceEntry {
  hadRecentInput?: boolean;
  value: number;
}

/**
 * Track Core Web Vitals
 * Call this once in your app entry point
 */
export const trackWebVitals = () => {
  if (typeof window === 'undefined') return;

  // Largest Contentful Paint (LCP)
  const observeLCP = () => {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const lastEntry = entries[entries.length - 1] as PerformanceEntry & { startTime: number };
      console.log('📊 LCP:', Math.round(lastEntry.startTime), 'ms'); // pre-commit-guard-allow

      // Report to analytics if needed
      if (window.gtag) {
        window.gtag('event', 'web_vitals', {
          metric_name: 'LCP',
          metric_value: Math.round(lastEntry.startTime),
        });
      }
    });
    observer.observe({ type: 'largest-contentful-paint', buffered: true });
  };

  // First Input Delay (FID)
  const observeFID = () => {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        const fid = entry as PerformanceEventTiming;
        console.log('📊 FID:', Math.round(fid.processingStart - fid.startTime), 'ms'); // pre-commit-guard-allow
      });
    });
    observer.observe({ type: 'first-input', buffered: true });
  };

  // Cumulative Layout Shift (CLS)
  const observeCLS = () => {
    let clsValue = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const ls = entry as LayoutShift;
        if (!ls.hadRecentInput) {
          clsValue += ls.value;
        }
      }
    });
    observer.observe({ type: 'layout-shift', buffered: true });

    // Report final CLS on page hide
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        console.log('📊 CLS:', clsValue.toFixed(4)); // pre-commit-guard-allow
      }
    });
  };

  try {
    observeLCP();
    observeFID();
    observeCLS();
  } catch {
    // PerformanceObserver not supported
    console.warn('Web Vitals monitoring not supported'); // pre-commit-guard-allow
  }
};

/**
 * Measure component render time
 * @param {string} componentName - Name of the component
 * @returns {object} - { start, end } functions
 */
export const measureRender = (componentName) => {
  const startTime = performance.now();

  return {
    start: () => performance.now(),
    end: (label = 'render') => {
      const duration = performance.now() - startTime;
      if (duration > 50) {
        // Only log slow renders
        console.log(`⚠️ Slow ${label} in ${componentName}: ${duration.toFixed(2)}ms`); // pre-commit-guard-allow
      }
    },
  };
};

/**
 * Debounce function for expensive operations
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in ms
 * @returns {Function} Debounced function
 */
export const debounce = (func, wait = 300) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Throttle function for rate-limiting
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in ms
 * @returns {Function} Throttled function
 */
export const throttle = (func, limit = 100) => {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};

/**
 * Memory usage monitoring (Chrome only)
 */
export const getMemoryUsage = () => {
  if (performance.memory) {
    return {
      usedJSHeapSize: Math.round(performance.memory.usedJSHeapSize / 1048576),
      totalJSHeapSize: Math.round(performance.memory.totalJSHeapSize / 1048576),
      jsHeapSizeLimit: Math.round(performance.memory.jsHeapSizeLimit / 1048576),
    };
  }
  return null;
};

/**
 * Log performance summary
 */
export const logPerformanceSummary = () => {
  const timing = performance.timing;
  const loadTime = timing.loadEventEnd - timing.navigationStart;
  const domContentLoaded = timing.domContentLoadedEventEnd - timing.navigationStart;
  const firstPaint = performance
    .getEntriesByType('paint')
    .find((entry) => entry.name === 'first-paint')?.startTime;

  console.log('🚀 Performance Summary:'); // pre-commit-guard-allow
  console.log(`   DOM Content Loaded: ${domContentLoaded}ms`); // pre-commit-guard-allow
  console.log(`   Page Load: ${loadTime}ms`); // pre-commit-guard-allow
  if (firstPaint) console.log(`   First Paint: ${Math.round(firstPaint)}ms`); // pre-commit-guard-allow

  const memory = getMemoryUsage();
  if (memory) {
    console.log(`   Memory: ${memory.usedJSHeapSize}MB / ${memory.totalJSHeapSize}MB`); // pre-commit-guard-allow
  }
};
