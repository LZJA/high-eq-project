import { useEffect } from "react";

let activeListeners = 0;
let cleanupFn: (() => void) | null = null;

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return true;
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * 全局同步移动端虚拟键盘状态（设置 html.typing 与 --keyboard CSS 变量）。
 * 性能约束：
 * - 仅在输入框聚焦期间监听 visualViewport 事件，普通滑动零开销；
 * - 使用 rAF 合帧并缓存上一次值，状态未变化时绝不触碰根节点样式，避免整页 style recalc 卡顿。
 */
export function useMobileKeyboard() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    activeListeners += 1;
    if (activeListeners === 1) {
      let lastInset = -1;
      let lastOpen = false;
      let rafId = 0;
      let timerId = 0;
      let viewportBound = false;

      const applyState = () => {
        rafId = 0;
        const v = window.visualViewport;
        const inset = v ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0;
        const keyboardOpen = inset > 120 && isEditableElement(document.activeElement);
        const nextInset = keyboardOpen ? inset : 0;

        if (nextInset !== lastInset) {
          lastInset = nextInset;
          document.documentElement.style.setProperty("--keyboard", `${nextInset}px`);
        }
        if (keyboardOpen !== lastOpen) {
          lastOpen = keyboardOpen;
          document.documentElement.classList.toggle("typing", keyboardOpen);
        }
      };

      const scheduleApply = () => {
        if (rafId) return;
        rafId = window.requestAnimationFrame(applyState);
      };

      const bindViewport = () => {
        if (viewportBound || !window.visualViewport) return;
        viewportBound = true;
        window.visualViewport.addEventListener("resize", scheduleApply, { passive: true });
        window.visualViewport.addEventListener("scroll", scheduleApply, { passive: true });
      };

      const unbindViewport = () => {
        if (!viewportBound || !window.visualViewport) return;
        viewportBound = false;
        window.visualViewport.removeEventListener("resize", scheduleApply);
        window.visualViewport.removeEventListener("scroll", scheduleApply);
      };

      const onFocusIn = (event: FocusEvent) => {
        if (!isEditableElement(event.target as Element | null)) return;
        bindViewport();
        window.clearTimeout(timerId);
        timerId = window.setTimeout(scheduleApply, 60);
      };

      const onFocusOut = () => {
        window.clearTimeout(timerId);
        timerId = window.setTimeout(() => {
          if (!isEditableElement(document.activeElement)) {
            unbindViewport();
          }
          scheduleApply();
        }, 120);
      };

      document.addEventListener("focusin", onFocusIn, { passive: true });
      document.addEventListener("focusout", onFocusOut, { passive: true });

      cleanupFn = () => {
        window.clearTimeout(timerId);
        if (rafId) window.cancelAnimationFrame(rafId);
        unbindViewport();
        document.removeEventListener("focusin", onFocusIn);
        document.removeEventListener("focusout", onFocusOut);
        document.documentElement.classList.remove("typing");
        document.documentElement.style.removeProperty("--keyboard");
      };
    }

    return () => {
      activeListeners = Math.max(0, activeListeners - 1);
      if (activeListeners === 0 && cleanupFn) {
        cleanupFn();
        cleanupFn = null;
      }
    };
  }, []);
}
