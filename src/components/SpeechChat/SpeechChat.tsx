import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Radio, Square, Loader, Trash2, AlertCircle, Volume2, VolumeX, Play, Pause } from 'lucide-react';
import NativeSpeechRecognition from './NativeSpeechRecognition';
import WhisperRecognition from './WhisperRecognition';
import TextToSpeechService from './TextToSpeechService';

// Extended speech states to include TTS
type SpeechState = 'idle' | 'listening' | 'recording' | 'processing' | 'loading-audio' | 'playing-audio';

const SpeechChat: React.FC = () => {
  const [transcription, setTranscription] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState<SpeechState>('idle');
  
  // Service instances
  const nativeSpeechRef = useRef<NativeSpeechRecognition | null>(null);
  const whisperSpeechRef = useRef<WhisperRecognition | null>(null);
  const ttsServiceRef = useRef<TextToSpeechService | null>(null);
  
  // Chatbot settings
  const [autoChatbot, setAutoChatbot] = useState(
    import.meta.env.VITE_CHATBOT_AUTO_PLAY === 'true'
  );
  const [chunksReceived, setChunksReceived] = useState(0);
  const [playbackProgress, setPlaybackProgress] = useState({ current: 0, total: 0 });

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

    // Initialize Chatbot Service
    if (TextToSpeechService.isAvailable()) {
      ttsServiceRef.current = new TextToSpeechService({
        onResult: handleChatbotResult,
        onStart: () => setState('loading-audio'),
        onEnd: () => setState('idle'),
        onAudioStart: () => setState('playing-audio'),
        onAudioEnd: () => setState('idle'),
        onChunkReceived: (chunkNumber) => setChunksReceived(chunkNumber + 1),
        onStreamingStart: () => {
          setChunksReceived(0);
          setPlaybackProgress({ current: 0, total: 0 });
        }
      });
      
      // Set default to stable quality for smoothest experience
      ttsServiceRef.current.setOptimizationLevel('stable');
    }

    // Cleanup on unmount
    return () => {
      if (ttsServiceRef.current) {
        ttsServiceRef.current.cleanup();
      }
    };
  }, []);

  // Handle speech recognition results (both success and errors)
  const handleSpeechResult = (result: string) => {
    if (result.startsWith('ERROR:')) {
      setError(result.replace('ERROR: ', ''));
      setTranscription('');
    } else {
      setTranscription(result);
      setError('');
      
      // Auto-trigger chatbot if enabled and available
      if (autoChatbot && ttsServiceRef.current && TextToSpeechService.isAvailable()) {
        ttsServiceRef.current.askChatbot(result);
      }
    }
  };

  // Handle chatbot results (success/error messages)
  const handleChatbotResult = (result: string) => {
    if (result.startsWith('ERROR:')) {
      // Chatbot failed, but keep transcription - show chatbot error separately
      setError(result.replace('ERROR: ', ''));
    } else if (result.startsWith('SUCCESS:')) {
      // Chatbot response completed successfully, clear any previous errors
      setError('');
      // Update final playback progress
      if (ttsServiceRef.current) {
        const progress = ttsServiceRef.current.getPlaybackProgress();
        setPlaybackProgress(progress);
      }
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

  // Manual chatbot controls
  const askChatbot = () => {
    if (transcription && ttsServiceRef.current) {
      ttsServiceRef.current.askChatbot(transcription);
    }
  };

  const stopChatbot = () => {
    if (ttsServiceRef.current) {
      ttsServiceRef.current.stopCurrentAudio();
    }
  };

  const toggleAutoChatbot = () => {
    setAutoChatbot(!autoChatbot);
  };

  // Clear transcription and errors
  const handleClear = () => {
    setTranscription('');
    setError('');
    // Stop any playing audio
    if (ttsServiceRef.current) {
      ttsServiceRef.current.stopCurrentAudio();
    }
  };

  // Get current provider info including TTS status
  const getCurrentProviderInfo = () => {
    const actualProvider = getBestProvider();
    const isNativeSupported = NativeSpeechRecognition.isSupported();
    const isWhisperAvailable = WhisperRecognition.isAvailable();
    const isTTSAvailable = TextToSpeechService.isAvailable();
    
    if (actualProvider === 'native') {
      return {
        name: 'Native Speech Recognition',
        description: isNativeSupported 
          ? `Instant voice recognition${isTTSAvailable ? ' + TTS' : ''}` 
          : 'Not supported in this browser',
        available: isNativeSupported,
        type: 'native' as const,
        ttsAvailable: isTTSAvailable
      };
    } else {
      return {
        name: 'Whisper AI Recognition',
        description: isWhisperAvailable 
          ? `High-accuracy AI transcription${isTTSAvailable ? ' + TTS' : ''}` 
          : 'Requires API key configuration',
        available: isWhisperAvailable,
        type: 'whisper' as const,
        ttsAvailable: isTTSAvailable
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
      case 'loading-audio':
        return {
          icon: <Loader className="h-8 w-8 text-white animate-spin" />,
          className: 'bg-purple-500 cursor-not-allowed',
          title: 'Loading audio from TTS API...'
        };
      case 'playing-audio':
        return {
          icon: <Volume2 className="h-8 w-8 text-white" />,
          className: 'bg-purple-500 cursor-not-allowed',
          title: 'Playing audio...'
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
          {state === 'loading-audio' && (
            <p className="text-purple-500 font-medium flex items-center justify-center">
              <Loader className="h-4 w-4 mr-2 animate-spin" />
              Asking chatbot... {chunksReceived > 0 && `(${chunksReceived} chunks received)`}
            </p>
          )}
          {state === 'playing-audio' && (
            <p className="text-purple-500 font-medium flex items-center justify-center">
              <Volume2 className="h-4 w-4 mr-2" />
              Playing response... {playbackProgress.total > 0 && `(${playbackProgress.current}/${playbackProgress.total})`}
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
              <div className="flex space-x-2">
                {/* Chatbot Controls */}
                {providerInfo.ttsAvailable && (
                  <>
                    {state === 'playing-audio' || state === 'loading-audio' ? (
                      <button
                        onClick={stopChatbot}
                        className="text-purple-500 hover:text-purple-700 transition-colors"
                        title="Stop chatbot response"
                      >
                        <Pause className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        onClick={askChatbot}
                        disabled={state !== 'idle'}
                        className="text-purple-500 hover:text-purple-700 disabled:text-gray-400 transition-colors"
                        title="Ask chatbot this question"
                      >
                        <Play className="h-4 w-4" />
                      </button>
                    )}
                  </>
                )}
                <button
                  onClick={handleClear}
                  className="text-red-500 hover:text-red-700 transition-colors"
                  title="Clear transcription"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="text-gray-800 leading-relaxed mb-3">{transcription}</p>
            
            {/* Auto-chatbot Toggle */}
            {providerInfo.ttsAvailable && (
              <div className="space-y-2 pt-2 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-600">Auto-ask chatbot</span>
                  <button
                    onClick={toggleAutoChatbot}
                    className={`flex items-center space-x-1 text-xs px-2 py-1 rounded transition-colors ${
                      autoChatbot 
                        ? 'bg-purple-100 text-purple-700 hover:bg-purple-200' 
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {autoChatbot ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                    <span>{autoChatbot ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
                
                {/* Streaming Quality Toggle */}
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-600">Audio quality</span>
                  <select
                    onChange={(e) => {
                      if (ttsServiceRef.current) {
                        ttsServiceRef.current.setOptimizationLevel(e.target.value as any);
                      }
                    }}
                    className="text-xs px-1 py-0.5 rounded border border-gray-300 bg-white"
                    defaultValue="stable"
                  >
                    <option value="minimal">🔥 Minimal (64KB)</option>
                    <option value="stable">✨ Stable (32KB)</option>
                    <option value="low">📶 Low (16KB)</option>
                    <option value="medium">⚡ Medium (8KB)</option>
                    <option value="high">🚀 High (4KB)</option>
                    <option value="ultra">💨 Ultra (2KB)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Instructions */}
        <div className="text-center">
          <div className="bg-gray-50 rounded-lg p-4">
            <h4 className="font-semibold text-gray-800 mb-2">
              {providerInfo.ttsAvailable ? 'AI Chatbot System:' : 'Smart Detection:'}
            </h4>
            <div className="text-gray-600 text-sm space-y-1">
              {providerInfo.ttsAvailable ? (
                <>
                  <p>🤖 <strong>AI Chatbot:</strong> Speak → Question → AI Response</p>
                  <p>🎤 <strong>Speech recognition:</strong> {providerInfo.type === 'native' ? 'Instant' : 'High accuracy'}</p>
                  <p>🔊 <strong>Streaming audio:</strong> {autoChatbot ? 'Auto-enabled' : 'Manual control'}</p>
                  <p className="text-xs text-gray-500 mt-2">
                    Full AI conversation with streaming audio responses!
                  </p>
                </>
              ) : (
                <>
                  <p>✅ <strong>Auto-selects</strong> the best available method</p>
                  <p>🎤 <strong>Native first:</strong> Instant recognition when supported</p>
                  <p>🤖 <strong>Whisper fallback:</strong> High accuracy when configured</p>
                  <p className="text-xs text-amber-600 mt-2">
                    💡 Add chatbot API configuration for AI conversations
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpeechChat;