import { useState, useEffect } from 'react';
import { ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import NativeSpeechRecognition from './NativeSpeechRecognition';
import WhisperRecognition from './WhisperRecognition';

// Local type definition to avoid import issues
type SpeechProvider = 'native' | 'whisper';

const SpeechChat: React.FC = () => {
  const [transcription, setTranscription] = useState('');
  const [error, setError] = useState('');
  const [provider, setProvider] = useState<SpeechProvider>('native');

  // Check if native speech recognition is supported
  const isNativeSupported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;

  // Auto-switch to Whisper if native is not supported
  useEffect(() => {
    if (!isNativeSupported && provider === 'native') {
      setProvider('whisper');
    }
  }, [isNativeSupported, provider]);

  const handleTranscriptionComplete = (text: string) => {
    setTranscription(text);
    setError('');
  };

  const handleError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const handleProviderToggle = () => {
    if (isNativeSupported) {
      setProvider(prev => prev === 'native' ? 'whisper' : 'native');
    }
  };



  const handleClearTranscription = () => {
    setTranscription('');
    setError('');
  };

  const getProviderInfo = () => {
    const isApiKeyConfigured = !!import.meta.env.VITE_OPENAI_API_KEY;
    return provider === 'native' 
      ? { name: 'Native Speech', description: 'Instant, works offline' }
      : { 
          name: 'Whisper AI', 
          description: isApiKeyConfigured ? 'High accuracy AI transcription' : 'Requires API key configuration' 
        };
  };

  const providerInfo = getProviderInfo();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            Speech Transcription
          </h1>
          <p className="text-gray-600">
            Choose your preferred speech recognition method
          </p>
        </div>

        {/* Provider Toggle */}
        <div className="flex justify-center mb-6">
          <div className="bg-gray-100 rounded-lg p-1 flex items-center">
            <button
              onClick={handleProviderToggle}
              disabled={!isNativeSupported}
              className={`
                flex items-center px-4 py-2 rounded-md text-sm font-medium transition-all duration-200
                ${provider === 'native' 
                  ? 'bg-white text-blue-600 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-800'
                }
                ${!isNativeSupported ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              <span className="mr-2">🎤 Native</span>
              {isNativeSupported ? (
                provider === 'native' ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />
              ) : (
                <span className="text-xs">(N/A)</span>
              )}
            </button>
            
            <button
              onClick={handleProviderToggle}
              className={`
                flex items-center px-4 py-2 rounded-md text-sm font-medium transition-all duration-200
                ${provider === 'whisper' 
                  ? 'bg-white text-green-600 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-800'
                }
              `}
            >
              <span className="mr-2">🤖 Whisper</span>
              {provider === 'whisper' ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Provider Info */}
        <div className="text-center mb-6">
          <div className="bg-gray-50 rounded-lg p-3">
            <h3 className="font-semibold text-gray-800">{providerInfo.name}</h3>
            <p className="text-sm text-gray-600">{providerInfo.description}</p>
          </div>
        </div>



        {/* Speech Recognition Components */}
        <div className="mb-6">
          <NativeSpeechRecognition
            isActive={provider === 'native'}
            onTranscriptionComplete={handleTranscriptionComplete}
            onError={handleError}
          />
          
          <WhisperRecognition
            isActive={provider === 'whisper'}
            onTranscriptionComplete={handleTranscriptionComplete}
            onError={handleError}
          />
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
                onClick={handleClearTranscription}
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
            <h4 className="font-semibold text-gray-800 mb-2">How to use:</h4>
            <div className="text-gray-600 text-sm space-y-1">
              {provider === 'native' ? (
                <div>
                  <p>🎤 <strong>Instant Voice:</strong> Click and speak naturally</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Works offline, stops automatically when you finish
                  </p>
                </div>
              ) : (
                <div>
                  <p>🤖 <strong>AI Recording:</strong> Click to start/stop recording</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Superior accuracy, requires OpenAI API key
                  </p>
                </div>
              )}
              {provider === 'whisper' && !import.meta.env.VITE_OPENAI_API_KEY && (
                <p className="text-xs text-amber-600 mt-2">
                  <strong>Setup required:</strong> Configure VITE_OPENAI_API_KEY in your .env file
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpeechChat;
