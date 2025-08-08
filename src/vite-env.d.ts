/// <reference types="vite/client" />

// Add TypeScript declarations for Speech Recognition APIs
interface Window {
  webkitSpeechRecognition: any;
  SpeechRecognition: any;
  webkitAudioContext: any;
}

// Environment Variables Interface
interface ImportMetaEnv {
  readonly VITE_OPENAI_API_KEY: string;
  readonly VITE_CHATBOT_API_BASE_URL: string;
  readonly VITE_CHATBOT_ENDPOINT: string;
  readonly VITE_CHATBOT_AGENT_ID: string;
  readonly VITE_CHATBOT_USER_ID: string;
  readonly VITE_CHATBOT_AUTO_PLAY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
