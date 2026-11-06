import { Chat, Time } from "@carbon/icons-react";
import "./ChatHistoryCards.scss";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { chatBotActions } from "../../../features/chatBotSlice";
import type { StateType } from "../../../types/globalTypes";
import { formatLocalDate } from "../../../Utilities/dateUtils";
import {
  loadConversationsFromAPI,
  getPinnedHistoryItems,
  getHistoryItems,
} from "./chat-history-data";
import type { resultItem, resultItemSection } from "./chat-history-data";

interface propType {
  selectedConv: any;
  setSelectedConv: any;
}

const ChatHistoryCards = ({ selectedConv, setSelectedConv }: propType) => {
  const dispatch = useDispatch();
  const conversations = useSelector(
    (state: StateType) => state.chatbot.conversations,
  );
  const [pinnedItems, setPinnedItems] = useState<resultItem[]>([]);
  const [historyItems, setHistoryItems] = useState<resultItemSection[]>([]);

  // Load conversations from API on mount
  useEffect(() => {
    dispatch(chatBotActions.loadConversations());
  }, [dispatch]);

  // Transform and update local state when conversations change
  useEffect(() => {
    if (conversations && conversations.length > 0) {
      console.log(
        "ChatHistoryCards: Loading API conversations",
        conversations.length,
      );
      loadConversationsFromAPI(conversations);

      // Update local state after a brief delay to ensure data is loaded
      setTimeout(() => {
        setPinnedItems(getPinnedHistoryItems());
        setHistoryItems(getHistoryItems());
        console.log("ChatHistoryCards: State updated", {
          pinned: getPinnedHistoryItems().length,
          sections: getHistoryItems().length,
        });
      }, 100);
    }
  }, [conversations]);

  const loadConvMessagesById = (item: resultItem) => {
    const conversation = conversations.find(
      (conv: any) => conv.conversation_id === item.id,
    );
    if (conversation) {
      setSelectedConv(conversation);
      dispatch(
        chatBotActions.loadConversationById(conversation.conversation_id),
      );
    }
  };

  return (
    <div className="chat-history-cards-component">
      {/* Pinned Items */}
      {pinnedItems.length > 0 && (
        <div className="pinned-section">
          <h3 className="section-title">Pinned</h3>
          {pinnedItems.map((item) => (
            <div
              key={item.id}
              className={`card ${selectedConv?.conversation_id === item.id ? "active" : ""}`}
              onClick={() => loadConvMessagesById(item)}
            >
              <div className="title">{item.name}</div>
              <div className="desc">
                <div className="timestamp">
                  <Time /> {formatLocalDate(item.lastUpdated, "datetime")}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* History Sections */}
      {historyItems.map((section) => (
        <div key={section.section} className="history-section">
          <h3 className="section-title">{section.section}</h3>
          {section.chats.map((chat) => (
            <div
              key={chat.id}
              className={`card ${selectedConv?.conversation_id === chat.id ? "active" : ""}`}
              onClick={() => loadConvMessagesById(chat)}
            >
              <div className="title">{chat.name}</div>
              <div className="desc">
                <div className="timestamp">
                  <Time /> {formatLocalDate(chat.lastUpdated, "datetime")}
                </div>
                <div className="messages">
                  <Chat />{" "}
                  {conversations.find((c: any) => c.conversation_id === chat.id)
                    ?.total_messages || 0}
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}

      {/* Empty State */}
      {pinnedItems.length === 0 && historyItems.length === 0 && (
        <div className="empty-state">
          <p>No conversation history available</p>
        </div>
      )}
    </div>
  );
};

export default ChatHistoryCards;

// Made with Bob
