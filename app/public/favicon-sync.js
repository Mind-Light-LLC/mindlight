(function () {
  function updateFavicon() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const link = document.getElementById('dynamic-favicon');
    if (!link) return;

    if (isDark) {
      link.href = '/favicon.png';
      return;
    }

    const img = new Image();
    img.src = '/favicon.png';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      // Invert all RGB values to make the white logo black
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i]; // R
        data[i + 1] = 255 - data[i + 1]; // G
        data[i + 2] = 255 - data[i + 2]; // B
      }

      ctx.putImageData(imgData, 0, 0);
      link.href = canvas.toDataURL('image/png');
    };
  }

  updateFavicon();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateFavicon);
})();
