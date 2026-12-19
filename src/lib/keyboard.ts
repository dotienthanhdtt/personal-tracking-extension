import { useEffect, type KeyboardEvent } from "react";
import { useCallbackRef } from "./use-callback-ref";

/**
 * True when the user pressed Enter to confirm an action — and NOT the Enter that
 * commits an in-progress IME composition (Vietnamese Telex/VNI, CJK, etc.).
 */
export function isSubmitEnter(e: KeyboardEvent): boolean {
  return e.key === "Enter" && !e.nativeEvent.isComposing;
}

/**
 * Fires `onTrigger` when the user taps bare `Shift` twice rapidly (<= 360ms).
 * Ignores Shift chords (e.g. Shift+A while typing uppercase, Cmd+Shift, etc.)
 * and key auto-repeat when holding Shift down.
 */
export function useDoubleShift(onTrigger: () => void) {
  const trigger = useCallbackRef(onTrigger);

  useEffect(() => {
    let shiftDownAt = 0;
    let bareShift = false;
    let lastTapAt = 0;

    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Shift") {
        if (e.repeat) return;
        if (e.metaKey || e.ctrlKey || e.altKey) {
          bareShift = false;
          lastTapAt = 0;
          return;
        }
        shiftDownAt = performance.now();
        bareShift = true;
      } else {
        // Any other key pressed alongside or between Shifts cancels the tap.
        bareShift = false;
        lastTapAt = 0;
      }
    }

    function onKeyUp(e: globalThis.KeyboardEvent) {
      if (e.key !== "Shift") return;
      const now = performance.now();
      const heldMs = now - shiftDownAt;
      if (!bareShift || heldMs > 400) {
        bareShift = false;
        return;
      }
      bareShift = false;
      if (lastTapAt > 0 && now - lastTapAt <= 360) {
        lastTapAt = 0;
        trigger();
      } else {
        lastTapAt = now;
      }
    }

    function onBlur() {
      bareShift = false;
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
  }, [trigger]);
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
