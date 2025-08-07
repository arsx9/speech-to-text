import { useState, useRef } from 'react';
import { Radio, Square, Loader, AlertCircle } from 'lucide-react';

// Local interface definition to avoid import issues
interface SpeechRecognitionProps {
  onTranscriptionComplete: (text: string) => void;
  onError: (error: string) => void;
  isActive: boolean;
}

const WhisperRecognition: React.FC<SpeechRecognitionProps> = ({ 
  onTranscriptionComplete, 
  onError, 
  isActive
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Check if API key is configured
  const isApiKeyConfigured = !!import.meta.env.VITE_OPENAI_API_KEY;

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      audioChunksRef.current = [];
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        transcribeWithWhisper();
        stream.getTracks().forEach(track => track.stop());
      };
      
      mediaRecorder.start();
      setIsRecording(true);
      onError(''); // Clear any previous errors
    } catch (error) {
      console.error('Error accessing microphone:', error);
      onError('Could not access microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsProcessing(true);
    }
  };

  const transcribeWithWhisper = async () => {
    const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
    
    if (!apiKey) {
      setIsProcessing(false);
      onError('OpenAI API key not configured. Please add VITE_OPENAI_API_KEY to your .env file.');
      return;
    }

    try {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');
      formData.append('model', 'whisper-1');
      formData.append('language', 'en');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`API Error: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      onTranscriptionComplete(result.text);
      onError('');
    } catch (error) {
      console.error('Whisper API Error:', error);
      onError(`Transcription failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleButtonClick = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  if (!isActive) return null;

  return (
    <div className="flex flex-col items-center space-y-4">
      {/* API Key Configuration Warning */}
      {!isApiKeyConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 w-full max-w-md">
          <div className="flex items-start">
            <AlertCircle className="h-5 w-5 text-amber-600 mr-2 mt-0.5 flex-shrink-0" />
            <div>
              <h4 className="text-sm font-semibold text-amber-800 mb-1">
                API Key Required
              </h4>
              <p className="text-xs text-amber-700 mb-2">
                Whisper transcription requires an OpenAI API key.
              </p>
              <div className="text-xs text-amber-700 space-y-1">
                <p>1. Create a <code className="bg-amber-100 px-1 rounded">.env</code> file in your project root</p>
                <p>2. Add: <code className="bg-amber-100 px-1 rounded">VITE_OPENAI_API_KEY=your_key_here</code></p>
                <p>3. Get your key from: <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="underline hover:text-amber-800">OpenAI Platform</a></p>
              </div>
            </div>
          </div>
        </div>
      )}
      <button
        onClick={handleButtonClick}
        disabled={isProcessing}
        className={`
          relative p-6 rounded-full transition-all duration-300 transform hover:scale-105 shadow-lg
          ${isRecording 
            ? 'bg-red-500 hover:bg-red-600' 
            : isProcessing 
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-green-500 hover:bg-green-600'
          }
        `}
        title={isRecording ? "Click to stop recording" : "Click to start recording for Whisper transcription"}
      >
        {isProcessing ? (
          <Loader className="h-8 w-8 text-white animate-spin" />
        ) : isRecording ? (
          <Square className="h-8 w-8 text-white" />
        ) : (
          <Radio className="h-8 w-8 text-white" />
        )}
        
        {isRecording && (
          <div className="absolute inset-0 rounded-full bg-red-400 opacity-50 animate-ping"></div>
        )}
      </button>

      <div className="text-center">
        {isRecording ? (
          <p className="text-red-500 font-medium flex items-center justify-center">
            <Radio className="h-4 w-4 mr-2" />
            Recording... Click stop when done
          </p>
        ) : isProcessing ? (
          <p className="text-blue-500 font-medium flex items-center justify-center">
            <Loader className="h-4 w-4 mr-2 animate-spin" />
            Processing with Whisper API...
          </p>
        ) : (
          <p className="text-gray-500">
            Ready for high-accuracy recording
          </p>
        )}
      </div>
    </div>
  );
};

export default WhisperRecognition;
