import { useState, useEffect } from 'react';
import { Mic, MicOff, Loader } from 'lucide-react';

// Local interface definition to avoid import issues
interface SpeechRecognitionProps {
  onTranscriptionComplete: (text: string) => void;
  onError: (error: string) => void;
  isActive: boolean;
}

const NativeSpeechRecognition: React.FC<SpeechRecognitionProps> = ({ 
  onTranscriptionComplete, 
  onError, 
  isActive 
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    const checkSupport = () => {
      const supported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
      setIsSupported(supported);
      if (!supported) {
        onError('Native speech recognition is not supported in this browser.');
      }
    };
    checkSupport();
  }, [onError]);

  const startListening = () => {
    if (!isSupported) {
      onError('Speech recognition not supported in this browser.');
      return;
    }

    setIsListening(true);
    onError(''); // Clear any previous errors

    const recognition = new window.webkitSpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      onTranscriptionComplete(transcript);
      setIsListening(false);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      onError(`Speech recognition error: ${event.error}. Please try again.`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  if (!isActive) return null;

  return (
    <div className="flex flex-col items-center space-y-4">
      <button
        onClick={startListening}
        disabled={isListening || !isSupported}
        className={`
          relative p-6 rounded-full transition-all duration-300 transform hover:scale-105
          ${isListening 
            ? 'bg-red-500 cursor-not-allowed' 
            : isSupported 
              ? 'bg-blue-500 hover:bg-blue-600 shadow-lg'
              : 'bg-gray-400 cursor-not-allowed'
          }
        `}
        title={isSupported ? "Click to start voice input" : "Speech recognition not supported"}
      >
        {isListening ? (
          <Loader className="h-8 w-8 text-white animate-spin" />
        ) : isSupported ? (
          <Mic className="h-8 w-8 text-white" />
        ) : (
          <MicOff className="h-8 w-8 text-white" />
        )}
        
        {isListening && (
          <div className="absolute inset-0 rounded-full bg-red-400 opacity-50 animate-ping"></div>
        )}
      </button>

      <div className="text-center">
        {isListening ? (
          <p className="text-red-500 font-medium flex items-center justify-center">
            <MicOff className="h-4 w-4 mr-2" />
            Listening... Speak now
          </p>
        ) : isSupported ? (
          <p className="text-gray-500">
            Ready for instant voice input
          </p>
        ) : (
          <p className="text-gray-500">
            Not supported in this browser
          </p>
        )}
      </div>
    </div>
  );
};

export default NativeSpeechRecognition;
