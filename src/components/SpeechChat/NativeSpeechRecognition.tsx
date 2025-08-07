// Simplified interface - only returns string results
interface NativeSpeechProps {
  onResult: (result: string) => void; // Returns either transcript or error message
  onStart?: () => void;
  onEnd?: () => void;
}

class NativeSpeechRecognition {
  private recognition: any = null;
  private isSupported: boolean = false;

  private props: NativeSpeechProps;

  constructor(props: NativeSpeechProps) {
    this.props = props;
    this.isSupported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  }

  // Check if native speech recognition is supported
  static isSupported(): boolean {
    return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  }

  // Start speech recognition
  start(): void {
    if (!this.isSupported) {
      this.props.onResult('ERROR: Native speech recognition is not supported in this browser.');
      return;
    }

    try {
      this.recognition = new window.webkitSpeechRecognition();
      this.recognition.lang = 'en-US';
      this.recognition.continuous = false;
      this.recognition.interimResults = false;

      this.recognition.onstart = () => {
        this.props.onStart?.();
      };

      this.recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        this.props.onResult(transcript); // Return successful transcript
        this.props.onEnd?.();
      };

      this.recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        this.props.onResult(`ERROR: Speech recognition failed - ${event.error}`);
        this.props.onEnd?.();
      };

      this.recognition.onend = () => {
        this.props.onEnd?.();
      };

      this.recognition.start();
    } catch (error) {
      this.props.onResult(`ERROR: Failed to start speech recognition - ${error}`);
      this.props.onEnd?.();
    }
  }

  // Stop speech recognition
  stop(): void {
    if (this.recognition) {
      this.recognition.stop();
    }
  }
}

export default NativeSpeechRecognition;
