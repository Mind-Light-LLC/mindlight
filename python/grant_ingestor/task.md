# NOFO Deep-Crawl Implementation

- [x] Plan approved
- [/] Create extractors/nofo_crawler.py — 5-layer crawl chain
- [ ] Patch extractors/pdf_parser.py — multi-hop find_pdf_link
- [ ] Patch adapters/federal.py — fallback to NOFOCrawler in fetch_detail
- [ ] Patch pipeline.py — use NOFOCrawler in enrich() Strategy 2
- [ ] Patch orchestrator.py — fallback in \_transition_to_fetching_docs
- [ ] Write test script: test_nofo_crawler.py
- [ ] Verify: run enrich on a known partial grant
