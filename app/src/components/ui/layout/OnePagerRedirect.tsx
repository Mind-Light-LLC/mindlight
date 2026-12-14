import { useEffect } from 'react';

const STATIC_ONE_PAGER = '/conference-one-pager.html';

/**
 * `/one-pager` is a static HTML file under `public/`. Client-side navigations stay inside the SPA and
 * would otherwise hit the `*` 404 route. Force a full navigation so the browser loads the file.
 */
const OnePagerRedirect = () => {
  useEffect(() => {
    window.location.replace(STATIC_ONE_PAGER);
  }, []);

  return (
    <div
      style={{
        minHeight: '40vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: '"Manrope", system-ui, sans-serif',
        color: '#a8a8a8',
        fontSize: '0.9rem',
      }}
    >
      Opening one-pager…
    </div>
  );
};

export default OnePagerRedirect;
