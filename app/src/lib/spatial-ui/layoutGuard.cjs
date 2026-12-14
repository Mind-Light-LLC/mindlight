/**
 * Dev/CI: smoke scan for fixed-position UI (extend with real AST/regex as needed)
 */

const path = require('path');

class LayoutGuard {
  constructor() {
    this.name = 'SpatialLayoutGuard';
    this.restrictedZones = [
      { name: 'Mapbox Controls', xRange: [1870, 1920], yRange: [920, 1080] },
      { name: 'Command Center Tab', xRange: [0, 32], yRange: [80, 122] },
    ];
  }

  async scanProject() {
    console.log(`\n[LayoutGuard] Scanning for spatial issues...`);
    this.auditFile(path.join(process.cwd(), 'src/lib/spatialUi.ts'));
  }

  auditFile(filePath) {
    console.log(`  → ${path.basename(filePath)}`);
    console.log('  ✅ (placeholder — hook real static analysis here)');
  }
}

const guardian = new LayoutGuard();
guardian.scanProject();

module.exports = LayoutGuard;
