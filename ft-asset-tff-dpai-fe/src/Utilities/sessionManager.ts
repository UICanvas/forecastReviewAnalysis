/**
 * Session Manager for Chatbot Service
 * Generates and manages session_id on the frontend using localStorage
 * with automatic expiry handling
 */

const SESSION_KEY = 'chatbot_session_id';
const SESSION_TIMESTAMP_KEY = 'chatbot_session_timestamp';
const SESSION_EXPIRY_HOURS = 24; // Session expires after 24 hours

/**
 * Get existing session_id or create a new one
 * Uses localStorage for persistence across tabs and browser restarts
 * Implements automatic expiry after 24 hours
 * 
 * @returns {string} Session ID in format: sess_[uuid]
 */
export function getOrCreateSessionId(): string {
  // Check if session_id exists and is not expired
  let sessionId = localStorage.getItem(SESSION_KEY);
  const timestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);
  
  // Check expiry
  if (sessionId && timestamp) {
    const hoursSinceCreation = (Date.now() - parseInt(timestamp)) / (1000 * 60 * 60);
    if (hoursSinceCreation > SESSION_EXPIRY_HOURS) {
      console.log('⏰ Session expired, creating new one');
      sessionId = null;
    }
  }
  
  if (!sessionId) {
    // Generate new session_id with prefix using crypto.randomUUID()
    sessionId = `sess_${crypto.randomUUID()}`;
    localStorage.setItem(SESSION_KEY, sessionId);
    localStorage.setItem(SESSION_TIMESTAMP_KEY, Date.now().toString());
    console.log('🆕 Generated new session_id:', sessionId);
  } else {
    console.log('✅ Using existing session_id:', sessionId);
  }
  
  return sessionId;
}

/**
 * Get the current session ID without creating a new one
 * @returns {string | null} Current session ID or null if not exists
 */
export function getSessionId(): string | null {
  return localStorage.getItem(SESSION_KEY);
}

/**
 * Clear the current session (e.g., on logout)
 * Removes session_id and timestamp from localStorage
 */
export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_TIMESTAMP_KEY);
  console.log('🗑️ Session cleared');
}

/**
 * Check if a session exists and is valid (not expired)
 * @returns {boolean} True if valid session exists
 */
export function hasValidSession(): boolean {
  const sessionId = localStorage.getItem(SESSION_KEY);
  const timestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);
  
  if (!sessionId || !timestamp) {
    return false;
  }
  
  const hoursSinceCreation = (Date.now() - parseInt(timestamp)) / (1000 * 60 * 60);
  return hoursSinceCreation <= SESSION_EXPIRY_HOURS;
}

/**
 * Refresh the session timestamp (extend expiry)
 * Useful when user is actively using the chatbot
 */
export function refreshSession(): void {
  const sessionId = localStorage.getItem(SESSION_KEY);
  if (sessionId) {
    localStorage.setItem(SESSION_TIMESTAMP_KEY, Date.now().toString());
    console.log('🔄 Session timestamp refreshed');
  }
}

/**
 * Get session info for debugging
 * @returns {object} Session information
 */
export function getSessionInfo(): {
  sessionId: string | null;
  createdAt: Date | null;
  expiresAt: Date | null;
  isValid: boolean;
} {
  const sessionId = localStorage.getItem(SESSION_KEY);
  const timestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);
  
  if (!sessionId || !timestamp) {
    return {
      sessionId: null,
      createdAt: null,
      expiresAt: null,
      isValid: false
    };
  }
  
  const createdAt = new Date(parseInt(timestamp));
  const expiresAt = new Date(parseInt(timestamp) + SESSION_EXPIRY_HOURS * 60 * 60 * 1000);
  const isValid = Date.now() < expiresAt.getTime();
  
  return {
    sessionId,
    createdAt,
    expiresAt,
    isValid
  };
}

// Made with Bob
