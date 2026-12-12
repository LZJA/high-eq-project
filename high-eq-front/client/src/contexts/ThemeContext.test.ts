import { describe, expect, it } from "vitest";
import { isDarkBySchedule } from "./ThemeContext";

describe("isDarkBySchedule", () => {
  it("handles overnight schedule (20:00 - 07:00)", () => {
    const schedule = { startHour: 20, endHour: 7 };
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 20, 0))).toBe(true);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 22, 55))).toBe(true);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 3, 30))).toBe(true);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 7, 0))).toBe(false);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 14, 0))).toBe(false);
  });

  it("handles same-day schedule (18:00 - 23:00)", () => {
    const schedule = { startHour: 18, endHour: 23 };
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 17, 59))).toBe(false);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 18, 0))).toBe(true);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 22, 30))).toBe(true);
    expect(isDarkBySchedule(schedule, new Date(2026, 0, 1, 23, 0))).toBe(false);
  });
});
