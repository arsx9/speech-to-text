# SpeechChat Components

A modular speech transcription system with support for both native browser speech recognition and OpenAI's Whisper API.

## Architecture

```
src/components/SpeechChat/
├── index.ts                     # Barrel exports
├── SpeechChat.tsx              # Main parent component with toggle
├── NativeSpeechRecognition.tsx # Browser native speech recognition
└── WhisperRecognition.tsx      # OpenAI Whisper API integration
```

## Environment Setup

Create a `.env` file in your project root:

```env
# OpenAI API Configuration
VITE_OPENAI_API_KEY=your_openai_api_key_here
```

Get your API key from: [OpenAI Platform](https://platform.openai.com/api-keys)

## Components

### `SpeechChat` (Parent Component)
- **Purpose**: Main container with provider toggle and state management
- **Features**: 
  - Toggle between Native and Whisper providers
  - Auto-detects browser support
  - Manages transcription results and errors
  - Handles API key storage

### `NativeSpeechRecognition`
- **Purpose**: Browser's built-in speech recognition
- **Features**:
  - Instant transcription
  - Works offline
  - Auto-stops when speech ends
  - Browser compatibility detection

### `WhisperRecognition`
- **Purpose**: OpenAI Whisper API integration
- **Features**:
  - High-accuracy transcription
  - Manual start/stop recording
  - Works in any modern browser
  - Requires OpenAI API key



## Usage

```tsx
import { SpeechChat } from './components/SpeechChat';

function App() {
  return <SpeechChat />;
}
```

## Component Interfaces

Each component defines its own local interfaces for better encapsulation:

### `SpeechRecognitionProps` (used by both recognition components)
```typescript
interface SpeechRecognitionProps {
  onTranscriptionComplete: (text: string) => void;
  onError: (error: string) => void;
  isActive: boolean;
}
```

### `SpeechProvider` (used by parent component)
```typescript
type SpeechProvider = 'native' | 'whisper';
```

## Best Practices

1. **Separation of Concerns**: Each component handles one specific responsibility
2. **Local Interfaces**: Each component defines its own types for better encapsulation
3. **Error Handling**: Consistent error propagation to parent component
4. **State Management**: Centralized in parent, passed down as props
5. **Conditional Rendering**: Components only render when active
6. **Resource Cleanup**: Proper cleanup of audio streams and API calls
7. **Self-Contained**: No external type dependencies, easier to maintain
