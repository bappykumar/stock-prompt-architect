
export interface PromptOptions {
  subject: string;
  characterBackground: string;
  useCase: string;
  visualType: string;
  format: string;
  environment: string;
  lighting: string;
  framing: string;
  cameraAngle: string;
  subjectPosition: string;
  shadowStyle: string;
  mockup: string;
  visual3DStyle: string;
  materialStyle: string;
  qualityCamera: string;
  quantity: number;
  smartRefinementText: string;
  isFromImageReference?: boolean;
  extraContext?: string;
  useCalendar: boolean;
  calendarMonth: string;
  calendarEvent: string;
  conceptFocus?: string;
  authenticity?: string;
  interaction?: string;
  targetMarket?: string;
  imageMedium?: string;
  ageRange?: string;
  colorMood?: string;
  model: string;
  activeFields: Record<string, boolean>;
  lockedFields: Record<string, boolean>;
  lockedPools?: Record<string, string[]>;
  productPreservation?: boolean;
  preservationType?: 'product' | 'human';
}

export interface GeneratedPrompt {
  id: string;
  text: string;
  copied: boolean;
  isMasterClone?: boolean;
}

export interface PromptBatch {
  id: string;
  timestamp: number;
  prompts: GeneratedPrompt[];
  sourceImage?: string;
}

export interface HistoricalPrompt {
  text: string;
}

export interface ApiKeyRecord {
  id: string;
  provider: 'gemini' | 'groq' | 'mistral' | 'openrouter';
  key: string;
  status: 'untested' | 'valid' | 'invalid' | 'testing';
  addedAt: number;
  errorMessage?: string;
}

export type PdfBriefIdeaStatus = 'pending' | 'analyzed' | 'generated';

export interface PdfBriefIdea {
  id: string;
  title: string;
  keyword: string;
  mediumHint: 'Photography' | '3D & CGI' | 'Art & Illustration';
  srDescription: string;
  status: PdfBriefIdeaStatus;
}