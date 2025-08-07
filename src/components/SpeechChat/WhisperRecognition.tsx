// Simplified interface - only returns string results
interface WhisperSpeechProps {
  onResult: (result: string) => void; // Returns either transcript or error message
  onStart?: () => void;
  onEnd?: () => void;
  onRecordingStart?: () => void;
  onRecordingStop?: () => void;
}

class WhisperRecognition {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private isRecording = false;
  private isProcessing = false;

  private props: WhisperSpeechProps;

  constructor(props: WhisperSpeechProps) {
    this.props = props;
  }

  // Check if Whisper is available (API key configured)
  static isAvailable(): boolean {
    return !!import.meta.env.VITE_OPENAI_API_KEY;
  }

  // Check if currently recording
  isCurrentlyRecording(): boolean {
    return this.isRecording;
  }

  // Check if currently processing
  isCurrentlyProcessing(): boolean {
    return this.isProcessing;
  }

  // Start recording
  async start(): Promise<void> {
    if (!WhisperRecognition.isAvailable()) {
      this.props.onResult('ERROR: OpenAI API key not configured. Please add VITE_OPENAI_API_KEY to your .env file.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      this.audioChunks = [];
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };
      
      this.mediaRecorder.onstop = () => {
        this.transcribeWithWhisper();
        stream.getTracks().forEach(track => track.stop());
      };
      
      this.mediaRecorder.start();
      this.isRecording = true;
      this.props.onStart?.();
      this.props.onRecordingStart?.();
    } catch (error) {
      console.error('Error accessing microphone:', error);
      this.props.onResult('ERROR: Could not access microphone. Please check permissions.');
    }
  }

  // Stop recording
  stop(): void {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      this.isProcessing = true;
      this.props.onRecordingStop?.();
    }
  }

  // Private method to transcribe with Whisper API
  private async transcribeWithWhisper(): Promise<void> {
    const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
    
    if (!apiKey) {
      this.isProcessing = false;
      this.props.onResult('ERROR: OpenAI API key not configured. Please add VITE_OPENAI_API_KEY to your .env file.');
      this.props.onEnd?.();
      return;
    }

    try {
      const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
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
      this.props.onResult(result.text); // Return successful transcript
    } catch (error) {
      console.error('Whisper API Error:', error);
      this.props.onResult(`ERROR: Transcription failed - ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      this.isProcessing = false;
      this.props.onEnd?.();
    }
  }
}

export default WhisperRecognition;
