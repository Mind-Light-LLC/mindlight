document.fonts.ready
  .catch(() => {})
  .finally(() => {
    try {
      if (!document.fonts.check('12px "Fraunces"')) {
        document.documentElement.classList.add('fonts-fallback');
      }
    } catch {
      document.documentElement.classList.add('fonts-fallback');
    }
  });
