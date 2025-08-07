/// <reference types="vite/client" />

// Add TypeScript declarations for Speech Recognition APIs
interface Window {
  webkitSpeechRecognition: any;
  SpeechRecognition: any;
}
