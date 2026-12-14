import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type MouseEvent,
  type TouchEvent,
  type WheelEvent,
} from 'react';
import { detectPrimaryFaceCenter } from '@lib/detectPrimaryFaceCenter';

export const PREVIEW_SIZE = 300;
export const DEFAULT_CROP_OUTPUT = 400;
// `zoom` is a multiplier of each image's own cover scale (the scale at which the
// photo exactly fills the crop circle). 1 = optimally fills the circle with the
// least cropping; MAX_ZOOM = tightest allowed crop. Keeping zoom relative to the
// cover scale makes the control behave identically for any photo — a 150px thumb
// and a 4000px phone photo both start framed correctly and never expose empty
// edges (can't zoom below cover) nor render at a uselessly tiny native scale.
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.1;

type UseCircularImageCropArgs = {
  file: File | null;
  cropSize: number;
  onCrop: (blob: Blob) => void;
};

export function useCircularImageCrop({ file, cropSize, onCrop }: UseCircularImageCropArgs) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  // Baseline scale at which the image exactly covers the crop circle. All zoom is
  // expressed as a multiplier of this, so the effective render scale is coverScale * zoom.
  const [coverScale, setCoverScale] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) =>
      setImageSrc(typeof e.target?.result === 'string' ? e.target.result : null);
    reader.readAsDataURL(file);
    setImageEl(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [file]);

  useEffect(() => {
    if (!imageSrc) return undefined;
    const img = new Image();
    let cancelled = false;
    img.onload = () => {
      void (async () => {
        const viewSize = PREVIEW_SIZE;
        const minDim = Math.min(img.width, img.height);
        // Scale that makes the smaller image dimension exactly fill the circle.
        // Works for any photo: tiny thumbnails scale up, huge photos scale down.
        const fitScale = viewSize / minDim;
        let ox = 0;
        let oy = 0;
        const faceCenter = await detectPrimaryFaceCenter(img);
        if (!cancelled && faceCenter) {
          const imgW = img.width * fitScale;
          const imgH = img.height * fitScale;
          ox = viewSize / 2 - (viewSize - imgW) / 2 - (faceCenter.x / img.width) * imgW;
          oy = viewSize / 2 - (viewSize - imgH) / 2 - (faceCenter.y / img.height) * imgH;
        }
        if (cancelled) return;
        setImageEl(img);
        setCoverScale(fitScale);
        setZoom(1);
        setOffset({ x: ox, y: oy });
      })();
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  useEffect(() => {
    if (!imageEl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = PREVIEW_SIZE;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    const renderScale = coverScale * zoom;
    const imgW = imageEl.width * renderScale;
    const imgH = imageEl.height * renderScale;
    const x = (size - imgW) / 2 + offset.x;
    const y = (size - imgH) / 2 + offset.y;

    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(imageEl, x, y, imgW, imgH);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [imageEl, coverScale, zoom, offset]);

  // Zooming out shrinks the allowed pan range; re-clamp so a previously valid
  // offset can never leave an empty edge inside the circle.
  useEffect(() => {
    if (!imageEl) return;
    const renderScale = coverScale * zoom;
    const maxOffX = Math.max(0, (imageEl.width * renderScale - PREVIEW_SIZE) / 2);
    const maxOffY = Math.max(0, (imageEl.height * renderScale - PREVIEW_SIZE) / 2);
    setOffset((prev) => {
      const x = Math.max(-maxOffX, Math.min(maxOffX, prev.x));
      const y = Math.max(-maxOffY, Math.min(maxOffY, prev.y));
      return x === prev.x && y === prev.y ? prev : { x, y };
    });
  }, [imageEl, coverScale, zoom]);

  const handlePointerDown = useCallback(
    (e: MouseEvent | TouchEvent) => {
      e.preventDefault();
      setDragging(true);
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      setDragStart({ x: clientX - offset.x, y: clientY - offset.y });
    },
    [offset],
  );

  const handlePointerMove = useCallback(
    (e: MouseEvent | TouchEvent) => {
      if (!dragging || !imageEl) return;
      e.preventDefault();
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      // Clamp the pan so the image always fully covers the circle — no empty edges,
      // for any photo or zoom level.
      const renderScale = coverScale * zoom;
      const maxOffX = Math.max(0, (imageEl.width * renderScale - PREVIEW_SIZE) / 2);
      const maxOffY = Math.max(0, (imageEl.height * renderScale - PREVIEW_SIZE) / 2);
      const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
      setOffset({
        x: clamp(clientX - dragStart.x, maxOffX),
        y: clamp(clientY - dragStart.y, maxOffY),
      });
    },
    [dragging, dragStart, imageEl, coverScale, zoom],
  );

  const handlePointerUp = useCallback(() => {
    setDragging(false);
  }, []);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    setZoom((prev) => {
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta));
    });
  }, []);

  const handleCrop = useCallback(() => {
    if (!imageEl) return;
    setSaving(true);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cropSize;
    outCanvas.height = cropSize;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) {
      setSaving(false);
      return;
    }

    const scale = cropSize / PREVIEW_SIZE;
    const renderScale = coverScale * zoom;
    const imgW = imageEl.width * renderScale;
    const imgH = imageEl.height * renderScale;
    const x = (PREVIEW_SIZE - imgW) / 2 + offset.x;
    const y = (PREVIEW_SIZE - imgH) / 2 + offset.y;

    ctx.beginPath();
    ctx.arc(cropSize / 2, cropSize / 2, cropSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(imageEl, x * scale, y * scale, imgW * scale, imgH * scale);

    outCanvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onCrop(blob);
      },
      'image/webp',
      0.9,
    );
  }, [cropSize, coverScale, imageEl, offset.x, offset.y, onCrop, zoom]);

  const handleReset = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  return {
    canvasRef,
    containerRef,
    imageEl,
    zoom,
    setZoom,
    offset,
    dragging,
    saving,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    handleCrop,
    handleReset,
  };
}
