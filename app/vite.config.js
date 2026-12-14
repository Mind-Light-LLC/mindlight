import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath } from 'url';
import path from 'path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { checkPublicEnv } from './scripts/audit/publicEnvContract.mjs';
import { apiBarrelSplit } from './scripts/lib/apiBarrelSplit.mjs';
import { patchHtmlCspForDevSandbox } from './scripts/tools/sandbox/devCsp.mjs';
import os from 'node:os';
import { defaultSlots } from './scripts/tools/machine/gateSemaphoreLib.mjs';
import { gitignoredTopLevelDirs } from './scripts/tools/machine/changedTrackedTests.mjs';
import { literalGlob, splitTestFiles } from './scripts/tools/machine/vitestEnvironments.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { vendorChunkFor } from './scripts/lib/vendorChunks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// Worktrees share the root checkout's dependency store. Vite resolves the PDF
// worker through that real path, which is outside this worktree's default fs
// allowlist unless it is explicitly included.
const pdfWorkerDirectory = path.dirname(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'));

/**
 * Test files vitest must never collect, in two parts.
 *
 * The explicit part names what .gitignore cannot tell us: build output, the
 * Deno and node:test suites vitest cannot bundle, and stray checkouts that are
 * not ignored (.codex). The derived part is every directory .gitignore ignores
 * at the repository root, mapped to "<dir>/**". That replaces the list this
 * file used to grow by hand: .codex on 2026-09-01, then .worktrees, then
 * .stryker-tmp, and on 2026-09-27 a production push to main was refused because
 * `vitest --changed` swept gitignored test files under scratch/ and .factory/,
 * neither of which anyone had appended yet. An ignored directory is now
 * excluded the day it is ignored.
 *
 * Fails closed under vitest: there an unreadable .gitignore throws and the
 * config does not load, rather than silently narrowing the list back to the
 * explicit entries. Outside vitest (vite build, including CLI deploys that do
 * not upload .gitignore) a missing file yields no derived excludes.
 */
const explicitTestExcludes = [
  '**/node_modules/**',
  '**/dist/**',
  '**/*.spec.js',
  // Edge (Deno) tests run via `deno test`; sprint acceptance suites under
  // .build/ run via `npm run phil:verify-sprint`. Neither belongs in the
  // default vitest unit run (they need their own setup/context).
  '**/supabase/functions/tests/**',
  '**/.claude/**',
  // Codex-agent tooling, same reason as .claude above: its hook tests are
  // node:test files vitest cannot bundle. Not in .gitignore, so it stays here.
  '**/.codex/**',
  '**/.build/**',
  // Sibling git worktrees and Stryker sandboxes carry full copies of the
  // suite; sweeping them duplicates every test and fails spuriously on their
  // stub node_modules (3,015 files instead of 1,005 on 2026-08-17). Both are
  // gitignored and so also derived below; kept explicit for the **/ depth.
  '**/.worktrees/**',
  '**/.stryker-tmp/**',
  // Phil eval harness tests under scripts/ use the node:test runner
  // (phil:eval tooling); vitest cannot bundle node:test. They were always
  // broken under vitest but masked by the mission-ledger hang, which
  // killed the run before reaching them.
  '**/scripts/**',
  // node:test inside the infra package. philSandboxWorker.test.mjs imports
  // node:test statically, so full-repo vitest collects it and fails with
  // "No test suite found". infra/aws/test/*.test.ts are real vitest suites,
  // and the other infra *.test.mjs files load vitest when VITEST is set, so
  // only this file is excluded.
  '**/infra/aws/lambda/philSandboxWorker/philSandboxWorker.test.mjs',
];
// Strict only under vitest: a test run with no .gitignore must fail rather
// than silently narrow its excludes. A build must not depend on it at all,
// because a host upload (release:stage, ship) never uploads .gitignore and
// the remote build would throw ENOENT (review of 2026-09-27).
const gitignorePath = path.join(__dirname, '.gitignore');
const gitignoredTestExcludes =
  process.env.VITEST || existsSync(gitignorePath)
    ? gitignoredTopLevelDirs(readFileSync(gitignorePath, 'utf8')).map((dir) => `${dir}/**`)
    : [];
const testExcludes = [...new Set([...explicitTestExcludes, ...gitignoredTestExcludes])];

/**
 * Which test files run in jsdom. Node is the default; a file is DOM when it is
 * .jsx/.tsx or its source names a browser surface (the rule and its reasoning
 * are in scripts/tools/machine/vitestEnvironments.mjs). Measured 2026-10-19:
 * every file paid for a jsdom window plus react-dom and Testing Library in
 * setup, environment was 499 s and setup 172 s of worker time against 123 s of
 * tests. Computed only under vitest, so a build never shells out to git.
 */
const domTestGlobs = process.env.VITEST
  ? splitTestFiles({
      root: __dirname,
      readSource: (file) => readFileSync(path.join(__dirname, file), 'utf8'),
    }).dom.map(literalGlob)
  : [];

/**
 * Vitest defaults to one worker per core. That is right for a machine running
 * one suite and wrong for this one: cells gate in parallel, so every run
 * claimed all 11 cores at once. Budget the cores across the number of gates
 * the semaphore will actually admit, so the machine-wide total stays near one
 * machine's worth of workers however many cells are gating.
 *
 * Derived from the same defaultSlots() the semaphore uses, so raising one
 * cannot silently oversubscribe the other. See scripts/tools/machine/.
 */
const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
const gateSlots = defaultSlots({ cpus: cpuCount, totalMemGb: os.totalmem() / 1024 ** 3 });
const testWorkers = Math.max(1, Math.floor(cpuCount / gateSlots));

/** Set VITE_DEV_NO_SSL=1 for plain http:// (e.g. Cursor browser / tools that choke on self-signed https). */
const devSsl =
  process.env.VITE_DEV_NO_SSL !== '1' &&
  String(process.env.VITE_DEV_NO_SSL).toLowerCase() !== 'true';

// Bundle analyzer is opt-in. Its gzip/brotli size pass over the full bundle is
// slow and, under Node's zlib CompressionStream, aborts the production build
// (node_zlib.cc assertion). Run `ANALYZE=true npm run build` to regenerate the
// report; normal and CI builds skip it entirely.
const analyzeBundle = process.env.ANALYZE === 'true' || process.env.ANALYZE === '1';

/**
 * Fail a PRODUCTION build on a browser env var that is set but malformed.
 *
 * VITE_STRIPE_PUBLISHABLE_KEY sat in the production host env for seven days while
 * production rebuilt many times, and no pk_ ever reached the bundle. Vite inlines
 * whatever string it is given, getStripePromise() returns null on a falsy value,
 * and WalletPaySection returns null in turn, so the payment option simply vanished
 * from the page. Nothing said a word at build time or at run time.
 *
 * Dev and preview only WARN, so a local checkout without a Stripe key still runs.
 * Production fails, because that is the build a donor meets.
 */
function publicEnvGuard() {
  return {
    name: 'ml-public-env-guard',
    apply: 'build',
    configResolved(config) {
      const findings = checkPublicEnv(config.env ?? {});
      if (findings.length === 0) return;

      const isProd = config.mode === 'production';
      const lead = isProd ? 'public env contract FAILED' : 'public env contract (warning)';
      process.stderr.write(`\n  ${lead}\n`);
      for (const f of findings) process.stderr.write(`    - ${f.message}\n`);
      process.stderr.write('\n');

      if (isProd) {
        throw new Error(
          `public env contract: ${findings.length} problem(s). A misconfigured browser key must never ship silently.`,
        );
      }
    },
  };
}

/**
 * Dev-server-only: extend the meta CSP so the app can reach the local
 * Supabase sandbox (http://127.0.0.1:54321). Without this, every data call
 * on `npm run dev` was CSP-blocked and the whole app read as broken (frozen
 * spinners, "No matches" for orgs that exist). `apply: 'serve'` keeps the
 * built HTML and the production CSP (CloudFront response headers) untouched.
 */
function devSandboxCsp() {
  return {
    name: 'ml-dev-sandbox-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return patchHtmlCspForDevSandbox(html);
    },
  };
}

/**
 * `/release.json`: the git sha this build was made from, the same RELEASE_SHA
 * Sentry's release and VITE_ML_RELEASE carry, so the production tab walk
 * (`workspace-tabs-smoke.mjs --expect-release`) can tell which land is live.
 * A file rather than a meta tag because the prerender cache reuses a cached
 * page's <head> and swaps only its asset tags, so a meta tag would keep the
 * old sha on every reused page. `release` is null on a build with no sha.
 */
function releaseManifest(sha, builtOn) {
  return {
    name: 'ml-release-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'release.json',
        source: `${JSON.stringify({ release: sha || null, builtOn })}\n`,
      });
    },
  };
}

// The bundle-size gate (scripts/audit/bundle_size_gate.mjs) builds with
// `--mode bundle-gate`. In that mode no environment source is read at all:
// not a local file, not the shell. Measured 2026-09-02 on the same commit, a
// build that had the Supabase URL preloaded vendor-supabase into the eager
// set (+54 KB gzip) and a build without it did not, so the gate's number
// depended on which worktree ran it. Under a prefix nothing exports, every
// `import.meta.env.VITE_*` is undefined everywhere and the measurement is a
// property of the code alone. That output is never served.
const BUNDLE_GATE_MODE = 'bundle-gate';
const BUNDLE_GATE_ENV_PREFIX = 'ML_BUNDLE_GATE_READS_NOTHING_';

// https://vite.dev/config/
/** The git sha a build is made from: Sentry's release name, in the bundle and the upload alike. */
const RELEASE_SHA = process.env.GIT_COMMIT_SHA || '';
/** Where the build ran: AWS CodeBuild or GitHub Actions. */
const BUILT_ON = process.env.GITHUB_ACTIONS || process.env.CODEBUILD_BUILD_ID ? 'aws' : 'local';

export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.VITE_ML_RELEASE': JSON.stringify(RELEASE_SHA),
    'import.meta.env.VITE_ML_BUILT_ON': JSON.stringify(BUILT_ON),
  },
  envPrefix: mode === BUNDLE_GATE_MODE ? BUNDLE_GATE_ENV_PREFIX : 'VITE_',
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@features': path.resolve(__dirname, './src/features'),
      '@api': path.resolve(__dirname, './src/api'),
      '@components': path.resolve(__dirname, './src/components'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@lib': path.resolve(__dirname, './src/lib'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@contexts': path.resolve(__dirname, './src/contexts'),
      '@constants': path.resolve(__dirname, './src/constants'),
      '@styles': path.resolve(__dirname, './src/styles'),
      '@data': path.resolve(__dirname, './src/data'),
      '@assets': path.resolve(__dirname, './src/assets'),
      '@config': path.resolve(__dirname, './src/config'),
      // Shared with the Deno edge runtime; see packages/compliance/mod.ts.
      '@mindlight/compliance': path.resolve(__dirname, './packages/compliance/mod.ts'),
    },
  },
  plugins: [
    publicEnvGuard(),
    devSandboxCsp(),
    releaseManifest(RELEASE_SHA, BUILT_ON),
    react(),
    // Dev server only: each `@api` import loads only its domain; see the module header.
    apiBarrelSplit({ apiDir: path.resolve(__dirname, './src/api') }),
    ...(devSsl ? [basicSsl()] : []),
    sentryVitePlugin({
      org: process.env.VITE_SENTRY_ORG || 'mind-light-films',
      project: process.env.VITE_SENTRY_PROJECT || 'javascript-react',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      // Properly associate source maps with the release.
      // GIT_COMMIT_SHA is set by the AWS release build. One release per
      // deploy means a captured stack trace resolves against the build it
      // came from. A build with no sha uploads as "dev".
      release: {
        name: RELEASE_SHA || 'dev',
        setCommits: {
          auto: true,
        },
      },
      // Maps go to Sentry, never to the CDN. 'hidden' only drops the
      // sourceMappingURL comment; the .map files still shipped in dist and
      // https://www.mindlight.studio/assets/*.js.map served the full src/
      // tree to anyone (found 2026-10-11).
      sourcemaps: {
        filesToDeleteAfterUpload: ['./dist/**/*.map'],
      },
      // Disable Sentry upload during fast local development builds
      disable: !process.env.SENTRY_AUTH_TOKEN,
      // Opt out of telemetry for faster builds
      telemetry: false,
    }),
    ...(analyzeBundle
      ? [
          visualizer({
            filename: 'bundle-analysis.html',
            open: false, // Don't auto-open on every build
            gzipSize: true,
            brotliSize: true,
          }),
        ]
      : []),
    {
      name: 'mindlight-one-pager',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const raw = req.url ?? '';
          const pathOnly = raw.split('?')[0] ?? '';
          if (pathOnly === '/one-pager' || pathOnly === '/one-pager/') {
            const qs = raw.includes('?') ? `?${raw.split('?')[1]}` : '';
            req.url = `/conference-one-pager.html${qs}`;
          }
          next();
        });
      },
      configurePreviewServer(server) {
        server.middlewares.use((req, _res, next) => {
          const raw = req.url ?? '';
          const pathOnly = raw.split('?')[0] ?? '';
          if (pathOnly === '/one-pager' || pathOnly === '/one-pager/') {
            const qs = raw.includes('?') ? `?${raw.split('?')[1]}` : '';
            req.url = `/conference-one-pager.html${qs}`;
          }
          next();
        });
      },
    },
  ],
  base: '/',
  build: {
    // Skip the per-chunk gzip-size report. It is slow on a bundle this large and,
    // under Node's zlib CompressionStream, can abort the build (node_zlib.cc
    // assertion). No effect on the shipped output.
    reportCompressedSize: false,
    // Chunk splitting for better caching and smaller initial load
    rollupOptions: {
      output: {
        // Vendor chunking is a property of the DEPENDENCY GRAPH, never of the
        // directory the build runs from. Rollup passes an absolute module id
        // here, so `id.includes('auth')` once read the worktree name
        // `.worktrees/c0-2-oauth-runtime-hubspot` as package content and swept
        // every dependency into vendor-supabase. The rules resolve the package
        // name first; see scripts/lib/vendorChunks.mjs.
        //
        // Application code is deliberately absent: manually splitting it
        // creates circular dependencies (vendor-core <-> module-admin) which
        // leave React undefined when framer-motion initializes. Rollup's
        // natural splitting via lazy() imports handles it.
        manualChunks: vendorChunkFor,
      },
    },
    // Increase chunk size warning limit to accommodate Mapbox (1.6MB minified)
    chunkSizeWarningLimit: 2000,
    // Source maps exist only for the Sentry upload, which deletes them after
    // (see sentryVitePlugin above). Without a token there is no upload, so no
    // maps are emitted at all and none can reach dist.
    sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
    // Target modern browsers for smaller bundle
    target: 'es2020',
    // Vite 8 default minifier is rolldown-esbuild (no separate esbuild package
    // needed). Explicit 'esbuild' mode was removed; omit to use the default.
  },
  // Optimize dependencies
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router',
      'framer-motion',
      '@supabase/supabase-js',
      // The landing's 3D scene is lazy-loaded and pulls the whole react-three
      // ecosystem. If Vite discovers these only on first navigation it re-runs
      // the optimizer mid-session and reloads part of the graph, which splits
      // react/react-dom onto mismatched pre-bundle hashes and null-refs
      // React internals ("Cannot read properties of null (reading 'useState')").
      // Pre-bundling them on startup keeps a single, consistent dep graph.
      '@react-three/fiber',
      '@react-three/drei',
      'three',
    ],
  },
  // Dev server configuration
  server: {
    fs: {
      allow: [__dirname, pdfWorkerDirectory],
    },
    // Bind to IPv4 loopback only. Cursor / some browsers resolve localhost as 127.0.0.1 (IPv4),
    // and default Vite often listens on ::1 (IPv6) only, which breaks those clients with
    // "can't connect" / ERR_EMPTY_RESPONSE (-324). '127.0.0.1' keeps localhost working for them
    // while NOT exposing the dev server to the local network. (host: true binds all interfaces /
    // the LAN; if you ever need on-device testing, set host back to true on a trusted network only.)
    host: '127.0.0.1',
    strictPort: true,
    // Internal portal (`npm run dev:internal`) keeps a fixed port so it can run beside main `dev` (e.g. 5174).
    port: process.env.VITE_DEPLOY_TARGET === 'internal' ? 5175 : 5173,
    // Open browser on server start
    open: false,
    // Use faster HMR updates
    hmr: {
      overlay: true,
    },
    watch: {
      // Ignore log files and other massive files that change frequently
      ignored: ['**/*.log', '**/ts_errors.log', '**/coverage/**'],
    },
  },
  test: {
    globals: true,
    environment: 'node',
    css: true,
    // Two projects split by domTestGlobs above. Both inherit everything else in
    // this block (extends: true); a `@vitest-environment` docblock still wins.
    projects: [
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: domTestGlobs,
          setupFiles: ['./scripts/tools/machine/vitestNodeSetup.mjs', './src/test/setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          exclude: domTestGlobs,
          setupFiles: ['./scripts/tools/machine/vitestNodeSetup.mjs'],
        },
      },
    ],
    // See testWorkers above. minWorkers stays at 1 so a queued run does not
    // hold idle threads while it waits.
    maxWorkers: testWorkers,
    minWorkers: 1,
    /**
     * Vitest defaults to 5000ms, and that default does not survive this repo's
     * own merge gate.
     *
     * `cell:land` runs `vitest related` across the whole impacted set: 280 test
     * files, 2577 tests, with import at 1526s and environment setup at 775s of
     * cumulative contention. Tests that take 1-4s alone routinely cross 5s
     * there. Measured on 2026-08-18: `TimelinePanel > adds a milestone` at
     * 1600ms alone, 3858ms feature-scoped, 7656ms in a land; two
     * `TeamView.approvals` tests at 5009ms and 1527ms in a land, both passing
     * solo.
     *
     * Three separate merges rolled back on this in one afternoon, each on a
     * DIFFERENT marginal test, because every cell selects a different related
     * set and tips over whichever tests happen to sit nearest the line. Fixing
     * them one at a time does not converge.
     *
     * This raises the ceiling; it does not hide anything. A test that hangs
     * still fails, at 20s instead of 5s. What it stops is a green test being
     * reported as a merge failure because the machine was busy. If a test
     * genuinely needs more than this, that is a real defect worth its own fix
     * rather than another raise here.
     */
    testTimeout: 20_000,
    hookTimeout: 20_000,
    // See explicitTestExcludes / gitignoredTestExcludes above.
    exclude: testExcludes,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'json-summary'],
      // Configure test coverage ratcheting (preventing decreases)
      thresholds: {
        // We will start with a baseline and gradually bump these up.
        // branches sits at the real ~29.3% floor; the rest clear 30%.
        lines: 30,
        functions: 30,
        branches: 29,
        statements: 30,
      },
    },
  },
}));
