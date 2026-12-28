import { useEffect } from "react";

let activeListeners = 0;
let cleanupFn: (() => void) | null = null;

/**
 * 全局同步移动端虚拟键盘状态（设置 html.typing 与 --keyboard CSS 变量）。
 * 使用引用计数，避免多个组件同时挂载时重复绑定事件或提前清除。
 */
export function useMobileKeyboard() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    activeListeners += 1;
    if (activeListeners === 1) {
      const updateKeyboard = () => {
        const v = window.visualViewport;
        const inset = v ? Math.max(0, window.innerHeight - v.height - v.offsetTop) : 0;
        const activeTag = document.activeElement?.tagName;
        const isEditableFocused =
          activeTag === "INPUT" ||
          activeTag === "TEXTAREA" ||
          (document.activeElement instanceof HTMLElement &&
            document.activeElement.isContentEditable);
        const keyboardOpen = inset > 120 && isEditableFocused;

        document.documentElement.style.setProperty(
          "--keyboard",
          (keyboardOpen ? inset : 0) + "px",
        );
        document.documentElement.classList.toggle("typing", keyboardOpen);
      };

      const onFocus = (event: FocusEvent) => {
        const target = event.target as HTMLElement | null;
        if (target && /INPUT|TEXTAREA/.test(target.tagName)) {
          window.setTimeout(updateKeyboard, 60);
        }
      };

      const onBlur = () => {
        window.setTimeout(updateKeyboard, 120);
      };

      window.visualViewport?.addEventListener("resize", updateKeyboard);
      window.visualViewport?.addEventListener("scroll", updateKeyboard);
      document.addEventListener("focusin", onFocus);
      document.addEventListener("focusout", onBlur);

      cleanupFn = () => {
        window.visualViewport?.removeEventListener("resize", updateKeyboard);
        window.visualViewport?.removeEventListener("scroll", updateKeyboard);
        document.removeEventListener("focusin", onFocus);
        document.removeEventListener("focusout", onBlur);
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
