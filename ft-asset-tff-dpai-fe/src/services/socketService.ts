import type { AxiosResponse } from "axios";
import http from "./axiosInstance";
import { getOrCreateSessionId } from "../Utilities/sessionManager";

let ws: WebSocket | null = null;
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;

// handle responses
const handleResponse = (response: AxiosResponse) => {
  return response.data;
};

// errors
const handleError = (error: any) => {
  console.error("API Error:", error.response?.data || error.message);
  throw error.response?.data || error;
};

const socketService = {
  // get conversations list
  async loadConversations() {
    try {
      const sessionId = getOrCreateSessionId();
      const response = await http.get(`/conversations`);
      return handleResponse(response);
    } catch (error) {
      console.log(error, "error");
      handleError(error);
    }
  },

  // get conversation messages by conv id
  async loadConversationById(convId: string) {
    try {
      const sessionId = getOrCreateSessionId();
      const response = await http.get(`/conversations/${convId}/messages`);
      return handleResponse(response);
    } catch (error) {
      console.log(error, "error");
      handleError(error);
    }
  },

  // clear/delete conversation by id
  async clearConversationById(convId: string) {
    try {
      const sessionId = getOrCreateSessionId();
      const response = await http.delete(`/conversations/${convId}`);
      return handleResponse(response);
    } catch (error) {
      console.log(error, "error");
      handleError(error);
    }
  },

  // Connect to socket
  connect(convId: string | null, onMessage: (data: string) => void) {
    const sessionId = getOrCreateSessionId();

    const socket = convId
      ? new WebSocket(`${SOCKET_URL}?session_id=${sessionId}&conversation_id=${convId}`)
      : new WebSocket(`${SOCKET_URL}?session_id=${sessionId}`);

    ws = socket;

    socket.onmessage = (event: MessageEvent) => {
      onMessage(event.data);
    };

    socket.onopen = () => console.log("Socket connected");

    // Only clear the module-level ref if it still points to THIS socket.
    // Without this guard, a stale onclose from a previously-closed socket
    // fires after a new socket has already been assigned to ws, nulling out
    // the new connection and causing "Socket not connected" on the next send.
    socket.onclose = () => {
      console.log("Socket disconnected");
      if (ws === socket) {
        ws = null;
      }
    };

    return socket;
  },

  // Send message
  send(msg: any) {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      console.log("Socket not connected");
    }
  },

  // Disconnect
  disconnect() {
    console.log("ws", ws);
    if (ws) {
      ws.close();
      ws = null;
      console.log("Socket disconnected");
    }
  },
};

export default socketService;
