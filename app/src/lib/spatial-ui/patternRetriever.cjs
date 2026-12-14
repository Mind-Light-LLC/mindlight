/**
 * Pattern retriever for spatial layout CLI (keyword match over pattern list)
 */

const patterns = require('./kb/patterns.cjs');

class PatternRetriever {
  constructor() {
    this.name = 'SpatialPatternRetriever';
    this.kb = patterns;
  }

  async retrieve(query, context = '') {
    console.log(`\n[PatternRetriever] Searching for "${query}"...`);

    const q = query.toLowerCase();
    const ctx = context.toLowerCase();

    const results = this.kb.map((item) => {
      let score = 0;
      if (q.includes(item.topic.toLowerCase())) score += 10;
      if (q.includes(item.context.toLowerCase())) score += 5;
      if (ctx.includes(item.topic.toLowerCase())) score += 5;
      if (item.constraint.toLowerCase().includes(q)) score += 2;
      return { ...item, score };
    });

    const ranked = results.filter((r) => r.score > 0).sort((a, b) => b.score - a.score);

    if (ranked.length > 0) {
      console.log(`[PatternRetriever] ${ranked.length} pattern(s) matched.`);
      return ranked.slice(0, 2);
    }

    console.log('[PatternRetriever] No specific pattern; using general rules.');
    return [];
  }
}

module.exports = new PatternRetriever();
