import { useEffect, type KeyboardEvent } from "react";
import { useCallbackRef } from "./use-callback-ref";

/**
 * True when the user pressed Enter to confirm an action — and NOT the Enter that
 * commits an in-progress IME composition (Vietnamese Telex/VNI, CJK, etc.).
 */
export function isSubmitEnter(e: KeyboardEvent): boolean {
  return e.key === "Enter" && !e.nativeEvent.isComposing;
}

type TapModifierKey = "Shift" | "Meta";

function hasOtherModifier(e: globalThis.KeyboardEvent, key: TapModifierKey): boolean {
  if (key === "Shift") return e.metaKey || e.ctrlKey || e.altKey;
  return e.shiftKey || e.ctrlKey || e.altKey;
}

/**
 * Shared detector for rapid bare double-tap (<= 360ms) of a single modifier key
 * (`Shift` or `Meta`/Command). Cancels on any chord (`Cmd+C`, `Cmd+I`, `Shift+A`),
 * key auto-repeat, long hold (> 400ms), or window blur (`Cmd+Tab`).
 */
function useDoubleModifierTap(targetKey: TapModifierKey, onTrigger: () => void) {
  const trigger = useCallbackRef(onTrigger);

  useEffect(() => {
    let downAt = 0;
    let bareTap = false;
    let lastTapAt = 0;

    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === targetKey) {
        if (e.repeat) return;
        if (hasOtherModifier(e, targetKey)) {
          bareTap = false;
          lastTapAt = 0;
          return;
        }
        downAt = performance.now();
        bareTap = true;
      } else {
        // Any other key pressed alongside or between modifier taps cancels the sequence.
        bareTap = false;
        lastTapAt = 0;
      }
    }

    function onKeyUp(e: globalThis.KeyboardEvent) {
      if (e.key !== targetKey) return;
      const now = performance.now();
      const heldMs = now - downAt;
      if (!bareTap || heldMs > 400) {
        bareTap = false;
        return;
      }
      bareTap = false;
      if (lastTapAt > 0 && now - lastTapAt <= 360) {
        lastTapAt = 0;
        trigger();
      } else {
        lastTapAt = now;
      }
    }

    function onBlur() {
      bareTap = false;
      lastTapAt = 0;
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [targetKey, trigger]);
}

/** Rapidly tap bare `Shift` twice (<= 360ms) to toggle task card privacy hiding. */
export function useDoubleShift(onTrigger: () => void) {
  useDoubleModifierTap("Shift", onTrigger);
}

/** Rapidly tap bare `Command` (`⌘`) twice (<= 360ms) to start/pause Pomodoro. */
export function useDoubleCommand(onTrigger: () => void) {
  useDoubleModifierTap("Meta", onTrigger);
}

/**
 * Fires `onToggle` on `Cmd + I` (macOS) or `Ctrl + I` (Windows/Linux) from anywhere,
 * including while typing inside an input/textarea, to rapidly summon/hide Floating AI.
 */
export function useAiShortcut(onToggle: () => void) {
  const toggle = useCallbackRef(onToggle);

  useEffect(() => {
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.repeat || e.altKey || e.shiftKey) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.key.toLowerCase() !== "i") return;
      e.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);
}
