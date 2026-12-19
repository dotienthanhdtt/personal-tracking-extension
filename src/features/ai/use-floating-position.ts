import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useLocalStorage } from "../../lib/use-local-storage";

export type FloatingRatioPos = {
  /** 0 = left viewport margin, 1 = right viewport margin. */
  xRatio: number;
  /** 0 = top viewport margin, 1 = bottom viewport margin. */
  yRatio: number;
};

const DEFAULT_POSITION: FloatingRatioPos = { xRatio: 1, yRatio: 1 };
const MARGIN = 14;
const DRAG_THRESHOLD_PX = 5;
const BTN_FALLBACK = { w: 96, h: 44 };
const PANEL_TARGET = { w: 400, h: 640 };

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function readViewport() {
  if (typeof window === "undefined") return { vw: 1440, vh: 900 };
  return { vw: window.innerWidth, vh: window.innerHeight };
}

/**
 * Draggable full-viewport position for Floating AI persisted in `pt.ai-position`.
 * Uses a continuous linear ratio (`0..1`) over available viewport travel so:
 * - left/top edges align at `0`, centers align at `0.5`, right/bottom edges align at `1`;
 * - dragging either the pill button or the open chat header is 1:1 jump-free;
 * - the last position is always restored across reloads, new tabs and window resizes.
 */
export function useFloatingPosition(open: boolean) {
  const [pos, setPos] = useLocalStorage<FloatingRatioPos>(
    "pt.ai-position",
    DEFAULT_POSITION,
    { debounce: 120 },
  );
  const [viewport, setViewport] = useState(readViewport);
  const [btnSize, setBtnSize] = useState(BTN_FALLBACK);
  const [dragging, setDragging] = useState(false);

  const suppressClickRef = useRef(false);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    boxW: number;
    boxH: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const { vw, vh } = viewport;
  const panelW = Math.min(PANEL_TARGET.w, Math.max(280, vw - MARGIN * 2));
  const panelH = Math.min(PANEL_TARGET.h, Math.max(320, vh - MARGIN * 2));

  const activeW = open ? panelW : btnSize.w;
  const activeH = open ? panelH : btnSize.h;
  const maxActiveX = Math.max(0, vw - activeW - MARGIN * 2);
  const maxActiveY = Math.max(0, vh - activeH - MARGIN * 2);

  const activeLeft = Math.round(MARGIN + clamp(pos.xRatio, 0, 1) * maxActiveX);
  const activeTop = Math.round(MARGIN + clamp(pos.yRatio, 0, 1) * maxActiveY);

  function onDragStart(e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (open && target.closest("button, input, a")) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const boxW = open ? panelW : rect.width || btnSize.w;
    const boxH = open ? panelH : rect.height || btnSize.h;
    if (!open && rect.width > 0 && rect.height > 0) {
      if (rect.width !== btnSize.w || rect.height !== btnSize.h) {
        setBtnSize({ w: rect.width, h: rect.height });
      }
    }

    const startMaxX = Math.max(0, vw - boxW - MARGIN * 2);
    const startMaxY = Math.max(0, vh - boxH - MARGIN * 2);
    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: MARGIN + clamp(pos.xRatio, 0, 1) * startMaxX,
      originTop: MARGIN + clamp(pos.yRatio, 0, 1) * startMaxY,
      boxW,
      boxH,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onDragMove(e: ReactPointerEvent<HTMLElement>) {
    const s = dragSessionRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

    if (!s.moved) {
      s.moved = true;
      setDragging(true);
    }

    const maxX = Math.max(0, vw - s.boxW - MARGIN * 2);
    const maxY = Math.max(0, vh - s.boxH - MARGIN * 2);
    const nextLeft = clamp(s.originLeft + dx, MARGIN, MARGIN + maxX);
    const nextTop = clamp(s.originTop + dy, MARGIN, MARGIN + maxY);

    setPos((prev) => ({
      xRatio: maxX > 0 ? clamp((nextLeft - MARGIN) / maxX, 0, 1) : prev.xRatio,
      yRatio: maxY > 0 ? clamp((nextTop - MARGIN) / maxY, 0, 1) : prev.yRatio,
    }));
  }

  function onDragEnd(e: ReactPointerEvent<HTMLElement>) {
    const s = dragSessionRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (s.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    dragSessionRef.current = null;
    setDragging(false);
  }

  function consumeDragClick(): boolean {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  }

  return {
    left: activeLeft,
    top: activeTop,
    panelW,
    panelH,
    dragging,
    dragHandlers: {
      onPointerDown: onDragStart,
      onPointerMove: onDragMove,
      onPointerUp: onDragEnd,
      onPointerCancel: onDragEnd,
    },
    consumeDragClick,
  };
}
