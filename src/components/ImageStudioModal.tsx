import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Crop,
  Download,
  Eraser,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  MicOff,
  PenLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Share,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  AI_IMAGE_QUALITIES,
  AI_IMAGE_SIZES,
  type AiImageAspectRatio,
  type AiImageQuality,
} from '../config/aiConfig';
import {
  AiImageLimitError,
  type AiImageQuota,
  type AiImageRequestMode,
  formatResetCountdown,
  generateAiImage,
} from '../utils/aiImageClient';
import { AspectRatioIcon, type RatioIconKind } from './AspectRatioIcon';

export interface StudioImagePayload {
  messageId: string;
  dataUrl: string;
  prompt: string;
  aspectRatio: AiImageAspectRatio;
  quality: AiImageQuality;
}

export interface StudioThumbnailItem {
  id: string;
  messageId?: string;
  dataUrl: string;
  prompt: string;
  aspectRatio: AiImageAspectRatio;
  quality: AiImageQuality;
  label?: string;
}

interface ImageStudioModalProps {
  image: StudioImagePayload;
  gallery?: StudioThumbnailItem[];
  quota: AiImageQuota;
  userId?: string;
  onQuotaUpdate: (quota: AiImageQuota) => void;
  onSaveToChat: (
    messageId: string,
    updated: {
      dataUrl: string;
      prompt: string;
      aspectRatio: AiImageAspectRatio;
      quality: AiImageQuality;
    }
  ) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type FloatingTool = 'none' | 'markup' | 'comment' | 'remove-bg' | 'erase' | 'resize' | 'crop';
type ZoomMode = 'fit' | 0.5 | 1 | 1.5 | 2;

interface CommentPin {
  id: string;
  x: number; // 0..1
  y: number; // 0..1
  text: string;
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

const CROP_RATIOS: { value: RatioIconKind; label: string; numeric: number | null }[] = [
  { value: 'free', label: 'Free', numeric: null },
  { value: '1:1', label: '1:1', numeric: 1 },
  { value: '16:9', label: '16:9', numeric: 16 / 9 },
  { value: '9:16', label: '9:16', numeric: 9 / 16 },
  { value: '4:3', label: '4:3', numeric: 4 / 3 },
  { value: '3:4', label: '3:4', numeric: 3 / 4 },
];

const MARKUP_COLORS = ['#ef4444', '#1a73e8', '#10b981', '#f59e0b', '#ffffff', '#111827'];
const ZOOM_OPTIONS: { value: ZoomMode; label: string }[] = [
  { value: 'fit', label: 'Fit' },
  { value: 0.5, label: '50%' },
  { value: 1, label: '100%' },
  { value: 1.5, label: '150%' },
  { value: 2, label: '200%' },
];

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function nearestAspectRatioLabel(w: number, h: number): AiImageAspectRatio {
  if (!w || !h) return '1:1';
  const r = w / h;
  const candidates: [AiImageAspectRatio, number][] = [
    ['1:1', 1],
    ['16:9', 16 / 9],
    ['9:16', 9 / 16],
    ['4:3', 4 / 3],
    ['3:4', 3 / 4],
  ];
  let best: AiImageAspectRatio = '1:1';
  let bestDiff = Infinity;
  for (const [label, num] of candidates) {
    const diff = Math.abs(r - num);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = label;
    }
  }
  return best;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image.'));
    img.src = src;
  });
}

function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return fetch(dataUrl).then((r) => r.blob());
}

const RESIZE_CANVAS_DIMS: Record<AiImageAspectRatio, { w: number; h: number }> = {
  '1:1': { w: 768, h: 768 },
  '16:9': { w: 896, h: 504 },
  '9:16': { w: 504, h: 896 },
  '4:3': { w: 768, h: 576 },
  '3:4': { w: 576, h: 768 },
};

/**
 * Prepares a compact reference image for server-side image-to-image editing.
 * For `resize`, places the exact original image intact at the center of the
 * target aspect ratio frame with smoothly blurred edge extensions so the AI
 * preserves the exact subject, text, and composition while adapting the frame.
 */
async function prepareReferenceImage(
  srcDataUrl: string,
  targetRatio: AiImageAspectRatio,
  mode: AiImageRequestMode
): Promise<{ sourceImageDataUrl: string; maskDataUrl?: string }> {
  const img = await loadHtmlImage(srcDataUrl);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return { sourceImageDataUrl: srcDataUrl };

  if (mode === 'resize') {
    const target = RESIZE_CANVAS_DIMS[targetRatio] || RESIZE_CANVAS_DIMS['1:1'];
    canvas.width = target.w;
    canvas.height = target.h;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fill extended border area with softly blurred color-matched cover background
    const coverScale = Math.max(target.w / img.naturalWidth, target.h / img.naturalHeight);
    const cw = img.naturalWidth * coverScale;
    const ch = img.naturalHeight * coverScale;
    ctx.save();
    ctx.filter = 'blur(24px) brightness(0.94)';
    ctx.drawImage(img, (target.w - cw) / 2, (target.h - ch) / 2, cw, ch);
    ctx.restore();

    // Draw the exact uncropped original image centered intact
    const containScale = Math.min(target.w / img.naturalWidth, target.h / img.naturalHeight);
    const dw = img.naturalWidth * containScale;
    const dh = img.naturalHeight * containScale;
    const dx = Math.round((target.w - dw) / 2);
    const dy = Math.round((target.h - dh) / 2);
    const rw = Math.round(dw);
    const rh = Math.round(dh);
    ctx.drawImage(img, dx, dy, rw, rh);
    const sourceImageDataUrl = canvas.toDataURL('image/jpeg', 0.88);

    // Build outpaint mask: WHITE = extend/regenerate border, BLACK = preserve exact center image
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = target.w;
    maskCanvas.height = target.h;
    const mctx = maskCanvas.getContext('2d');
    let maskDataUrl: string | undefined;
    if (mctx) {
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, target.w, target.h);
      const featherInset = 4;
      mctx.fillStyle = '#000000';
      mctx.fillRect(
        dx + featherInset,
        dy + featherInset,
        Math.max(16, rw - featherInset * 2),
        Math.max(16, rh - featherInset * 2)
      );
      maskDataUrl = maskCanvas.toDataURL('image/png');
    }

    return { sourceImageDataUrl, maskDataUrl };
  }

  // For edit / re-imagine: keep exact aspect ratio, downscale nicely for fast upload
  const maxSide = 896;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(64, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(64, Math.round(img.naturalHeight * scale));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { sourceImageDataUrl: canvas.toDataURL('image/jpeg', 0.86) };
}

/**
 * Fast client-side boundary-diffusion inpaint to erase brushed regions cleanly
 * into surrounding colors without requiring a server round-trip.
 */
async function inpaintEraseMask(
  srcDataUrl: string,
  maskCanvas: HTMLCanvasElement
): Promise<string> {
  const img = await loadHtmlImage(srcDataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Scale mask to exact natural resolution
  const scaledMask = document.createElement('canvas');
  scaledMask.width = w;
  scaledMask.height = h;
  const mctx = scaledMask.getContext('2d');
  if (!mctx) throw new Error('Mask canvas unavailable');
  mctx.drawImage(maskCanvas, 0, 0, w, h);
  const maskBytes = mctx.getImageData(0, 0, w, h).data;

  const total = w * h;
  const mask = new Uint8Array(total);
  let maskedCount = 0;
  for (let i = 0; i < total; i++) {
    if (maskBytes[i * 4 + 3] > 20) {
      mask[i] = 1;
      maskedCount++;
    }
  }
  if (maskedCount === 0) return srcDataUrl;

  // Iterative neighbor-averaging push-infill from boundary inward
  const nextMask = new Uint8Array(mask);
  const offsets = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const maxPasses = Math.min(80, Math.ceil(Math.sqrt(maskedCount)) + 16);

  for (let pass = 0; pass < maxPasses; pass++) {
    let filledAny = false;
    nextMask.set(mask);

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (mask[idx] === 0) continue;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        for (let k = 0; k < offsets.length; k++) {
          const nIdx = idx + offsets[k];
          if (mask[nIdx] === 0) {
            const p = nIdx * 4;
            rSum += data[p];
            gSum += data[p + 1];
            bSum += data[p + 2];
            count++;
          }
        }
        if (count > 0) {
          const p = idx * 4;
          data[p] = Math.round(rSum / count);
          data[p + 1] = Math.round(gSum / count);
          data[p + 2] = Math.round(bSum / count);
          data[p + 3] = 255;
          nextMask[idx] = 0;
          filledAny = true;
        }
      }
    }

    mask.set(nextMask);
    if (!filledAny) break;
  }

  // Light smoothing pass over the original masked zone so edges blend softly
  const copy = new Uint8ClampedArray(data);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (maskBytes[idx * 4 + 3] <= 20) continue;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        for (let k = 0; k < offsets.length; k++) {
          const p = (idx + offsets[k]) * 4;
          rSum += copy[p];
          gSum += copy[p + 1];
          bSum += copy[p + 2];
          count++;
        }
        const p = idx * 4;
        data[p] = Math.round((copy[p] + rSum) / (count + 1));
        data[p + 1] = Math.round((copy[p + 1] + gSum) / (count + 1));
        data[p + 2] = Math.round((copy[p + 2] + bSum) / (count + 1));
      }
    }
    copy.set(data);
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export const ImageStudioModal: React.FC<ImageStudioModalProps> = ({
  image,
  gallery = [],
  quota,
  userId,
  onQuotaUpdate,
  onSaveToChat,
  onNotify,
  onClose,
}) => {
  // Build initial left-side thumbnail strip (original + other generated images in chat)
  const initialVersions = useMemo<StudioThumbnailItem[]>(() => {
    const items: StudioThumbnailItem[] = [];
    const seen = new Set<string>();
    for (const item of gallery) {
      if (!seen.has(item.dataUrl)) {
        seen.add(item.dataUrl);
        items.push(item);
      }
    }
    if (!seen.has(image.dataUrl)) {
      items.push({
        id: `orig-${image.messageId}`,
        messageId: image.messageId,
        dataUrl: image.dataUrl,
        prompt: image.prompt,
        aspectRatio: image.aspectRatio,
        quality: image.quality,
        label: 'Original',
      });
    }
    return items;
  }, [gallery, image]);

  const [versions, setVersions] = useState<StudioThumbnailItem[]>(initialVersions);
  const [activeVersionId, setActiveVersionId] = useState<string>(() => {
    const match = initialVersions.find((v) => v.messageId === image.messageId || v.dataUrl === image.dataUrl);
    return match ? match.id : initialVersions[initialVersions.length - 1]?.id || `orig-${image.messageId}`;
  });

  const activeVersion =
    versions.find((v) => v.id === activeVersionId) || versions[versions.length - 1] || image;

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1024, h: 1024 });
  const [dirty, setDirty] = useState(false);

  // Header menus
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [promptCopied, setPromptCopied] = useState(false);
  const imageMenuRef = useRef<HTMLDivElement | null>(null);
  const zoomMenuRef = useRef<HTMLDivElement | null>(null);

  // Bottom floating tool state
  const [activeTool, setActiveTool] = useState<FloatingTool>('none');

  // Resize ("re-imagine on the spot in preferred size") state
  const [resizeRatio, setResizeRatio] = useState<AiImageAspectRatio>(activeVersion.aspectRatio);
  const [resizeQuality, setResizeQuality] = useState<AiImageQuality>(activeVersion.quality);

  // Bottom composer state ("Describe edits")
  const [editPrompt, setEditPrompt] = useState('');
  const [composerSizeOpen, setComposerSizeOpen] = useState(false);
  const [outputRatio, setOutputRatio] = useState<AiImageAspectRatio>(activeVersion.aspectRatio);
  const [outputQuality, setOutputQuality] = useState<AiImageQuality>(activeVersion.quality);
  const composerSizeRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Voice dictation inside Describe edits
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Generation / processing status
  const [aiBusy, setAiBusy] = useState(false);
  const [aiBusyLabel, setAiBusyLabel] = useState('Re-imagining…');
  const [localBusy, setLocalBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Markup freehand drawing overlay (with one-by-one stroke Undo stack)
  const [markupColor, setMarkupColor] = useState('#ef4444');
  const [markupSize, setMarkupSize] = useState(5);
  const [markupHasInk, setMarkupHasInk] = useState(false);
  const [markupStrokeCount, setMarkupStrokeCount] = useState(0);
  const markupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const markupHistoryRef = useRef<ImageData[]>([]);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const toolsDockRef = useRef<HTMLDivElement | null>(null);

  // Erase brush overlay
  const [eraseSize, setEraseSize] = useState(28);
  const [eraseHasMask, setEraseHasMask] = useState(false);
  const eraseCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Comment pins overlay
  const [pins, setPins] = useState<CommentPin[]>([]);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState('');

  // Crop overlay
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  const [cropRatio, setCropRatio] = useState<RatioIconKind>('free');
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const cropDragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  // Sync natural dimensions when active version changes
  useEffect(() => {
    let active = true;
    void loadHtmlImage(activeVersion.dataUrl)
      .then((img) => {
        if (active) setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeVersion.dataUrl]);

  // Keep output ratio & resize ratio synced when switching thumbnails
  useEffect(() => {
    setResizeRatio(activeVersion.aspectRatio);
    setResizeQuality(activeVersion.quality);
    setOutputRatio(activeVersion.aspectRatio);
    setOutputQuality(activeVersion.quality);
  }, [activeVersion.id, activeVersion.aspectRatio, activeVersion.quality]);

  // Close header/composer popovers and minimize active tools when clicking outside tools space
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (imageMenuOpen && !imageMenuRef.current?.contains(target)) setImageMenuOpen(false);
      if (zoomMenuOpen && !zoomMenuRef.current?.contains(target)) setZoomMenuOpen(false);
      if (composerSizeOpen && !composerSizeRef.current?.contains(target)) setComposerSizeOpen(false);

      if (activeTool !== 'none') {
        const insideDock = Boolean(toolsDockRef.current?.contains(target));
        const insideStage = Boolean(cropStageRef.current?.contains(target));
        const isPopoverOnlyTool = activeTool === 'resize' || activeTool === 'remove-bg';
        if (isPopoverOnlyTool) {
          if (!insideDock) setActiveTool('none');
        } else if (!insideDock && !insideStage) {
          setActiveTool('none');
        }
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [imageMenuOpen, zoomMenuOpen, composerSizeOpen, activeTool]);

  useEffect(() => {
    if (activeTool !== 'markup') {
      markupHistoryRef.current = [];
      setMarkupStrokeCount(0);
      setMarkupHasInk(false);
    }
  }, [activeTool]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeTool !== 'none') {
          setActiveTool('none');
          return;
        }
        abortRef.current?.abort();
        recognitionRef.current?.stop();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeTool, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
    };
  }, []);

  const pushNewVersion = useCallback(
    (next: {
      dataUrl: string;
      prompt: string;
      aspectRatio: AiImageAspectRatio;
      quality: AiImageQuality;
      label?: string;
    }) => {
      const id = `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setVersions((prev) => [
        ...prev,
        {
          id,
          messageId: image.messageId,
          ...next,
        },
      ]);
      setActiveVersionId(id);
      setDirty(true);
    },
    [image.messageId]
  );

  // Core AI generation runner (sends the actual source image so edits & resize preserve it!)
  const runAiTransform = useCallback(
    async (options: {
      prompt: string;
      aspectRatio: AiImageAspectRatio;
      quality: AiImageQuality;
      mode: AiImageRequestMode;
      busyLabel: string;
      versionLabel: string;
      clearPromptAfter?: boolean;
    }) => {
      if (aiBusy) return;
      setStatusError(null);
      setLimitHit(false);
      setAiBusy(true);
      setAiBusyLabel(options.busyLabel);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let preparedRef: { sourceImageDataUrl: string; maskDataUrl?: string } | null = null;
      try {
        preparedRef = await prepareReferenceImage(
          activeVersion.dataUrl,
          options.aspectRatio,
          options.mode
        );
        const result = await generateAiImage({
          prompt: options.prompt,
          aspectRatio: options.aspectRatio,
          quality: options.quality,
          mode: options.mode,
          sourceImageDataUrl: preparedRef.sourceImageDataUrl,
          maskDataUrl: preparedRef.maskDataUrl,
          userId,
          signal: controller.signal,
        });
        onQuotaUpdate(result.quota);
        pushNewVersion({
          dataUrl: result.imageDataUrl,
          prompt: result.prompt,
          aspectRatio: result.aspectRatio,
          quality: result.quality,
          label: options.versionLabel,
        });
        if (options.clearPromptAfter) {
          setEditPrompt('');
          setPins([]);
          setEditingPinId(null);
        }
        setActiveTool('none');
        onNotify(`${options.versionLabel} (${result.quota.remaining}/${result.quota.limit} left today)`);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof AiImageLimitError) {
          onQuotaUpdate(err.quota);
          setLimitHit(true);
          setStatusError(
            `${err.message} Resets in ${formatResetCountdown(err.quota.resetsAt)}.`
          );
        } else if (options.mode === 'resize' && preparedRef?.sourceImageDataUrl) {
          // Graceful fallback: keep the exact original image cleanly extended to the target size (no quota spent!)
          pushNewVersion({
            dataUrl: preparedRef.sourceImageDataUrl,
            prompt: activeVersion.prompt,
            aspectRatio: options.aspectRatio,
            quality: options.quality,
            label: `Resized ${options.aspectRatio}`,
          });
          setActiveTool('none');
          onNotify(
            `Resized to ${options.aspectRatio} with seamless edges (no daily quota used)`
          );
        } else {
          setStatusError(
            err instanceof Error && err.message
              ? err.message
              : 'Could not update that image right now. Please try again.'
          );
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setAiBusy(false);
      }
    },
    [activeVersion.dataUrl, aiBusy, onNotify, onQuotaUpdate, pushNewVersion, userId]
  );

  // Send "Describe edits" (also folds in any numbered Comment pins on the image!)
  const handleSendEdits = () => {
    const typed = editPrompt.trim();
    const activePins = pins.filter((p) => p.text.trim().length > 0);
    if (!typed && activePins.length === 0) {
      inputRef.current?.focus();
      onNotify('Describe the edits you want to make');
      return;
    }

    const parts: string[] = [activeVersion.prompt];
    if (typed) parts.push(`Apply these edits: ${typed}`);
    if (activePins.length > 0) {
      const pinNotes = activePins
        .map((p, idx) => {
          const horiz = p.x < 0.35 ? 'left' : p.x > 0.65 ? 'right' : 'center';
          const vert = p.y < 0.35 ? 'top' : p.y > 0.65 ? 'bottom' : 'middle';
          return `Change #${idx + 1} (${vert}-${horiz}): ${p.text.trim()}`;
        })
        .join('; ');
      parts.push(pinNotes);
    }

    const combined = parts.join('. ').slice(0, 980);
    void runAiTransform({
      prompt: combined,
      aspectRatio: outputRatio,
      quality: outputQuality,
      mode: 'edit',
      busyLabel: 'Applying edits…',
      versionLabel: 'Edited',
      clearPromptAfter: true,
    });
  };

  // Resize = RE-IMAGINE THE SAME IMAGE ON THE SPOT at the preferred aspect ratio
  const handleReimagineAtSize = () => {
    const sizeInfo = AI_IMAGE_SIZES.find((s) => s.value === resizeRatio);
    const hint = sizeInfo ? `${sizeInfo.label} ${sizeInfo.hint.toLowerCase()} frame` : resizeRatio;
    const base = activeVersion.prompt
      .replace(/\.?\s*Reframed and reimagined cleanly for .*$/i, '')
      .trim();
    const nextPrompt =
      `${base}. Keep the exact same subject, layout, colors, and details unchanged while seamlessly extending and reframing the edges to fill a ${hint}.`.slice(
        0,
        980
      );

    void runAiTransform({
      prompt: nextPrompt,
      aspectRatio: resizeRatio,
      quality: resizeQuality,
      mode: 'resize',
      busyLabel: `Resizing to ${resizeRatio}…`,
      versionLabel: `Resized ${resizeRatio}`,
    });
  };

  // One-click Re-imagine variation
  const handleQuickReimagine = () => {
    const base = activeVersion.prompt
      .replace(/\.?\s*Fresh creative reinterpretation.*$/i, '')
      .trim();
    const nextPrompt =
      `${base}. Fresh creative reinterpretation with refined composition, balanced colors, and crisp lighting.`.slice(
        0,
        980
      );
    void runAiTransform({
      prompt: nextPrompt,
      aspectRatio: outputRatio,
      quality: outputQuality,
      mode: 'reimagine',
      busyLabel: 'Re-imagining…',
      versionLabel: 'Re-imagined',
    });
  };

  // Remove BG (AI isolation on clean solid studio white background)
  const handleRemoveBg = () => {
    const nextPrompt =
      `${activeVersion.prompt}. Isolate the exact main subject cleanly on a pure solid plain white studio background with soft natural edge separation and no background objects or clutter.`.slice(
        0,
        980
      );
    void runAiTransform({
      prompt: nextPrompt,
      aspectRatio: activeVersion.aspectRatio,
      quality: activeVersion.quality,
      mode: 'edit',
      busyLabel: 'Removing background…',
      versionLabel: 'Clean BG',
    });
  };

  // Drawing helpers for Markup and Erase canvases
  const syncOverlayCanvas = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    const targetW = Math.round(rect.width * (window.devicePixelRatio || 1));
    const targetH = Math.round(rect.height * (window.devicePixelRatio || 1));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  };

  const getCanvasPoint = (canvas: HTMLCanvasElement, e: React.PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startStroke = (kind: 'markup' | 'erase', e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = kind === 'markup' ? markupCanvasRef.current : eraseCanvasRef.current;
    if (!canvas) return;
    syncOverlayCanvas(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Save snapshot BEFORE each markup stroke so Undo reverts exactly one stroke at a time
    if (kind === 'markup' && canvas.width > 0 && canvas.height > 0) {
      try {
        const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        markupHistoryRef.current = [...markupHistoryRef.current.slice(-29), snap];
        setMarkupStrokeCount(markupHistoryRef.current.length);
      } catch {
        // Ignore memory snapshot error gracefully
      }
    }

    drawingRef.current = true;
    const pt = getCanvasPoint(canvas, e);
    lastPtRef.current = pt;
    const dpr = window.devicePixelRatio || 1;
    ctx.beginPath();
    ctx.fillStyle = kind === 'markup' ? markupColor : 'rgba(239, 68, 68, 0.55)';
    ctx.arc(pt.x, pt.y, ((kind === 'markup' ? markupSize : eraseSize) * dpr) / 2, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'markup') setMarkupHasInk(true);
    else setEraseHasMask(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveStroke = (kind: 'markup' | 'erase', e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = kind === 'markup' ? markupCanvasRef.current : eraseCanvasRef.current;
    if (!canvas || !lastPtRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(canvas, e);
    const dpr = window.devicePixelRatio || 1;
    ctx.strokeStyle = kind === 'markup' ? markupColor : 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = (kind === 'markup' ? markupSize : eraseSize) * dpr;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleUndoMarkupStroke = () => {
    const c = markupCanvasRef.current;
    if (!c || markupHistoryRef.current.length === 0) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const prev = markupHistoryRef.current[markupHistoryRef.current.length - 1];
    markupHistoryRef.current = markupHistoryRef.current.slice(0, -1);
    ctx.putImageData(prev, 0, 0);
    const nextCount = markupHistoryRef.current.length;
    setMarkupStrokeCount(nextCount);
    setMarkupHasInk(nextCount > 0);
  };

  const clearMarkupCanvas = () => {
    const c = markupCanvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    markupHistoryRef.current = [];
    setMarkupStrokeCount(0);
    setMarkupHasInk(false);
  };

  const clearEraseCanvas = () => {
    const c = eraseCanvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setEraseHasMask(false);
  };

  const handleApplyMarkup = async () => {
    const c = markupCanvasRef.current;
    if (!c || !markupHasInk || localBusy) return;
    setLocalBusy(true);
    try {
      const img = await loadHtmlImage(activeVersion.dataUrl);
      const out = document.createElement('canvas');
      out.width = img.naturalWidth;
      out.height = img.naturalHeight;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, out.width, out.height);
      ctx.drawImage(c, 0, 0, out.width, out.height);
      pushNewVersion({
        dataUrl: out.toDataURL('image/png'),
        prompt: activeVersion.prompt,
        aspectRatio: activeVersion.aspectRatio,
        quality: activeVersion.quality,
        label: 'Markup',
      });
      clearMarkupCanvas();
      setActiveTool('none');
      onNotify('Markup saved');
    } catch {
      onNotify('Could not apply markup');
    } finally {
      setLocalBusy(false);
    }
  };

  const handleApplyErase = async () => {
    const c = eraseCanvasRef.current;
    if (!c || !eraseHasMask || localBusy) return;
    setLocalBusy(true);
    try {
      const erasedDataUrl = await inpaintEraseMask(activeVersion.dataUrl, c);
      pushNewVersion({
        dataUrl: erasedDataUrl,
        prompt: activeVersion.prompt,
        aspectRatio: activeVersion.aspectRatio,
        quality: activeVersion.quality,
        label: 'Erased',
      });
      clearEraseCanvas();
      setActiveTool('none');
      onNotify('Marked area erased');
    } catch {
      onNotify('Could not erase marked area');
    } finally {
      setLocalBusy(false);
    }
  };

  // Comment pin click on image
  const handleStageClickForComment = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'comment') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const x = clamp((e.clientX - rect.left) / rect.width, 0.04, 0.96);
    const y = clamp((e.clientY - rect.top) / rect.height, 0.04, 0.96);
    const id = `pin-${Date.now()}`;
    setPins((prev) => [...prev, { id, x, y, text: '' }]);
    setEditingPinId(id);
    setPinDraft('');
  };

  const savePinDraft = (id: string) => {
    const clean = pinDraft.trim();
    if (!clean) {
      setPins((prev) => prev.filter((p) => p.id !== id));
    } else {
      setPins((prev) => prev.map((p) => (p.id === id ? { ...p, text: clean } : p)));
    }
    setEditingPinId(null);
    setPinDraft('');
  };

  // Crop helpers
  const applyCropRatioPreset = (ratioKey: RatioIconKind) => {
    setCropRatio(ratioKey);
    const entry = CROP_RATIOS.find((r) => r.value === ratioKey);
    if (!entry || !entry.numeric) {
      setCrop(FULL_CROP);
      return;
    }
    const imgRatio = naturalSize.w / (naturalSize.h || 1);
    const target = entry.numeric;
    let w = 1;
    let h = 1;
    if (target > imgRatio) {
      w = 1;
      h = clamp(imgRatio / target, 0.15, 1);
    } else {
      h = 1;
      w = clamp(target / imgRatio, 0.15, 1);
    }
    setCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  const startCropDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = cropStageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      stageW: rect.width,
      stageH: rect.height,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onCropPointerMove = (e: React.PointerEvent) => {
    const drag = cropDragRef.current;
    if (!drag) return;
    e.preventDefault();
    const dx = (e.clientX - drag.startX) / drag.stageW;
    const dy = (e.clientY - drag.startY) / drag.stageH;
    const sc = drag.startCrop;
    const minSize = 0.08;
    const ratioNumeric = CROP_RATIOS.find((r) => r.value === cropRatio)?.numeric ?? null;
    const imgRatio = drag.stageW / (drag.stageH || 1);

    if (drag.handle === 'move') {
      setCrop({
        x: clamp(sc.x + dx, 0, 1 - sc.w),
        y: clamp(sc.y + dy, 0, 1 - sc.h),
        w: sc.w,
        h: sc.h,
      });
      return;
    }

    let left = sc.x;
    let top = sc.y;
    let right = sc.x + sc.w;
    let bottom = sc.y + sc.h;

    if (drag.handle === 'nw' || drag.handle === 'sw') left = clamp(sc.x + dx, 0, right - minSize);
    if (drag.handle === 'ne' || drag.handle === 'se') right = clamp(sc.x + sc.w + dx, left + minSize, 1);
    if (drag.handle === 'nw' || drag.handle === 'ne') top = clamp(sc.y + dy, 0, bottom - minSize);
    if (drag.handle === 'sw' || drag.handle === 'se') bottom = clamp(sc.y + sc.h + dy, top + minSize, 1);

    let nextW = right - left;
    let nextH = bottom - top;

    if (ratioNumeric) {
      const targetRelRatio = ratioNumeric / imgRatio;
      nextH = nextW / targetRelRatio;
      if (drag.handle === 'nw' || drag.handle === 'ne') {
        top = bottom - nextH;
        if (top < 0) {
          top = 0;
          nextH = bottom;
          nextW = nextH * targetRelRatio;
          if (drag.handle === 'nw') left = right - nextW;
          else right = left + nextW;
        }
      } else {
        bottom = top + nextH;
        if (bottom > 1) {
          bottom = 1;
          nextH = 1 - top;
          nextW = nextH * targetRelRatio;
          if (drag.handle === 'sw') left = right - nextW;
          else right = left + nextW;
        }
      }
      left = clamp(left, 0, 1 - minSize);
      right = clamp(right, left + minSize, 1);
      top = clamp(top, 0, 1 - minSize);
      bottom = clamp(bottom, top + minSize, 1);
      nextW = right - left;
      nextH = bottom - top;
    }

    setCrop({ x: left, y: top, w: nextW, h: nextH });
  };

  const endCropDrag = (e: React.PointerEvent) => {
    if (!cropDragRef.current) return;
    cropDragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleApplyCrop = async () => {
    if (localBusy) return;
    setLocalBusy(true);
    try {
      const img = await loadHtmlImage(activeVersion.dataUrl);
      const sx = Math.round(crop.x * img.naturalWidth);
      const sy = Math.round(crop.y * img.naturalHeight);
      const sw = Math.max(16, Math.round(crop.w * img.naturalWidth));
      const sh = Math.max(16, Math.round(crop.h * img.naturalHeight));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      pushNewVersion({
        dataUrl: canvas.toDataURL('image/png'),
        prompt: activeVersion.prompt,
        aspectRatio: nearestAspectRatioLabel(sw, sh),
        quality: activeVersion.quality,
        label: 'Cropped',
      });
      setCrop(FULL_CROP);
      setCropRatio('free');
      setActiveTool('none');
      onNotify(`Cropped to ${sw} × ${sh}`);
    } catch {
      onNotify('Could not crop image');
    } finally {
      setLocalBusy(false);
    }
  };

  // Download, Share, Save to chat, Copy prompt
  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = activeVersion.dataUrl;
    a.download = `akuru-ai-image-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify('Image downloaded');
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        const blob = await dataUrlToBlob(activeVersion.dataUrl);
        const file = new File([blob], 'akuru-ai-image.png', { type: blob.type || 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Akuru AI Image',
            text: activeVersion.prompt,
          });
          return;
        }
      }
      await navigator.clipboard.writeText(activeVersion.prompt);
      onNotify('Prompt copied (sharing image files isn’t supported on this browser)');
    } catch {
      // User cancelled share or clipboard blocked
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(activeVersion.prompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 1600);
      onNotify('Prompt copied');
    } catch {
      onNotify('Could not copy prompt');
    }
  };

  const handleSaveToChat = () => {
    onSaveToChat(image.messageId, {
      dataUrl: activeVersion.dataUrl,
      prompt: activeVersion.prompt,
      aspectRatio: activeVersion.aspectRatio,
      quality: activeVersion.quality,
    });
    setDirty(false);
    setImageMenuOpen(false);
    onNotify('Updated image saved to chat');
  };

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      onNotify('Voice dictation isn’t supported in this browser');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
        }
        if (finalText.trim()) {
          setEditPrompt((prev) => `${prev ? `${prev} ` : ''}${finalText.trim()}`);
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const toggleTool = (tool: FloatingTool) => {
    setStatusError(null);
    setLimitHit(false);
    if (activeTool === tool) {
      setActiveTool('none');
      return;
    }
    if (tool === 'crop' && crop.w === 1 && crop.h === 1) {
      setCrop({ x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
    }
    setActiveTool(tool);
  };

  const zoomLabel = zoom === 'fit' ? 'Fit' : `${Math.round(zoom * 100)}%`;
  const cropPxW = Math.max(1, Math.round(crop.w * naturalSize.w));
  const cropPxH = Math.max(1, Math.round(crop.h * naturalSize.h));

  const toolbarItems: { id: FloatingTool; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'markup', label: 'Markup', Icon: PenLine },
    { id: 'comment', label: 'Comment', Icon: MessageSquarePlus },
    { id: 'crop', label: 'Crop', Icon: Crop },
    { id: 'remove-bg', label: 'Remove BG', Icon: Scissors },
    { id: 'erase', label: 'Erase', Icon: Eraser },
    { id: 'resize', label: 'Resize', Icon: Sparkles },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-size image studio"
      className="fixed inset-0 z-80 flex flex-col bg-[var(--bg)]/95 backdrop-blur-md text-[var(--text)] overflow-hidden"
    >
      {/* Floating Minimal Top Bar */}
      <header className="pt-safe px-3 sm:px-5 h-[62px] flex items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Image ⌄ dropdown */}
        <div ref={imageMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setImageMenuOpen((v) => !v)}
            className="h-9 px-3.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[13px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ImageIcon className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Image</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          </button>

          {imageMenuOpen && (
            <div className="akuru-modal-enter absolute left-0 top-[calc(100%+8px)] w-[290px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3 flex flex-col gap-2.5 z-50">
              <div className="flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
                <span className="font-mono-tabular">
                  {naturalSize.w} × {naturalSize.h} · {activeVersion.aspectRatio} ·{' '}
                  {activeVersion.quality === 'high' ? 'High' : 'Standard'}
                </span>
              </div>
              <p className="text-[12px] text-[var(--text)] leading-relaxed rounded-xl bg-[var(--surface-soft)] px-2.5 py-2 max-h-[96px] overflow-y-auto thin-scroll">
                {activeVersion.prompt}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="flex-1 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[12px] font-medium text-[var(--text)] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:border-[var(--border-strong)]"
                >
                  {promptCopied ? (
                    <Check className="w-3.5 h-3.5 text-[var(--emerald)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{promptCopied ? 'Copied' : 'Copy prompt'}</span>
                </button>
                {dirty && (
                  <button
                    type="button"
                    onClick={handleSaveToChat}
                    className="flex-1 h-8 rounded-lg bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--orange-hover)]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save to chat</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Fit ⌄ · Download · Share · Re-imagine · Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          {dirty && (
            <button
              type="button"
              onClick={handleSaveToChat}
              className="hidden sm:inline-flex h-9 px-3.5 rounded-full bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] text-[12.5px] font-medium items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save to chat</span>
            </button>
          )}

          <div ref={zoomMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setZoomMenuOpen((v) => !v)}
              className="h-9 px-3 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span className="font-mono-tabular">{zoomLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </button>
            {zoomMenuOpen && (
              <div className="akuru-modal-enter absolute right-0 top-[calc(100%+8px)] w-[112px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1 flex flex-col z-50">
                {ZOOM_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => {
                      setZoom(opt.value);
                      setZoomMenuOpen(false);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-left text-[12.5px] font-mono-tabular cursor-pointer transition-colors ${
                      zoom === opt.value
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--text)] hover:bg-[var(--surface-soft)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownload}
            title="Download image"
            aria-label="Download image"
            className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[var(--text)] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            title="Share image"
            className="hidden sm:inline-flex h-9 px-3.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text)] items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Share className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          <button
            type="button"
            disabled={aiBusy || quota.remaining <= 0}
            onClick={handleQuickReimagine}
            title={
              quota.remaining <= 0
                ? `Daily limit reached · resets in ${formatResetCountdown(quota.resetsAt)}`
                : 'Re-imagine variation'
            }
            aria-label="Re-imagine variation"
            className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[var(--text)] inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
            className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-[var(--text)] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Full-Viewport Canvas Stage */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center overflow-auto thin-scroll px-4 sm:px-20 pt-2 pb-[154px]">
        {/* Left Floating Thumbnail Strip (history / versions in chat) */}
        {versions.length > 0 && (
          <div
            aria-label="Image versions"
            className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 z-20 flex-col gap-2 max-h-[60vh] overflow-y-auto thin-scroll p-1"
          >
            {versions.map((v) => {
              const active = v.id === activeVersion.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setActiveVersionId(v.id);
                    setActiveTool('none');
                    setStatusError(null);
                  }}
                  title={v.label || `${v.aspectRatio} · ${v.prompt.slice(0, 48)}`}
                  className={`relative w-11 h-11 rounded-xl overflow-hidden shrink-0 cursor-pointer transition-all bg-[var(--surface-soft)] ${
                    active
                      ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)] opacity-100'
                      : 'border border-[var(--border)] opacity-65 hover:opacity-100'
                  }`}
                >
                  <img
                    src={v.dataUrl}
                    alt={v.label || v.prompt}
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* Centered Image Surface */}
        <div
          className="relative flex items-center justify-center"
          style={
            zoom === 'fit'
              ? undefined
              : {
                  width: `${Math.round(naturalSize.w * zoom)}px`,
                  height: `${Math.round(naturalSize.h * zoom)}px`,
                }
          }
        >
          <div
            ref={cropStageRef}
            onClick={handleStageClickForComment}
            onPointerMove={activeTool === 'crop' ? onCropPointerMove : undefined}
            onPointerUp={activeTool === 'crop' ? endCropDrag : undefined}
            onPointerCancel={activeTool === 'crop' ? endCropDrag : undefined}
            className={`relative inline-block rounded-2xl overflow-hidden border border-[var(--border)]/80 bg-[var(--surface-soft)] shadow-2xl ${
              activeTool === 'comment'
                ? 'cursor-crosshair'
                : activeTool === 'markup' || activeTool === 'erase'
                  ? 'cursor-crosshair touch-none'
                  : ''
            }`}
          >
            <img
              src={activeVersion.dataUrl}
              alt={activeVersion.prompt}
              draggable={false}
              style={
                zoom === 'fit'
                  ? undefined
                  : {
                      width: `${Math.round(naturalSize.w * zoom)}px`,
                      height: `${Math.round(naturalSize.h * zoom)}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                    }
              }
              className={`block w-auto h-auto select-none object-contain ${
                zoom === 'fit' ? 'max-w-[calc(100vw-32px)] md:max-w-[calc(100vw-160px)] max-h-[calc(100dvh-236px)]' : ''
              }`}
            />

            {/* Freehand Markup Canvas */}
            {activeTool === 'markup' && (
              <canvas
                ref={markupCanvasRef}
                onPointerDown={(e) => startStroke('markup', e)}
                onPointerMove={(e) => moveStroke('markup', e)}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                className="absolute inset-0 w-full h-full touch-none"
              />
            )}

            {/* Erase Brush Mask Canvas */}
            {activeTool === 'erase' && (
              <canvas
                ref={eraseCanvasRef}
                onPointerDown={(e) => startStroke('erase', e)}
                onPointerMove={(e) => moveStroke('erase', e)}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                className="absolute inset-0 w-full h-full touch-none"
              />
            )}

            {/* Interactive Comment Pins */}
            {pins.map((pin, idx) => (
              <div
                key={pin.id}
                style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditingPinId(pin.id);
                    setPinDraft(pin.text);
                  }}
                  className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-bold shadow-md border-2 border-white inline-flex items-center justify-center cursor-pointer"
                  title={pin.text || `Pin #${idx + 1}`}
                >
                  {idx + 1}
                </button>
                {editingPinId === pin.id && (
                  <div className="akuru-modal-enter absolute left-1/2 -translate-x-1/2 top-9 w-[220px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-2 shadow-xl flex flex-col gap-1.5 z-30">
                    <input
                      autoFocus
                      type="text"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') savePinDraft(pin.id);
                        if (e.key === 'Escape') {
                          if (!pin.text) setPins((p) => p.filter((x) => x.id !== pin.id));
                          setEditingPinId(null);
                        }
                      }}
                      placeholder="What to change here?"
                      className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[12px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setPins((prev) => prev.filter((p) => p.id !== pin.id));
                          setEditingPinId(null);
                        }}
                        className="text-[11px] text-[var(--coral)] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => savePinDraft(pin.id)}
                        className="h-6 px-2.5 rounded-md bg-[var(--accent)] text-[var(--orange-text)] text-[11px] font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Interactive Crop Box */}
            {activeTool === 'crop' && (
              <div
                onPointerDown={(e) => startCropDrag('move', e)}
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.56)',
                }}
                className="absolute border-2 border-white cursor-move touch-none z-20"
              >
                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-white/35" />
                  <div className="border-r border-b border-white/35" />
                  <div className="border-b border-white/35" />
                  <div className="border-r border-b border-white/35" />
                  <div className="border-r border-b border-white/35" />
                  <div className="border-b border-white/35" />
                  <div className="border-r border-white/35" />
                  <div className="border-r border-white/35" />
                  <div />
                </div>
                <div className="absolute left-1/2 -translate-x-1/2 top-2 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-mono-tabular whitespace-nowrap pointer-events-none">
                  {cropPxW} × {cropPxH}
                </div>
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <span
                    key={corner}
                    onPointerDown={(e) => startCropDrag(corner, e)}
                    aria-label={`Resize crop ${corner}`}
                    className={`absolute w-5 h-5 flex items-center justify-center touch-none ${
                      corner === 'nw'
                        ? '-top-2.5 -left-2.5 cursor-nwse-resize'
                        : corner === 'ne'
                          ? '-top-2.5 -right-2.5 cursor-nesw-resize'
                          : corner === 'sw'
                            ? '-bottom-2.5 -left-2.5 cursor-nesw-resize'
                            : '-bottom-2.5 -right-2.5 cursor-nwse-resize'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-sm bg-white border border-black/40" />
                  </span>
                ))}
              </div>
            )}

            {/* Active AI Processing Scrim */}
            {(aiBusy || localBusy) && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 text-white z-30">
                <RefreshCw className="w-6 h-6 animate-spin" />
                <span className="text-[14px] font-medium">
                  {aiBusy ? aiBusyLabel : 'Processing…'}
                </span>
                {aiBusy && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="mt-1 h-7 px-3 rounded-full bg-white/15 hover:bg-white/25 text-[12px] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Floating Dock: Context Sub-bar + Tool Bar + "Describe edits" Pill */}
      <div
        ref={toolsDockRef}
        className="fixed left-0 right-0 bottom-0 pb-safe px-3 sm:px-5 pb-4 flex flex-col items-center gap-2.5 pointer-events-none z-30"
      >
        {/* Inline Error / Limit Banner */}
        {statusError && (
          <div
            className={`pointer-events-auto akuru-modal-enter max-w-[540px] rounded-2xl border px-3.5 py-2 text-[12.5px] flex items-center gap-2.5 shadow-lg ${
              limitHit
                ? 'border-[var(--accent)]/50 bg-[var(--surface-elevated)] text-[var(--text)]'
                : 'border-[var(--coral)]/50 bg-[var(--surface-elevated)] text-[var(--text)]'
            }`}
          >
            <span className="flex-1 leading-snug">{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Contextual Floating Controls for the Selected Tool */}
        {activeTool === 'resize' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl p-3 flex flex-col gap-2.5 w-[min(340px,92vw)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--text)]">
                Re-imagine in new size
              </span>
              <span
                className={`font-mono-tabular text-[11px] ${
                  quota.remaining <= 0 ? 'text-[var(--coral)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {quota.remaining <= 0
                  ? `Limit hit · ${formatResetCountdown(quota.resetsAt)}`
                  : `${quota.remaining}/${quota.limit} left`}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Target aspect ratio">
              {AI_IMAGE_SIZES.map((sz) => {
                const active = resizeRatio === sz.value;
                return (
                  <button
                    key={sz.value}
                    type="button"
                    title={`${sz.label} · ${sz.hint}`}
                    onClick={() => setResizeRatio(sz.value)}
                    className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <AspectRatioIcon ratio={sz.value} size="md" />
                    <span className="text-[10.5px] font-medium leading-none">{sz.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--surface-soft)] border border-[var(--border)] shrink-0">
                {AI_IMAGE_QUALITIES.map((q) => (
                  <button
                    key={q.value}
                    type="button"
                    onClick={() => setResizeQuality(q.value)}
                    className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                      resizeQuality === q.value
                        ? 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
                    }`}
                  >
                    {q.label === 'Standard' ? 'Std' : 'High'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={aiBusy || quota.remaining <= 0}
                onClick={handleReimagineAtSize}
                className="flex-1 h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-imagine {resizeRatio}</span>
              </button>
            </div>
          </div>
        )}

        {activeTool === 'markup' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl px-3 py-1.5 flex items-center gap-2.5 flex-wrap justify-center">
            <div className="flex items-center gap-1.5">
              {MARKUP_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setMarkupColor(hex)}
                  aria-label={`Color ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-full cursor-pointer border ${
                    markupColor === hex
                      ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface-elevated)] border-white'
                      : 'border-black/25'
                  }`}
                />
              ))}
            </div>
            <input
              type="range"
              min={2}
              max={20}
              value={markupSize}
              onChange={(e) => setMarkupSize(Number(e.target.value))}
              aria-label="Brush size"
              className="akuru-slider w-16"
            />
            <button
              type="button"
              disabled={markupStrokeCount === 0}
              onClick={handleUndoMarkupStroke}
              title="Undo last stroke"
              aria-label="Undo last stroke"
              className="h-7 px-2 rounded-full text-[11.5px] text-[var(--text)] hover:bg-[var(--surface-soft)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={!markupHasInk}
              onClick={clearMarkupCanvas}
              title="Clear all strokes"
              className="h-7 px-2 rounded-full text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              disabled={!markupHasInk || localBusy}
              onClick={() => void handleApplyMarkup()}
              className="h-7 px-3 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[11.5px] font-medium cursor-pointer disabled:opacity-40"
            >
              Apply
            </button>
          </div>
        )}

        {activeTool === 'erase' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl px-3.5 py-1.5 flex items-center gap-2.5">
            <span className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
              Brush over area
            </span>
            <input
              type="range"
              min={12}
              max={64}
              value={eraseSize}
              onChange={(e) => setEraseSize(Number(e.target.value))}
              aria-label="Eraser brush size"
              className="akuru-slider w-20"
            />
            <button
              type="button"
              onClick={clearEraseCanvas}
              className="h-7 px-2 rounded-full text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={!eraseHasMask || localBusy}
              onClick={() => void handleApplyErase()}
              className="h-7 px-3 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[11.5px] font-medium cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Erase area
            </button>
          </div>
        )}

        {activeTool === 'comment' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl px-3.5 py-1.5 flex items-center gap-2.5 text-[12px]">
            <span className="text-[var(--text-muted)] whitespace-nowrap">
              {pins.length === 0
                ? 'Click anywhere on the image to pin a change note'
                : `${pins.length} note${pins.length === 1 ? '' : 's'} pinned — send below to apply`}
            </span>
            {pins.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPins([]);
                  setEditingPinId(null);
                }}
                className="text-[var(--coral)] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}

        {activeTool === 'crop' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl p-2 flex items-center gap-1.5 flex-wrap justify-center">
            {CROP_RATIOS.map((r) => {
              const active = cropRatio === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => applyCropRatioPreset(r.value)}
                  className={`h-9 px-2 rounded-xl border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <AspectRatioIcon ratio={r.value} size="sm" />
                  <span className="text-[11px] font-medium">{r.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setCropRatio('free');
                setCrop(FULL_CROP);
              }}
              className="h-9 px-2.5 rounded-xl text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={localBusy}
              onClick={() => void handleApplyCrop()}
              className="h-9 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-medium cursor-pointer disabled:opacity-45"
            >
              Apply crop
            </button>
          </div>
        )}

        {activeTool === 'remove-bg' && (
          <div className="pointer-events-auto akuru-modal-enter rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl px-3.5 py-1.5 flex items-center gap-3">
            <span className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
              Isolate subject on clean white background
            </span>
            <button
              type="button"
              disabled={aiBusy || quota.remaining <= 0}
              onClick={handleRemoveBg}
              className="h-7 px-3 rounded-full bg-[var(--accent)] text-[var(--orange-text)] text-[12px] font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              Remove BG
            </button>
          </div>
        )}

        {/* Centered Floating Tool Strip (matching Screenshot 1) */}
        <div
          role="toolbar"
          aria-label="Image editing tools"
          className="pointer-events-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-lg px-1.5 py-1 flex items-center gap-0.5 max-w-full overflow-x-auto thin-scroll"
        >
          {toolbarItems.map(({ id, label, Icon }) => {
            const active = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleTool(id)}
                className={`h-8 px-2.5 sm:px-3 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface-soft)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Bottom Floating "Describe edits" Composer Pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendEdits();
          }}
          className="pointer-events-auto w-full max-w-[600px] rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-xl pl-2 pr-2 py-1.5 flex items-center gap-1.5 relative"
        >
          <div ref={composerSizeRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setComposerSizeOpen((v) => !v)}
              title="Output size & quality"
              aria-label="Output size and quality"
              className="w-9 h-9 rounded-full hover:bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Plus className="w-4.5 h-4.5" />
            </button>

            {composerSizeOpen && (
              <div className="akuru-modal-enter absolute left-0 bottom-[calc(100%+12px)] w-[290px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl p-3 flex flex-col gap-2.5 z-50">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[var(--text)]">Edit output size</span>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                    {quota.remaining}/{quota.limit} left
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {AI_IMAGE_SIZES.map((sz) => {
                    const active = outputRatio === sz.value;
                    return (
                      <button
                        key={sz.value}
                        type="button"
                        onClick={() => setOutputRatio(sz.value)}
                        className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        <AspectRatioIcon ratio={sz.value} size="md" />
                        <span className="text-[10.5px] font-medium leading-none">{sz.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {AI_IMAGE_QUALITIES.map((q) => (
                    <button
                      key={q.value}
                      type="button"
                      onClick={() => setOutputQuality(q.value)}
                      className={`h-8 rounded-lg border text-[12px] font-medium cursor-pointer ${
                        outputQuality === q.value
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)]'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            value={editPrompt}
            onChange={(e) => setEditPrompt(e.target.value)}
            placeholder={
              pins.length > 0
                ? `Add details or send ${pins.length} pinned note${pins.length === 1 ? '' : 's'}…`
                : 'Describe edits'
            }
            aria-label="Describe edits"
            className="flex-1 min-w-0 bg-transparent border-none outline-none text-[14.5px] text-[var(--text)] placeholder:text-[var(--lcd-placeholder)] px-1"
          />

          <button
            type="button"
            onClick={handleToggleVoice}
            title={isListening ? 'Stop dictation' : 'Dictate edits'}
            aria-label={isListening ? 'Stop dictation' : 'Dictate edits'}
            className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              isListening
                ? 'bg-[var(--coral)] text-[var(--coral-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)]'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {aiBusy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop"
              className="w-9 h-9 rounded-full bg-[var(--text)] text-[var(--bg)] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={(!editPrompt.trim() && pins.filter((p) => p.text.trim()).length === 0) || quota.remaining <= 0}
              aria-label="Apply edits"
              title="Apply edits"
              className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--orange-text)] hover:bg-[var(--orange-hover)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-4.5 h-4.5" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
