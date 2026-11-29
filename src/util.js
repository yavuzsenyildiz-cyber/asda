// Fotoğrafı yüklemeden önce küçült (en uzun kenar 1280px, JPEG %80)
export async function compressImage(file, max = 1280, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  } finally { URL.revokeObjectURL(url); }
}

export function timeLabel(ms) {
  const d = new Date(ms), now = new Date();
  const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : `${d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' })} ${hm}`;
}

export function agoLabel(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'şimdi';
  if (m < 60) return `${m} dk`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} sa` : `${Math.round(h / 24)} g`;
}
