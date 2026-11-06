/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */
import { iconLoader } from "@carbon/web-components/es/globals/internal/icon-loader.js";

export interface resultItem {
  id: string;
  name: string;
  lastUpdated: string;
  isPinned: boolean;
  selected?: boolean;
  rename?: boolean;
  messages?: any[];
}

export interface resultItemSection {
  section: string;
  chats: resultItem[];
}

export const historyItemActions = [
  {
    text: "Pin to top",
  },
  {
    text: "Delete",
  },
];

export const pinnedHistoryItemActions = [
  {
    text: "Unpin",
  },
  {
    text: "Delete",
  },
];

// Dynamic data storage - will be populated from API
let pinnedHistoryItems: resultItem[] = [];
let historyItems: resultItemSection[] = [];

// Function to load conversations from API and transform to history format
export function loadConversationsFromAPI(apiConversations: any[]) {
  if (!apiConversations || apiConversations.length === 0) {
    console.warn("No conversations to load");
    return;
  }

  console.log("Loading conversations from API:", apiConversations.length);

  // Transform API data to history item format
  const transformedItems: resultItem[] = apiConversations.map((conv) => ({
    id: conv.conversation_id,
    name: conv.title || conv.preview || "Untitled conversation",
    lastUpdated: conv.updated_at || conv.created_at,
    isPinned: false, // TODO: Add pinned status from API if available
    messages: [], // Will be loaded when conversation is selected
  }));

  // Separate pinned items (if any)
  pinnedHistoryItems = transformedItems.filter((item) => item.isPinned);
  const regularItems = transformedItems.filter((item) => !item.isPinned);

  // Group by time periods
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const todayChats: resultItem[] = [];
  const yesterdayChats: resultItem[] = [];
  const previousChats: resultItem[] = [];

  regularItems.forEach((item) => {
    const itemDate = new Date(item.lastUpdated);
    if (itemDate >= today) {
      todayChats.push(item);
    } else if (itemDate >= yesterday) {
      yesterdayChats.push(item);
    } else if (itemDate >= sevenDaysAgo) {
      previousChats.push(item);
    } else {
      previousChats.push(item); // Older items go to "Previous 7 days"
    }
  });

  // Build history sections
  const sections: resultItemSection[] = [];

  if (todayChats.length > 0) {
    sections.push({ section: "Today", chats: todayChats });
  }

  if (yesterdayChats.length > 0) {
    sections.push({ section: "Yesterday", chats: yesterdayChats });
  }

  if (previousChats.length > 0) {
    sections.push({ section: "Previous Messages", chats: previousChats });
  }

  historyItems = sections;

  console.log("History items loaded:", {
    pinned: pinnedHistoryItems.length,
    sections: historyItems.length,
    total: transformedItems.length,
  });
}

// Getter functions to access the dynamic data
export function getPinnedHistoryItems(): resultItem[] {
  return pinnedHistoryItems;
}

export function getHistoryItems(): resultItemSection[] {
  return historyItems;
}

// Clears the selected flag on all items in the module store.
// The polling interval in ChatHistoryExample will pick this up within 1 s.
export function clearHistorySelection() {
  pinnedHistoryItems = pinnedHistoryItems.map((item) => ({
    ...item,
    selected: false,
  }));
  historyItems = historyItems.map((section) => ({
    ...section,
    chats: section.chats.map((chat) => ({ ...chat, selected: false })),
  }));
}

// Made with Bob
