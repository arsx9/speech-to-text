// Chatbot streaming service interface
interface ChatbotServiceProps {
  onResult: (result: string) => void; // Returns success message or error
  onStart?: () => void;
  onEnd?: () => void;
  onAudioStart?: () => void;
  onAudioEnd?: () => void;
  onChunkReceived?: (chunkNumber: number) => void; // New: chunk progress
  onStreamingStart?: () => void; // New: when streaming begins
}

class TextToSpeechService {
  private baseUrl: string;
  private endpoint: string;
  private agentId: string;
  private userId: string;
  private autoPlay: boolean;
  private audioQueue: HTMLAudioElement[] = []; // Queue for chunked audio
  private isPlaying = false;
  private currentAudioIndex = 0;
  private maxRetries = 3;
  private abortController: AbortController | null = null;
  
  // Optimized streaming properties
  private preloadedChunks = new Set<number>(); // Track preloaded chunks
  private streamBuffer = new Uint8Array(0);
  private chunkBoundaryThreshold = 8192; // Larger chunks for smoother playback
  private maxBufferSize = 65536; // Maximum buffer before forced processing

  constructor(props: ChatbotServiceProps) {
    this.props = props;
    this.baseUrl = import.meta.env.VITE_CHATBOT_API_BASE_URL || 'http://127.0.0.1:8000';
    this.endpoint = import.meta.env.VITE_CHATBOT_ENDPOINT || '/api/auth/streaming_audio';
    this.agentId = import.meta.env.VITE_CHATBOT_AGENT_ID || '11';
    this.userId = import.meta.env.VITE_CHATBOT_USER_ID || '11';
    this.autoPlay = import.meta.env.VITE_CHATBOT_AUTO_PLAY === 'true';
  }

  private props: ChatbotServiceProps;

  // Check if chatbot is available (properly configured)
  static isAvailable(): boolean {
    const hasBaseUrl = !!import.meta.env.VITE_CHATBOT_API_BASE_URL;
    const hasRequiredParams = !!import.meta.env.VITE_CHATBOT_AGENT_ID && !!import.meta.env.VITE_CHATBOT_USER_ID;
    return hasBaseUrl && hasRequiredParams;
  }

  // Check if browser supports audio playback
  static isBrowserSupported(): boolean {
    return typeof Audio !== 'undefined';
  }

  // Get configuration info including optimization settings
  getConfiguration() {
    return {
      baseUrl: this.baseUrl,
      endpoint: this.endpoint,
      agentId: this.agentId,
      userId: this.userId,
      autoPlay: this.autoPlay,
      available: TextToSpeechService.isAvailable(),
      browserSupported: TextToSpeechService.isBrowserSupported(),
      optimization: {
        chunkThreshold: this.chunkBoundaryThreshold,
        maxBuffer: this.maxBufferSize,
        preloadedChunks: this.preloadedChunks.size,
        queueLength: this.audioQueue.length
      }
    };
  }

  // Configure optimization settings for different network conditions
  setOptimizationLevel(level: 'minimal' | 'stable' | 'low' | 'medium' | 'high' | 'ultra') {
    switch (level) {
      case 'minimal':
        // Maximum chunk size for absolutely smooth playback - may have slight delay
        this.chunkBoundaryThreshold = 65536; // 64KB - very large chunks
        this.maxBufferSize = 262144; // 256KB - huge buffer
        break;
      case 'stable':
        // Very stable - large chunks for uninterrupted audio
        this.chunkBoundaryThreshold = 32768; // 32KB
        this.maxBufferSize = 196608; // 192KB
        break;
      case 'low':
        // For slow connections - larger chunks, more buffering
        this.chunkBoundaryThreshold = 16384; // 16KB
        this.maxBufferSize = 131072; // 128KB
        break;
      case 'medium':
        // Balanced - default settings
        this.chunkBoundaryThreshold = 8192; // 8KB
        this.maxBufferSize = 65536; // 64KB
        break;
      case 'high':
        // For fast connections - smaller chunks, faster processing
        this.chunkBoundaryThreshold = 4096; // 4KB
        this.maxBufferSize = 32768; // 32KB
        break;
      case 'ultra':
        // Maximum responsiveness - very small chunks
        this.chunkBoundaryThreshold = 2048; // 2KB
        this.maxBufferSize = 16384; // 16KB
        break;
    }
    
    console.log(`Optimization set to ${level}: chunk=${this.chunkBoundaryThreshold}, buffer=${this.maxBufferSize}`);
  }

  // Validate configuration before making API calls
  private validateConfiguration(): boolean {
    if (!TextToSpeechService.isAvailable()) {
      this.props.onResult('ERROR: TTS API not properly configured in environment variables');
      return false;
    }

    if (!TextToSpeechService.isBrowserSupported()) {
      this.props.onResult('ERROR: Browser does not support audio playback');
      return false;
    }

    return true;
  }

  // Main chatbot query method - sends question and plays streaming response
  async askChatbot(question: string): Promise<void> {
    if (!this.validateConfiguration()) {
      return;
    }

    if (!question || !question.trim()) {
      this.props.onResult('ERROR: No question provided for chatbot');
      return;
    }

    try {
      this.props.onStart?.();
      await this.askChatbotWithRetry(question.trim());
    } catch (error) {
      this.props.onResult(this.formatError(error));
      this.props.onEnd?.();
    }
  }

  // Ask chatbot with retry logic
  private async askChatbotWithRetry(question: string): Promise<void> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        await this.streamChatbotResponse(question);
        return;
      } catch (error) {
        if (attempt === this.maxRetries) {
          throw new Error(`Chatbot failed after ${this.maxRetries + 1} attempts: ${error}`);
        }
        
        // Wait before retry with exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
      }
    }
  }

  // Stream chatbot response - handles chunked audio streaming
  private async streamChatbotResponse(question: string): Promise<void> {
    const url = `${this.baseUrl}${this.endpoint}?agent_id=${this.agentId}&user_id=${this.userId}`;
    
    console.log('Chatbot API Call:', { url, question: question.substring(0, 50) + '...' });

    // Clear previous audio queue
    this.clearAudioQueue();
    this.abortController = new AbortController();

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg, audio/mp3, audio/*'
      },
      body: JSON.stringify({ 
        query: question,
        agent_id: this.agentId,
        user_id: this.userId 
      }),
      signal: this.abortController.signal
    });

    if (!response.ok) {
      throw new Error(this.getHTTPErrorMessage(response.status, response.statusText));
    }

    // Check if response is streaming
    const contentType = response.headers.get('content-type');
    console.log('Response content-type:', contentType);

    if (!response.body) {
      throw new Error('No response body received');
    }

    // Handle streaming response
    this.props.onStreamingStart?.();
    await this.processStreamingResponse(response);
    this.props.onResult('SUCCESS: Chatbot response completed');
    this.props.onEnd?.();
  }

  // Process streaming response with optimized buffering
  private async processStreamingResponse(response: Response): Promise<void> {
    const reader = response.body!.getReader();
    let chunkNumber = 0;
    this.streamBuffer = new Uint8Array(0);

    try {
      // Start playback as soon as we have enough buffered
      let hasStartedPlayback = false;

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          // Process any remaining buffer
          if (this.streamBuffer.length > 0) {
            await this.processAudioChunk(this.streamBuffer, chunkNumber++);
          }
          break;
        }

        // Append new data to stream buffer
        const newBuffer = new Uint8Array(this.streamBuffer.length + value.length);
        newBuffer.set(this.streamBuffer);
        newBuffer.set(value, this.streamBuffer.length);
        this.streamBuffer = newBuffer;

        // Process chunks when we have enough data or buffer is getting full
        while (this.streamBuffer.length >= this.chunkBoundaryThreshold || 
               this.streamBuffer.length >= this.maxBufferSize) {
          
          // Extract chunk of optimal size
          const chunkSize = Math.min(this.chunkBoundaryThreshold, this.streamBuffer.length);
          const chunkData = this.streamBuffer.slice(0, chunkSize);
          this.streamBuffer = this.streamBuffer.slice(chunkSize);

          // Process chunk with preloading
          await this.processAudioChunkOptimized(chunkData, chunkNumber++);

          // Start playback after enough chunks are buffered for smooth flow
          const minChunksForPlayback = this.chunkBoundaryThreshold > 32768 ? 1 : 2; // Fewer chunks needed for large chunk sizes
          if (!hasStartedPlayback && chunkNumber >= minChunksForPlayback) {
            hasStartedPlayback = true;
            this.startOptimizedPlayback();
          }
        }
      }

      // Start playback if we haven't already (for shorter responses)
      if (!hasStartedPlayback && this.audioQueue.length > 0) {
        this.startOptimizedPlayback();
      }

    } catch (error) {
      console.error('Error processing streaming response:', error);
      throw error;
    } finally {
      reader.releaseLock();
    }
  }

  // Process individual audio chunk (legacy method - keeping for compatibility)
  private async processAudioChunk(chunkData: Uint8Array, chunkNumber: number): Promise<void> {
    await this.processAudioChunkOptimized(chunkData, chunkNumber);
  }

  // Optimized chunk processing with preloading
  private async processAudioChunkOptimized(chunkData: Uint8Array, chunkNumber: number): Promise<void> {
    try {
      // Convert chunk to audio blob
      const audioBlob = new Blob([chunkData], { type: 'audio/mpeg' });
      
      if (audioBlob.size === 0) {
        console.warn(`Received empty audio chunk ${chunkNumber}`);
        return;
      }

      // Create audio element for this chunk
      const audio = new Audio();
      const audioUrl = URL.createObjectURL(audioBlob);
      audio.src = audioUrl;
      
      // Critical: Preload the audio to minimize playback delay
      audio.preload = 'auto';
      audio.load();

      // Wait for audio to be ready for immediate playback with enhanced timeout
      await new Promise<void>((resolve) => {
        const timeoutDuration = this.chunkBoundaryThreshold > 32768 ? 10000 : 5000; // Longer timeout for larger chunks
        const timeoutId = setTimeout(() => {
          console.warn(`Chunk ${chunkNumber} preload timeout after ${timeoutDuration}ms`);
          // Don't reject - continue with partial preload
          this.preloadedChunks.add(chunkNumber);
          resolve();
        }, timeoutDuration);

        // Multiple readiness checks for more reliable preloading
        const checkReadiness = () => {
          if (audio.readyState >= 3) { // HAVE_FUTURE_DATA or better
            clearTimeout(timeoutId);
            this.preloadedChunks.add(chunkNumber);
            resolve();
          }
        };

        audio.oncanplay = checkReadiness;
        audio.oncanplaythrough = checkReadiness;
        audio.onloadeddata = checkReadiness;

        audio.onerror = () => {
          clearTimeout(timeoutId);
          console.warn(`Chunk ${chunkNumber} preload failed - continuing anyway`);
          // Don't reject - continue with failed chunk
          resolve();
        };

        // Check immediately in case it's already ready
        if (audio.readyState >= 3) {
          clearTimeout(timeoutId);
          this.preloadedChunks.add(chunkNumber);
          resolve();
        }
      });
      
      // Add to queue
      this.audioQueue.push(audio);
      
      // Notify about chunk received
      this.props.onChunkReceived?.(chunkNumber);
      
      console.log(`Preloaded audio chunk ${chunkNumber}, size: ${audioBlob.size} bytes`);
      
    } catch (error) {
      console.error(`Error processing audio chunk ${chunkNumber}:`, error);
      // Don't throw - continue with other chunks
    }
  }

  // Start optimized playback with minimal gaps
  private async startOptimizedPlayback(): Promise<void> {
    if (this.audioQueue.length === 0) {
      console.warn('No audio chunks to play');
      return;
    }

    this.isPlaying = true;
    this.currentAudioIndex = 0;
    this.props.onAudioStart?.();

    console.log(`Starting optimized playback of ${this.audioQueue.length} audio chunks`);
    
    await this.playNextChunkOptimized();
  }



  // Optimized chunk player with minimal gaps
  private async playNextChunkOptimized(): Promise<void> {
    if (this.currentAudioIndex >= this.audioQueue.length || !this.isPlaying) {
      // All chunks played or stopped
      this.isPlaying = false;
      this.props.onAudioEnd?.();
      console.log('All audio chunks completed');
      return;
    }

    const currentAudio = this.audioQueue[this.currentAudioIndex];
    const chunkIndex = this.currentAudioIndex;
    
    return new Promise((resolve, reject) => {
      // Preload next chunk while current is playing
      if (chunkIndex + 1 < this.audioQueue.length) {
        const nextAudio = this.audioQueue[chunkIndex + 1];
        if (!this.preloadedChunks.has(chunkIndex + 1)) {
          nextAudio.load(); // Start loading next chunk
        }
      }

      // Enhanced timing for ultra-smooth transition
      currentAudio.ontimeupdate = () => {
        // Prepare next chunk much earlier for smoother transition
        const preparationBuffer = this.chunkBoundaryThreshold > 32768 ? 0.5 : 0.2; // Larger buffer for big chunks
        if (currentAudio.duration - currentAudio.currentTime < preparationBuffer) {
          if (chunkIndex + 1 < this.audioQueue.length) {
            const nextAudio = this.audioQueue[chunkIndex + 1];
            // Ensure next audio is fully ready
            nextAudio.currentTime = 0;
            if (nextAudio.readyState < 3) {
              nextAudio.load(); // Force reload if not ready
            }
          }
        }
      };

      currentAudio.onended = () => {
        console.log(`Chunk ${chunkIndex + 1} completed seamlessly`);
        URL.revokeObjectURL(currentAudio.src);
        this.currentAudioIndex++;
        
        // For maximum smoothness: immediate continuation for large chunks, micro-delay for small chunks
        if (this.chunkBoundaryThreshold > 32768) {
          // Large chunks: immediate continuation
          this.playNextChunkOptimized().then(resolve).catch(reject);
        } else {
          // Small chunks: micro-delay to prevent audio stuttering
          setTimeout(() => {
            this.playNextChunkOptimized().then(resolve).catch(reject);
          }, 1); // Minimal 1ms delay
        }
      };

      currentAudio.onerror = (error) => {
        console.error(`Error playing chunk ${chunkIndex + 1}:`, error);
        URL.revokeObjectURL(currentAudio.src);
        this.currentAudioIndex++;
        
        // Continue with next chunk even if one fails
        this.playNextChunkOptimized().then(resolve).catch(reject);
      };

      // Start playing this chunk immediately (should be preloaded)
      const playPromise = currentAudio.play();
      
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log(`Playing chunk ${chunkIndex + 1}/${this.audioQueue.length} (optimized)`);
          })
          .catch((error) => {
            console.error(`Failed to start chunk ${chunkIndex + 1}:`, error);
            URL.revokeObjectURL(currentAudio.src);
            this.currentAudioIndex++;
            this.playNextChunkOptimized().then(resolve).catch(reject);
          });
      }
    });
  }



  // Stop all audio playback and clear queue
  stopCurrentAudio(): void {
    this.isPlaying = false;
    
    // Stop current chunk if playing
    if (this.currentAudioIndex < this.audioQueue.length) {
      const currentAudio = this.audioQueue[this.currentAudioIndex];
      if (currentAudio && !currentAudio.paused) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
    }

    // Abort any ongoing stream
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.clearAudioQueue();
    this.props.onAudioEnd?.();
  }

  // Clear audio queue and release resources
  private clearAudioQueue(): void {
    // Clean up all audio URLs to prevent memory leaks
    this.audioQueue.forEach(audio => {
      if (audio.src) {
        URL.revokeObjectURL(audio.src);
      }
    });
    
    this.audioQueue = [];
    this.currentAudioIndex = 0;
    this.preloadedChunks.clear();
    this.streamBuffer = new Uint8Array(0);
  }

  // Check if audio is currently playing
  isCurrentlyPlaying(): boolean {
    return this.isPlaying;
  }

  // Get current playback progress
  getPlaybackProgress(): { current: number; total: number } {
    return {
      current: this.currentAudioIndex + 1,
      total: this.audioQueue.length
    };
  }

  // Format HTTP error messages
  private getHTTPErrorMessage(status: number, statusText: string): string {
    switch (status) {
      case 404:
        return 'Chatbot API endpoint not found - check VITE_CHATBOT_ENDPOINT configuration';
      case 401:
        return 'Chatbot API authentication failed - check agent_id and user_id';
      case 403:
        return 'Chatbot API access forbidden - check permissions';
      case 500:
        return 'Chatbot API server error - please try again later';
      case 503:
        return 'Chatbot API service unavailable - server may be down';
      default:
        return `Chatbot API error ${status}: ${statusText}`;
    }
  }

  // Format error messages for consistent display
  private formatError(error: unknown): string {
    if (error instanceof Error) {
      // Abort errors (user stopped)
      if (error.name === 'AbortError') {
        return 'ERROR: Chatbot request was cancelled';
      }
      
      // Network/fetch errors
      if (error.message.includes('fetch') || error.name === 'TypeError') {
        return 'ERROR: Cannot connect to Chatbot API - check if server is running and VITE_CHATBOT_API_BASE_URL is correct';
      }
      
      // Audio playback errors
      if (error.message.includes('Audio') || error.message.includes('playback')) {
        return `ERROR: ${error.message} - check browser audio permissions`;
      }

      // HTTP errors
      if (error.message.includes('Chatbot API')) {
        return `ERROR: ${error.message}`;
      }
      
      return `ERROR: Chatbot request failed - ${error.message}`;
    }
    
    return 'ERROR: Unknown chatbot error occurred';
  }

  // Cleanup method
  cleanup(): void {
    this.stopCurrentAudio();
    this.clearAudioQueue();
    
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }
}

export default TextToSpeechService;
