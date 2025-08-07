import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Radio, Square, Loader, Trash2, AlertCircle } from 'lucide-react';
import NativeSpeechRecognition from './NativeSpeechRecognition';
import WhisperRecognition from './WhisperRecognition';

// Speech recognition states
type SpeechState = 'idle' | 'listening' | 'recording' | 'processing';

const SpeechChat: React.FC = () => {
  const [transcription, setTranscription] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState<SpeechState>('idle');
  
  // Service instances
  const nativeSpeechRef = useRef<NativeSpeechRecognition | null>(null);
  const whisperSpeechRef = useRef<WhisperRecognition | null>(null);

  // Auto-detect and determine the best provider
  const getBestProvider = (): 'native' | 'whisper' => {
    const isNativeSupported = NativeSpeechRecognition.isSupported();
    const isWhisperAvailable = WhisperRecognition.isAvailable();
    
    // Prefer native if supported, fallback to Whisper if available
    if (isNativeSupported) return 'native';
    if (isWhisperAvailable) return 'whisper';
    
    // Default to native (will show appropriate error)
    return 'native';
  };

  // Initialize speech services
  useEffect(() => {
    // Initialize Native Speech Recognition
    nativeSpeechRef.current = new NativeSpeechRecognition({
      onResult: handleSpeechResult,
      onStart: () => setState('listening'),
      onEnd: () => setState('idle')
    });

    // Initialize Whisper Recognition
    whisperSpeechRef.current = new WhisperRecognition({
      onResult: handleSpeechResult,
      onStart: () => setState('processing'),
      onEnd: () => setState('idle'),
      onRecordingStart: () => setState('recording'),
      onRecordingStop: () => setState('processing')
    });
  }, []);

  // Handle speech recognition results (both success and errors)
  const handleSpeechResult = (result: string) => {
    if (result.startsWith('ERROR:')) {
      setError(result.replace('ERROR: ', ''));
      setTranscription('');
    } else {
      setTranscription(result);
      setError('');
    }
  };

  // Start speech recognition
  const startSpeechRecognition = () => {
    setError('');
    const provider = getBestProvider();
    
    if (provider === 'native' && nativeSpeechRef.current) {
      nativeSpeechRef.current.start();
    } else if (provider === 'whisper' && whisperSpeechRef.current) {
      whisperSpeechRef.current.start();
    }
  };

  // Stop speech recognition (for Whisper manual recording)
  const stopSpeechRecognition = () => {
    if (whisperSpeechRef.current) {
      whisperSpeechRef.current.stop();
    }
  };

  // Handle main button click
  const handleButtonClick = () => {
    if (state === 'recording') {
      stopSpeechRecognition();
    } else if (state === 'idle') {
      startSpeechRecognition();
    }
  };

  // Clear transcription and errors
  const handleClear = () => {
    setTranscription('');
    setError('');
  };

  // Get current provider info
  const getCurrentProviderInfo = () => {
    const actualProvider = getBestProvider();
    const isNativeSupported = NativeSpeechRecognition.isSupported();
    const isWhisperAvailable = WhisperRecognition.isAvailable();
    
    if (actualProvider === 'native') {
      return {
        name: 'Native Speech Recognition',
        description: isNativeSupported ? 'Instant voice recognition' : 'Not supported in this browser',
        available: isNativeSupported,
        type: 'native' as const
      };
    } else {
      return {
        name: 'Whisper AI Recognition',
        description: isWhisperAvailable ? 'High-accuracy AI transcription' : 'Requires API key configuration',
        available: isWhisperAvailable,
        type: 'whisper' as const
      };
    }
  };

  const providerInfo = getCurrentProviderInfo();

  // Get appropriate button icon and styling
  const getButtonConfig = () => {
    const provider = providerInfo.type;
    
    switch (state) {
      case 'listening':
        return {
          icon: <Loader className="h-8 w-8 text-white animate-spin" />,
          className: 'bg-red-500 cursor-not-allowed',
          title: 'Listening... Speak now'
        };
      case 'recording':
        return {
          icon: <Square className="h-8 w-8 text-white" />,
          className: 'bg-red-500 hover:bg-red-600',
          title: 'Recording... Click to stop'
        };
      case 'processing':
        return {
          icon: <Loader className="h-8 w-8 text-white animate-spin" />,
          className: 'bg-gray-400 cursor-not-allowed',
          title: 'Processing with Whisper AI...'
        };
      default:
        if (!providerInfo.available) {
          return {
            icon: <MicOff className="h-8 w-8 text-white" />,
            className: 'bg-gray-400 cursor-not-allowed',
            title: 'Speech recognition not available'
          };
        }
        return {
          icon: provider === 'native' ? <Mic className="h-8 w-8 text-white" /> : <Radio className="h-8 w-8 text-white" />,
          className: provider === 'native' ? 'bg-blue-500 hover:bg-blue-600 shadow-lg' : 'bg-green-500 hover:bg-green-600 shadow-lg',
          title: provider === 'native' ? 'Click for instant voice input' : 'Click to start recording'
        };
    }
  };

  const buttonConfig = getButtonConfig();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            Speech Transcription
          </h1>
          <p className="text-gray-600">
            Smart auto-detection for the best experience
          </p>
        </div>

        {/* Current Provider Info */}
        <div className="text-center mb-6">
          <div className={`rounded-lg p-3 ${providerInfo.available ? 'bg-green-50 border border-green-200' : 'bg-amber-50 border border-amber-200'}`}>
            <h3 className={`font-semibold ${providerInfo.available ? 'text-green-800' : 'text-amber-800'}`}>
              {providerInfo.name}
            </h3>
            <p className={`text-sm ${providerInfo.available ? 'text-green-600' : 'text-amber-600'}`}>
              {providerInfo.description}
            </p>
          </div>
        </div>

        {/* Configuration Warning for Whisper */}
        {!NativeSpeechRecognition.isSupported() && !WhisperRecognition.isAvailable() && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <div className="flex items-start">
              <AlertCircle className="h-5 w-5 text-red-600 mr-2 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-red-800 mb-1">
                  No Speech Recognition Available
                </h4>
                <p className="text-xs text-red-700 mb-2">
                  Your browser doesn't support native speech recognition, and Whisper API is not configured.
                </p>
                <div className="text-xs text-red-700 space-y-1">
                  <p>1. Use Chrome, Edge, or Safari for native support, OR</p>
                  <p>2. Configure Whisper: Add <code className="bg-red-100 px-1 rounded">VITE_OPENAI_API_KEY</code> to your .env file</p>
                  <p>3. Get API key: <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="underline hover:text-red-800">OpenAI Platform</a></p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Speech Button */}
        <div className="flex justify-center mb-6">
          <button
            onClick={handleButtonClick}
            disabled={!providerInfo.available || (state !== 'idle' && state !== 'recording')}
            className={`
              relative p-6 rounded-full transition-all duration-300 transform hover:scale-105
              ${buttonConfig.className}
            `}
            title={buttonConfig.title}
          >
            {buttonConfig.icon}
            
            {/* Pulse animation when active */}
            {(state === 'listening' || state === 'recording') && (
              <div className="absolute inset-0 rounded-full bg-red-400 opacity-50 animate-ping"></div>
            )}
          </button>
        </div>

        {/* Status Text */}
        <div className="text-center mb-4">
          {state === 'listening' && (
            <p className="text-red-500 font-medium flex items-center justify-center">
              <Mic className="h-4 w-4 mr-2" />
              Listening... Speak now
            </p>
          )}
          {state === 'recording' && (
            <p className="text-red-500 font-medium flex items-center justify-center">
              <Radio className="h-4 w-4 mr-2" />
              Recording... Click stop when done
            </p>
          )}
          {state === 'processing' && (
            <p className="text-blue-500 font-medium flex items-center justify-center">
              <Loader className="h-4 w-4 mr-2 animate-spin" />
              Processing with Whisper AI...
            </p>
          )}
          {state === 'idle' && (
            <p className="text-gray-500">
              {providerInfo.available ? 'Ready for speech input' : 'Speech recognition unavailable'}
            </p>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        )}

        {/* Transcription Display */}
        {transcription && (
          <div className="bg-gray-50 rounded-lg p-4 mb-4">
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-sm font-semibold text-gray-700">
                Transcription:
              </h3>
              <button
                onClick={handleClear}
                className="text-red-500 hover:text-red-700 transition-colors"
                title="Clear transcription"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <p className="text-gray-800 leading-relaxed">{transcription}</p>
          </div>
        )}

        {/* Instructions */}
        <div className="text-center">
          <div className="bg-gray-50 rounded-lg p-4">
            <h4 className="font-semibold text-gray-800 mb-2">Smart Detection:</h4>
            <div className="text-gray-600 text-sm space-y-1">
              <p>✅ <strong>Auto-selects</strong> the best available method</p>
              <p>🎤 <strong>Native first:</strong> Instant recognition when supported</p>
              <p>🤖 <strong>Whisper fallback:</strong> High accuracy when configured</p>
              <p className="text-xs text-gray-500 mt-2">
                No manual switching needed - just click and speak!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpeechChat;