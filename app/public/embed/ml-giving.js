/**
 * Optional embed loader for hosted giving — drops an iframe to mindlight.studio.
 *
 * Usage (replace IDs):
 * <script async src="https://mindlight.studio/embed/ml-giving.js"
 *   data-nonprofit-id="YOUR_NP_UUID"
 *   data-campaign-id="YOUR_CAMPAIGN_UUID"></script>
 */
(function mlGivingEmbed() {
  var s = document.currentScript;
  if (!s || !s.parentNode) return;
  var np = s.getAttribute('data-nonprofit-id');
  var campaign = s.getAttribute('data-campaign-id');
  if (!np || !campaign) return;
  var layout = s.getAttribute('data-layout');
  var origin = 'https://mindlight.studio';
  var path = '/donate/' + encodeURIComponent(np) + '/' + encodeURIComponent(campaign);
  var url = origin + path + '?embed=1';
  if (layout) url += '&layout=' + encodeURIComponent(layout);
  var frame = document.createElement('iframe');
  frame.title = 'Donate — Mind Light';
  frame.src = url;
  frame.loading = 'lazy';
  frame.style.cssText = 'width:100%;min-height:720px;border:0';
  s.parentNode.insertBefore(frame, s.nextSibling);
})();
