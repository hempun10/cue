export interface DocumentPiPWindow extends Window {
  document: Document;
}

export interface CueNativeEventPayload {
  type: "transcript" | "screen" | "status" | "error";
  text?: string;
  isFinal?: boolean;
  dataUrl?: string;
  status?: string;
  message?: string;
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (opts?: { width?: number; height?: number }) => Promise<DocumentPiPWindow>;
      window: DocumentPiPWindow | null;
    };
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
    webkitAudioContext?: typeof AudioContext;
    __CUE_NATIVE__?: {
      version: string;
      platform: string;
    };
    webkit?: {
      messageHandlers?: {
        cueNative?: {
          postMessage: (msg: Record<string, unknown>) => void;
        };
      };
    };
    __cueNativeEvent?: (payload: CueNativeEventPayload) => void;
  }
}
