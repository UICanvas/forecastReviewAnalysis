import { useState } from "react";
import "./RevenueBaseLine.scss";
import ChatHistoryCards from "./chat-history-float/ChatHistoryCards";

const RevenuBaseLine = () => {
  const [selectedConv, setSelectedConv] = useState<any>(null);

  return (
    <div className="rev-baseline-component">
      <div className="chat-history-section">
        <ChatHistoryCards
          selectedConv={selectedConv}
          setSelectedConv={setSelectedConv}
        />
      </div>
    </div>
  );
};

export default RevenuBaseLine;
