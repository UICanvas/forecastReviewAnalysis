interface FormatOptions extends Intl.DateTimeFormatOptions {
  locale?: string;
  long?: boolean;
}

interface DateUtils {
  getDateOnly: (utcDate: string | Date) => string;
  getTimeOnly: (utcDate: string | Date, format?: "12h" | "24h") => string;
  getRelativeTime: (utcDate: string | Date) => string;
  formatCustom: (utcDate: string | Date, pattern?: string) => string;
  isToday: (utcDate: string | Date) => boolean;
  isPast: (utcDate: string | Date) => boolean;
  isFuture: (utcDate: string | Date) => boolean;
  getDayName: (utcDate: string | Date, long?: boolean) => string;
  getMonthName: (utcDate: string | Date, long?: boolean) => string;
  getLocalTimestamp: (utcDate: string | Date) => string;
  getShortTimestamp: (utcDate: string | Date) => string;
}

type FormatType = "date" | "time" | "datetime" | "month" | "year" | "timezone";

/**
 * Converts UTC date to local date based on user's timezone
 * @param utcDate - UTC date string or Date object
 * @param format - Format type: 'date', 'time', 'datetime', 'month', 'year', 'timezone'
 * @param options - Additional formatting options
 * @returns Formatted local date/time
 */
export const formatLocalDate = (
  utcDate: string | Date,
  format: FormatType = "datetime",
  options: FormatOptions = {},
): string => {
  if (!utcDate) return "";

  // Fix: Add 'Z' if missing to ensure it's treated as UTC
  let dateString = utcDate as string;
  if (
    typeof dateString === "string" &&
    !dateString.endsWith("Z") &&
    !dateString.includes("+")
  ) {
    dateString = dateString + "Z";
  }

  const date = new Date(dateString);

  // Check if date is valid
  if (isNaN(date.getTime())) return "Invalid date";

  switch (format) {
    case "date":
      // Returns: MM/DD/YYYY
      return date.toLocaleDateString(options.locale || "en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        ...options,
      });

    case "time":
      // Returns: HH:MM AM/PM (12-hour format by default)
      return date.toLocaleTimeString(options.locale || "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: options.hour12 !== undefined ? options.hour12 : true,
        ...options,
      });

    case "datetime":
      // Returns: MM/DD/YYYY, HH:MM AM/PM
      return date.toLocaleString(options.locale || "en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        ...options,
      });

    case "month":
      // Returns: January 2024 or Jan 2024
      return date.toLocaleDateString(options.locale || "en-US", {
        year: "numeric",
        month: options.long ? "long" : "short",
      });

    case "year":
      // Returns: 2024
      return date.getFullYear().toString();

    case "timezone":
      // Returns: America/New_York or IST
      return Intl.DateTimeFormat().resolvedOptions().timeZone;

    default:
      return date.toLocaleString();
  }
};

/**
 * Format timestamp like chat apps (smart formatting)
 * - Today: Shows only time (e.g., "10:30 AM")
 * - Yesterday: Shows "Yesterday, 10:30 AM"
 * - Older (within 7 days): Shows day name + time (e.g., "Monday, 10:30 AM")
 * - Older (beyond 7 days): Shows date + time (e.g., "Apr 27, 10:30 AM")
 *
 * @param utcDate - UTC date string or Date object
 * @param showYear - Whether to show year for older dates (optional, default: false)
 * @returns Formatted smart date/time string
 */
export const formatSmartDateTime = (
  utcDate: string | Date,
  showYear: boolean = false,
): string => {
  if (!utcDate) return "";

  // Fix: Add 'Z' if missing to ensure it's treated as UTC
  let dateString = utcDate as string;
  if (
    typeof dateString === "string" &&
    !dateString.endsWith("Z") &&
    !dateString.includes("+")
  ) {
    dateString = dateString + "Z";
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "Invalid date";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  const diffDays = Math.floor(
    (today.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24),
  );

  const timeStr = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  // Today: Just show time
  if (diffDays === 0) {
    return timeStr;
  }

  // Yesterday: Show "Yesterday"
  if (diffDays === 1) {
    return `Yesterday, ${timeStr}`;
  }

  // Within 7 days: Show day name
  if (diffDays < 7) {
    const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
    return `${dayName}, ${timeStr}`;
  }

  // Older: Show date and time
  const dateStr = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: showYear ? "numeric" : undefined,
  });

  return `${dateStr}, ${timeStr}`;
};

/**
 * Alternative: Even smarter format with different variations
 */
export const formatSmartDateTimeV2 = (
  utcDate: string | Date,
  options?: {
    showYear?: boolean;
    showSeconds?: boolean;
    showTimeForToday?: boolean;
  },
): string => {
  if (!utcDate) return "";

  let dateString = utcDate as string;
  if (
    typeof dateString === "string" &&
    !dateString.endsWith("Z") &&
    !dateString.includes("+")
  ) {
    dateString = dateString + "Z";
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "Invalid date";

  const now = new Date();
  const targetDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffDays = Math.floor(
    (today.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24),
  );

  // Time format
  const timeStr = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: options?.showSeconds ? "2-digit" : undefined,
    hour12: true,
  });

  // Today
  if (diffDays === 0) {
    if (options?.showTimeForToday === false) {
      return "Today";
    }
    return timeStr;
  }

  // Yesterday
  if (diffDays === 1) {
    return `Yesterday at ${timeStr}`;
  }

  // This week (within 7 days)
  if (diffDays < 7) {
    const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
    return `${dayName} at ${timeStr}`;
  }

  // Older dates
  const dateStr = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: options?.showYear ? "numeric" : undefined,
  });

  return `${dateStr} at ${timeStr}`;
};

/**
 * Compact format for conversation list (shows only date, no time)
 */
export const formatConversationDateCompact = (
  utcDate: string | Date,
): string => {
  if (!utcDate) return "";

  let dateString = utcDate as string;
  if (
    typeof dateString === "string" &&
    !dateString.endsWith("Z") &&
    !dateString.includes("+")
  ) {
    dateString = dateString + "Z";
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";

  const now = new Date();
  const targetDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffDays = Math.floor(
    (today.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) {
    return date.toLocaleDateString("en-US", { weekday: "short" });
  }

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// More specific utility functions
export const dateUtils: DateUtils = {
  /**
   * Get only date part in local format (MM/DD/YYYY)
   */
  getDateOnly: (utcDate: string | Date): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleDateString();
  },

  /**
   * Get time part only in local format
   * @param utcDate - UTC date string or Date object
   * @param format - '12h' for AM/PM (default) or '24h' for 24-hour format
   */
  getTimeOnly: (
    utcDate: string | Date,
    format: "12h" | "24h" = "12h",
  ): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";

    if (format === "24h") {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    }

    // 12-hour format with AM/PM
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  },

  /**
   * Get relative time (e.g., "2 hours ago", "3 days ago")
   */
  getRelativeTime: (utcDate: string | Date): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";

    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600)
      return `${Math.floor(diffInSeconds / 60)} minute${Math.floor(diffInSeconds / 60) > 1 ? "s" : ""} ago`;
    if (diffInSeconds < 86400)
      return `${Math.floor(diffInSeconds / 3600)} hour${Math.floor(diffInSeconds / 3600) > 1 ? "s" : ""} ago`;
    if (diffInSeconds < 604800)
      return `${Math.floor(diffInSeconds / 86400)} day${Math.floor(diffInSeconds / 86400) > 1 ? "s" : ""} ago`;
    if (diffInSeconds < 2592000)
      return `${Math.floor(diffInSeconds / 604800)} week${Math.floor(diffInSeconds / 604800) > 1 ? "s" : ""} ago`;
    if (diffInSeconds < 31536000)
      return `${Math.floor(diffInSeconds / 2592000)} month${Math.floor(diffInSeconds / 2592000) > 1 ? "s" : ""} ago`;
    return `${Math.floor(diffInSeconds / 31536000)} year${Math.floor(diffInSeconds / 31536000) > 1 ? "s" : ""} ago`;
  },

  /**
   * Format with custom pattern (e.g., "YYYY-MM-DD HH:MM")
   */
  formatCustom: (
    utcDate: string | Date,
    pattern: string = "YYYY-MM-DD",
  ): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");

    return pattern
      .replace("YYYY", year.toString())
      .replace("MM", month)
      .replace("DD", day)
      .replace("HH", hours)
      .replace("mm", minutes)
      .replace("ss", seconds);
  },

  /**
   * Check if date is today
   */
  isToday: (utcDate: string | Date): boolean => {
    const date = new Date(utcDate);
    const today = new Date();
    if (isNaN(date.getTime())) return false;
    return date.toDateString() === today.toDateString();
  },

  /**
   * Check if date is in the past
   */
  isPast: (utcDate: string | Date): boolean => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return false;
    return date < new Date();
  },

  /**
   * Check if date is in the future
   */
  isFuture: (utcDate: string | Date): boolean => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return false;
    return date > new Date();
  },

  /**
   * Get day name (Monday, Tuesday, etc.)
   */
  getDayName: (utcDate: string | Date, long: boolean = true): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", {
      weekday: long ? "long" : "short",
    });
  },

  /**
   * Get month name (January, February, etc.)
   */
  getMonthName: (utcDate: string | Date, long: boolean = true): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", { month: long ? "long" : "short" });
  },

  /**
   * Get full local timestamp (e.g., "Apr 27, 2026, 10:30 AM")
   */
  getLocalTimestamp: (utcDate: string | Date): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  },

  /**
   * Get short timestamp for chat messages (e.g., "10:30 AM" or "Yesterday 10:30 AM")
   */
  getShortTimestamp: (utcDate: string | Date): string => {
    const date = new Date(utcDate);
    if (isNaN(date.getTime())) return "";

    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();

    const timeStr = date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    if (isToday) {
      return timeStr;
    } else if (isYesterday) {
      return `Yesterday, ${timeStr}`;
    } else {
      return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
    }
  },
};

/**
 * Helper function specifically for chat timestamps
 * @param utcDate - UTC date string or Date object
 * @returns Formatted time string (e.g., "10:30 AM")
 */
export const formatChatTime = (utcDate: string | Date): string => {
  return dateUtils.getTimeOnly(utcDate);
};

/**
 * Helper to get today's greeting based on current time
 * @returns Greeting string (Good morning/afternoon/evening)
 */
export const getGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

/**
 * Format timestamp for conversation list preview
 * @param utcDate - UTC date string or Date object
 * @returns Formatted date string (e.g., "Today, 10:30 AM" or "Yesterday, 10:30 AM" or "Apr 27")
 */
export const formatConversationDate = (utcDate: string | Date): string => {
  const date = new Date(utcDate);
  if (isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return `Today, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `Yesterday, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

/**
 * Format date for chat history search results
 * Always returns "MMM D, h:mm AM/PM" format (e.g., "Feb 9, 2:20 PM")
 * @param utcDate - UTC date string or Date object
 * @returns Formatted string e.g. "Feb 9, 2:20 PM"
 */
export const formatSearchResultDate = (utcDate: string | Date): string => {
  let dateString = utcDate as string;
  if (
    typeof dateString === "string" &&
    !dateString.endsWith("Z") &&
    !dateString.includes("+")
  ) {
    dateString = dateString + "Z";
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";

  const dateStr = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const timeStr = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return `${dateStr}, ${timeStr}`;
};

export default dateUtils;
