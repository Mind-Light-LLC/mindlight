/**
 * CLI helper: propose placement for a new floating control (experimental)
 */

const retriever = require('./patternRetriever.cjs');

class LayoutDesigner {
  constructor() {
    this.name = 'SpatialLayoutDesigner';
    this.zones = {
      'bottom-right': { right: 20, bottom: 20 },
      'bottom-left': { left: 20, bottom: 20 },
      'top-right': { right: 20, top: 20 },
      'top-left': { left: 20, top: 20 },
    };
  }

  async negotiatePlacement(componentName, preferredAnchor, size) {
    console.log(`\n[LayoutDesigner] "${componentName}" @ ${preferredAnchor}...`);

    const constraints = await retriever.retrieve(componentName, preferredAnchor);
    if (constraints.length > 0) {
      console.log(`   Hint: ${constraints[0].constraint}`);
    }

    let currentRight = this.zones[preferredAnchor]?.right || 20;
    let currentBottom = this.zones[preferredAnchor]?.bottom || 20;
    let currentLeft = this.zones[preferredAnchor]?.left || 20;
    let currentTop = this.zones[preferredAnchor]?.top || 20;

    if (
      constraints.some((c) => c.id === 'pattern_mapbox_clearance') &&
      preferredAnchor === 'bottom-right'
    ) {
      currentRight = 80;
    }

    let attempts = 0;
    const maxAttempts = 5;
    let approved = false;

    while (!approved && attempts < maxAttempts) {
      const result = this._checkPlacement(
        componentName,
        preferredAnchor,
        { right: currentRight, left: currentLeft, top: currentTop, bottom: currentBottom },
        size,
      );

      if (result.safe) {
        console.log(`✅ [LayoutDesigner] ${preferredAnchor} ok.`);
        return {
          anchor: preferredAnchor,
          right: currentRight,
          bottom: currentBottom,
          left: currentLeft,
          top: currentTop,
        };
      }
      console.log(`   Retry: ${result.reason}`);
      if (preferredAnchor.includes('right')) currentRight += result.suggestOffset?.x || 0;
      if (preferredAnchor.includes('left')) currentLeft += result.suggestOffset?.x || 0;
      attempts++;
    }

    return { error: 'Could not find a safe position after 5 attempts.' };
  }

  _checkPlacement(_name, anchor, pos) {
    if (anchor === 'bottom-right' && pos.right < 75) {
      return { safe: false, reason: 'Too close to map controls', suggestOffset: { x: 60 } };
    }
    if (anchor === 'top-left' && pos.top < 70) {
      return { safe: false, reason: 'Header overlap', suggestOffset: { x: 0 } };
    }
    return { safe: true };
  }
}

const designer = new LayoutDesigner();
const args = process.argv.slice(2);
if (args.length > 0) {
  designer.negotiatePlacement(args[0], args[1], { w: 50, h: 50 });
}

module.exports = LayoutDesigner;
