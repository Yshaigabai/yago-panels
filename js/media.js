// עזרי תמונות וקבצים: הקטנה לפני העלאה, תמונה ממוזערת, המרות base64
(function () {
  function loadImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); }; img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('תמונה לא נטענה')); };
      img.src = url;
    });
  }
  function draw(img, max) {
    const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return c;
  }
  const isImg = (f) => /^image\/(jpeg|png|webp|heic|heif|gif)/i.test(f.type || '') || /\.(jpe?g|png|webp|heic)$/i.test(f.name || '');
  window.YMedia = {
    isImg,
    // תמונה: הקטנה ל-1600px JPEG (חוסך נפח ומהירות העלאה מהרצפה), ותמונה ממוזערת 320px
    async prepare(file) {
      if (!isImg(file)) return { blob: file, thumb: '' };
      try {
        const img = await loadImg(file);
        const big = draw(img, 1600); const small = draw(img, 320);
        const blob = await new Promise((r) => big.toBlob(r, 'image/jpeg', 0.82));
        const name = file.name.replace(/\.(heic|heif|png|webp)$/i, '.jpg');
        return { blob: new File([blob], /\.jpe?g$/i.test(name) ? name : name + '.jpg', { type: 'image/jpeg' }), thumb: small.toDataURL('image/jpeg', 0.6) };
      } catch (e) { return { blob: file, thumb: '' }; }
    },
    toB64(blob) {
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
    },
    fromB64(b64, mime) {
      const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type: mime || 'application/octet-stream' });
    },
    // חתימה: הקטנה כדי שתיכנס לתא בגיליון
    smallSig(dataUrl) {
      return new Promise((res) => {
        const img = new Image();
        img.onload = () => { const c = document.createElement('canvas'); c.width = 420; c.height = 150; const g = c.getContext('2d');
          const r = Math.min(420 / img.width, 150 / img.height); g.drawImage(img, (420 - img.width * r) / 2, (150 - img.height * r) / 2, img.width * r, img.height * r); res(c.toDataURL('image/png')); };
        img.onerror = () => res(dataUrl); img.src = dataUrl;
      });
    },
  };
})();
