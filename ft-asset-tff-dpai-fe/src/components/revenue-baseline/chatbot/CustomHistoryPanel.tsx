import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
} from "react";
import { useDispatch } from "react-redux";
import { formatSearchResultDate } from "../../../Utilities/dateUtils";
import { chatBotActions } from "../../../features/chatBotSlice";
import {
  HistoryShell,
  HistoryHeader,
  HistoryToolbar,
  HistoryContent,
  HistoryPanel,
  HistoryPanelMenu,
  HistoryPanelItem,
  HistoryPanelItems,
  HistorySearchItem,
  HistoryDeletePanel,
} from "@carbon/ai-chat-components/es/react/history";
import { focusElementAfterRepaint } from "@carbon/ai-chat-components/es/globals/utils/focus-utils";
import {
  historyItemActions,
  pinnedHistoryItemActions,
} from "../chat-history-float/chat-history-data";
import type {
  resultItem,
  resultItemSection,
} from "../chat-history-float/chat-history-data";
import { PinFilled, RecentlyViewed, Search } from "@carbon/icons-react";
import type { ChatInstance } from "@carbon/ai-chat";
import { PanelType } from "@carbon/ai-chat";

interface ChatHistoryExampleProps {
  instance: ChatInstance;
  conversations: any[];
  parentStateText?: string;
  loadChat: (event: CustomEvent) => Promise<void>;
  onNewChat: () => void;
  onClose?: () => void;
  selectedConvId?: string | null;
}

// Transform raw API conversations into grouped history sections
function buildHistorySections(apiConversations: any[]): {
  pinned: resultItem[];
  sections: resultItemSection[];
} {
  if (!apiConversations || apiConversations.length === 0) {
    return { pinned: [], sections: [] };
  }

  const items: resultItem[] = apiConversations.map((conv) => {
    const raw = conv.title || conv.preview || "Untitled conversation";
    const name = raw.charAt(0).toUpperCase() + raw.slice(1);
    return {
      id: conv.conversation_id,
      name,
      lastUpdated: conv.updated_at || conv.created_at,
      isPinned: false,
      messages: [],
    };
  });

  const pinned = items.filter((item) => item.isPinned);
  const regular = items.filter((item) => !item.isPinned);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const todayChats: resultItem[] = [];
  const yesterdayChats: resultItem[] = [];
  const previousChats: resultItem[] = [];

  regular.forEach((item) => {
    const itemDate = new Date(item.lastUpdated);
    if (itemDate >= today) {
      todayChats.push(item);
    } else if (itemDate >= yesterday) {
      yesterdayChats.push(item);
    } else {
      previousChats.push(item);
    }
  });

  const sections: resultItemSection[] = [];
  if (todayChats.length > 0)
    sections.push({ section: "Today", chats: todayChats });
  if (yesterdayChats.length > 0)
    sections.push({ section: "Yesterday", chats: yesterdayChats });
  if (previousChats.length > 0)
    sections.push({ section: "Previous Messages", chats: previousChats });

  return { pinned, sections };
}

// Returns index of a chat item in a section when ordered (descending) by lastUpdated timestamp
const getIndexByTimestamp = (items: resultItem[], timestamp: number) => {
  const index = items.findIndex(
    (item) => timestamp >= Date.parse(item.lastUpdated),
  );
  return index === -1 ? items.length : index;
};

// Returns id of the currently selected item in the history panel
const findSelectedItemId = (
  pinnedItems: resultItem[],
  regularItems: resultItemSection[],
): string | undefined => {
  const selectedPinned = pinnedItems.find((item) => item.selected);
  if (selectedPinned) {
    return selectedPinned.id;
  }

  for (const section of regularItems) {
    const selectedChat = section.chats.find((chat) => chat.selected);
    if (selectedChat) {
      return selectedChat.id;
    }
  }

  return undefined;
};

function ChatHistoryExample({
  instance,
  conversations,
  parentStateText: _parentStateText,
  loadChat,
  onNewChat,
  onClose,
  selectedConvId,
}: ChatHistoryExampleProps) {
  const dispatch = useDispatch();
  const historyShellRef = useRef<HTMLElement | null>(null);
  const [searchResults, setSearchResults] = useState<resultItem[]>([]);
  const [searchValue, setSearchValue] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [showDeletePanel, setShowDeletePanel] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [pinnedExpanded, setPinnedExpanded] = useState(true);
  const [sectionExpanded, setSectionExpanded] = useState<
    Record<string, boolean>
  >({});

  // Derive pinned + section data directly from Redux conversations prop
  const { pinned: basePinned, sections: baseSections } = useMemo(
    () => buildHistorySections(conversations),
    [conversations],
  );

  const [pinnedItems, setPinnedItems] = useState<resultItem[]>([]);
  const [regularItems, setRegularItems] = useState<resultItemSection[]>([]);

  // Sync local state when Redux conversations change, preserving current selection
  useEffect(() => {
    setPinnedItems((prev) => {
      const prevSelected = new Set(
        prev.filter((i) => i.selected).map((i) => i.id),
      );
      return basePinned.map((item) => ({
        ...item,
        rename: false,
        selected: prevSelected.has(item.id) || selectedId === item.id,
      }));
    });
    setRegularItems(
      baseSections.map((section) => ({
        ...section,
        chats: section.chats.map((chat) => ({
          ...chat,
          rename: false,
          selected: selectedId === chat.id,
        })),
      })),
    );
  }, [basePinned, baseSections, selectedId]);

  // When the parent clears the selected conversation (new chat), reset the highlight
  useEffect(() => {
    if (selectedConvId == null) {
      setSelectedId(undefined);
      setPinnedItems((prev) =>
        prev.map((item) => ({ ...item, selected: false })),
      );
      setRegularItems((prev) =>
        prev.map((section) => ({
          ...section,
          chats: section.chats.map((chat) => ({ ...chat, selected: false })),
        })),
      );
    }
  }, [selectedConvId]);

  // Handle section toggle
  const handlePinnedToggle = useCallback((event: CustomEvent) => {
    setPinnedExpanded(event.detail.expanded);
  }, []);

  const handleSectionToggle = useCallback(
    (section: string) => (event: CustomEvent) => {
      setSectionExpanded((prev) => ({
        ...prev,
        [section]: event.detail.expanded,
      }));
    },
    [],
  );

  // Handle close history panel
  const handleHistoryClose = useCallback(() => {
    if (onClose) {
      onClose();
    } else if (instance?.customPanels) {
      instance.customPanels.getPanel(PanelType.HISTORY)?.close();
    }
  }, [instance, onClose]);

  // Handle select chat
  const handleSelectChat = useCallback(
    (event: CustomEvent) => {
      const itemId = event.detail.itemId;

      if (selectedId === itemId) {
        return;
      }

      const itemExists =
        pinnedItems.some((item) => item.id === itemId) ||
        regularItems.some((section) =>
          section.chats.some((chat) => chat.id === itemId),
        );

      if (itemExists) {
        setSelectedId(itemId);

        // Update pinned items
        setPinnedItems((prev) =>
          prev.map((item) => ({
            ...item,
            selected: item.id === itemId,
          })),
        );

        // Update regular items
        setRegularItems((prev) =>
          prev.map((section) => ({
            ...section,
            chats: section.chats.map((chat) => ({
              ...chat,
              selected: chat.id === itemId,
            })),
          })),
        );

        loadChat(event);

        // close the history panel
        handleHistoryClose();
      }
    },
    [selectedId, pinnedItems, regularItems, loadChat, handleHistoryClose],
  );

  // Handle pin chat
  const handlePinToTop = useCallback(
    (itemId: string) => {
      const itemToPin = regularItems
        .flatMap((section) => section.chats)
        .find((chat) => chat.id === itemId);

      if (itemToPin !== undefined) {
        // Remove from regular items
        setRegularItems((prev) =>
          prev.map((section) => ({
            ...section,
            chats: section.chats.filter((chat) => chat.id !== itemToPin.id),
          })),
        );

        // Add to start of pinned items
        setPinnedItems((prev) => [{ ...itemToPin, isPinned: true }, ...prev]);

        focusElementAfterRepaint(
          historyShellRef.current ?? document,
          `cds-aichat-history-panel-item[id="${CSS.escape(itemId)}"]`,
        );
      }
    },
    [regularItems],
  );

  // Handle unpin chat
  const handleUnpin = useCallback(
    (itemId: string) => {
      const itemToUnpin = pinnedItems.find((chat) => chat.id === itemId);

      if (itemToUnpin !== undefined) {
        // Remove from pinned items
        setPinnedItems((prev) =>
          prev.filter((chat) => chat.id !== itemToUnpin.id),
        );

        // Add to regular items
        setRegularItems((prev) => {
          const now = new Date("Feb 10, 7:30 PM");
          const today = now.setHours(0, 0, 0, 0);
          const yesterday = today - 24 * 60 * 60 * 1000;
          const itemToUnpinTs = Date.parse(itemToUnpin.lastUpdated);

          let sectionMatch = "";
          if (itemToUnpinTs > today) {
            sectionMatch = "Today";
          } else if (itemToUnpinTs > yesterday) {
            sectionMatch = "Yesterday";
          } else {
            sectionMatch = "Previous 7 days";
          }

          return prev.map((item) => {
            if (item.section === sectionMatch) {
              const index = getIndexByTimestamp(item.chats, itemToUnpinTs);
              const chats = [...item.chats];
              chats.splice(index, 0, { ...itemToUnpin, isPinned: false });
              return {
                ...item,
                chats,
              };
            }
            return item;
          });
        });

        focusElementAfterRepaint(
          historyShellRef.current ?? document,
          `cds-aichat-history-panel-item[id="${CSS.escape(itemId)}"]`,
        );
      }
    },
    [pinnedItems],
  );

  // Handle delete panel cancel
  const handleDeleteCancel = useCallback(() => {
    setShowDeletePanel(false);
    setItemToDelete(null);
  }, []);

  // Handle delete panel confirm
  const handleDeleteConfirm = useCallback(() => {
    if (itemToDelete) {
      // Dispatch API delete
      dispatch(
        chatBotActions.clearConversationById({
          conversation_id: itemToDelete,
        } as any),
      );

      // Remove from pinned items
      setPinnedItems((prev) => prev.filter((item) => item.id !== itemToDelete));

      // Remove from regular items
      setRegularItems((prev) =>
        prev.map((section) => ({
          ...section,
          chats: section.chats.filter((chat) => chat.id !== itemToDelete),
        })),
      );

      // Clear selection if the deleted item was selected
      if (selectedId === itemToDelete) {
        setSelectedId(undefined);
      }
    }

    setShowDeletePanel(false);
    setItemToDelete(null);
  }, [itemToDelete, selectedId, dispatch]);

  // Handle rename chat save
  const handleRenameSave = useCallback((event: CustomEvent) => {
    const itemId = event.detail.itemId;
    if (itemId) {
      setPinnedItems((prev) =>
        prev.map((chat) =>
          chat.id === itemId
            ? {
                ...chat,
                name: event.detail.newName,
              }
            : chat,
        ),
      );

      setRegularItems((prev) =>
        prev.map((section) => ({
          ...section,
          chats: section.chats.map((chat) =>
            chat.id === itemId
              ? {
                  ...chat,
                  name: event.detail.newName,
                }
              : chat,
          ),
        })),
      );
    }
  }, []);

  // Handle chat action event
  const handleHistoryItemAction = useCallback(
    (event: any) => {
      const action = event.detail.action;

      switch (action) {
        case "Delete":
          setItemToDelete(event.detail.itemId);
          setShowDeletePanel(true);
          break;
        case "Rename":
          if (event.detail.element) {
            event.detail.element.rename = true;
          }
          break;
        case "Pin to top":
          handlePinToTop(event.detail.itemId);
          break;
        case "Unpin":
          handleUnpin(event.detail.itemId);
          break;
        default:
          break;
      }
    },
    [handlePinToTop, handleUnpin],
  );

  // Handle search input event
  const handleSearchInput = useCallback(
    (event: any) => {
      const searchVal = event.detail.value.toLowerCase();

      // Combine all results into a single array
      const results: any[] = [];

      // Add matching pinned items
      pinnedItems.forEach((item) => {
        if (item.name.toLowerCase().includes(searchVal)) {
          results.push({
            ...item,
            isPinned: true,
          });
        }
      });

      // Add matching history items
      regularItems.forEach((section) => {
        section.chats.forEach((chat) => {
          if (chat.name.toLowerCase().includes(searchVal)) {
            results.push({
              ...chat,
              section: section.section,
              isPinned: false,
            });
          }
        });
      });

      setSearchResults(results);
      setSearchValue(searchVal);
    },
    [pinnedItems, regularItems],
  );

  // Handle new chat — delegates to parent handler (same as dropdown "New chat")
  const handleNewChat = useCallback(() => {
    onNewChat();
    handleHistoryClose();
  }, [onNewChat, handleHistoryClose]);

  const showSearchResults = searchResults.length > 0 && searchValue;
  const noSearchResults = searchResults.length === 0 && searchValue;

  return (
    <HistoryShell className="history-writeable-element" ref={historyShellRef}>
      <HistoryHeader
        headerTitle="Conversations"
        onClose={handleHistoryClose}
        showCloseAction={true}
      />
      <HistoryToolbar
        onNewChatClick={handleNewChat}
        onSearchInput={handleSearchInput}
      />
      <HistoryContent
        resultsLabel="Results"
        resultsCount={
          showSearchResults || noSearchResults ? searchResults.length : ""
        }
      >
        <HistoryPanel aria-label="Chat history">
          <HistoryPanelItems>
            {noSearchResults && (
              <HistoryPanelMenu expanded title="Search results">
                <Search slot="title-icon" />
                <HistorySearchItem disabled>
                  No available chats
                </HistorySearchItem>
              </HistoryPanelMenu>
            )}
            {showSearchResults && (
              <HistoryPanelMenu expanded title="Search results">
                <Search slot="title-icon" />
                {searchResults.map((result) => (
                  <HistorySearchItem
                    key={result.id}
                    date={
                      result.lastUpdated
                        ? formatSearchResultDate(result.lastUpdated)
                        : ""
                    }
                    onSelected={handleSelectChat}
                  >
                    {result.name}
                  </HistorySearchItem>
                ))}
              </HistoryPanelMenu>
            )}
            {!showSearchResults && !noSearchResults && (
              <>
                {pinnedItems.length > 0 && (
                  <HistoryPanelMenu
                    expanded={pinnedExpanded}
                    title="Pinned"
                    onCdsSideNavMenuToggled={handlePinnedToggle}
                  >
                    <PinFilled slot="title-icon" />
                    {pinnedItems.map((item) => (
                      <HistoryPanelItem
                        key={item.id}
                        id={item.id}
                        name={item.name}
                        selected={item.selected}
                        rename={item.rename}
                        actions={pinnedHistoryItemActions}
                        onMenuAction={handleHistoryItemAction}
                        onSelected={handleSelectChat}
                        onRenameSave={handleRenameSave}
                      />
                    ))}
                  </HistoryPanelMenu>
                )}
                {regularItems.map((item) => (
                  <HistoryPanelMenu
                    key={item.section}
                    expanded={sectionExpanded[item.section] ?? true}
                    title={item.section}
                    onCdsSideNavMenuToggled={handleSectionToggle(item.section)}
                  >
                    <RecentlyViewed slot="title-icon" />
                    {item.chats.map((chat) => (
                      <HistoryPanelItem
                        key={chat.id}
                        id={chat.id}
                        name={chat.name}
                        selected={chat.selected}
                        rename={chat.rename}
                        actions={historyItemActions}
                        onMenuAction={handleHistoryItemAction}
                        onSelected={handleSelectChat}
                        onRenameSave={handleRenameSave}
                      />
                    ))}
                  </HistoryPanelMenu>
                ))}
              </>
            )}
          </HistoryPanelItems>
        </HistoryPanel>
      </HistoryContent>
      {showDeletePanel && (
        <HistoryDeletePanel
          itemId={itemToDelete ?? ""}
          onCancel={handleDeleteCancel}
          onConfirm={handleDeleteConfirm}
        >
          <div slot="title">Confirm Delete</div>
          <div slot="description">
            This conversation will be permanently deleted.
          </div>
        </HistoryDeletePanel>
      )}
    </HistoryShell>
  );
}

export { ChatHistoryExample };

// Made with Bob
