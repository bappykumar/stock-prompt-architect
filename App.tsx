import { RunArchitectButton } from "./components/RunArchitectButton";
import { QuantumOrbitalCore } from "./components/QuantumOrbitalCore";
import { ApiKeyVaultModal } from "./components/ApiKeyVaultModal";
import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { 
  Sparkles, Check, Copy, ChevronDown, Loader2, 
  ShieldCheck, Command, Trash2, 
  ExternalLink, Zap, Clock, 
  Globe, Shield, Terminal, Calendar, 
  Layers, Camera, Box, Maximize, User, Moon, Sun,
  Layout, Fingerprint, Focus, Settings2, Download, MessageSquareCode, Send, AlertCircle, X, Cpu, Paintbrush,
  ChevronUp, Key, Lock, Unlock, Info, Settings, ToggleLeft, ToggleRight, Activity, Power, Video, Target, Lightbulb, Search, Shuffle, Image, Type, RefreshCw, ListX, PanelLeftClose, PanelLeftOpen, Upload,
  LayoutList, Columns2, UnfoldVertical, FoldVertical, SlidersHorizontal, LayoutGrid, Rows3,
  CircleDot, Grid3X3, RotateCcw, FileUp, FileDown, Database, AlertTriangle, PackageCheck, ScanFace, UserCheck, Star, FileText, Plus
} from 'lucide-react';
import { PromptOptions, GeneratedPrompt, PromptBatch, HistoricalPrompt, ApiKeyRecord, PdfBriefIdea } from './types';
import { generateStockPrompts, testApiKey, analyzeReferenceAndSuggestSettings, extractPdfBriefIdeas, formatApiErrorMessage, stripColorDescriptors, stripBiometricDescriptors } from './services/geminiService';
import { extractContentFromPdfFile, type ExtractedPdfContent } from './services/pdfBriefService';
import { QUICK_START_PRESETS } from './presets';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import firebaseConfig from './firebase-applet-config.json';
import {
  ensureUserProfile,
  subscribeUserPrompts,
  savePromptBatchesToCloud,
  markPromptCopiedInCloud,
  markAllPromptsCopiedInCloud,
  deletePromptsFromCloud,
  subscribeUserApiKeys,
  saveApiKeysToCloud,
  updateApiKeyStatusInCloud,
  deleteApiKeysFromCloud,
  subscribeWorkspaceSettings,
  saveWorkspaceSettingsToCloud,
  sanitizeFirestoreId,
} from './services/promptCloudService';
import { AuthAccountMenu } from './components/AuthAccountMenu';

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const fileToBase64 = (file: File): Promise<{data: string, mimeType: string}> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const MAX_WIDTH = 768;
        const MAX_HEIGHT = 768;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64 = reader.result as string;
          return resolve({data: base64.split(',')[1], mimeType: file.type});
        }
        
        // Fill pure white before drawing so transparent PNG cutouts don't turn black in JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        resolve({data: dataUrl.split(',')[1], mimeType: 'image/jpeg'});
      };
      img.onerror = () => {
        const base64 = reader.result as string;
        resolve({data: base64.split(',')[1], mimeType: file.type});
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = error => reject(error);
  });
};

const EVENTS_BY_MONTH: Record<string, string[]> = {
  "January": ["New Year", "Chinese New Year", "Fitness & Goals", "Winter Season", "None"],
  "February": ["Valentine’s Day", "Leadership & Career", "Black History Month", "None"],
  "March": ["Ramadan", "International Women’s Day", "Spring Season", "Holi Festival", "None"],
  "April": ["Eid-ul-Fitr", "Easter", "Earth Day", "Spring Blooms", "None"],
  "May": ["Mother’s Day", "Mental Health Awareness", "Wellness & Yoga", "None"],
  "June": ["Eid-ul-Adha", "Pride Month", "Summer Solstice", "Father’s Day", "None"],
  "July": ["Summer Vacation", "Beach & Tropical", "Independence Day", "None"],
  "August": ["Back to School", "Adventure & Travel", "International Youth Day", "None"],
  "September": ["Autumn / Fall", "Fashion & Lifestyle", "Education & Tech", "None"],
  "October": ["Diwali", "Halloween", "Breast Cancer Awareness", "Cyber Security", "None"],
  "November": ["Black Friday / Sales", "Thanksgiving", "Cyber Monday", "Winter Prep", "None"],
  "December": ["Christmas", "Hanukkah", "New Year’s Eve", "Winter Holidays", "None"]
};

// Function to return a guaranteed fresh copy of default settings
const getFreshDefaultOptions = (): PromptOptions => ({
  subject: 'Default / Auto',
  characterBackground: 'Default / Auto',
  useCase: 'Stock image',
  visualType: 'Default / Auto',
  format: 'Realistic photo',
  environment: 'Default / Auto',
  lighting: 'Default / Auto',
  framing: 'Default / Auto',
  cameraAngle: 'Default / Auto',
  subjectPosition: 'Default / Auto',
  shadowStyle: 'Default / Auto',
  mockup: 'No mockup',
  visual3DStyle: 'Smooth & rounded',
  materialStyle: 'Default / Auto',
  conceptFocus: 'Default / Auto',
  authenticity: 'Default / Auto',
  interaction: 'Default / Auto',
  targetMarket: 'Default / Auto',
  imageMedium: 'Default / Auto',
  ageRange: 'Default / Auto',
  colorMood: 'Default / Auto',
  qualityCamera: 'Default / Auto',
  quantity: 3,
  smartRefinementText: '',
  extraContext: '',
  useCalendar: false,
  calendarMonth: MONTHS[new Date().getMonth()],
  calendarEvent: 'None',
  model: 'gemini-2.5-flash',
  activeFields: {
    subject: true,
    characterBackground: true,
    visualType: true,
    imageMedium: true,
    environment: true,
    lighting: true,
    framing: true,
    cameraAngle: true,
    subjectPosition: true,
    shadowStyle: true,
    materialStyle: true,
    visual3DStyle: true,
    qualityCamera: true,
    conceptFocus: true,
    authenticity: true,
    interaction: true,
    targetMarket: true,
    ageRange: true,
    colorMood: true,
    smartRefinement: false
  },
  lockedFields: {},
  lockedPools: {},
  productPreservation: false,
  preservationType: 'product'
});

const DEFAULT_OPTIONS = getFreshDefaultOptions();

const safeLocalStorage = {
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn(`localStorage.getItem failed for key "${key}":`, e);
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`localStorage.setItem failed for key "${key}":`, e);
    }
  },
  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn(`localStorage.removeItem failed for key "${key}":`, e);
    }
  },
  clear(): void {
    try {
      localStorage.clear();
    } catch (e) {
      console.warn('localStorage.clear failed:', e);
    }
  }
};

const OPTIONS = {
  subject: [
    { value: 'Default / Auto', label: 'Default / Auto' },

    // --- Human – Single Person ---
    { value: 'Business professional', label: 'Business Professional' },
    { value: 'Casual person', label: 'Casual Person' },
    { value: 'Creative person', label: 'Creative Person' },
    { value: 'Student / Academic', label: 'Student / Academic' },
    { value: 'Senior citizen', label: 'Senior Citizen' },
    { value: 'Fitness enthusiast', label: 'Fitness Enthusiast' },
    { value: 'Tech developer', label: 'Tech Developer' },
    { value: 'Content Creator / Influencer', label: 'Content Creator / Influencer' },
    { value: 'Teenager / Gen Z', label: 'Young Person / Gen Z' },
    { value: 'Baby / Toddler', label: 'Baby / Toddler' },
    { value: 'E-commerce Fashion Model', label: 'E-commerce Fashion Model' },

    // --- Human – Multiple People ---
    { value: 'Romantic Couple', label: 'Romantic Couple' },
    { value: 'Group of Friends', label: 'Group of Friends' },
    { value: 'Business Team', label: 'Business Team' },
    { value: 'Parent & Child', label: 'Parent & Child' },
    { value: 'Family group', label: 'Family Group' },
    { value: 'Doctor / Medical Team', label: 'Doctor / Medical Team' },

    // --- Profession / Role-Based Humans ---
    { value: 'Healthcare professional', label: 'Healthcare Professional' },
    { value: 'Caregiver / Home Nurse', label: 'Caregiver / Home Nurse' },
    { value: 'Chef / Kitchen Staff', label: 'Chef / Kitchen Staff' },
    { value: 'Teacher / Educator', label: 'Teacher / Educator' },
    { value: 'Scientist / Researcher', label: 'Scientist / Researcher' },
    { value: 'Construction Worker', label: 'Construction Worker' },
    { value: 'Delivery Person / Logistics', label: 'Delivery Person / Logistics' },
    { value: 'Retail Worker / Shop Staff', label: 'Retail Worker / Shop Staff' },
    { value: 'Manual Laborer / Factory Worker', label: 'Manual Laborer / Factory Worker' },

    // --- Animals & Wildlife ---
    { value: 'Domestic Pet (Cat, Dog, etc.)', label: 'Domestic Pet (Cat, Dog)' },
    { value: 'Wild Animal / Bird', label: 'Wild Animal / Bird' },
    // --- Non-Human Content ---
    { value: 'Still life / Food & Drink', label: 'Still life / Food & Drink' },
    { value: 'No person (product)', label: 'Product / Object Only' },
    { value: 'Isolated Object (PNG Ready)', label: 'Isolated Object (PNG Ready)' },
    { value: 'Abstract Shape / Graphic Element', label: 'Abstract Shape / Graphic Element' },
    { value: 'Icon / Logo Concept', label: 'Icon / Logo Concept' },
    { value: 'Background / Landscape only', label: 'Background / Landscape Only' }
  ],
  ageRange: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Young Adult (20s-30s)', label: 'Young Adult (20s–30s)' },
    { value: 'Middle-Aged (40s-50s)', label: 'Middle-Aged (40s–50s)' },
    { value: 'Senior (60s+)', label: 'Senior (60+)' },
    { value: 'Young Teen (13-17, school context only)', label: 'Teen / School Age' }
  ],
  characterBackground: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Global / Neutral (Inclusive Casting)', label: 'Global / Neutral' },
    { value: 'South Asian', label: 'South Asian' },
    { value: 'East Asian', label: 'East Asian' },
    { value: 'Southeast Asian', label: 'Southeast Asian' },
    { value: 'Middle Eastern / North African', label: 'Middle Eastern / North African' },
    { value: 'African / Black', label: 'African / Black' },
    { value: 'Hispanic / Latin American', label: 'Hispanic / Latin American' },
    { value: 'European / Caucasian', label: 'European / Caucasian' },
    { value: 'North American / Diverse', label: 'North American / Diverse' },
    { value: 'Multiracial / Mixed Heritage', label: 'Multiracial / Mixed Heritage' }
  ],
  conceptFocus: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Emotional Concept', label: 'Emotional Concept' },
    { value: 'Functional / Activity Concept', label: 'Functional / Activity' },
    { value: 'Problem-Solution Concept', label: 'Problem-Solution' },
    { value: 'Aspirational Concept', label: 'Aspirational' },
    { value: 'Wellness / Self-Care Concept', label: 'Wellness / Self-Care' },
    { value: 'Connection / Relationship Concept', label: 'Connection / Relationship' }
  ],
  authenticity: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Candid / Natural', label: 'Candid / Natural' },
    { value: 'Posed / Commercial', label: 'Posed / Commercial' },
    { value: 'Documentary Style', label: 'Documentary Style' }
  ],
  interaction: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Eye Contact', label: 'Eye Contact' },
    { value: 'Side by Side', label: 'Side by Side' },
    { value: 'Support Gesture', label: 'Support Gesture' },
    { value: 'Caring / Comforting', label: 'Caring / Comforting' },
    { value: 'Examining / Consulting', label: 'Examining / Consulting' },
    { value: 'Independent / Reflective', label: 'Independent / Reflective' }
  ],
  targetMarket: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Corporate', label: 'Corporate' },
    { value: 'Startup / Modern', label: 'Startup / Modern' },
    { value: 'Healthcare', label: 'Healthcare' },
    { value: 'Education', label: 'Education' },
    { value: 'Social Awareness', label: 'Social Awareness' },
    { value: 'Wellness / Beauty', label: 'Wellness / Beauty' },
    { value: 'Retail / E-commerce', label: 'Retail / E-commerce' },
    { value: 'Food & Restaurant', label: 'Food & Restaurant' },
    { value: 'Travel / Tourism', label: 'Travel / Tourism' },
    { value: 'Finance / Banking', label: 'Finance / Banking' },
    { value: 'Real Estate', label: 'Real Estate' },
    { value: 'Non-profit / NGO', label: 'Non-profit / NGO' }
  ],
  colorMood: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Warm & Golden', label: 'Warm & Golden' },
    { value: 'Cool & Clinical', label: 'Cool & Clinical' },
    { value: 'Soft Pastel', label: 'Soft Pastel' },
    { value: 'Neutral & Earthy', label: 'Neutral & Earthy' },
    { value: 'Vibrant & Bold', label: 'Vibrant & Bold' },
    { value: 'Moody & Dark', label: 'Moody & Dark' },
    { value: 'Monochromatic', label: 'Monochromatic' }
  ],
  imageMedium: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Photography', label: 'Photography' },
    { value: '3D & CGI', label: '3D & CGI' },
    { value: 'Art & Illustration', label: 'Art & Illustration' }
  ],
  visualType: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    
    { value: 'header_photography', label: '--- Photography ---' },
    { value: 'Standard photo', label: 'Standard Photo' },
    { value: 'Ultra Realistic', label: 'Ultra Realistic' },
    { value: 'Cinematic', label: 'Cinematic' },
    { value: 'Cinematic Film (Kodak Portra)', label: 'Film Photography Style' },
    { value: 'Minimalist Studio Photo', label: 'Minimalist Studio Photo' },
    { value: 'Hyper Detailed', label: 'Hyper Detailed' },
    { value: 'Documentary / Editorial', label: 'Documentary / Editorial' },
    
    { value: 'header_3d', label: '--- 3D & CGI ---' },
    { value: 'Premium 3D Icon', label: 'Premium 3D Icon' },
    { value: '3D Render', label: '3D Render (General)' },
    { value: '3D illustration', label: '3D Illustration' },
    { value: 'Isometric 3D', label: 'Isometric 3D' },
    { value: 'Claymorphism', label: 'Claymorphism' },
    { value: 'Abstract Environmental 3D', label: 'Abstract Environmental 3D' },
    
    { value: 'header_art', label: '--- Art & Illustration ---' },
    { value: 'Anime Style', label: 'Anime Style' },
    { value: 'Oil Painting', label: 'Oil Painting' },
    { value: 'Minimalist Vector', label: 'Minimalist Vector' },
    { value: 'Flat Illustration', label: 'Flat Illustration' },
    { value: 'Flat Line Icon', label: 'Flat Line Icon' },
    { value: 'Paper Cut Art', label: 'Paper Cut Art' },
    { value: 'Line Art', label: 'Line Art / Sketch' }
  ],
  materialStyle: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Realistic', label: 'Realistic' },
    { value: 'Glossy / Shiny', label: 'Glossy / Shiny' },
    { value: 'Metallic / Chrome', label: 'Metallic / Chrome' },
    { value: 'Matte / Soft', label: 'Matte / Soft' },
    { value: 'Clay / Pastel', label: 'Clay / Pastel' }
  ],
  environment: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'White Background', label: 'White Background' },
    { value: 'Solid Color / Studio', label: 'Solid Color / Studio' },
    { value: 'Pitch Black / Void', label: 'Pitch Black / Void' },
    { value: 'Modern Office', label: 'Modern Office' },
    { value: 'Home Interior', label: 'Home Interior' },
    { value: 'Zen Minimalist Room', label: 'Zen Minimalist Room' },
    { value: 'Nature / Outdoor', label: 'Nature / Outdoor' },
    { value: 'City Street', label: 'City Street' },
    { value: 'Hospital / Clinic', label: 'Hospital / Clinic' },
    { value: 'Home Care / Living Room', label: 'Home Care / Living Room' },
    { value: 'Pharmacy / Drugstore', label: 'Pharmacy / Drugstore' },
    { value: 'Cafe / Restaurant', label: 'Cafe / Restaurant' },
    { value: 'Scientific Research Lab', label: 'Scientific Research Lab' },
    { value: 'Classroom / University', label: 'Classroom / University' },
    { value: 'Gym / Fitness Center', label: 'Gym / Fitness Center' },
    { value: 'Retail Store / Shopping Mall', label: 'Retail Store / Shopping Mall' },
    { value: 'Airport / Transit Hub', label: 'Airport / Transit Hub' },
    { value: 'Academic Library / Archive', label: 'Academic Library / Archive' },
    { value: 'Industrial / Factory Floor', label: 'Industrial / Factory Floor' },
    { value: 'Outdoor Market / Bazaar', label: 'Outdoor Market / Bazaar' }
  ],
  qualityCamera: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Ultra Detailed Texture', label: 'Ultra Detailed' },
    { value: 'Natural Background Separation', label: 'Natural Background Separation' },
    { value: 'Professional DSLR Quality', label: 'DSLR Quality' },
    { value: 'Sharp Focus / Macro Detail', label: 'Sharp Focus' }
  ],
  framing: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Portrait', label: 'Portrait' },
    { value: 'Mid shot (waist-up)', label: 'Mid Shot (waist-up)' },
    { value: 'Full shot (full body)', label: 'Full Shot (full body)' },
    { value: 'Close-up / Cropped Action (Faceless)', label: 'Close-up / Cropped Action (Faceless)' }
  ],
  cameraAngle: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Eye Level', label: 'Eye Level' },
    { value: 'Top View / Flat Lay', label: 'Top View / Flat Lay' },
    { value: 'High Angle', label: 'High Angle' },
    { value: 'Low Angle', label: 'Low Angle' },
    { value: 'Bird\'s Eye View', label: 'Bird\'s Eye View' },
    { value: 'Side View', label: 'Side View' }
  ],
  subjectPosition: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Centered', label: 'Centered' },
    { value: 'Left aligned', label: 'Left Aligned' },
    { value: 'Right aligned', label: 'Right Aligned' }
  ],
  lighting: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Natural daylight', label: 'Natural Daylight' },
    { value: 'Soft studio', label: 'Soft Studio' },
    { value: 'Cinematic Lighting', label: 'Cinematic Lighting' },
    { value: 'Professional Studio Lighting', label: 'Studio Lighting' },
    { value: 'Warm indoor', label: 'Warm Indoor' },
    { value: 'Golden hour', label: 'Golden Hour' },
    { value: 'Overcast / Diffused', label: 'Overcast / Diffused' }
  ],
  shadowStyle: [
    { value: 'Default / Auto', label: 'Default / Auto' },
    { value: 'Natural Shadow', label: 'Natural Shadow' },
    { value: 'No Shadow / Flat', label: 'No Shadow / Flat' },
    { value: 'Soft Studio Shadow', label: 'Soft Studio Shadow' },
    { value: 'Strong / Bold Shadow', label: 'Bold Shadow' },
    { value: 'Minimal Base Shadow', label: 'Minimal Base' }
  ],
  model: [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Turbo)', desc: 'Ultra-fast zero-thinking mode. Best for Free Tier limits.', provider: 'gemini' },
    { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Fast)', desc: 'Next-gen fast multimodal reasoning.', provider: 'gemini' },
    { value: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Instant)', desc: 'Instant low-latency generation.', provider: 'gemini' },
    { value: 'gemini-flash-latest', label: 'Gemini Flash (Latest)', desc: 'Auto-adapts to latest stable Gemini Flash.', provider: 'gemini' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', desc: 'Deep complex reasoning. Recommended for Paid tier.', provider: 'gemini' },
    { value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', desc: 'Lightning-fast 300+ tok/s generation via Groq.', provider: 'groq' },
    { value: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant (Groq)', desc: 'Sub-second instant speed & free tier optimized.', provider: 'groq' },
    { value: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout 17B (Groq)', desc: 'Ultra-fast multimodal & text generation.', provider: 'groq' },
    { value: 'mistral-small-latest', label: 'Mistral Small (Fast)', desc: 'High-speed commercial prompt generation.', provider: 'mistral' },
    { value: 'mistral-large-latest', label: 'Mistral Large', desc: 'Top-tier reasoning by Mistral AI.', provider: 'mistral' },
    { value: 'google/gemma-3-27b-it:free', label: 'Gemma 3 27B (Free)', desc: 'Fast free model via OpenRouter.', provider: 'openrouter' },
    { value: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)', desc: 'Free high-intelligence via OpenRouter.', provider: 'openrouter' },
    { value: 'openrouter/free', label: 'Auto OpenRouter (Free)', desc: 'Automatically selects fastest available free model.', provider: 'openrouter' }
  ]
};

const SYSTEM_QUANTITY_OPTIONS = [
  { value: 3, label: '3 Prompts' },
  { value: 5, label: '5 Prompts' }
];

const PERSONAL_QUANTITY_OPTIONS = [
  { value: 1, label: '1 Prompt' },
  { value: 2, label: '2 Prompts' },
  { value: 3, label: '3 Prompts' },
  { value: 5, label: '5 Prompts' },
  { value: 10, label: '10 Prompts' },
  { value: 15, label: '15 Prompts' },
  { value: 20, label: '20 Prompts' },
  { value: 25, label: '25 Prompts' },
  { value: 30, label: '30 Prompts' },
  { value: 35, label: '35 Prompts' },
  { value: 40, label: '40 Prompts' },
  { value: 45, label: '45 Prompts' },
  { value: 50, label: '50 Prompts' },
  { value: 60, label: '60 Prompts' },
  { value: 70, label: '70 Prompts' },
  { value: 75, label: '75 Prompts' },
  { value: 80, label: '80 Prompts' },
  { value: 90, label: '90 Prompts' },
  { value: 100, label: '100 Prompts' }
];

const LOADING_STEPS = [
  "Analyzing Architectural Input...",
  "Applying Stock Style Filters...",
  "Generating Creative Concepts...",
  "Finalizing Prompt Architecture...",
  "Validating Quality Standards..."
];

const CustomDropdown = ({ 
    label, 
    value, 
    options, 
    onChange, 
    icon: Icon,
    disabled = false,
    canToggle = false,
    isActive = true,
    onToggle,
    helperText,
    highlight,
    deemphasize3DMaterials,
    isLocked = false,
    onToggleLock,
    lockedPool = [],
    onUpdateLockedPool
  }: { 
    label: string; 
    value: string | number; 
    options: { value: string | number; label: string }[]; 
    onChange: (val: any) => void; 
    icon?: any;
    disabled?: boolean;
    canToggle?: boolean;
    isActive?: boolean;
    onToggle?: (val: boolean) => void;
    helperText?: string;
    highlight?: boolean;
    deemphasize3DMaterials?: boolean;
    isLocked?: boolean;
    onToggleLock?: (val: boolean) => void;
    lockedPool?: string[];
    onUpdateLockedPool?: (vals: string[], activePick?: string) => void;
  }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const dropdownRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    
    const safeOptions = Array.isArray(options) ? options : [];
    const selectedOption = safeOptions.find(opt => opt.value === value) 
      || (Array.isArray(lockedPool) && lockedPool.length > 0 ? safeOptions.find(opt => String(opt.value) === String(lockedPool[0])) : null)
      || safeOptions[0] 
      || { label: 'Select...', value: '' };
    
    const isInputDisabled = disabled || (canToggle && !isActive);
    const isDefault = value === 'Default / Auto';
    const hasGroups = safeOptions.some(opt => opt.label.startsWith('---'));
    const showSearch = safeOptions.length > 10;

    // Derived active values in locked mode vs normal mode
    const currentSelectedValues: string[] = useMemo(() => {
      if (isLocked) {
        if (Array.isArray(lockedPool) && lockedPool.length > 0) {
          return lockedPool.map(String).filter(v => v && v !== 'Default / Auto');
        }
        return value !== undefined && value !== null && value !== 'Default / Auto' ? [String(value)] : [];
      }
      return value !== undefined && value !== null ? [String(value)] : [];
    }, [isLocked, lockedPool, value]);

    const selectedLabels: string[] = useMemo(() => {
      return currentSelectedValues.map(val => {
        const found = safeOptions.find(opt => String(opt.value) === val);
        return found ? found.label : val;
      });
    }, [currentSelectedValues, safeOptions]);
  
    // Visual Style Badge Logic
    const getVisualStyleBadge = (val: string | number) => {
      if (label !== "Visual Style") return null;
      const opt = safeOptions.find(o => o.value === val);
      if (!opt) return null;
      
      // Find the group this option belongs to
      let currentGroup = "";
      for (const o of safeOptions) {
        if (o.label.startsWith('---')) {
          currentGroup = o.label;
        }
        if (o.value === val) break;
      }
  
      if (currentGroup.includes("Photography")) return <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded ml-2">Photography</span>;
      if (currentGroup.includes("3D & CGI")) return <span className="text-[9px] font-bold uppercase tracking-wider text-purple-500 bg-purple-500/10 px-1.5 py-0.5 rounded ml-2">3D Render</span>;
      if (currentGroup.includes("Art & Illustration")) return <span className="text-[9px] font-bold uppercase tracking-wider text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded ml-2">Illustration</span>;
      return null;
    };
  
    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);
  
    useEffect(() => {
      if (!isOpen) {
        setSearchQuery("");
      } else if (showSearch) {
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
    }, [isOpen, showSearch]);
  
    const filteredOptions = safeOptions.filter(opt => {
      if (!searchQuery) return true;
      return opt.label.toLowerCase().includes(searchQuery.toLowerCase());
    });
  
    return (
      <div className={`w-full relative group ${isOpen ? 'z-[100]' : 'z-auto'}`} ref={dropdownRef}>
        <div className="flex items-center justify-between mb-2 ml-1">
          <div className={`flex items-center gap-2 transition-opacity duration-300 ${isInputDisabled ? 'opacity-50' : 'opacity-100'}`}>
            {Icon && <Icon size={12} className="text-slate-400 dark:text-slate-500" />}
            <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{label}</label>
            {!isDefault && !isInputDisabled && !isLocked && (
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_4px_rgba(59,130,246,0.5)] animate-in fade-in zoom-in duration-300" />
            )}
            {!isOpen && !isDefault && getVisualStyleBadge(value)}
          </div>
          <div className="flex items-center gap-2">
            {onToggleLock && (isActive || isLocked) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextLock = !isLocked;
                  onToggleLock(nextLock);
                  if (nextLock && isActive) {
                    setIsOpen(true);
                  }
                }}
                className={`focus:outline-none transition-all active:scale-95 flex items-center gap-1.5 px-2 py-0.5 rounded-md ${
                  isLocked 
                    ? (isActive
                        ? 'opacity-100 text-amber-600 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 shadow-xs'
                        : 'opacity-80 text-amber-600/80 dark:text-amber-400/80 bg-amber-500/10 border border-dashed border-amber-500/30')
                    : 'opacity-60 hover:opacity-100 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={
                  isLocked
                    ? (isActive ? "Locked setting (click to unlock)" : "Locked but auto-turned OFF (not needed for current subject/mode — click to unlock)")
                    : "Lock setting (enable multiple select pool)"
                }
              >
                {isLocked ? (
                  <>
                    <Lock size={12} className="text-amber-500 drop-shadow-[0_0_2px_rgba(245,158,11,0.5)]" />
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 font-mono leading-none">
                      {currentSelectedValues.length > 0 ? currentSelectedValues.length : '0'}
                    </span>
                  </>
                ) : (
                  <div className="flex items-center gap-1 text-[10px]">
                    <Unlock size={12} />
                  </div>
                )}
              </button>
            )}
            {canToggle && onToggle && (
              <button 
                type="button"
                role="switch"
                aria-checked={isActive}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggle(!isActive);
                }}
                className={`inline-flex items-center shrink-0 w-7 h-4 rounded-full p-[2px] apple-switch-track focus:outline-none cursor-pointer ${
                  isActive 
                    ? 'bg-blue-500/90 dark:bg-blue-500/85' 
                    : 'bg-slate-200/90 dark:bg-white/[0.08] ring-1 ring-inset ring-slate-300/70 dark:ring-white/[0.12]'
                }`}
                title={isActive ? "Disable parameter" : "Enable parameter"}
              >
                <span className={`block w-3 h-3 rounded-full apple-switch-thumb ${
                  isActive
                    ? 'translate-x-3 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                    : 'translate-x-0 bg-white dark:bg-slate-400 shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                }`} />
              </button>
            )}
          </div>
        </div>
        <div className={`relative transition-all duration-300 ${isInputDisabled ? 'opacity-40 grayscale pointer-events-none' : 'opacity-100'}`}>
          <button
            type="button"
            disabled={isInputDisabled}
            onClick={() => setIsOpen(!isOpen)}
            title={isLocked && selectedLabels.length > 1 ? selectedLabels.join(', ') : selectedOption.label}
            className={`w-full flex items-center justify-between bg-white/85 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.08] backdrop-blur-xl backdrop-saturate-[180%] border px-4 py-3 rounded-2xl text-[13px] font-medium text-left transition-all duration-200 outline-none
              ${isOpen ? (isLocked ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-blue-500 ring-2 ring-blue-500/20 shadow-md') : highlight ? 'border-purple-500/50 ring-1 ring-purple-500/20 shadow-[0_0_12px_rgba(168,85,247,0.15)]' : isLocked ? 'border-amber-500/40 dark:border-amber-500/30' : 'border-slate-200/90 dark:border-white/[0.08] shadow-[0_2px_8px_rgba(0,0,0,0.03),inset_0_1px_1px_rgba(255,255,255,0.9)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-slate-300 dark:hover:border-slate-700'}
              ${isDefault && !isLocked ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}
              disabled:cursor-not-allowed`}
          >
            <div className="min-w-0 flex-1 overflow-hidden pr-2">
              {isLocked && currentSelectedValues.length === 0 ? (
                <span className="block text-amber-500/80 italic text-[12px] truncate">
                  Click to select allowed options...
                </span>
              ) : isLocked && selectedLabels.length > 1 ? (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate text-slate-900 dark:text-slate-100 font-medium">
                    {selectedLabels.join(', ')}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/15 border border-amber-500/25 px-1.5 py-0.5 rounded-md leading-none">
                    {selectedLabels.length} Active
                  </span>
                </div>
              ) : (
                <span className="block truncate text-slate-900 dark:text-slate-100 font-medium">
                  {isLocked && selectedLabels.length === 1 ? selectedLabels[0] : selectedOption.label}
                </span>
              )}
            </div>
            <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform duration-300 ${isOpen ? 'rotate-180 text-blue-500' : ''}`} />
          </button>
  
          {helperText && (
            <p className="mt-1.5 ml-1 text-[10px] text-slate-400 dark:text-slate-500 font-medium animate-in fade-in slide-in-from-top-1">{helperText}</p>
          )}
  
          {isOpen && (
            <div className="absolute z-[200] w-full mt-2 bg-white/95 dark:bg-slate-900/85 backdrop-blur-2xl backdrop-saturate-[180%] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.18),inset_0_1px_1px_rgba(255,255,255,0.9)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden animate-in fade-in zoom-in-95 duration-200 origin-top">
              {isLocked ? (
                <div className="px-3.5 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-[11px] text-amber-700 dark:text-amber-300 select-none">
                  <div className="flex items-center gap-1.5 font-semibold min-w-0">
                    <Lock size={11} className="text-amber-500 shrink-0" />
                    <span className="truncate">Multi-Lock Pool</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="whitespace-nowrap text-[10px] font-bold bg-amber-500/20 px-1.5 py-0.5 rounded text-amber-700 dark:text-amber-300 font-mono">
                      {currentSelectedValues.length} active
                    </span>
                    {onToggleLock && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLock(false);
                        }}
                        className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer font-medium whitespace-nowrap"
                      >
                        Single
                      </button>
                    )}
                  </div>
                </div>
              ) : onToggleLock && (
                <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 select-none">
                  <span className="text-[11px] text-slate-400">Single selection</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLock(true);
                    }}
                    className="flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded transition-all cursor-pointer"
                  >
                    <Lock size={10} />
                    <span>Enable Multi-Lock</span>
                  </button>
                </div>
              )}
              {showSearch && (
                <div className="p-2 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
                  <div className="relative">
                    <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search..."
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-2 text-[12px] outline-none focus:border-blue-500 transition-colors text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                </div>
              )}
              <div className="max-h-64 overflow-y-auto custom-scrollbar py-1.5">
                {filteredOptions.length > 0 ? (
                  filteredOptions.map((opt) => {
                    const isHeader = opt.label.startsWith('---');
                    if (isHeader) {
                      return (
                        <div key={opt.value} className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 mt-1 first:mt-0 border-y border-slate-100 dark:border-slate-800/50 first:border-t-0 select-none sticky top-0 z-10 backdrop-blur-sm">
                          {opt.label.replace(/---/g, '').trim()}
                        </div>
                      );
                    }
                    const isDefaultOption = opt.value === 'Default / Auto';
                    const isSelected = isLocked
                      ? (isDefaultOption ? currentSelectedValues.length === 0 : currentSelectedValues.includes(String(opt.value)))
                      : opt.value === value;
                    
                    // Contextual opacity for Material Finish
                    let opacityClass = "opacity-100";
                    if (label === "Material Finish" && !highlight && deemphasize3DMaterials) {
                       const is3DMaterial = ["Glassmorphism", "Metallic", "Clay", "Frosted"].some(k => opt.label.includes(k));
                       if (is3DMaterial) opacityClass = "opacity-50 group-hover:opacity-100 transition-opacity";
                    }
  
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={(e) => {
                          if (isLocked) {
                            e.stopPropagation();
                            const optVal = String(opt.value);
                            let nextPool: string[];
                            let nextActive: string | number = value;
                            if (optVal === 'Default / Auto') {
                              nextPool = [];
                              nextActive = 'Default / Auto';
                            } else if (currentSelectedValues.includes(optVal)) {
                              nextPool = currentSelectedValues.filter(v => v !== optVal);
                              if (String(value) === optVal || nextPool.length === 0) {
                                nextActive = nextPool.length > 0 ? nextPool[0] : 'Default / Auto';
                              }
                            } else {
                              nextPool = [...currentSelectedValues.filter(v => v !== 'Default / Auto'), optVal];
                              nextActive = nextPool[0];
                            }
                            if (onUpdateLockedPool) {
                              onUpdateLockedPool(nextPool, String(nextActive));
                            }
                          } else {
                            onChange(opt.value);
                            setIsOpen(false);
                          }
                        }}
                        className={`w-full px-4 py-2.5 text-left text-[13px] flex items-center justify-between group transition-all duration-150
                          ${isSelected 
                            ? (isLocked ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-semibold')
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'}
                          ${hasGroups && !isDefaultOption ? 'pl-8' : ''}
                        `}
                      >
                        <span className={`truncate ${opacityClass}`}>{opt.label}</span>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          {isLocked && isSelected && !isDefaultOption && (
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/15 px-1.5 py-0.5 rounded leading-none">
                              Active
                            </span>
                          )}
                          {isSelected && <Check size={14} className={isLocked ? "text-amber-500" : "text-blue-500"} />}
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="px-4 py-8 text-center text-[12px] text-slate-400">
                    No options found
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

function getRandomPresets(count: number) {
  const shuffled = [...QUICK_START_PRESETS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

const PROVIDERS = [
  { id: 'gemini', name: 'Gemini', icon: Sparkles },
  { id: 'mistral', name: 'Mistral', icon: Command },
  { id: 'groq', name: 'Groq', icon: Zap },
  { id: 'openrouter', name: 'OpenRouter', icon: Globe },
];

const PROVIDER_LINKS: Record<string, string> = {
  gemini: 'https://aistudio.google.com/app/apikey',
  mistral: 'https://console.mistral.ai/api-keys/',
  groq: 'https://console.groq.com/keys',
  openrouter: 'https://openrouter.ai/keys'
};

const TerminalText: React.FC<{ text: string }> = ({ text }) => {
  const [displayedText, setDisplayedText] = useState('');

  useEffect(() => {
    setDisplayedText('');
    let i = 0;
    const interval = setInterval(() => {
      setDisplayedText(text.substring(0, i + 1));
      i++;
      if (i >= text.length) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, [text]);

  return <span>{displayedText}</span>;
};

export default function App() {
  const [options, setOptions] = useState<PromptOptions>(() => {
    const saved = safeLocalStorage.getItem('prompt_options');
    const parsed = saved ? JSON.parse(saved) : getFreshDefaultOptions();
    
    // Ensure activeFields exists and merge with defaults to catch new fields
    const defaults = getFreshDefaultOptions();
    if (!parsed.activeFields) {
      parsed.activeFields = defaults.activeFields;
    } else {
      // Merge saved activeFields with defaults to ensure new fields are present
      parsed.activeFields = { ...defaults.activeFields, ...parsed.activeFields };
      
      // Explicitly ensure new fields are enabled if they were missing in saved state
      if (parsed.activeFields.imageMedium === undefined) {
        parsed.activeFields.imageMedium = true;
      }
    }
    
    // Ensure new top-level fields exist
    if (!parsed.imageMedium) {
      parsed.imageMedium = 'Default / Auto';
    }

    // Ensure model is valid
    const validModels = OPTIONS.model.map(m => m.value);
    if (!validModels.includes(parsed.model)) {
      parsed.model = 'gemini-2.5-flash';
    }

    if (!parsed.lockedFields) {
      parsed.lockedFields = {};
    }
    if (!parsed.lockedPools) {
      parsed.lockedPools = {};
    }
    if (parsed.productPreservation === undefined) {
      parsed.productPreservation = false;
    }
    if (!parsed.preservationType) {
      parsed.preservationType = 'product';
    }

    return parsed;
  });

  const [autoFilledFields, setAutoFilledFields] = useState<Record<string, boolean>>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_auto_filled_fields');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [userOffFields, setUserOffFields] = useState<Record<string, boolean>>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_user_off_fields');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [autoRunMode, setAutoRunMode] = useState<boolean>(() => {
    return safeLocalStorage.getItem('prompt_auto_run_mode') === 'true';
  });

  useEffect(() => {
    safeLocalStorage.setItem('prompt_auto_filled_fields', JSON.stringify(autoFilledFields));
  }, [autoFilledFields]);

  useEffect(() => {
    safeLocalStorage.setItem('prompt_user_off_fields', JSON.stringify(userOffFields));
  }, [userOffFields]);

  useEffect(() => {
    safeLocalStorage.setItem('prompt_auto_run_mode', String(autoRunMode));
  }, [autoRunMode]);

  const markFieldManual = useCallback((field: string) => {
    setAutoFilledFields(prev => (prev[field] ? { ...prev, [field]: false } : prev));
  }, []);

  const updateManualOption = useCallback((field: keyof PromptOptions, val: any) => {
    markFieldManual(String(field));
    setOptions(prev => ({ ...prev, [field]: val }));
  }, [markFieldManual]);

  const handleToggleAutoRun = (nextVal: boolean) => {
    if (nextVal) {
      setOptions(prev => ({
        ...prev,
        activeFields: { ...prev.activeFields, smartRefinement: true }
      }));
      setAutoRunMode(true);
    } else {
      setAutoRunMode(false);
    }
  };

  // Image Medium Filtering Logic
  const getFilteredVisualStyles = () => {
    const medium = options.imageMedium;
    if (!medium || medium === 'Default / Auto') return OPTIONS.visualType;

    if (medium === 'Photography') {
      return OPTIONS.visualType.filter(opt => 
        opt.value === 'Default / Auto' || 
        opt.value === 'header_photography' ||
        ['Standard photo', 'Ultra Realistic', 'Cinematic', 'Cinematic Film (Kodak Portra)', 'Minimalist Studio Photo', 'Hyper Detailed', 'Documentary / Editorial'].includes(opt.value as string)
      );
    }
    
    if (medium === '3D & CGI') {
      return OPTIONS.visualType.filter(opt => 
        opt.value === 'Default / Auto' || 
        opt.value === 'header_3d' ||
        ['Premium 3D Icon', '3D Render', '3D illustration', 'Isometric 3D', 'Claymorphism', 'Abstract Environmental 3D'].includes(opt.value as string)
      );
    }

    if (medium === 'Art & Illustration') {
      return OPTIONS.visualType.filter(opt => 
        opt.value === 'Default / Auto' || 
        opt.value === 'header_art' ||
        ['Anime Style', 'Oil Painting', 'Minimalist Vector', 'Flat Illustration', 'Flat Line Icon', 'Paper Cut Art', 'Line Art'].includes(opt.value as string)
      );
    }

    return OPTIONS.visualType;
  };

  // Context-Aware Auto-Off & Restore for Active Fields (including Locked Fields)
  const applyContextRelevanceToActiveFields = (
    baseActiveFields: Record<string, boolean>,
    lockedFields: Record<string, boolean> | undefined,
    context: {
      subject?: string;
      imageMedium?: string;
      visualType?: string;
      productPreservation?: boolean;
      preservationType?: 'product' | 'human';
      environment?: string;
      shadowStyle?: string;
      lighting?: string;
      colorMood?: string;
      smartRefinementText?: string;
    },
    reEnableValidLocks: boolean = true
  ): Record<string, boolean> => {
    const next = { ...baseActiveFields };
    const locks = lockedFields || {};
    const subj = String(context.subject || '');
    const med = String(context.imageMedium || '');
    const srLower = String(context.smartRefinementText || '').toLowerCase();
    const isProdLock = !!context.productPreservation && (context.preservationType || 'product') === 'product';
    const isHumanLock = !!context.productPreservation && context.preservationType === 'human';

    const nonHumanKeywords = [
      'Domestic Pet', 'Wild Animal', 'Bird', 'Marine', 'Macro',
      'Still life', 'No person', 'Isolated Object', 'Background',
      'Abstract Shape', 'Icon / Logo'
    ];
    const isNonHuman = nonHumanKeywords.some(k => subj.includes(k));
    const isBackgroundOnly = subj.includes('Background');
    const hasScenicTerms = /\b(moss|hill|meadow|forest|mountain|beach|ocean|lake|flower|floral|botanical|tree|sky|cloud|field|grass|terrain|driftwood|landscape|scenic|nature|sunset|sunrise|stage|curtain|cityscape)\b/i.test(srLower);
    const hasAbstractTerms = /\b(abstract|gradient|fluted|reeded|ribbed|pleated|louver|bauhaus|swiss|geometric|grid|quarter-circle|semi-circle|glass\s*card|frosted\s*glass|glass\s*panel|glass\s*sheet|glass\s*strip|refraction|scanline|motion[\s-]?blur|light\s*streak|sine[\s-]?wave|waveform|chromatic|film\s*grain|analog\s*grain|wallpaper|optical|holographic|iridescent|ribbon|slat|sphere|dome|wave\s*pattern|minimalist\s*vector|light[\s-]?wave)\b/i.test(srLower);
    const isAbstractGraphic =
      subj.includes('Abstract Shape') ||
      context.visualType === 'Abstract Environmental 3D' ||
      (isBackgroundOnly && (hasAbstractTerms || (!hasScenicTerms && (med === '3D & CGI' || med === 'Art & Illustration'))));
    const isIsolatedPng = subj.includes('Isolated Object');
    const isNonPhotoMedium = med === '3D & CGI' || med === 'Art & Illustration';

    // Optionally re-enable locked fields that ARE relevant in the new context (unless explicitly switched OFF by user)
    if (reEnableValidLocks) {
      Object.keys(locks).forEach(k => {
        if (locks[k] && !userOffFields[k]) {
          next[k] = true;
        }
      });
    }

    // 1. Non-human subjects: automatically turn OFF human-only fields even if locked
    if (isNonHuman) {
      next.characterBackground = false;
      next.ageRange = false;
      next.interaction = false;
      next.authenticity = false;
    }

    // 2. Background / Landscape only & Abstract Graphic Elements: turn OFF subject framing/position/shadow/interaction
    if (isBackgroundOnly || isAbstractGraphic) {
      next.framing = false;
      next.subjectPosition = false;
      next.shadowStyle = false;
      next.interaction = false;
    }
    if (isAbstractGraphic) {
      next.cameraAngle = false;
      const abstractSafeEnvs = ['Default / Auto', 'Solid Color / Studio', 'Pitch Black / Void', 'White Background'];
      if (context.environment && !abstractSafeEnvs.includes(context.environment)) {
        next.environment = false;
      }
      const lightLower = String(context.lighting || '').toLowerCase();
      if (med === 'Art & Illustration' || lightLower.includes('natural daylight') || lightLower.includes('warm indoor') || lightLower.includes('golden hour') || lightLower.includes('soft studio') || lightLower.includes('overcast')) {
        next.lighting = false;
      }
      if (context.colorMood === 'Cool & Clinical') {
        next.colorMood = false;
      }
    }

    // 3. Isolated Object (PNG Ready): turn OFF incompatible environment/shadow/interaction even if locked
    if (isIsolatedPng) {
      next.interaction = false;
      if (context.environment && context.environment !== 'White Background') {
        next.environment = false;
      }
      if (context.shadowStyle && context.shadowStyle !== 'No Shadow / Flat') {
        next.shadowStyle = false;
      }
    }

    // 4. 3D & CGI or Art & Illustration: turn OFF optical camera gear & authenticity even if locked
    if (isNonPhotoMedium) {
      next.qualityCamera = false;
      next.authenticity = false;
    }

    // 5. Product Preservation Mode: turn OFF colorMood even if locked (prevents color bleeding onto locked product)
    if (isProdLock) {
      next.colorMood = false;
    }

    // 6. Person / Face Lock Mode: turn OFF characterBackground & ageRange even if locked (biometrics come from reference person)
    if (isHumanLock) {
      next.characterBackground = false;
      next.ageRange = false;
    }

    return next;
  };

  // Handle Image Medium Change
  const handleImageMediumChange = (val: string) => {
    markFieldManual('imageMedium');
    setOptions(prev => {
      const newOptions = { ...prev, imageMedium: val };
      
      // Reset Visual Style if incompatible with new medium
      const currentVisual = prev.visualType;
      if (currentVisual !== 'Default / Auto') {
        let isCompatible = true;
        
        if (val === 'Photography') {
          isCompatible = ['Standard photo', 'Ultra Realistic', 'Cinematic', 'Cinematic Film (Kodak Portra)', 'Minimalist Studio Photo', 'Hyper Detailed', 'Documentary / Editorial'].includes(currentVisual);
        } else if (val === '3D & CGI') {
          isCompatible = ['Premium 3D Icon', '3D Render', '3D illustration', 'Isometric 3D', 'Claymorphism', 'Abstract Environmental 3D'].includes(currentVisual);
        } else if (val === 'Art & Illustration') {
          isCompatible = ['Anime Style', 'Oil Painting', 'Minimalist Vector', 'Flat Illustration', 'Flat Line Icon', 'Paper Cut Art', 'Line Art'].includes(currentVisual);
        }

        if (!isCompatible && !prev.lockedFields?.visualType) {
          newOptions.visualType = 'Default / Auto';
        }
      }

      // Clear 3D-only material finishes when switching to Photography unless locked
      if (val === 'Photography' && !prev.lockedFields?.materialStyle) {
        const is3DMaterial = ['Glassmorphism', 'Clay', 'Frosted'].some(m => String(prev.materialStyle || '').includes(m));
        if (is3DMaterial) {
          newOptions.materialStyle = 'Default / Auto';
        }
      }

      newOptions.activeFields = applyContextRelevanceToActiveFields(
        prev.activeFields,
        prev.lockedFields,
        {
          subject: newOptions.subject,
          imageMedium: val,
          productPreservation: newOptions.productPreservation,
          preservationType: newOptions.preservationType,
          environment: newOptions.environment,
          shadowStyle: newOptions.shadowStyle
        },
        true
      );
      
      return newOptions;
    });
  };

  const filteredVisualStyles = getFilteredVisualStyles();

  // Material Finish Context Logic
  const isMaterialHighlighted = options.imageMedium === '3D & CGI' || options.visualType?.includes("3D") || options.visualType?.includes("CGI") || options.visualType?.includes("Render");
  const materialHelperText = isMaterialHighlighted ? "Primarily impactful for 3D & render-based styles" : undefined;

  const [displayedPresets, setDisplayedPresets] = useState(() => getRandomPresets(4));

  const [batches, setBatches] = useState<PromptBatch[]>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_session_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(b => b && b.id && Array.isArray(b.prompts))
            .map(b => ({
              ...b,
              prompts: b.prompts.filter((p: any) => p && typeof p.text === 'string' && p.text.trim().length > 0)
            }))
            .filter(b => b.prompts.length > 0);
        }
      }
    } catch (e) {
      console.warn('Failed to parse prompt session history:', e);
    }
    return [];
  });

  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [unauthorizedDomainHost, setUnauthorizedDomainHost] = useState<string | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [isAutoMigratingLocal, setIsAutoMigratingLocal] = useState<boolean>(false);
  const authUserRef = useRef<FirebaseUser | null>(null);
  const isProfileReadyRef = useRef<boolean>(false);
  const isApplyingCloudSettingsRef = useRef<boolean>(false);
  const hasLoadedCloudSettingsRef = useRef<boolean>(false);
  const pendingKeySavesRef = useRef<Map<string, Promise<void>>>(new Map());
  const batchesRef = useRef<PromptBatch[]>(batches);
  batchesRef.current = batches;

  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>(() => {
    try {
      const saved = safeLocalStorage.getItem('user_api_keys');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(k => k && k.id && k.key);
        }
      }
    } catch (e) {
      console.warn('Failed to parse user API keys:', e);
    }
    
    // Migration from old single key
    try {
      const oldKey = safeLocalStorage.getItem('user_gemini_api_key');
      if (oldKey) {
        const migrated: ApiKeyRecord[] = [{ id: crypto.randomUUID(), provider: 'gemini', key: oldKey, status: 'untested', addedAt: Date.now() }];
        safeLocalStorage.setItem('user_api_keys', JSON.stringify(migrated));
        safeLocalStorage.removeItem('user_gemini_api_key');
        return migrated;
      }
    } catch (e) {
      console.warn('Failed old key migration:', e);
    }
    return [];
  });

  const [activeKeyId, setActiveKeyId] = useState<string>(() => {
    try {
      return safeLocalStorage.getItem('active_api_key_id') || '';
    } catch (e) {
      return '';
    }
  });
  const apiKeysRef = useRef<ApiKeyRecord[]>(apiKeys);
  const activeKeyIdRef = useRef<string>(activeKeyId);
  const rateLimitedKeysRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    apiKeysRef.current = apiKeys;
  }, [apiKeys]);

  useEffect(() => {
    activeKeyIdRef.current = activeKeyId;
  }, [activeKeyId]);

  const [newKeyInput, setNewKeyInput] = useState("");
  const [activeProviderTab, setActiveProviderTab] = useState<'gemini' | 'groq' | 'mistral' | 'openrouter'>('gemini');
  const [isVaultModalOpen, setIsVaultModalOpen] = useState(false);
  const [vaultInitialTab, setVaultInitialTab] = useState<'import' | 'export' | 'clean'>('import');
  const [isClearApiConfirmOpen, setIsClearApiConfirmOpen] = useState(false);
  const [clearApiScope, setClearApiScope] = useState<'all' | 'current'>('all');

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return true;
  });
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = safeLocalStorage.getItem('theme_preference');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });
  const [promptLayout, setPromptLayout] = useState<'auto' | 'single' | 'grid'>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_display_layout');
      if (saved === 'auto' || saved === 'single' || saved === 'grid') {
        return saved;
      }
      return 'auto';
    } catch (e) {
      return 'auto';
    }
  });

  const [viewScale, setViewScale] = useState<'compact' | 'normal' | 'spacious'>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_view_scale');
      if (saved === 'compact' || saved === 'normal' || saved === 'spacious') {
        return saved;
      }
      return 'normal';
    } catch (e) {
      return 'normal';
    }
  });

  const [isCompactMode, setIsCompactMode] = useState<boolean>(() => {
    try {
      const saved = safeLocalStorage.getItem('prompt_compact_mode');
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });

  const [canvasBackground, setCanvasBackground] = useState<'dots' | 'grid' | 'minimal'>(() => {
    try {
      const saved = safeLocalStorage.getItem('canvas_background');
      if (saved === 'dots' || saved === 'grid' || saved === 'minimal') {
        return saved;
      }
      return 'dots';
    } catch (e) {
      return 'dots';
    }
  });

  const [expandedCardIds, setExpandedCardIds] = useState<Set<string>>(new Set());

  const toggleCardExpand = useCallback((promptId: string) => {
    setExpandedCardIds(prev => {
      const next = new Set(prev);
      if (next.has(promptId)) {
        next.delete(promptId);
      } else {
        next.add(promptId);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      safeLocalStorage.setItem('prompt_display_layout', promptLayout);
    } catch (e) {
      // ignore
    }
  }, [promptLayout]);

  useEffect(() => {
    try {
      safeLocalStorage.setItem('prompt_view_scale', viewScale);
    } catch (e) {
      // ignore
    }
  }, [viewScale]);

  useEffect(() => {
    try {
      safeLocalStorage.setItem('prompt_compact_mode', String(isCompactMode));
    } catch (e) {
      // ignore
    }
  }, [isCompactMode]);

  useEffect(() => {
    try {
      safeLocalStorage.setItem('canvas_background', canvasBackground);
    } catch (e) {
      // ignore
    }
  }, [canvasBackground]);

  const mainCanvasBackgroundStyle = useMemo(() => {
    if (canvasBackground === 'grid') {
      return {
        backgroundImage: isDarkMode
          ? 'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)'
          : 'linear-gradient(to right, rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.05) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      };
    }
    if (canvasBackground === 'minimal') {
      return {
        backgroundImage: isDarkMode
          ? 'radial-gradient(ellipse at 50% 0%, rgba(59,130,246,0.05) 0%, transparent 65%)'
          : 'radial-gradient(ellipse at 50% 0%, rgba(59,130,246,0.04) 0%, transparent 65%)',
        backgroundSize: '100% 100%',
      };
    }
    // dots (default)
    return {
      backgroundImage: isDarkMode
        ? 'radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)'
        : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
    };
  }, [canvasBackground, isDarkMode]);

  const gridClasses = useMemo(() => {
    switch (promptLayout) {
      case 'single':
        return 'grid-cols-1';
      case 'grid':
        return 'grid-cols-1 md:grid-cols-2';
      case 'auto':
      default:
        return 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-3';
    }
  }, [promptLayout]);

  const containerMaxWidth = useMemo(() => {
    switch (promptLayout) {
      case 'single':
        return 'max-w-4xl';
      case 'grid':
        return 'max-w-7xl';
      case 'auto':
      default:
        return 'max-w-[1700px]';
    }
  }, [promptLayout]);

  const cardScaleConfig = useMemo(() => {
    switch (viewScale) {
      case 'compact':
        return {
          cardPadding: 'p-4 sm:p-5',
          textSize: 'text-[12.5px] sm:text-[13px] leading-relaxed',
          pillPadding: 'px-2 py-0.5 text-[10px]',
          footerPadding: 'pt-2.5',
          buttonPadding: 'h-7 px-3 text-[10px] rounded-lg',
          metaSize: 'text-[10px]',
        };
      case 'spacious':
        return {
          cardPadding: 'p-6 sm:p-8',
          textSize: 'text-[15px] sm:text-[16px] leading-[1.8]',
          pillPadding: 'px-3 py-1 text-[12px]',
          footerPadding: 'pt-4',
          buttonPadding: 'h-9 px-4.5 text-[11px] rounded-xl',
          metaSize: 'text-[11px] sm:text-[12px]',
        };
      case 'normal':
      default:
        return {
          cardPadding: 'p-5 sm:p-6',
          textSize: 'text-[13.5px] sm:text-[14px] leading-relaxed',
          pillPadding: 'px-2.5 py-0.5 text-[11px]',
          footerPadding: 'pt-3',
          buttonPadding: 'h-8 px-3.5 text-[10.5px] rounded-lg',
          metaSize: 'text-[10px] sm:text-[11px]',
        };
    }
  }, [viewScale]);

  const [isGenerating, setIsGenerating] = useState(false);

  const [apiTrackerState, setApiTrackerState] = useState<{
    visible: boolean;
    stage: 'analyzing' | 'generating';
    totalKeys: number;
    currentKeyIndex: number;
    currentKeyId: string | null;
    currentKeyLabel: string | null;
    currentProvider: string | null;
    currentModel: string | null;
    attempt: number;
    maxAttempts: number;
    failedKeys: string[];
    statusMessage: string | null;
    startedAt: number | null;
    events: Array<{ id: number; text: string; tone: 'active' | 'switch' | 'retry' | 'warn' }>;
  }>({
    visible: false,
    stage: 'generating',
    totalKeys: 0,
    currentKeyIndex: 1,
    currentKeyId: null,
    currentKeyLabel: null,
    currentProvider: null,
    currentModel: null,
    attempt: 1,
    maxAttempts: 2,
    failedKeys: [],
    statusMessage: null,
    startedAt: null,
    events: []
  });
  const [trackerElapsedMs, setTrackerElapsedMs] = useState(0);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [isAllCopied, setIsAllCopied] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [configActiveTab, setConfigActiveTab] = useState<'api' | 'preferences' | 'account'>('api');
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isClearPromptsConfirmOpen, setIsClearPromptsConfirmOpen] = useState(false);
  const [testAllSummary, setTestAllSummary] = useState<{valid: number, invalid: number, total: number} | null>(null);
  const [isTestingAll, setIsTestingAll] = useState(false);

  useEffect(() => {
    if (isModalOpen) {
      const activeModelObj = OPTIONS.model.find(m => m.value === options.model);
      if (activeModelObj) {
        setActiveProviderTab(activeModelObj.provider as any);
      }
    }
  }, [isModalOpen, options.model]);

  const [autoFillMode, setAutoFillMode] = useState<'image'|'text'>('text');
  const [referenceImage, setReferenceImage] = useState<File | null>(null);
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [referencePdfFile, setReferencePdfFile] = useState<File | null>(null);
  const [referencePdfContent, setReferencePdfContent] = useState<ExtractedPdfContent | null>(null);
  const [pdfIdeas, setPdfIdeas] = useState<PdfBriefIdea[]>([]);
  const [isExtractingPdfIdeas, setIsExtractingPdfIdeas] = useState(false);
  const [selectedPdfIdeaId, setSelectedPdfIdeaId] = useState<string | null>(null);
  const [activeAnalyzedPdfIdeaId, setActiveAnalyzedPdfIdeaId] = useState<string | null>(null);
  const [processingPdfIdeaId, setProcessingPdfIdeaId] = useState<string | null>(null);
  const [isDraggingRefFile, setIsDraggingRefFile] = useState(false);
  const manualPdfIdeaPickRef = useRef<string | null>(null);
  const activeAnalyzedPdfIdeaIdRef = useRef<string | null>(null);
  activeAnalyzedPdfIdeaIdRef.current = activeAnalyzedPdfIdeaId;
  const pdfSessionIdRef = useRef(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const clearPdfBrief = useCallback(() => {
    pdfSessionIdRef.current += 1;
    setReferencePdfFile(null);
    setReferencePdfContent(null);
    setPdfIdeas([]);
    setIsExtractingPdfIdeas(false);
    setSelectedPdfIdeaId(null);
    setActiveAnalyzedPdfIdeaId(null);
    setProcessingPdfIdeaId(null);
    manualPdfIdeaPickRef.current = null;
  }, []);

  useEffect(() => {
    const isMonitorOpen = isGenerating || isAnalyzing || isExtractingPdfIdeas || apiTrackerState.visible;
    if (!isMonitorOpen) {
      setTrackerElapsedMs(0);
      return;
    }
    const anchor = apiTrackerState.startedAt || Date.now();
    setTrackerElapsedMs(Math.max(0, Date.now() - anchor));
    const timerId = window.setInterval(() => {
      setTrackerElapsedMs(Math.max(0, Date.now() - anchor));
    }, 100);
    return () => window.clearInterval(timerId);
  }, [isGenerating, isAnalyzing, isExtractingPdfIdeas, apiTrackerState.visible, apiTrackerState.startedAt]);
  const [lastUsedReference, setLastUsedReference] = useState<{
    mode: 'text' | 'image' | 'both' | null;
    value: string | null;
    file: File | null;
    status: 'idle' | 'success' | 'error';
  }>({ mode: null, value: null, file: null, status: 'idle' });

  useEffect(() => {
    if (!referenceImage) {
      setReferenceImageUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(referenceImage);
    setReferenceImageUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [referenceImage]);


  const [toasts, setToasts] = useState<{ id: string; message: string; type: 'info' | 'success' | 'warning' | 'error' | 'retry' }[]>([]);

  const addToast = useCallback((message: string, type: 'info' | 'success' | 'warning' | 'error' | 'retry' = 'info', duration: number = 5000) => {
    const id = crypto.randomUUID();
    setToasts(prev => [...prev, { id, message, type }]);
    
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, duration);
    }
    
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const updateToast = useCallback((id: string, message: string, type?: 'info' | 'success' | 'warning' | 'error' | 'retry') => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, message, ...(type ? { type } : {}) } : t));
  }, []);

  const [isAdvanced, setIsAdvanced] = useState<boolean>(() => {
    const savedMode = safeLocalStorage.getItem('prompt_mode');
    return savedMode === 'advanced';
  });

  const [isPreservationDropdownOpen, setIsPreservationDropdownOpen] = useState<boolean>(false);
  const preservationDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPreservationDropdownOpen) return;
    const handleClickOutsidePreservation = (e: MouseEvent | TouchEvent) => {
      if (preservationDropdownRef.current && !preservationDropdownRef.current.contains(e.target as Node)) {
        setIsPreservationDropdownOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutsidePreservation);
    return () => document.removeEventListener('click', handleClickOutsidePreservation);
  }, [isPreservationDropdownOpen]);

  const mainScrollRef = useRef<HTMLElement>(null);
  const loadingIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isModalOpen || isVaultModalOpen || isResetConfirmOpen || isClearPromptsConfirmOpen || isClearApiConfirmOpen) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            clearPdfBrief();
            setReferenceImage(file);
            setAutoFillMode('image');
            setErrorMessage(null);
            setOptions(prev => ({
              ...prev,
              activeFields: { ...prev.activeFields, smartRefinement: true }
            }));
            addToast('Reference image pasted into Smart Refinement.', 'info', 2500);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste as any);
    return () => window.removeEventListener('paste', handlePaste as any);
  }, [isModalOpen, isVaultModalOpen, isResetConfirmOpen, isClearPromptsConfirmOpen, isClearApiConfirmOpen, addToast, clearPdfBrief]);

  useEffect(() => {
    if (authReady && !authUser) {
      safeLocalStorage.setItem('prompt_mode', isAdvanced ? 'advanced' : 'basic');
    }
  }, [isAdvanced, authUser, authReady]);

  useEffect(() => {
    if (authReady && !authUser) {
      safeLocalStorage.setItem('prompt_options', JSON.stringify(options));
    }
  }, [options, authUser, authReady]);

  useEffect(() => {
    if (authReady && !authUser) {
      safeLocalStorage.setItem('prompt_session_history', JSON.stringify(batches));
    }
  }, [batches, authUser, authReady]);

  const formatCloudError = useCallback((err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('Quota exceeded')) {
      return 'Daily cloud database quota exceeded. It will reset tomorrow; your data remains active in this session.';
    }
    return 'Cloud sync encountered an issue. Please check your connection or sign in again.';
  }, []);

  useEffect(() => {
    let unsubscribePrompts: (() => void) | null = null;
    let unsubscribeKeys: (() => void) | null = null;
    let unsubscribeSettings: (() => void) | null = null;
    let isCancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribePrompts) {
        unsubscribePrompts();
        unsubscribePrompts = null;
      }
      if (unsubscribeKeys) {
        unsubscribeKeys();
        unsubscribeKeys = null;
      }
      if (unsubscribeSettings) {
        unsubscribeSettings();
        unsubscribeSettings = null;
      }

      authUserRef.current = user;
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        isProfileReadyRef.current = false;
        hasLoadedCloudSettingsRef.current = false;
        setIsCloudSyncing(false);
        setIsAutoMigratingLocal(false);
        return;
      }

      // Capture any unsynced local prompts & local API keys from browser storage so they auto-sync immediately on sign-in
      let guestBatches: PromptBatch[] = [];
      let guestKeys: ApiKeyRecord[] = [];
      try {
        const rawLocal = safeLocalStorage.getItem('prompt_session_history');
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed)) {
            guestBatches = parsed
              .filter((b: any) => b && b.id && Array.isArray(b.prompts))
              .map((b: any) => ({
                id: sanitizeFirestoreId(b.id),
                timestamp: typeof b.timestamp === 'number' ? b.timestamp : Date.now(),
                prompts: b.prompts
                  .filter((p: any) => p && typeof p.text === 'string' && p.text.trim().length > 0)
                  .map((p: any) => ({
                    id: sanitizeFirestoreId(p.id),
                    text: p.text.trim(),
                    copied: Boolean(p.copied),
                    isMasterClone: Boolean(p.isMasterClone),
                  })),
              }))
              .filter((b: PromptBatch) => b.prompts.length > 0);
          }
        }
      } catch {
        guestBatches = [];
      }

      try {
        const rawLocalKeys = safeLocalStorage.getItem('user_api_keys');
        if (rawLocalKeys) {
          const parsedKeys = JSON.parse(rawLocalKeys);
          if (Array.isArray(parsedKeys)) {
            guestKeys = parsedKeys
              .filter((k: any) => k && typeof k.key === 'string' && k.key.trim().length > 0)
              .map((k: any) => ({
                id: sanitizeFirestoreId(k.id),
                provider:
                  k.provider === 'groq' || k.provider === 'mistral' || k.provider === 'openrouter'
                    ? k.provider
                    : 'gemini',
                key: k.key.trim(),
                status: k.status === 'valid' || k.status === 'invalid' ? k.status : 'untested',
                addedAt: typeof k.addedAt === 'number' && Number.isFinite(k.addedAt) ? k.addedAt : Date.now(),
              }));
          }
        }
      } catch {
        guestKeys = [];
      }

      safeLocalStorage.setItem('prompt_last_uid', user.uid);
      setIsCloudSyncing(true);
      hasLoadedCloudSettingsRef.current = false;

      try {
        await ensureUserProfile(user);
        if (isCancelled) return;
        isProfileReadyRef.current = true;
      } catch (err) {
        if (isCancelled) return;
        setIsCloudSyncing(false);
        addToast(formatCloudError(err), 'error', 5000);
        return;
      }

      let activeAutoMigrations = 0;
      const beginAutoMigration = () => {
        activeAutoMigrations += 1;
        if (!isCancelled) setIsAutoMigratingLocal(true);
      };
      const endAutoMigration = () => {
        activeAutoMigrations = Math.max(0, activeAutoMigrations - 1);
        if (!isCancelled && activeAutoMigrations === 0) {
          setIsAutoMigratingLocal(false);
        }
      };

      unsubscribePrompts = subscribeUserPrompts(
        user.uid,
        (cloudBatches) => {
          if (isCancelled) return;
          setBatches(cloudBatches);
          setIsCloudSyncing(false);

          if (guestBatches.length > 0) {
            const batchesToCheck = guestBatches;
            guestBatches = [];
            const existingIds = new Set(cloudBatches.flatMap((b) => b.prompts.map((p) => p.id)));
            const remainingGuest = batchesToCheck
              .map((b) => ({
                ...b,
                prompts: b.prompts.filter((p) => !existingIds.has(p.id)),
              }))
              .filter((b) => b.prompts.length > 0);
            const uploadCount = remainingGuest.reduce((sum, b) => sum + b.prompts.length, 0);
            if (uploadCount > 0) {
              beginAutoMigration();
              savePromptBatchesToCloud(user.uid, remainingGuest)
                .then(() => {
                  safeLocalStorage.removeItem('prompt_session_history');
                  if (!isCancelled) {
                    addToast(`Auto-saved ${uploadCount} local prompt${uploadCount > 1 ? 's' : ''} to your account.`, 'success', 3500);
                  }
                })
                .catch((err) => {
                  if (!isCancelled) addToast(formatCloudError(err), 'error', 5000);
                })
                .finally(endAutoMigration);
            } else {
              safeLocalStorage.removeItem('prompt_session_history');
            }
          } else {
            safeLocalStorage.removeItem('prompt_session_history');
          }
        },
        (err) => {
          if (isCancelled) return;
          setIsCloudSyncing(false);
          addToast(formatCloudError(err), 'error', 5000);
        }
      );

      unsubscribeKeys = subscribeUserApiKeys(
        user.uid,
        (cloudKeys) => {
          if (isCancelled) return;
          // Preserve transient in-flight 'testing' status on UI while keeping decrypted cloud keys in memory only
          const testingIds = new Set(
            apiKeysRef.current.filter((k) => k.status === 'testing').map((k) => k.id)
          );
          const mergedCloudKeys = cloudKeys.map((ck) =>
            testingIds.has(ck.id) ? { ...ck, status: 'testing' as const } : ck
          );
          apiKeysRef.current = mergedCloudKeys;
          setApiKeys(mergedCloudKeys);

          if (mergedCloudKeys.length > 0 && !mergedCloudKeys.some((k) => k.id === activeKeyIdRef.current)) {
            activeKeyIdRef.current = mergedCloudKeys[0].id;
            setActiveKeyId(mergedCloudKeys[0].id);
          } else if (mergedCloudKeys.length === 0) {
            activeKeyIdRef.current = '';
            setActiveKeyId('');
          }

          if (guestKeys.length > 0) {
            const keysToCheck = guestKeys;
            guestKeys = [];
            const existingCloudKeyStrings = new Set(cloudKeys.map((k) => k.key.trim()));
            const remainingGuestKeys = keysToCheck.filter((k) => !existingCloudKeyStrings.has(k.key.trim()));
            if (remainingGuestKeys.length > 0) {
              beginAutoMigration();
              const savePromise = saveApiKeysToCloud(user.uid, remainingGuestKeys);
              remainingGuestKeys.forEach((k) => pendingKeySavesRef.current.set(k.id, savePromise));
              savePromise
                .then(() => {
                  // Wipe plaintext keys from localStorage immediately once encrypted & synced to cloud
                  safeLocalStorage.removeItem('user_api_keys');
                  safeLocalStorage.removeItem('user_gemini_api_key');
                  if (!isCancelled) {
                    addToast(
                      `Auto-encrypted & saved ${remainingGuestKeys.length} API key${remainingGuestKeys.length > 1 ? 's' : ''} to your account.`,
                      'success',
                      3500
                    );
                  }
                })
                .catch((err) => {
                  if (!isCancelled) addToast(formatCloudError(err), 'error', 5000);
                })
                .finally(() => {
                  remainingGuestKeys.forEach((k) => {
                    if (pendingKeySavesRef.current.get(k.id) === savePromise) {
                      pendingKeySavesRef.current.delete(k.id);
                    }
                  });
                  endAutoMigration();
                });
            } else {
              // All local keys are already encrypted in cloud — wipe plaintext from localStorage
              safeLocalStorage.removeItem('user_api_keys');
              safeLocalStorage.removeItem('user_gemini_api_key');
            }
          } else {
            // Never retain plaintext API keys in localStorage when signed in
            safeLocalStorage.removeItem('user_api_keys');
            safeLocalStorage.removeItem('user_gemini_api_key');
          }
        },
        (err) => {
          if (isCancelled) return;
          addToast(formatCloudError(err), 'error', 5000);
        }
      );

      unsubscribeSettings = subscribeWorkspaceSettings(
        user.uid,
        (cloudSettings) => {
          if (isCancelled) return;
          if (!cloudSettings) {
            // First sign-in with no saved cloud settings yet: seed cloud from current workspace settings
            hasLoadedCloudSettingsRef.current = true;
            saveWorkspaceSettingsToCloud(user.uid, {
              options,
              activeFields: options.activeFields || {},
              lockedFields: options.lockedFields || {},
              autoRunMode,
              isAdvanced,
              activeKeyId: activeKeyIdRef.current || '',
              isDarkMode,
              viewScale,
              promptLayout,
              isCompactMode,
              canvasBackground,
            }).catch((err) => {
              addToast(formatCloudError(err), 'error', 4000);
            });
            return;
          }

          isApplyingCloudSettingsRef.current = true;
          hasLoadedCloudSettingsRef.current = true;

          setOptions((prev) => {
            const merged = {
              ...prev,
              ...cloudSettings.options,
              activeFields: {
                ...prev.activeFields,
                ...cloudSettings.activeFields,
              },
              lockedFields: {
                ...prev.lockedFields,
                ...cloudSettings.lockedFields,
              },
            };
            if (!OPTIONS.model.some((m) => m.value === merged.model)) {
              merged.model = 'gemini-2.5-flash';
            }
            return merged;
          });
          setAutoRunMode(cloudSettings.autoRunMode);
          setIsAdvanced(cloudSettings.isAdvanced);
          setIsDarkMode(cloudSettings.isDarkMode);
          setViewScale(cloudSettings.viewScale);
          setPromptLayout(cloudSettings.promptLayout);
          setIsCompactMode(cloudSettings.isCompactMode);
          setCanvasBackground(cloudSettings.canvasBackground);
          if (cloudSettings.activeKeyId) {
            activeKeyIdRef.current = cloudSettings.activeKeyId;
            setActiveKeyId(cloudSettings.activeKeyId);
          }

          window.setTimeout(() => {
            isApplyingCloudSettingsRef.current = false;
          }, 100);
        },
        (err) => {
          if (isCancelled) return;
          hasLoadedCloudSettingsRef.current = true;
          addToast(formatCloudError(err), 'error', 4000);
        }
      );
    });

    return () => {
      isCancelled = true;
      if (unsubscribePrompts) unsubscribePrompts();
      if (unsubscribeKeys) unsubscribeKeys();
      if (unsubscribeSettings) unsubscribeSettings();
      unsubscribeAuth();
    };
  }, [addToast, formatCloudError]);

  // Auto-sync prompt settings & workspace preferences to Firestore (debounced) when signed in
  useEffect(() => {
    if (!authUser || !isProfileReadyRef.current || !hasLoadedCloudSettingsRef.current || isApplyingCloudSettingsRef.current) {
      return;
    }
    const uid = authUser.uid;
    const timer = window.setTimeout(() => {
      if (!authUserRef.current || authUserRef.current.uid !== uid || isApplyingCloudSettingsRef.current) {
        return;
      }
      saveWorkspaceSettingsToCloud(uid, {
        options,
        activeFields: options.activeFields || {},
        lockedFields: options.lockedFields || {},
        autoRunMode,
        isAdvanced,
        activeKeyId,
        isDarkMode,
        viewScale,
        promptLayout,
        isCompactMode,
        canvasBackground,
      }).catch((err) => {
        addToast(formatCloudError(err), 'error', 4000);
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    authUser,
    options,
    autoRunMode,
    isAdvanced,
    activeKeyId,
    isDarkMode,
    viewScale,
    promptLayout,
    isCompactMode,
    canvasBackground,
    addToast,
    formatCloudError,
  ]);

  const handleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setUnauthorizedDomainHost(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const name = result.user.displayName || result.user.email || 'Account';
      addToast(`Signed in as ${name}. Syncing prompts, settings & encrypted API keys...`, 'success', 3500);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomainHost(host || 'current-domain');
        addToast(
          `Domain "${host}" is not authorized in Firebase Auth yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`,
          'error',
          6500
        );
        return;
      }
      if (code === 'auth/popup-blocked') {
        addToast('Popup blocked by browser. Please allow popups for this site and try again.', 'error', 5000);
        return;
      }
      addToast(err?.message || 'Google sign-in failed. Please try again.', 'error', 4500);
    } finally {
      setIsSigningIn(false);
    }
  }, [addToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      isProfileReadyRef.current = false;
      hasLoadedCloudSettingsRef.current = false;
      apiKeysRef.current = [];
      activeKeyIdRef.current = '';
      rateLimitedKeysRef.current.clear();
      setBatches([]);
      setApiKeys([]);
      setActiveKeyId('');
      setIsAutoMigratingLocal(false);
      pendingKeySavesRef.current.clear();
      // Wipe sensitive data from browser localStorage so nothing lingers on shared devices
      safeLocalStorage.removeItem('prompt_session_history');
      safeLocalStorage.removeItem('user_api_keys');
      safeLocalStorage.removeItem('active_api_key_id');
      safeLocalStorage.removeItem('user_gemini_api_key');
      safeLocalStorage.removeItem('prompt_options');
      safeLocalStorage.removeItem('prompt_last_uid');
      addToast('Signed out & cleared local session. Sign back in anytime to restore your data.', 'info', 3500);
    } catch (err: any) {
      addToast(err?.message || 'Failed to sign out. Please try again.', 'error', 4000);
    }
  }, [addToast]);

  const persistApiKeysToCloud = useCallback(
    (uid: string, keysToSave: ApiKeyRecord[]) => {
      if (keysToSave.length === 0) return Promise.resolve();
      const savePromise = saveApiKeysToCloud(uid, keysToSave);
      keysToSave.forEach((k) => pendingKeySavesRef.current.set(k.id, savePromise));
      return savePromise
        .catch((err) => {
          addToast(formatCloudError(err), 'error', 4500);
        })
        .finally(() => {
          keysToSave.forEach((k) => {
            if (pendingKeySavesRef.current.get(k.id) === savePromise) {
              pendingKeySavesRef.current.delete(k.id);
            }
          });
        });
    },
    [addToast, formatCloudError]
  );

  const persistApiKeyStatusToCloud = useCallback(
    async (uid: string, keyId: string, status: 'valid' | 'invalid' | 'untested') => {
      const pendingSave = pendingKeySavesRef.current.get(keyId);
      if (pendingSave) {
        try {
          await pendingSave;
        } catch {
          return;
        }
      }
      if (!authUserRef.current || authUserRef.current.uid !== uid) return;
      if (!apiKeysRef.current.some((k) => k.id === keyId)) return;
      await updateApiKeyStatusInCloud(uid, keyId, status).catch(() => {});
    },
    []
  );

  useEffect(() => {
    safeLocalStorage.setItem('theme_preference', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    // Only persist plaintext keys to localStorage in guest mode; signed-in keys live in encrypted Firestore + RAM only
    if (authReady && !authUser) {
      safeLocalStorage.setItem('user_api_keys', JSON.stringify(apiKeys));
    }
    if (apiKeys.length > 0 && !apiKeys.find(k => k.id === activeKeyId)) {
      activeKeyIdRef.current = apiKeys[0].id;
      setActiveKeyId(apiKeys[0].id);
    } else if (apiKeys.length === 0) {
      activeKeyIdRef.current = '';
      setActiveKeyId('');
    }
  }, [apiKeys, activeKeyId, authUser, authReady]);

  useEffect(() => {
    if (authReady && !authUser) {
      safeLocalStorage.setItem('active_api_key_id', activeKeyId);
    }
  }, [activeKeyId, authUser, authReady]);

  const handleAddKey = () => {
    const cleanInput = newKeyInput.trim();
    if (!cleanInput) return;

    // Prevent duplicate keys
    const existingDuplicate = apiKeys.find(k => k.key.trim() === cleanInput);
    if (existingDuplicate) {
      setActiveProviderTab(existingDuplicate.provider);
      setActiveKeyId(existingDuplicate.id);
      setNewKeyInput("");
      addToast('This API key is already saved in your vault.', 'info', 3000);
      return;
    }

    let detectedProvider: 'gemini' | 'groq' | 'mistral' | 'openrouter' = activeProviderTab;
    if (cleanInput.startsWith('AIzaSy') || cleanInput.startsWith('AQ.')) detectedProvider = 'gemini';
    else if (cleanInput.startsWith('gsk_')) detectedProvider = 'groq';
    else if (cleanInput.startsWith('sk-or-')) detectedProvider = 'openrouter';

    const newKey: ApiKeyRecord = {
      id: crypto.randomUUID(),
      provider: detectedProvider,
      key: cleanInput,
      status: 'untested',
      addedAt: Date.now()
    };
    const nextKeys = [...apiKeysRef.current, newKey];
    apiKeysRef.current = nextKeys;
    setApiKeys(nextKeys);
    if (authUserRef.current && isProfileReadyRef.current) {
      persistApiKeysToCloud(authUserRef.current.uid, [newKey]);
    }
    if (detectedProvider !== activeProviderTab) {
      setActiveProviderTab(detectedProvider);
      const modelsForProvider = OPTIONS.model.filter(m => m.provider === detectedProvider);
      if (modelsForProvider.length > 0 && !modelsForProvider.find(m => m.value === options.model)) {
        setOptions(prev => ({ ...prev, model: modelsForProvider[0].value as any }));
      }
    }
    if (!activeKeyIdRef.current) {
      activeKeyIdRef.current = newKey.id;
      setActiveKeyId(newKey.id);
    }
    setNewKeyInput("");
    
    // Pass newKey directly so auto-test doesn't read a stale apiKeys closure
    setTimeout(() => {
      handleTestKey(newKey.id, newKey);
    }, 50);
  };

  const handleRemoveKey = (id: string) => {
    rateLimitedKeysRef.current.delete(id);
    const nextKeys = apiKeysRef.current.filter(k => k.id !== id);
    apiKeysRef.current = nextKeys;
    setApiKeys(nextKeys);
    if (authUserRef.current && isProfileReadyRef.current) {
      deleteApiKeysFromCloud(authUserRef.current.uid, [id]).catch((err) => {
        addToast(formatCloudError(err), 'error', 4500);
      });
    }
  };

  const handleTestKey = async (id: string, recordOverride?: ApiKeyRecord) => {
    const keyRecord = recordOverride || apiKeysRef.current.find(k => k.id === id);
    if (!keyRecord) return;
    
    setApiKeys(prev => prev.map(k => k.id === id ? { ...k, status: 'testing', errorMessage: undefined } : k));
    
    try {
      await testApiKey(keyRecord.key, keyRecord.provider);
      rateLimitedKeysRef.current.delete(id);
      setApiKeys(prev => prev.map(k => k.id === id ? { ...k, status: 'valid', errorMessage: undefined } : k));
      if (authUserRef.current && isProfileReadyRef.current) {
        persistApiKeyStatusToCloud(authUserRef.current.uid, id, 'valid');
      }
      addToast(`API Key for ${PROVIDERS.find(p => p.id === keyRecord.provider)?.name || keyRecord.provider} verified successfully!`, 'success', 3000);
    } catch (error: any) {
      const errorMsg = error?.message || 'Verification failed';
      setApiKeys(prev => prev.map(k => k.id === id ? { ...k, status: 'invalid', errorMessage: errorMsg } : k));
      if (authUserRef.current && isProfileReadyRef.current) {
        persistApiKeyStatusToCloud(authUserRef.current.uid, id, 'invalid');
      }
      addToast(`Test Failed: ${errorMsg}`, 'error', 6000);
    }
  };

  const handleTestAllKeys = async () => {
    const providerKeys = apiKeys.filter(k => k.provider === activeProviderTab);
    if (providerKeys.length === 0) return;
    setIsTestingAll(true);
    setTestAllSummary(null);
    
    const providerKeyIds = new Set(providerKeys.map(k => k.id));
    setApiKeys(prev => prev.map(k => providerKeyIds.has(k.id) ? { ...k, status: 'testing', errorMessage: undefined } : k));

    let validCount = 0;
    let invalidCount = 0;

    const resultsMap = new Map<string, { status: 'valid' | 'invalid'; errorMessage?: string }>();
    await Promise.all(providerKeys.map(async (k, idx) => {
      if (idx > 0) {
        await new Promise(r => setTimeout(r, idx * 60));
      }
      try {
        await testApiKey(k.key, k.provider);
        validCount++;
        resultsMap.set(k.id, { status: 'valid', errorMessage: undefined });
      } catch (e: any) {
        invalidCount++;
        const errorMsg = e?.message || 'Verification failed';
        resultsMap.set(k.id, { status: 'invalid', errorMessage: errorMsg });
      }
    }));

    setApiKeys(prev => {
      const updated = prev.map(k => {
        const res = resultsMap.get(k.id);
        return res ? { ...k, status: res.status, errorMessage: res.errorMessage } : k;
      });
      apiKeysRef.current = updated;
      const currentActive = updated.find(k => k.id === activeKeyId);
      if (!currentActive || currentActive.status === 'invalid') {
        const firstValid = updated.find(k => k.provider === activeProviderTab && k.status === 'valid');
        if (firstValid) {
          activeKeyIdRef.current = firstValid.id;
          setActiveKeyId(firstValid.id);
        }
      }
      return updated;
    });
    if (authUserRef.current && isProfileReadyRef.current) {
      const uid = authUserRef.current.uid;
      resultsMap.forEach((res, keyId) => {
        persistApiKeyStatusToCloud(uid, keyId, res.status);
      });
    }
    setTestAllSummary({ valid: validCount, invalid: invalidCount, total: providerKeys.length });
    setIsTestingAll(false);
    
    setTimeout(() => setTestAllSummary(null), 5000);
  };

  const handleImportKeys = async (newKeys: ApiKeyRecord[], autoTest: boolean) => {
    if (newKeys.length === 0) return;

    const existingKeySet = new Set(apiKeysRef.current.map(k => k.key.trim()));
    const seenIncoming = new Set<string>();
    const actuallyNewKeys = newKeys
      .filter(k => {
        const trimmed = k.key.trim();
        if (!trimmed || existingKeySet.has(trimmed) || seenIncoming.has(trimmed)) return false;
        seenIncoming.add(trimmed);
        return true;
      })
      .map(k => ({
        ...k,
        id: sanitizeFirestoreId(k.id),
      }));

    if (actuallyNewKeys.length === 0) {
      addToast('All imported keys already exist in your vault.', 'info', 3000);
      return;
    }

    const mergedList = [...apiKeysRef.current, ...actuallyNewKeys];
    apiKeysRef.current = mergedList;
    setApiKeys(mergedList);
    if (authUserRef.current && isProfileReadyRef.current) {
      persistApiKeysToCloud(authUserRef.current.uid, actuallyNewKeys);
    } else if (!authUserRef.current) {
      safeLocalStorage.setItem('user_api_keys', JSON.stringify(mergedList));
    }

    // If no active key exists yet, activate a newly imported key matching the active tab
    if (!activeKeyIdRef.current || !mergedList.some(k => k.id === activeKeyIdRef.current)) {
      const matchForTab = actuallyNewKeys.find(k => k.provider === activeProviderTab);
      const nextActive = matchForTab ? matchForTab.id : actuallyNewKeys[0].id;
      activeKeyIdRef.current = nextActive;
      setActiveKeyId(nextActive);
    }

    if (autoTest) {
      setTimeout(async () => {
        const newKeyIds = new Set(actuallyNewKeys.map(k => k.id));
        setApiKeys(prev => prev.map(item => newKeyIds.has(item.id) ? { ...item, status: 'testing', errorMessage: undefined } : item));
        let validCount = 0;
        let invalidCount = 0;
        const resultsMap = new Map<string, { status: 'valid' | 'invalid'; errorMessage?: string }>();
        await Promise.all(actuallyNewKeys.map(async (k, idx) => {
          if (idx > 0) await new Promise(r => setTimeout(r, idx * 60));
          try {
            await testApiKey(k.key, k.provider);
            validCount++;
            resultsMap.set(k.id, { status: 'valid', errorMessage: undefined });
          } catch (e: any) {
            invalidCount++;
            resultsMap.set(k.id, { status: 'invalid', errorMessage: e?.message || 'Verification failed' });
          }
        }));
        setApiKeys(prev => {
          const updated = prev.map(item => {
            const res = resultsMap.get(item.id);
            return res ? { ...item, status: res.status, errorMessage: res.errorMessage } : item;
          });
          apiKeysRef.current = updated;
          return updated;
        });
        if (authUserRef.current && isProfileReadyRef.current) {
          const uid = authUserRef.current.uid;
          resultsMap.forEach((res, keyId) => {
            persistApiKeyStatusToCloud(uid, keyId, res.status);
          });
        }
        if (actuallyNewKeys.length > 1) {
          addToast(`Auto-test complete: ${validCount} valid, ${invalidCount} invalid.`, validCount > 0 ? 'success' : 'warning', 4000);
        }
      }, 60);
    }
  };

  const handleCleanKeys = (scope: 'all' | 'gemini' | 'groq' | 'mistral' | 'openrouter') => {
    if (scope === 'all') {
      const removedIds = apiKeysRef.current.map(k => k.id);
      apiKeysRef.current = [];
      activeKeyIdRef.current = '';
      setApiKeys([]);
      setActiveKeyId('');
      safeLocalStorage.removeItem('user_api_keys');
      safeLocalStorage.removeItem('active_api_key_id');
      safeLocalStorage.removeItem('user_gemini_api_key');
      if (authUserRef.current && isProfileReadyRef.current && removedIds.length > 0) {
        deleteApiKeysFromCloud(authUserRef.current.uid, removedIds).catch((err) => {
          addToast(formatCloudError(err), 'error', 4500);
        });
      }
    } else {
      const removedIds = apiKeysRef.current.filter(k => k.provider === scope).map(k => k.id);
      const remaining = apiKeysRef.current.filter(k => k.provider !== scope);
      apiKeysRef.current = remaining;
      setApiKeys(remaining);
      if (!remaining.some(k => k.id === activeKeyIdRef.current)) {
        const nextActive = remaining.length > 0 ? remaining[0].id : '';
        activeKeyIdRef.current = nextActive;
        setActiveKeyId(nextActive);
      }
      if (authUserRef.current && isProfileReadyRef.current) {
        if (removedIds.length > 0) {
          deleteApiKeysFromCloud(authUserRef.current.uid, removedIds).catch((err) => {
            addToast(formatCloudError(err), 'error', 4500);
          });
        }
      } else if (!authUserRef.current) {
        safeLocalStorage.setItem('user_api_keys', JSON.stringify(remaining));
      }
    }
  };

  const handleOpenClearConfirm = (scope: 'all' | 'current' = 'all') => {
    const totalCount = apiKeys.length;
    const providerCount = apiKeys.filter(k => k.provider === activeProviderTab).length;
    
    if (scope === 'all' && totalCount === 0) {
      addToast('No stored API keys found in vault to clear.', 'info', 3000);
      return;
    }
    if (scope === 'current' && providerCount === 0) {
      const providerName = PROVIDERS.find(p => p.id === activeProviderTab)?.name || activeProviderTab;
      addToast(`No API keys found for ${providerName} to clear.`, 'info', 3000);
      return;
    }
    
    setClearApiScope(scope);
    setIsClearApiConfirmOpen(true);
  };

  const handleConfirmClearApiKeys = () => {
    if (clearApiScope === 'all') {
      const count = apiKeys.length;
      handleCleanKeys('all');
      addToast(`Permanently cleared all ${count} API keys from vault.`, 'success', 4000);
    } else {
      const count = apiKeys.filter(k => k.provider === activeProviderTab).length;
      const providerName = PROVIDERS.find(p => p.id === activeProviderTab)?.name || activeProviderTab;
      handleCleanKeys(activeProviderTab);
      addToast(`Cleared ${count} keys for ${providerName}.`, 'success', 4000);
    }
    setIsClearApiConfirmOpen(false);
  };

  const toggleField = (field: string, isActive: boolean) => {
    setUserOffFields(prev => ({ ...prev, [field]: !isActive }));
    if (isActive) {
      markFieldManual(field);
    }
    setOptions(prev => ({
      ...prev,
      activeFields: { ...prev.activeFields, [field]: isActive }
    }));
  };

  const toggleLock = (field: string, isLocked: boolean) => {
    if (isLocked) {
      markFieldManual(field);
    } else {
      // Unlocking immediately hands the field back to dynamic AI auto-fill in Auto-Run Mode
      setAutoFilledFields(prev => ({ ...prev, [field]: true }));
    }
    setOptions(prev => {
      const nextLockedFields = { ...(prev.lockedFields || {}), [field]: isLocked };
      const nextLockedPools = { ...(prev.lockedPools || {}) };
      if (isLocked) {
        const currentVal = (prev as any)[field];
        if (currentVal && currentVal !== 'Default / Auto') {
          nextLockedPools[field] = [String(currentVal)];
        } else {
          nextLockedPools[field] = [];
        }
      } else {
        delete nextLockedPools[field];
      }
      return {
        ...prev,
        lockedFields: nextLockedFields,
        lockedPools: nextLockedPools
      };
    });
  };

  const updateLockedPool = (field: string, values: string[], activePick?: string) => {
    markFieldManual(field);
    setOptions(prev => {
      const cleanValues = values.filter(v => v && v !== 'Default / Auto');
      const nextLockedPools = { ...(prev.lockedPools || {}), [field]: cleanValues };
      const currentVal = (prev as any)[field];
      const nextVal = activePick && cleanValues.includes(activePick)
        ? activePick
        : (cleanValues.includes(currentVal) ? currentVal : (cleanValues.length > 0 ? cleanValues[0] : 'Default / Auto'));
      return {
        ...prev,
        [field]: nextVal,
        lockedPools: nextLockedPools
      };
    });
  };

  const scrollToTop = useCallback(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const scrollToBottom = useCallback(() => {
    const scrollContainer = mainScrollRef.current;
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: scrollContainer.scrollHeight, behavior: 'smooth' });
    }
  }, []);

  const resetWorkspace = useCallback(() => {
    setIsResetConfirmOpen(true);
  }, []);

  useEffect(() => {
    const scrollContainer = mainScrollRef.current;
    if (!scrollContainer) return;
    
    const handleScroll = () => {
      setShowScrollTop(scrollContainer.scrollTop > 400);
      setShowScrollBottom(
        scrollContainer.scrollHeight - scrollContainer.scrollTop - scrollContainer.clientHeight > 100
      );
    };
    
    handleScroll();
    scrollContainer.addEventListener('scroll', handleScroll);
    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, [batches]);

  const executeWithKeyRotation = async <T,>(
    operation: (
      keyRecord: { id: string, key: string, provider: 'gemini'|'groq'|'mistral'|'openrouter' },
      fallbackModel?: string,
      onAttempt?: (info: { provider: 'gemini'|'groq'|'mistral'|'openrouter'; model: string; statusMessage?: string }) => void
    ) => Promise<T>,
    providerOverride?: 'gemini' | 'groq' | 'mistral' | 'openrouter',
    strictProvider: boolean = false,
    stage: 'analyzing' | 'generating' = 'generating',
    modelOverride?: string
  ): Promise<T> => {
    const effectiveModel = modelOverride || options.model;
    const activeModelObj = OPTIONS.model.find(m => m.value === effectiveModel);
    const requiredProvider = providerOverride || (activeModelObj ? (activeModelObj as any).provider as 'gemini'|'groq'|'mistral'|'openrouter' : 'gemini');

    // Always read latest refs so Step 2 (Generate) in Auto-Run sees key rotations/invalidations from Step 1 (Analyze) immediately
    const latestKeys = apiKeysRef.current;
    const latestActiveKeyId = activeKeyIdRef.current;
    const now = Date.now();
    // Prune expired 429 cooldowns
    rateLimitedKeysRef.current.forEach((until, id) => {
      if (until <= now) rateLimitedKeysRef.current.delete(id);
    });

    const allKeys = latestKeys.map(k => ({ ...k, provider: (k.provider || 'gemini') as 'gemini'|'groq'|'mistral'|'openrouter' }));

    // Prioritize the requested provider's keys
    const preferredKeys = allKeys.filter(k => k.provider === requiredProvider);
    const otherKeys = strictProvider ? [] : allKeys.filter(k => k.provider !== requiredProvider);

    // Rotate preferred keys so activeKeyId (if it's preferred) is first, and prioritize healthy valid > untested > 429-cooled > invalid
    let prioritizedPreferred = [];
    const currentIdx = preferredKeys.findIndex(k => k.id === latestActiveKeyId);
    if (currentIdx !== -1) {
      prioritizedPreferred = [...preferredKeys.slice(currentIdx), ...preferredKeys.slice(0, currentIdx)];
    } else {
      prioritizedPreferred = [...preferredKeys];
    }

    const getKeyWeight = (k: { id: string; status?: string }) => {
      if (k.status === 'invalid') return 3;
      const cooledUntil = rateLimitedKeysRef.current.get(k.id);
      if (cooledUntil && cooledUntil > now) return 2;
      return k.status === 'valid' ? 0 : 1;
    };
    prioritizedPreferred.sort((a, b) => getKeyWeight(a) - getKeyWeight(b));
    otherKeys.sort((a, b) => getKeyWeight(a) - getKeyWeight(b));

    const serverGeminiFallback = { id: 'system', key: '', provider: 'gemini' as const };
    // If all preferred keys are currently on 429 cooldown or invalid, put healthy otherKeys ahead of cooled/invalid preferred keys
    const healthyPreferred = prioritizedPreferred.filter(k => getKeyWeight(k) < 2);
    const degradedPreferred = prioritizedPreferred.filter(k => getKeyWeight(k) >= 2);
    const healthyOther = otherKeys.filter(k => getKeyWeight(k) < 2);
    const degradedOther = otherKeys.filter(k => getKeyWeight(k) >= 2);

    let keysToTry: Array<{ id: string; key: string; provider: 'gemini'|'groq'|'mistral'|'openrouter'; status?: string }> = [
      ...healthyPreferred,
      ...healthyOther,
    ];

    if (requiredProvider === 'gemini' || !strictProvider) {
      const serverCooled = (rateLimitedKeysRef.current.get('system') || 0) > now;
      if (!serverCooled) {
        keysToTry.push(serverGeminiFallback);
      }
      keysToTry.push(...degradedPreferred, ...degradedOther);
      if (serverCooled) {
        keysToTry.push(serverGeminiFallback);
      }
    } else {
      keysToTry.push(...degradedPreferred, ...degradedOther);
    }

    if (keysToTry.length === 0) {
      setActiveProviderTab(requiredProvider);
      setIsModalOpen(true);
      throw new Error(`No API key configured for ${requiredProvider.toUpperCase()}. Please add one.`);
    }

    const maxRetriesPerKey = 2;
    let lastError: any = null;

    const getMaskedKeyLabel = (rec: { id: string; key: string }) => {
      if (rec.id === 'system') return 'CLOUD DEFAULT KEY';
      const trimmed = (rec.key || '').trim();
      if (!trimmed) return 'CUSTOM KEY';
      if (trimmed.length <= 10) {
        return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
      }
      return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
    };

    const getShortModelName = (modelId: string) => {
      const match = OPTIONS.model.find(m => m.value === modelId);
      return match ? match.label : modelId;
    };

    let monitorEventSeq = 0;
    const appendMonitorEvent = (
      prevEvents: Array<{ id: number; text: string; tone: 'active' | 'switch' | 'retry' | 'warn' }>,
      text: string,
      tone: 'active' | 'switch' | 'retry' | 'warn'
    ) => {
      if (prevEvents.length > 0 && prevEvents[prevEvents.length - 1].text === text) {
        return prevEvents;
      }
      monitorEventSeq += 1;
      return [...prevEvents.slice(-3), { id: Date.now() + monitorEventSeq, text, tone }];
    };

    const getInitialModelForKey = (rec: { id: string; key: string; provider: 'gemini'|'groq'|'mistral'|'openrouter' }, fallbackModel?: string) => {
      if (stage === 'analyzing') {
        const isVisionStage = autoFillMode === 'image' && !!referenceImage;
        if (rec.provider === 'gemini') return rec.key ? 'gemini-2.5-flash' : 'gemini-4-hydrogen';
        if (rec.provider === 'groq') return isVisionStage ? 'meta-llama/llama-4-scout-17b-16e-instruct' : 'llama-3.3-70b-versatile';
        if (rec.provider === 'mistral') return isVisionStage ? 'pixtral-12b-2409' : 'mistral-small-latest';
        return isVisionStage ? 'google/gemma-3-27b-it:free' : 'meta-llama/llama-3.3-70b-instruct:free';
      }
      if (fallbackModel) return fallbackModel;
      return effectiveModel;
    };

    const firstKey = keysToTry[0];
    const firstFallbackModel =
      firstKey && firstKey.provider !== requiredProvider
        ? OPTIONS.model.find(m => (m as any).provider === firstKey.provider)?.value
        : undefined;
    const initialRequestedModel = firstKey ? getInitialModelForKey(firstKey, firstFallbackModel) : effectiveModel;
    const initialRequestedProvider = firstKey?.provider || requiredProvider;
    const firstMaskedKey = firstKey ? getMaskedKeyLabel(firstKey) : 'CUSTOM KEY';

    setApiTrackerState({
      visible: true,
      stage,
      totalKeys: keysToTry.length,
      currentKeyIndex: 1,
      currentKeyId: firstKey?.id || null,
      currentKeyLabel: firstMaskedKey,
      currentProvider: firstKey?.provider?.toUpperCase() || null,
      currentModel: initialRequestedModel,
      attempt: 1,
      maxAttempts: firstKey?.id === 'system' ? 1 : maxRetriesPerKey,
      failedKeys: [],
      statusMessage: stage === 'analyzing' ? 'ANALYZING REFERENCE...' : 'ESTABLISHING CONNECTION...',
      startedAt: Date.now(),
      events: [
        {
          id: Date.now(),
          text: `#1 ${initialRequestedProvider.toUpperCase()} • ${getShortModelName(initialRequestedModel)} (${firstMaskedKey})`,
          tone: 'active'
        }
      ]
    });

    let lastUsedProvider: string = initialRequestedProvider;
    let lastUsedModel: string = initialRequestedModel;

    const handleAttemptUpdate = (info: { provider: 'gemini'|'groq'|'mistral'|'openrouter'; model: string; statusMessage?: string }) => {
      const modelChanged = info.model !== lastUsedModel || info.provider !== lastUsedProvider;
      lastUsedProvider = info.provider;
      lastUsedModel = info.model;
      setApiTrackerState(prev => ({
        ...prev,
        currentProvider: info.provider.toUpperCase(),
        currentModel: info.model,
        statusMessage: info.statusMessage || prev.statusMessage,
        events: modelChanged
          ? appendMonitorEvent(
              prev.events,
              `MODEL SWITCH → ${info.provider.toUpperCase()} • ${getShortModelName(info.model)}`,
              'switch'
            )
          : prev.events
      }));
    };

    for (let keyIdx = 0; keyIdx < keysToTry.length; keyIdx++) {
      const keyRecord = keysToTry[keyIdx];
      const maskedKey = getMaskedKeyLabel(keyRecord);

      // Find a default model for this provider if it's not the requiredProvider
      let fallbackModel = undefined;
      if (keyRecord.provider !== requiredProvider) {
        const defaultForProv = OPTIONS.model.find(m => (m as any).provider === keyRecord.provider);
        if (defaultForProv) {
          fallbackModel = defaultForProv.value;
        }
      }

      const retriesForThisKey = keyRecord.id === 'system' ? 1 : maxRetriesPerKey;
      const expectedModelForKey = getInitialModelForKey(keyRecord, fallbackModel);
      lastUsedProvider = keyRecord.provider;
      lastUsedModel = expectedModelForKey;

      for (let attempt = 1; attempt <= retriesForThisKey; attempt++) {
        try {
          setApiTrackerState(prev => ({
            ...prev,
            stage,
            attempt,
            maxAttempts: retriesForThisKey,
            currentKeyIndex: keyIdx + 1,
            currentKeyId: keyRecord.id,
            currentKeyLabel: maskedKey,
            currentProvider: keyRecord.provider.toUpperCase(),
            currentModel: expectedModelForKey,
            statusMessage:
              attempt > 1
                ? `RETRYING ${keyRecord.provider.toUpperCase()} (${attempt}/${retriesForThisKey})...`
                : keyIdx > 0
                  ? `SWITCHED TO ${keyRecord.provider.toUpperCase()} (#${keyIdx + 1}/${keysToTry.length})...`
                  : stage === 'analyzing'
                    ? `ANALYZING VIA ${keyRecord.provider.toUpperCase()}...`
                    : `GENERATING VIA ${keyRecord.provider.toUpperCase()}...`,
            events:
              attempt > 1
                ? appendMonitorEvent(
                    prev.events,
                    `RETRY #${keyIdx + 1} (${attempt}/${retriesForThisKey}) • ${maskedKey}`,
                    'retry'
                  )
                : keyIdx > 0
                  ? appendMonitorEvent(
                      prev.events,
                      `ACTIVE #${keyIdx + 1} ${keyRecord.provider.toUpperCase()} • ${getShortModelName(expectedModelForKey)} (${maskedKey})`,
                      'active'
                    )
                  : prev.events
          }));
          const result = await operation(keyRecord, fallbackModel, handleAttemptUpdate);
          rateLimitedKeysRef.current.delete(keyRecord.id);
          if (keyRecord.id !== 'system') {
            if (keyRecord.id !== activeKeyIdRef.current) {
              activeKeyIdRef.current = keyRecord.id;
              setActiveKeyId(keyRecord.id);
            }
            const nextKeys = apiKeysRef.current.map(k =>
              k.id === keyRecord.id ? { ...k, status: 'valid' as const, errorMessage: undefined } : k
            );
            apiKeysRef.current = nextKeys;
            setApiKeys(nextKeys);
            if (authUserRef.current && isProfileReadyRef.current) {
              persistApiKeyStatusToCloud(authUserRef.current.uid, keyRecord.id, 'valid');
            }
          }

          // Notify user clearly if key rotation or model fallback occurred
          const rotatedOrSwitched =
            keyIdx > 0 ||
            lastUsedProvider !== initialRequestedProvider ||
            lastUsedModel !== initialRequestedModel;
          if (rotatedOrSwitched) {
            const matchedModelLabel = OPTIONS.model.find(m => m.value === lastUsedModel)?.label || lastUsedModel;
            addToast(
              `Auto-switched to ${lastUsedProvider.toUpperCase()} • ${matchedModelLabel} (${maskedKey})`,
              'info',
              3500
            );
          }

          setApiTrackerState(prev => ({ ...prev, statusMessage: 'TRANSMISSION COMPLETE.', visible: false }));
          return result;
        } catch (err: any) {
          if ((keyRecord.id !== 'system' && keyRecord.provider === requiredProvider) || !lastError) {
            lastError = err;
          }
          console.warn(`Attempt ${attempt} failed with key ${maskedKey} (${keyRecord.provider}):`, err);
          
          const errLower = String(err?.message || '').toLowerCase();
          const isPermanentAuthError =
            errLower.includes('401') ||
            errLower.includes('403') ||
            errLower.includes('api_key_invalid') ||
            errLower.includes('api key not valid') ||
            errLower.includes('invalid api key') ||
            errLower.includes('unauthorized') ||
            errLower.includes('permission_denied') ||
            errLower.includes('forbidden') ||
            errLower.includes('ip_referer_blocked') ||
            errLower.includes('project deleted');

          const isRateLimitError =
            errLower.includes('429') ||
            errLower.includes('quota') ||
            errLower.includes('resource_exhausted') ||
            errLower.includes('rate limit');

          const isTimeoutOrOverloadError =
            errLower.includes('504') ||
            errLower.includes('503') ||
            errLower.includes('timed out') ||
            errLower.includes('timeout') ||
            errLower.includes('aborted') ||
            errLower.includes('unavailable') ||
            errLower.includes('overloaded');

          const isImmediateRotateError =
            isPermanentAuthError ||
            isRateLimitError ||
            isTimeoutOrOverloadError ||
            errLower.includes('404') ||
            errLower.includes('not found') ||
            errLower.includes('decommissioned');

          const isLastAttempt = isImmediateRotateError || attempt === retriesForThisKey;
          const isLastKey = keyIdx === keysToTry.length - 1;
          
          if (isLastAttempt) {
             const failReason = isRateLimitError
               ? 'QUOTA/429'
               : isPermanentAuthError
                 ? 'INVALID KEY'
                 : isTimeoutOrOverloadError
                   ? (errLower.includes('504') || errLower.includes('timed out') || errLower.includes('timeout') ? 'TIMEOUT' : 'OVERLOADED')
                   : 'FAILED';
             setApiTrackerState(prev => ({
               ...prev,
               failedKeys: prev.failedKeys.includes(keyRecord.id) ? prev.failedKeys : [...prev.failedKeys, keyRecord.id],
               events: appendMonitorEvent(
                 prev.events,
                 `#${keyIdx + 1} ${maskedKey} (${failReason})`,
                 'warn'
               )
             }));
             if (isRateLimitError) {
               // Cooldown rate-limited key for 60s so immediate next step/click skips it cleanly
               rateLimitedKeysRef.current.set(keyRecord.id, Date.now() + 60_000);
             } else if (isTimeoutOrOverloadError) {
               // Cooldown stalled/timed-out key for 45s so immediate next click uses a responsive standby key
               rateLimitedKeysRef.current.set(keyRecord.id, Date.now() + 45_000);
             }
             // Mark permanently invalid user keys synchronously so they are deprioritized immediately
             if (keyRecord.id !== 'system' && isPermanentAuthError) {
               const cleanErr = formatApiErrorMessage(err, keyRecord.provider);
               const nextKeys = apiKeysRef.current.map(k =>
                 k.id === keyRecord.id ? { ...k, status: 'invalid' as const, errorMessage: cleanErr } : k
               );
               apiKeysRef.current = nextKeys;
               setApiKeys(nextKeys);
               if (authUserRef.current && isProfileReadyRef.current) {
                 persistApiKeyStatusToCloud(authUserRef.current.uid, keyRecord.id, 'invalid');
               }
             }
          }

          if (!isLastAttempt) {
            const backoffMs = 350; // Fast 350ms retry for transient network hiccups
            setApiTrackerState(prev => ({ ...prev, statusMessage: `RETRYING ${keyRecord.provider.toUpperCase()} (${attempt}/${retriesForThisKey})...` }));
            await new Promise(resolve => setTimeout(resolve, backoffMs));
          } else if (!isLastKey) {
            const nextRec = keysToTry[keyIdx + 1];
            setApiTrackerState(prev => ({
              ...prev,
              statusMessage: `ROTATING TO ${nextRec.provider.toUpperCase()} (#${keyIdx + 2}/${keysToTry.length})...`
            }));
            break;
          }
        }
      }
    }

    setApiTrackerState(prev => ({ ...prev, visible: false }));
    setIsModalOpen(true);
    const apiErrorDetail = lastError?.message ? `: ${lastError.message}` : '';
    throw new Error(keysToTry.length > 1 
      ? `All available API keys have failed${apiErrorDetail}. Please verify or add a new API key.`
      : `Your API key failed${apiErrorDetail}. Please verify or add a new API key.`);
  };

  // Option Value Normalizer to map Gemini predictions (whether value or label) safely to valid option values
  const normalizeOptionValue = (field: string, rawValue: any): string => {
    if (!rawValue || rawValue === 'Default / Auto') return 'Default / Auto';
    const valStr = String(rawValue).trim();
    const fieldOptions = (OPTIONS as any)[field];
    if (!Array.isArray(fieldOptions)) return valStr;

    // 1. Direct match with opt.value (ignoring category headers)
    const exactMatch = fieldOptions.find((opt: any) => opt.value === valStr && !String(opt.value).startsWith('header_'));
    if (exactMatch) return String(exactMatch.value);

    // 2. Direct match with opt.label
    const labelMatch = fieldOptions.find((opt: any) => opt.label === valStr && !String(opt.value).startsWith('header_'));
    if (labelMatch) return String(labelMatch.value);

    // 3. Case-insensitive / punctuation-insensitive match (handling en-dashes, hyphens, extra spaces)
    const clean = (s: string) => s.toLowerCase().replace(/[\u2013\u2014-]/g, '-').replace(/\s+/g, ' ').trim();
    const cleanedVal = clean(valStr);
    const looseMatch = fieldOptions.find((opt: any) => 
      !String(opt.value).startsWith('header_') && 
      (clean(String(opt.value)) === cleanedVal || clean(String(opt.label)) === cleanedVal)
    );
    if (looseMatch) return String(looseMatch.value);

    return 'Default / Auto';
  };

  const handlePdfBriefUpload = async (file: File) => {
    const sessionId = ++pdfSessionIdRef.current;
    setReferenceImage(null);
    setReferencePdfFile(file);
    setReferencePdfContent(null);
    setPdfIdeas([]);
    setSelectedPdfIdeaId(null);
    setActiveAnalyzedPdfIdeaId(null);
    setProcessingPdfIdeaId(null);
    manualPdfIdeaPickRef.current = null;
    setErrorMessage(null);
    setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
    setIsExtractingPdfIdeas(true);

    try {
      const extracted = await extractContentFromPdfFile(file);
      if (pdfSessionIdRef.current !== sessionId) return;
      setReferencePdfContent(extracted);

      const activeModelObj = OPTIONS.model.find(m => m.value === options.model);
      const providerToUse = activeModelObj ? activeModelObj.provider as 'gemini'|'groq'|'mistral'|'openrouter' : 'gemini';

      const ideas = await executeWithKeyRotation((keyRecord, _fallbackModel, onAttempt) => {
        return extractPdfBriefIdeas(extracted, keyRecord.key, keyRecord.provider, [], 5, onAttempt);
      }, providerToUse, false, 'analyzing');

      if (pdfSessionIdRef.current !== sessionId) return;
      setPdfIdeas(ideas);
      addToast(`Extracted ${ideas.length} image ideas from "${file.name}".`, 'success', 3500);
    } catch (err: any) {
      if (pdfSessionIdRef.current !== sessionId) return;
      console.warn('PDF brief upload failed:', err);
      setErrorMessage(err?.message || 'Failed to read ideas from this PDF.');
      addToast(err?.message || 'Failed to extract image ideas from PDF.', 'error', 5000);
    } finally {
      if (pdfSessionIdRef.current === sessionId) {
        setIsExtractingPdfIdeas(false);
        setApiTrackerState(prev => ({ ...prev, visible: false }));
      }
    }
  };

  const handleLoadMorePdfIdeas = async () => {
    if (!referencePdfContent || isExtractingPdfIdeas || isAnalyzing || isGenerating) return;
    const sessionId = pdfSessionIdRef.current;
    setIsExtractingPdfIdeas(true);
    setErrorMessage(null);
    try {
      const activeModelObj = OPTIONS.model.find(m => m.value === options.model);
      const providerToUse = activeModelObj ? activeModelObj.provider as 'gemini'|'groq'|'mistral'|'openrouter' : 'gemini';
      const existingTitles = pdfIdeas.map(i => i.title);

      const moreIdeas = await executeWithKeyRotation((keyRecord, _fallbackModel, onAttempt) => {
        return extractPdfBriefIdeas(referencePdfContent, keyRecord.key, keyRecord.provider, existingTitles, 5, onAttempt);
      }, providerToUse, false, 'analyzing');

      if (pdfSessionIdRef.current !== sessionId) return;
      setPdfIdeas(prev => [...prev, ...moreIdeas]);
      addToast(`Added ${moreIdeas.length} more fresh image ideas from PDF.`, 'success', 3000);
    } catch (err: any) {
      if (pdfSessionIdRef.current !== sessionId) return;
      console.warn('Load more PDF ideas failed:', err);
      addToast(err?.message || 'Could not extract additional ideas from PDF.', 'error', 4500);
    } finally {
      if (pdfSessionIdRef.current === sessionId) {
        setIsExtractingPdfIdeas(false);
        setApiTrackerState(prev => ({ ...prev, visible: false }));
      }
    }
  };

  const handleRemovePdfIdea = (ideaId: string) => {
    setPdfIdeas(prev => prev.filter(i => i.id !== ideaId));
    if (selectedPdfIdeaId === ideaId) setSelectedPdfIdeaId(null);
    if (activeAnalyzedPdfIdeaId === ideaId) setActiveAnalyzedPdfIdeaId(null);
    if (manualPdfIdeaPickRef.current === ideaId) manualPdfIdeaPickRef.current = null;
  };

  const handleReferenceFileSelected = (file: File | null) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      handlePdfBriefUpload(file);
      return;
    }
    if (!file.type.startsWith('image/')) {
      addToast('Please upload a JPG, PNG image or a Briefing PDF file.', 'warning', 3500);
      return;
    }
    clearPdfBrief();
    setReferenceImage(file);
    setErrorMessage(null);
  };

  const resolveNextPdfIdea = (): PdfBriefIdea | null => {
    if (pdfIdeas.length === 0) return null;
    if (manualPdfIdeaPickRef.current) {
      const picked = pdfIdeas.find(i => i.id === manualPdfIdeaPickRef.current);
      if (picked) return picked;
    }
    const nextPending = pdfIdeas.find(i => i.status === 'pending');
    if (nextPending) return nextPending;
    if (activeAnalyzedPdfIdeaId) {
      const activeYellow = pdfIdeas.find(i => i.id === activeAnalyzedPdfIdeaId && i.status === 'analyzed');
      if (activeYellow) return activeYellow;
    }
    const nextAnalyzed = pdfIdeas.find(i => i.status === 'analyzed');
    if (nextAnalyzed) return nextAnalyzed;
    return null;
  };

  const handleAutoFill = async () => {
    const isPdfBriefActive = autoFillMode === 'image' && !!referencePdfFile;
    const pdfSessionAtStart = pdfSessionIdRef.current;
    let targetPdfIdea: PdfBriefIdea | null = null;

    if (isPdfBriefActive) {
      if (pdfIdeas.length === 0) {
        if (referencePdfFile) await handlePdfBriefUpload(referencePdfFile);
        return;
      }
      const hadManualPick = !!manualPdfIdeaPickRef.current;
      targetPdfIdea = resolveNextPdfIdea();
      if (!targetPdfIdea) {
        await handleLoadMorePdfIdeas();
        return;
      }
      // If all Red ideas are done and the active Yellow idea's settings are already loaded in manual mode, generate directly!
      if (!autoRunMode && !hadManualPick && targetPdfIdea.status === 'analyzed' && targetPdfIdea.id === activeAnalyzedPdfIdeaId) {
        await handleGenerate(options, {
          mode: 'text',
          file: null,
          text: options.smartRefinementText.trim() || targetPdfIdea.srDescription,
          pdfIdeaId: targetPdfIdea.id
        });
        return;
      }
      manualPdfIdeaPickRef.current = null;
      setSelectedPdfIdeaId(targetPdfIdea.id);
      setProcessingPdfIdeaId(targetPdfIdea.id);
    }

    setIsAnalyzing(true);
    setErrorMessage(null);
    setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
    const runMode = autoFillMode;
    const runFile = runMode === 'image' && !isPdfBriefActive ? referenceImage : null;
    const runText = targetPdfIdea
      ? targetPdfIdea.srDescription
      : (runMode === 'text' ? (options.smartRefinementText.trim() || null) : null);
    let generatedInAutoRun = false;
    try {
      const basePreset = options;

      let input: any;
      if (targetPdfIdea) {
        input = {
          type: 'text' as const,
          description: `${targetPdfIdea.srDescription} (Target medium: ${targetPdfIdea.mediumHint}; keyword: ${targetPdfIdea.keyword})`
        };
      } else if (autoFillMode === 'image' && referenceImage) {
        const imageResult = await fileToBase64(referenceImage);
        input = { type: 'image' as const, data: imageResult.data, mimeType: imageResult.mimeType };
      } else {
        input = { type: 'text' as const, description: options.smartRefinementText };
      }
      
      const activeModelObj = OPTIONS.model.find(m => m.value === options.model);
      const providerToUse = activeModelObj ? activeModelObj.provider as 'gemini'|'groq'|'mistral'|'openrouter' : 'gemini';

      // Prepare visual options, stripping non-selectable headers and passing compact value strings
      const visualOptions: any = {};
      Object.keys(OPTIONS).forEach(k => {
        if (k === 'model') return;
        const opts = (OPTIONS as any)[k];
        if (Array.isArray(opts)) {
          visualOptions[k] = opts
            .filter((opt: any) => !String(opt.value).startsWith('header_'))
            .map((opt: any) => opt.value);
        } else {
          visualOptions[k] = opts;
        }
      });

      // Always send FULL visualOptions to analysis so AI classifies the uploaded image/text accurately
      // without being blinded by locked fields; user locks & OFF toggles are enforced deterministically below.
      const lockedPools = basePreset.lockedPools || {};
      const lockedKeys = Object.keys(basePreset.lockedFields || {}).filter(k => basePreset.lockedFields[k]);

      const passedPreservation = !!options.productPreservation;
      const preservationType = options.preservationType || 'product';
      const result = await executeWithKeyRotation((keyRecord, fallbackModel, onAttempt) => {
        const passedOptions = fallbackModel ? { ...visualOptions, model: fallbackModel } : visualOptions;
        return analyzeReferenceAndSuggestSettings(input, passedOptions, keyRecord.key, keyRecord.provider, passedPreservation, preservationType, onAttempt);
      }, providerToUse, false, 'analyzing');
      
      const rawSettings = { ...result.settings };
      delete rawSettings.model;

      const configurableFieldKeys = [
        'subject', 'characterBackground', 'ageRange', 'interaction', 'targetMarket',
        'imageMedium', 'visualType', 'materialStyle', 'conceptFocus', 'authenticity',
        'environment', 'colorMood', 'qualityCamera', 'framing', 'cameraAngle',
        'subjectPosition', 'lighting', 'shadowStyle'
      ];

      // Initialize EVERY configurable field to 'Default / Auto' first so omitted AI keys
      // can NEVER inherit stale unlocked values from basePreset via spread!
      const newSettings: Record<string, any> = {};
      configurableFieldKeys.forEach(k => {
        newSettings[k] = 'Default / Auto';
      });
      Object.keys(rawSettings).forEach(k => {
        newSettings[k] = normalizeOptionValue(k, rawSettings[k]);
      });

      const resetActiveFields = Object.keys(basePreset.activeFields).reduce((acc, key) => ({...acc, [key]: false}), {} as Record<string, boolean>);
      
      const nextActiveFields: Record<string, boolean> = {
        ...resetActiveFields,
        ...(result.activeFields || {}),
        smartRefinement: true
      };

      const nonHumanSubjectKeywords = [
        'Domestic Pet', 'Wild Animal', 'Bird', 'Marine', 'Macro',
        'Still life', 'No person', 'Isolated Object', 'Background',
        'Abstract Shape', 'Icon / Logo'
      ];
      const aiDetectedNonHuman = nonHumanSubjectKeywords.some(kw => String(newSettings.subject || '').includes(kw));
      const presetSubjectIsNonHuman = nonHumanSubjectKeywords.some(kw => String(basePreset.subject || '').includes(kw));

      const runLockedFields: Record<string, boolean> = { ...(basePreset.lockedFields || {}) };
      const runLockedPools: Record<string, string[]> = JSON.parse(JSON.stringify(basePreset.lockedPools || {}));
      const preservedManualFields = new Set<string>();

      if (autoRunMode) {
        // In Auto-Run Mode (live visible settings):
        // 1. User-disabled toggles (userOffFields) stay OFF across runs, while context auto-offs from a prior non-human image can re-enable cleanly on a new human image!
        // 2. Explicitly LOCKED / Multi-Locked fields strictly enforce their saved value or pool
        //    (except when an uploaded non-human image would conflict with a human subject lock).
        // 3. Manually chosen (non-default, non-auto-filled) settings are HONORED across runs!
        // 4. Fields left on 'Default / Auto' OR AI auto-filled from the previous run dynamically re-analyze and update visibly!
        configurableFieldKeys.forEach(k => {
          const isExplicitlyUserOff = !!userOffFields[k];
          const presetVal = (basePreset as any)[k];
          const isFieldLocked = !!basePreset.lockedFields?.[k];
          const pool = (lockedPools[k] || []).filter((v: string) => v && v !== 'Default / Auto');
          // For PDF Brief ideas, every idea in the queue can be a completely different category (Photo / 3D / Pattern / Background),
          // so ONLY explicitly locked fields stay fixed while all unlocked fields dynamically update to match the active PDF idea.
          const isManuallyChosen = !targetPdfIdea && !isFieldLocked && !!presetVal && presetVal !== 'Default / Auto' && !autoFilledFields?.[k];

          if (isExplicitlyUserOff) {
            newSettings[k] = presetVal ?? 'Default / Auto';
            nextActiveFields[k] = false;
            runLockedFields[k] = false;
            delete runLockedPools[k];
            return;
          }

          if (isFieldLocked) {
            // Protect non-human images & non-human PDF brief ideas (food, bird, product, abstract wallpaper, pattern) from being overwritten by a human subject lock
            if ((input.type === 'image' || !!targetPdfIdea) && k === 'subject' && aiDetectedNonHuman && !presetSubjectIsNonHuman) {
              nextActiveFields[k] = true;
              runLockedFields.subject = false;
              delete runLockedPools.subject;
              return;
            }
            if (pool.length > 1) {
              if (!newSettings[k] || !pool.includes(String(newSettings[k]))) {
                newSettings[k] = pool[0];
              }
            } else if (pool.length === 1) {
              newSettings[k] = pool[0];
            } else if (presetVal !== undefined) {
              newSettings[k] = presetVal;
            }
            // Keep locked fields ACTIVE here; deterministic applyContextRelevanceToActiveFields handles true physical impossibilities
            nextActiveFields[k] = true;
            return;
          }

          if (isManuallyChosen) {
            // Same non-human guard so a human subject dropdown never turns a food/bird/abstract/pattern image or PDF idea into a person
            if ((input.type === 'image' || !!targetPdfIdea) && k === 'subject' && aiDetectedNonHuman && !presetSubjectIsNonHuman) {
              nextActiveFields[k] = true;
              return;
            }
            newSettings[k] = presetVal;
            nextActiveFields[k] = true;
            preservedManualFields.add(k);
            // Enforce manually configured Auto-Run settings at generation time (without mutating saved lock UI state)
            runLockedFields[k] = true;
            runLockedPools[k] = [String(presetVal)];
          }
          // Default / Auto or stale AI-auto-filled fields keep AI's fresh analysis
        });
      } else {
        // Classic 2-step mode: Restore locked fields values cleanly; deterministic applyContextRelevanceToActiveFields disables truly incompatible ones
        lockedKeys.forEach(k => {
          if (userOffFields[k]) {
            newSettings[k] = (basePreset as any)[k] ?? 'Default / Auto';
            nextActiveFields[k] = false;
            return;
          }
          if ((input.type === 'image' || !!targetPdfIdea) && k === 'subject' && aiDetectedNonHuman && !presetSubjectIsNonHuman) {
            nextActiveFields[k] = true;
            runLockedFields.subject = false;
            delete runLockedPools.subject;
            return;
          }
          const pool = (lockedPools[k] || (options[k as keyof PromptOptions] ? [String(options[k as keyof PromptOptions])] : [])).filter((v: string) => v && v !== 'Default / Auto');
          if (pool.length > 1) {
            if (newSettings[k] && pool.includes(String(newSettings[k]))) {
              // Keep AI selection within allowed pool
            } else if (pool.length > 0) {
              (newSettings as any)[k] = pool[0];
            }
          } else if (pool.length === 1) {
            (newSettings as any)[k] = pool[0];
          } else if (options[k as keyof PromptOptions] !== undefined) {
            (newSettings as any)[k] = options[k as keyof PromptOptions];
          }
          nextActiveFields[k] = true;
        });
      }

      // Ensure Medium and Visual Type / Material compatibility AFTER restoring locked/manual fields
      const photoVisuals = ['Standard photo', 'Ultra Realistic', 'Cinematic', 'Cinematic Film (Kodak Portra)', 'Minimalist Studio Photo', 'Hyper Detailed', 'Documentary / Editorial'];
      const threeDVisuals = ['Premium 3D Icon', '3D Render', '3D illustration', 'Isometric 3D', 'Claymorphism', 'Abstract Environmental 3D'];
      const artVisuals = ['Anime Style', 'Oil Painting', 'Minimalist Vector', 'Flat Illustration', 'Flat Line Icon', 'Paper Cut Art', 'Line Art'];

      const isMediumUserForced = !!runLockedFields.imageMedium || preservedManualFields.has('imageMedium');
      const isVisualUserForced = !!runLockedFields.visualType || preservedManualFields.has('visualType');
      const isMaterialUserForced = !!runLockedFields.materialStyle || preservedManualFields.has('materialStyle');

      // If user explicitly chose Visual Style (without forcing Image Medium), align Image Medium to match it
      if (isVisualUserForced && !isMediumUserForced && newSettings.visualType && newSettings.visualType !== 'Default / Auto') {
        if (photoVisuals.includes(newSettings.visualType)) {
          newSettings.imageMedium = 'Photography';
          nextActiveFields.imageMedium = true;
        } else if (threeDVisuals.includes(newSettings.visualType)) {
          newSettings.imageMedium = '3D & CGI';
          nextActiveFields.imageMedium = true;
        } else if (artVisuals.includes(newSettings.visualType)) {
          newSettings.imageMedium = 'Art & Illustration';
          nextActiveFields.imageMedium = true;
        }
      }

      const effectiveMedium = newSettings.imageMedium || basePreset.imageMedium;
      if (effectiveMedium && effectiveMedium !== 'Default / Auto') {
        const currentVisual = newSettings.visualType;
        if (currentVisual && currentVisual !== 'Default / Auto' && (!isVisualUserForced || isMediumUserForced)) {
          let isCompatible = true;
          if (effectiveMedium === 'Photography') {
            isCompatible = photoVisuals.includes(currentVisual);
          } else if (effectiveMedium === '3D & CGI') {
            isCompatible = threeDVisuals.includes(currentVisual);
          } else if (effectiveMedium === 'Art & Illustration') {
            isCompatible = artVisuals.includes(currentVisual);
          }
          if (!isCompatible && !runLockedFields.visualType) {
            newSettings.visualType = 'Default / Auto';
          }
        }
        if (effectiveMedium === 'Photography' && (!isMaterialUserForced || isMediumUserForced) && !runLockedFields.materialStyle) {
          const is3DMaterial = ['Glassmorphism', 'Clay', 'Frosted'].some(m => String(newSettings.materialStyle || '').includes(m));
          if (is3DMaterial) {
            newSettings.materialStyle = 'Default / Auto';
          }
        }
      }
      
      let cleanSrText = targetPdfIdea
        ? (result.smartRefinement || targetPdfIdea.srDescription)
        : (input.type === 'text' ? options.smartRefinementText : (result.smartRefinement || options.smartRefinementText));
      const isProdActive = !!options.productPreservation && (options.preservationType || 'product') === 'product';
      const isHumanActive = !!options.productPreservation && options.preservationType === 'human';
      if (isProdActive && cleanSrText) {
        cleanSrText = stripColorDescriptors(cleanSrText);
      } else if (isHumanActive && cleanSrText) {
        cleanSrText = stripBiometricDescriptors(cleanSrText);
      }

      if (isProdActive) {
        if (!runLockedFields.colorMood) {
          newSettings.colorMood = 'Default / Auto';
        }
        nextActiveFields.colorMood = false;
      }
      if (isHumanActive) {
        if (!runLockedFields.characterBackground) {
          newSettings.characterBackground = 'Default / Auto';
        }
        if (!runLockedFields.ageRange) {
          newSettings.ageRange = 'Default / Auto';
        }
        nextActiveFields.characterBackground = false;
        nextActiveFields.ageRange = false;
      }

      if (input.type === 'image' || !!targetPdfIdea) {
        ['conceptFocus', 'targetMarket', 'authenticity', 'qualityCamera'].forEach(metaField => {
          if (!runLockedFields[metaField] && !preservedManualFields.has(metaField)) {
            newSettings[metaField] = 'Default / Auto';
            nextActiveFields[metaField] = false;
          }
        });
      }

      // Keep unlocked 'Default / Auto' fields toggled OFF so the sidebar only highlights fields with concrete configured values
      configurableFieldKeys.forEach(k => {
        if (
          k !== 'subject' &&
          k !== 'imageMedium' &&
          !runLockedFields[k] &&
          !preservedManualFields.has(k) &&
          (!newSettings[k] || newSettings[k] === 'Default / Auto')
        ) {
          nextActiveFields[k] = false;
        }
      });

      // Deterministic Context-Aware Auto-Off: turn active toggle OFF ONLY when genuinely incompatible with the detected context
      const resolvedOptions: PromptOptions = {
        ...basePreset,
        ...newSettings,
        model: options.model,
        productPreservation: options.productPreservation,
        preservationType: options.preservationType,
        lockedFields: runLockedFields,
        lockedPools: runLockedPools
      };
      const finalActiveFields = applyContextRelevanceToActiveFields(
        nextActiveFields,
        runLockedFields,
        {
          subject: resolvedOptions.subject,
          imageMedium: resolvedOptions.imageMedium,
          visualType: resolvedOptions.visualType,
          productPreservation: resolvedOptions.productPreservation,
          preservationType: resolvedOptions.preservationType,
          environment: resolvedOptions.environment,
          shadowStyle: resolvedOptions.shadowStyle,
          lighting: resolvedOptions.lighting,
          colorMood: resolvedOptions.colorMood,
          smartRefinementText: cleanSrText
        },
        false
      );

      const newOptions: PromptOptions = {
        ...resolvedOptions,
        smartRefinementText: cleanSrText,
        isFromImageReference: input.type === 'image',
        activeFields: finalActiveFields
      };
      
      // Track AI-populated fields vs user-locked/manually-chosen fields so consecutive runs always re-analyze cleanly
      const nextAutoFilled: Record<string, boolean> = {};
      configurableFieldKeys.forEach(k => {
        nextAutoFilled[k] = !basePreset.lockedFields?.[k] && !preservedManualFields.has(k);
      });
      setAutoFilledFields(nextAutoFilled);

      // Keep UI lock icons & Multi-Lock pools exactly as the user configured them while showing live auto-filled values & active toggles
      const uiOptions: PromptOptions = {
        ...newOptions,
        lockedFields: { ...(basePreset.lockedFields || {}) },
        lockedPools: JSON.parse(JSON.stringify(basePreset.lockedPools || {}))
      };

      // Transition PDF Brief idea: Red (pending) -> Yellow (analyzed)
      const isSamePdfSession = !targetPdfIdea || pdfSessionIdRef.current === pdfSessionAtStart;
      if (targetPdfIdea && isSamePdfSession) {
        const analyzedId = targetPdfIdea.id;
        setPdfIdeas(prev => prev.map(item =>
          item.id === analyzedId ? { ...item, status: 'analyzed' } : item
        ));
        setActiveAnalyzedPdfIdeaId(analyzedId);
      }

      if (autoRunMode) {
        // Live-update all visible settings immediately so the user can inspect every change as prompts generate
        setOptions(uiOptions);
        setIsAnalyzing(false);
        generatedInAutoRun = true;
        await handleGenerate(newOptions, {
          mode: targetPdfIdea ? 'text' : runMode,
          file: runFile,
          text: (cleanSrText || '').trim() || runText,
          pdfIdeaId: (targetPdfIdea && isSamePdfSession) ? targetPdfIdea.id : null
        });
      } else {
        setOptions(uiOptions);
        setLastUsedReference({
          mode: runMode === 'image' && !targetPdfIdea ? 'both' : 'text',
          value: (cleanSrText || '').trim() || runText,
          file: runFile,
          status: 'success'
        });
        if (targetPdfIdea && isSamePdfSession) {
          // Stay on the Image/PDF tab so the user sees the idea turn Yellow in the queue
          addToast(`Idea "${targetPdfIdea.title}" analyzed (Yellow). Click Run Architect to generate prompts.`, 'success', 3500);
        } else if (runMode === 'image' && !targetPdfIdea) {
          setAutoFillMode('text');
          addToast("Image analyzed and settings auto-filled successfully.", "success");
        } else {
          addToast("Reference text analyzed and settings auto-filled successfully.", "success");
        }
      }
    } catch (err: any) {
      console.warn('Auto-fill failed:', err);
      setErrorMessage(err.message || 'Auto-fill failed');
      setLastUsedReference({
        mode: runMode,
        value: runText,
        file: runFile,
        status: 'error'
      });
    } finally {
      setProcessingPdfIdeaId(null);
      if (!generatedInAutoRun) {
        setIsAnalyzing(false);
        setApiTrackerState(prev => ({ ...prev, visible: false }));
      }
    }
  };

  const handleGenerate = useCallback(async (
    overrideOptions?: PromptOptions,
    refMeta?: { mode: 'image' | 'text'; file: File | null; text: string | null; pdfIdeaId?: string | null }
  ) => {
    const activeOpts: PromptOptions = (overrideOptions && typeof overrideOptions === 'object' && 'subject' in overrideOptions)
      ? overrideOptions
      : options;

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    setIsGenerating(true);
    setLoadingStepIdx(0);
    setErrorMessage(null);

    const shouldTrackSrStatus = !!refMeta || !!activeOpts.activeFields?.smartRefinement;
    const effectiveRefMode = refMeta ? refMeta.mode : autoFillMode;
    const effectiveRefFile = refMeta ? refMeta.file : (autoFillMode === 'image' || activeOpts.isFromImageReference ? referenceImage : null);
    const effectiveRefText = refMeta ? (refMeta.text?.trim() || null) : (activeOpts.smartRefinementText?.trim() || null);

    loadingIntervalRef.current = window.setInterval(() => {
      setLoadingStepIdx(prev => (prev + 1) % LOADING_STEPS.length);
    }, 1600);

    try {
      const history: HistoricalPrompt[] = batches.flatMap(batch => 
        batch.prompts
          .filter(p => p.text && p.text.trim().length > 0)
          .map(p => ({ text: p.text }))
      );
      
      const effectiveOptions = {
        ...activeOpts,
        productPreservation: !!activeOpts.productPreservation,
        preservationType: activeOpts.preservationType || 'product'
      };

      const results = await executeWithKeyRotation((keyRecord, fallbackModel, onAttempt) => {
        const passedOptions = fallbackModel ? { ...effectiveOptions, model: fallbackModel } : effectiveOptions;
        return generateStockPrompts(passedOptions, keyRecord.key, history, keyRecord.provider, false, 0, onAttempt);
      }, undefined, false, 'generating', effectiveOptions.model);

      const validResults = results.filter(r => r && typeof r.text === 'string' && r.text.trim().length > 0);
      if (validResults.length === 0) {
        throw new Error('The AI returned empty prompt text. Please retry or check your API key quota.');
      }

      const newPrompts: GeneratedPrompt[] = validResults.map((r, rIdx) => ({
        id: crypto.randomUUID(),
        text: r.text.trim(),
        copied: false,
        isMasterClone: rIdx === 0
      }));
      const newBatch: PromptBatch = { id: crypto.randomUUID(), timestamp: Date.now(), prompts: newPrompts };
      setBatches(prev => [newBatch, ...prev]);
      setDisplayedPresets(getRandomPresets(4));

      if (authUserRef.current) {
        const currentUid = authUserRef.current.uid;
        (async () => {
          try {
            if (!isProfileReadyRef.current && authUserRef.current) {
              await ensureUserProfile(authUserRef.current);
              isProfileReadyRef.current = true;
            }
            await savePromptBatchesToCloud(currentUid, [newBatch]);
          } catch (cloudErr) {
            addToast(formatCloudError(cloudErr), 'error', 5000);
          }
        })();
      }

      if (shouldTrackSrStatus && (effectiveRefFile || effectiveRefText)) {
        setLastUsedReference({
          mode: effectiveRefFile ? 'both' : effectiveRefMode,
          value: effectiveRefText,
          file: effectiveRefFile,
          status: 'success'
        });
      }

      // Transition active PDF Brief idea: Yellow (analyzed) -> Green (generated)
      const completedPdfIdeaId = refMeta?.pdfIdeaId
        ?? (activeOpts.activeFields?.smartRefinement && !activeOpts.isFromImageReference
          ? activeAnalyzedPdfIdeaIdRef.current
          : null);
      if (completedPdfIdeaId) {
        setPdfIdeas(prev => prev.map(item =>
          item.id === completedPdfIdeaId ? { ...item, status: 'generated' } : item
        ));
        if (activeAnalyzedPdfIdeaIdRef.current === completedPdfIdeaId) {
          setActiveAnalyzedPdfIdeaId(null);
        }
      }
    } catch (error: any) {
      console.warn('Generation failed:', error);
      setErrorMessage(error.message || "An unexpected error occurred while generating prompts.");
      if (shouldTrackSrStatus && (effectiveRefFile || effectiveRefText)) {
        setLastUsedReference({
          mode: effectiveRefFile ? 'both' : effectiveRefMode,
          value: effectiveRefText,
          file: effectiveRefFile,
          status: 'error'
        });
      }
    } finally {
      setIsGenerating(false);
      setApiTrackerState(prev => ({ ...prev, visible: false }));
      if (loadingIntervalRef.current) {
        clearInterval(loadingIntervalRef.current);
        loadingIntervalRef.current = null;
      }
    }
  }, [options, batches, apiKeys, activeKeyId, autoFillMode, referenceImage, addToast, formatCloudError]);

  const copyIndividual = (batchId: string, promptId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setBatches(prev => prev.map(b => {
      if (b.id === batchId) {
        return { ...b, prompts: b.prompts.map(p => p.id === promptId ? { ...p, copied: true } : p) };
      }
      return b;
    }));
    if (authUserRef.current && isProfileReadyRef.current) {
      markPromptCopiedInCloud(authUserRef.current.uid, promptId).catch((err) => {
        addToast(formatCloudError(err), 'error', 4000);
      });
    }
    addToast('Prompt copied to clipboard!', 'success', 2000);
  };

  const deleteIndividualPrompt = (batchId: string, promptId: string) => {
    setBatches(prev => prev.map(b => {
      if (b.id === batchId) {
        return { ...b, prompts: b.prompts.filter(p => p.id !== promptId) };
      }
      return b;
    }).filter(b => b.prompts.length > 0));
    if (authUserRef.current && isProfileReadyRef.current) {
      deletePromptsFromCloud(authUserRef.current.uid, [promptId]).catch((err) => {
        addToast(formatCloudError(err), 'error', 4000);
      });
    }
    addToast('Prompt removed from workspace.', 'info', 2000);
  };

  const copyAllWorkspacePrompts = () => {
    if (batches.length === 0) return;
    const allPrompts = batches.flatMap(batch => batch.prompts.map(p => p.text)).join('\n\n');
    const uncopiedIds = batches.flatMap(batch => batch.prompts.filter(p => !p.copied).map(p => p.id));
    navigator.clipboard.writeText(allPrompts);
    setIsAllCopied(true);
    setBatches(prev => prev.map(batch => ({...batch, prompts: batch.prompts.map(p => ({ ...p, copied: true }))})));
    if (authUserRef.current && isProfileReadyRef.current && uncopiedIds.length > 0) {
      markAllPromptsCopiedInCloud(authUserRef.current.uid, uncopiedIds).catch((err) => {
        addToast(formatCloudError(err), 'error', 4000);
      });
    }
    setTimeout(() => setIsAllCopied(false), 2000);
    setIsExportMenuOpen(false);
  };

  const handleExportFile = () => {
    if (batches.length === 0) return;
    const data = JSON.stringify(batches, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promptcraft-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsExportMenuOpen(false);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed) && parsed.every(b => b.id && Array.isArray(b.prompts))) {
          const sanitized: PromptBatch[] = parsed
            .map((b: any) => ({
              id: sanitizeFirestoreId(b.id),
              timestamp: typeof b.timestamp === 'number' && Number.isFinite(b.timestamp) ? b.timestamp : Date.now(),
              prompts: b.prompts
                .filter((p: any) => p && typeof p.text === 'string' && p.text.trim().length > 0)
                .map((p: any) => ({
                  id: sanitizeFirestoreId(p.id),
                  text: p.text.trim(),
                  copied: Boolean(p.copied),
                  isMasterClone: Boolean(p.isMasterClone),
                })),
            }))
            .filter((b: PromptBatch) => b.prompts.length > 0);

          if (authUserRef.current) {
            try {
              if (!isProfileReadyRef.current) {
                await ensureUserProfile(authUserRef.current);
                isProfileReadyRef.current = true;
              }
              const existingIds = new Set(batchesRef.current.flatMap(b => b.prompts.map(p => p.id)));
              const newOnlyBatches = sanitized
                .map(b => ({
                  ...b,
                  prompts: b.prompts.filter(p => !existingIds.has(p.id)),
                }))
                .filter(b => b.prompts.length > 0);
              const newCount = newOnlyBatches.reduce((s, b) => s + b.prompts.length, 0);
              if (newCount === 0) {
                addToast('All prompts in this backup are already saved in your account.', 'info', 3500);
              } else {
                await savePromptBatchesToCloud(authUserRef.current.uid, newOnlyBatches);
                addToast(`Imported and synced ${newCount} new prompt${newCount > 1 ? 's' : ''} to your account.`, 'success', 3500);
              }
            } catch (cloudErr) {
              addToast(formatCloudError(cloudErr), 'error', 5000);
            }
          } else {
            setBatches(sanitized);
          }
          setErrorMessage(null);
        } else {
          setErrorMessage('Invalid backup file format.');
        }
      } catch (err) {
        setErrorMessage('Failed to read backup file.');
      }
    };
    reader.readAsText(file);
    setIsExportMenuOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clearCopiedPrompts = () => {
    if (stats.copied === 0) {
      addToast('No copied prompts to remove yet. Click any prompt card to copy it first.', 'info', 3000);
      return;
    }
    const count = stats.copied;
    const copiedIds = batchesRef.current.flatMap(b => b.prompts.filter(p => p.copied).map(p => p.id));
    setBatches(prev => prev.map(batch => ({
      ...batch,
      prompts: batch.prompts.filter(p => !p.copied)
    })).filter(batch => batch.prompts.length > 0));
    if (authUserRef.current && isProfileReadyRef.current && copiedIds.length > 0) {
      deletePromptsFromCloud(authUserRef.current.uid, copiedIds).catch((err) => {
        addToast(formatCloudError(err), 'error', 4000);
      });
    }
    addToast(`Removed ${count} copied prompt${count > 1 ? 's' : ''}.`, 'success', 2500);
  };

  const isMaterialFinishVisible = true;
  const isCulturalHeritageVisible = Boolean(options.lockedFields?.characterBackground) || !['Domestic Pet', 'Wild Animal', 'Bird', 'Marine', 'Macro', 'Still life', 'No person', 'Isolated Object', 'Background'].some(key => options.subject?.includes(key));
  const currentQuantityOptions = PERSONAL_QUANTITY_OPTIONS;

  const stats = useMemo(() => {
    const total = batches.reduce((acc, batch) => acc + batch.prompts.length, 0);
    const copied = batches.flatMap(b => b.prompts).filter(p => p.copied).length;
    return { total, copied, pending: total - copied };
  }, [batches]);

  const activeModelObj = OPTIONS.model.find(m => m.value === options.model);
  const activeProvider = activeModelObj ? activeModelObj.provider : 'gemini';

  const apiPoolStats = useMemo(() => {
    const total = apiKeys.length;
    const healthy = apiKeys.filter(k => k.status !== 'invalid').length;
    const providers = Array.from(new Set(apiKeys.map(k => (k.provider || 'gemini').toUpperCase())));
    return { total, healthy, engineCount: providers.length, providers };
  }, [apiKeys]);

  return (
    <div className={`flex h-screen overflow-hidden font-sans transition-colors duration-500 relative ${isDarkMode ? 'dark bg-[#080d1a] text-slate-100' : 'bg-[#f4f7fb] text-slate-900'}`}>
      
      {/* Ambient Glassmorphism Refractive Glow Mesh */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-[15%] left-[20%] w-[650px] h-[650px] rounded-full bg-blue-500/10 dark:bg-blue-600/[0.12] blur-[140px] transform-gpu" />
        <div className="absolute top-[35%] right-[5%] w-[550px] h-[550px] rounded-full bg-indigo-500/8 dark:bg-purple-600/[0.08] blur-[150px] transform-gpu" />
        <div className="absolute -bottom-[10%] left-[25%] w-[550px] h-[550px] rounded-full bg-cyan-500/8 dark:bg-cyan-600/[0.07] blur-[140px] transform-gpu" />
      </div>
      
      <header className="fixed top-0 left-0 right-0 h-16 sm:h-16 md:h-16 bg-white/85 dark:bg-slate-950/75 backdrop-blur-2xl backdrop-saturate-[180%] border-b border-slate-200/80 dark:border-white/[0.08] shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.4)] z-[100] flex items-center justify-between px-3 sm:px-5 md:px-8">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/90 dark:bg-white text-slate-900 rounded-2xl flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.9)] border border-slate-200/80 dark:border-white/20 shrink-0">
            <Command className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.5} />
          </div>
          <div className="flex flex-col min-w-0">
            <h1 className="text-[12px] sm:text-[13px] md:text-[14px] font-black uppercase tracking-tighter leading-none truncate">PROMPT MASTER</h1>
            <div className="flex items-center gap-1.5 sm:gap-2 mt-1">
              <span className="text-[8px] sm:text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest shrink-0">STOCK ARCHITECT</span>
              <span className="w-px h-2 bg-slate-300 dark:bg-slate-700 shrink-0"></span>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-1.5 text-[8px] sm:text-[9px] font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 uppercase tracking-widest max-w-[140px] sm:max-w-[220px] truncate transition-colors cursor-pointer"
                title={
                  apiPoolStats.total > 0
                    ? `Smart Multi-API Pool (${apiPoolStats.providers.join(', ')}) — Click to manage API keys & engines`
                    : 'Smart Cloud Engine — Click to configure API keys & models'
                }
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${apiPoolStats.total > 0 ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                <span className="truncate">
                  {apiPoolStats.total > 0
                    ? `${apiPoolStats.healthy} API${apiPoolStats.healthy !== 1 ? 's' : ''} • ${apiPoolStats.engineCount} ENGINE${apiPoolStats.engineCount !== 1 ? 'S' : ''}`
                    : 'SMART AUTO-POOL'}
                </span>
              </button>
            </div>
          </div>
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
            className="p-2 sm:p-2.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] rounded-xl transition-all active:scale-95 backdrop-blur-md shrink-0 flex items-center justify-center min-w-[38px] min-h-[38px]"
            title="Toggle Controls Sidebar"
            aria-label="Toggle Controls Sidebar"
          >
            {isSidebarOpen ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
          </button>
        </div>

        <div className="flex items-center gap-1.5 xs:gap-2 sm:gap-2.5 md:gap-3 shrink-0">
          {batches.length > 0 && (
            <div className="hidden lg:flex items-center mr-0.5">
              <div className="flex items-center h-8 sm:h-9 px-1 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl">
                
                {/* Total Segment */}
                <div className="flex items-center gap-1.5 px-2.5 h-full">
                  <Layers size={12} className="text-slate-400" />
                  <div className="flex items-baseline gap-1">
                    <span className="text-[12px] font-bold text-slate-900 dark:text-white font-mono">{stats.total}</span>
                    <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">Generated</span>
                  </div>
                </div>

                {/* Divider */}
                <div className="w-px h-3 bg-slate-200/80 dark:bg-white/[0.08]" />

                {/* Pending Segment */}
                <div className="flex items-center gap-1.5 px-2.5 h-full">
                  <div className={`w-1.5 h-1.5 rounded-full ${stats.pending > 0 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                  <div className="flex items-baseline gap-1">
                    <span className={`text-[12px] font-bold font-mono ${stats.pending > 0 ? 'text-slate-900 dark:text-white' : 'text-emerald-500'}`}>{stats.pending}</span>
                    <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">Pending</span>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Action 1: Clear Copied Prompts */}
          <button 
            onClick={clearCopiedPrompts}
            className={`h-8 sm:h-9 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-wider border backdrop-blur-xl transition-all duration-150 active:scale-[0.97] cursor-pointer ${
              stats.copied > 0 
                ? 'border-orange-500/35 bg-orange-500/10 text-orange-600 dark:text-orange-400 hover:bg-orange-500/20' 
                : 'border-slate-200/70 dark:border-white/[0.06] bg-white/50 dark:bg-white/[0.03] text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
            title={stats.copied > 0 ? `Remove ${stats.copied} copied prompts` : "Remove copied prompts from view"}
          >
            <ListX size={13} className="shrink-0" />
            <span className="hidden sm:inline">Clear Copied</span>
            <span className="inline sm:hidden">Clear</span>
            {stats.copied > 0 && (
              <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300 leading-none">
                {stats.copied}
              </span>
            )}
          </button>
          
          {/* Action 2: Backup & Restore */}
          <div className="relative" ref={exportMenuRef}>
            <button 
              onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
              className="h-8 sm:h-9 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-wider transition-all duration-150 active:scale-[0.97] bg-white/70 hover:bg-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.1] cursor-pointer"
            >
              <Download size={13} className="text-blue-500 shrink-0" />
              <span className="hidden xs:inline sm:inline">Backup</span>
              <ChevronDown size={11} className={`transition-transform duration-200 ${isExportMenuOpen ? 'rotate-180 text-blue-500' : 'opacity-70'}`} />
            </button>
            
            {isExportMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 bg-gradient-to-b from-white/95 via-white/90 to-white/85 dark:from-slate-900/95 dark:via-slate-900/90 dark:to-slate-950/95 backdrop-blur-3xl backdrop-saturate-[180%] rounded-2xl shadow-[0_24px_60px_-10px_rgba(0,0,0,0.18),inset_0_1px_1.5px_rgba(255,255,255,0.9)] dark:shadow-[0_28px_70px_-10px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.15)] border border-slate-200/90 dark:border-white/[0.12] p-1.5 overflow-hidden flex flex-col z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                {/* Top Specular Highlight */}
                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/90 dark:via-white/20 to-transparent pointer-events-none" />
                <button onClick={copyAllWorkspacePrompts} disabled={batches.length === 0} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
                  {isAllCopied ? <Check size={14} className="text-emerald-500 shrink-0" /> : <Copy size={14} className="shrink-0" />}
                  <span>{isAllCopied ? 'Copied' : 'Copy All'}</span>
                </button>
                <button onClick={handleExportFile} disabled={batches.length === 0} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
                  <Download size={14} className="shrink-0" />
                  <span>Export JSON Backup</span>
                </button>
                <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer">
                  <Upload size={14} className="shrink-0" />
                  <span>Import JSON Backup</span>
                </button>
                <div className="my-1 border-t border-slate-200/60 dark:border-white/[0.08]" />
                <button 
                  type="button"
                  onClick={() => {
                    if (batches.length === 0) {
                      addToast('No generated prompts to clear.', 'info', 3000);
                      return;
                    }
                    setIsExportMenuOpen(false);
                    setIsClearPromptsConfirmOpen(true);
                  }} 
                  disabled={batches.length === 0} 
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[12px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer w-full text-left"
                >
                  <Trash2 size={14} className="shrink-0" />
                  <span>Clear All Prompts</span>
                </button>
              </div>
            )}
            <input type="file" accept=".json" className="hidden" ref={fileInputRef} onChange={handleImportFile} />
          </div>

          <div className="h-6 w-px bg-slate-200/80 dark:bg-white/[0.1] mx-0.5 hidden xs:block" />

          {/* Master Config Button - Anchored at the far right like standard settings */}
          <button 
            onClick={() => setIsModalOpen(true)} 
            className="h-8 sm:h-9 flex items-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-wider transition-all duration-150 active:scale-[0.97] bg-white/75 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.12] cursor-pointer"
            title="System Configuration (API & Display Preferences)"
          >
            <Settings size={13} className="text-blue-500 shrink-0" />
            <span className="hidden xs:inline sm:inline">Config</span>
          </button>

          {/* Compact Logged-In Account Icon (Login lives inside Config) */}
          <AuthAccountMenu
            user={authUser}
            authReady={authReady}
            isSyncing={isCloudSyncing}
            savedPromptCount={stats.total}
            onOpenAccountSettings={() => {
              setConfigActiveTab('account');
              setIsModalOpen(true);
            }}
            onSignOut={handleSignOut}
          />
        </div>
      </header>

      {/* Mobile Sidebar Backdrop Overlay */}
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-xs z-[140] lg:hidden animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      {/* Responsive Sidebar Controls Panel */}
      <aside className={`
        fixed inset-y-0 left-0 z-[150] lg:static lg:z-40
        ${isSidebarOpen 
          ? 'w-[92vw] max-w-[360px] sm:max-w-[380px] lg:w-[340px] xl:w-[370px] translate-x-0 border-r opacity-100' 
          : 'w-0 min-w-0 max-w-0 lg:w-0 xl:w-0 -translate-x-full border-r-0 opacity-0 pointer-events-none'}
        transition-all duration-300 ease-in-out
        border-slate-200/80 dark:border-white/[0.08]
        bg-white/95 dark:bg-slate-950/95 lg:bg-white/80 lg:dark:bg-slate-950/70
        backdrop-blur-2xl backdrop-saturate-[180%]
        flex flex-col shrink-0 h-full overflow-hidden
        shadow-[8px_0_36px_rgba(0,0,0,0.14)] lg:shadow-[4px_0_24px_-12px_rgba(0,0,0,0.06)]
      `}>
        <div className="w-[92vw] max-w-[360px] sm:max-w-[380px] lg:w-[340px] xl:w-[370px] flex flex-col h-full shrink-0">
          {/* Mobile Drawer Header with Close Button */}
          <div className="lg:hidden flex items-center justify-between px-5 pt-4 pb-2 border-b border-slate-200/60 dark:border-white/[0.06] shrink-0">
            <div className="flex items-center gap-2">
              <Command size={16} className="text-blue-500" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">Architect Parameters</span>
            </div>
            <button 
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-all shrink-0 cursor-pointer active:scale-95"
              title="Close Drawer"
              aria-label="Close drawer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar pt-3 lg:pt-16 px-4 sm:px-6">
          <div className="py-4 lg:py-8 flex flex-col gap-8 lg:gap-10 pb-8">
            
            {/* Mode Toggle */}
            <div className="flex bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.06] rounded-2xl p-1 gap-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]">
              <button
                onClick={() => setIsAdvanced(false)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-xl transition-all ${!isAdvanced 
                  ? 'bg-white/90 dark:bg-white/[0.15] shadow-sm text-slate-900 dark:text-white border border-white/80 dark:border-white/10' 
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
              >
                Basic
              </button>
              <button
                onClick={() => setIsAdvanced(true)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-xl transition-all ${isAdvanced 
                  ? 'bg-white/90 dark:bg-white/[0.15] shadow-sm text-slate-900 dark:text-white border border-white/80 dark:border-white/10' 
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
              >
                Advanced
              </button>
            </div>

            {/* Quick Start Presets (Basic mode only) */}
            {!isAdvanced && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Quick Start</h3>
                  <button 
                    onClick={() => setDisplayedPresets(getRandomPresets(4))}
                    className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <Shuffle className="w-3 h-3" />
                    Shuffle
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {displayedPresets.map((preset, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        const defaults = getFreshDefaultOptions();
                        
                        const getRandom = (key: keyof typeof OPTIONS) => {
                           // @ts-ignore
                           const opts = OPTIONS[key]?.filter(o => o.value !== 'Default / Auto') || [];
                           return opts.length > 0 ? opts[Math.floor(Math.random() * opts.length)].value : 'Default / Auto';
                        };

                        const lockedOverrides = Object.keys(options.lockedFields || {}).reduce((acc: any, k) => {
                          if (options.lockedFields?.[k]) {
                            acc[k] = (options as any)[k];
                          }
                          return acc;
                        }, {});

                        const nextPresetOpts: PromptOptions = {
                          ...defaults, // Reset all visual fields
                          // Randomize some fields to ensure variety if the preset doesn't set them
                          lighting: getRandom('lighting'),
                          cameraAngle: getRandom('cameraAngle'),
                          framing: getRandom('framing'),
                          qualityCamera: getRandom('qualityCamera'),
                          characterBackground: getRandom('characterBackground'),
                          colorMood: getRandom('colorMood'),
                          ageRange: getRandom('ageRange'),
                          quantity: options.quantity, // Preserve user config
                          smartRefinementText: options.smartRefinementText,
                          useCalendar: options.useCalendar,
                          calendarMonth: options.calendarMonth,
                          calendarEvent: options.calendarEvent,
                          model: options.model,
                          lockedFields: options.lockedFields,
                          lockedPools: options.lockedPools,
                          productPreservation: false,
                          preservationType: options.preservationType || 'product',
                          ...preset.settings, // Apply the preset over the defaults
                          ...lockedOverrides // Keep locked fields intact
                        };
                        setAutoFilledFields({});
                        setUserOffFields({});
                        setOptions(nextPresetOpts);
                      }}
                      className="py-2 px-3 bg-white/60 hover:bg-white/90 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] backdrop-blur-md border border-white/70 dark:border-white/[0.07] rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 shadow-[0_2px_6px_rgba(0,0,0,0.02),inset_0_1px_1px_rgba(255,255,255,0.7)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all text-left truncate"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Feature Cards */}
            <div className="space-y-5">
              {/* Preservation Mode Card (Available in Basic & Advanced Modes) */}
              <div className={`p-4 sm:p-5 rounded-[24px] relative transition-all duration-300 border group
                ${options.productPreservation 
                  ? 'bg-blue-500/[0.07] dark:bg-blue-500/[0.12] border-blue-500/30 dark:border-blue-400/25 shadow-[0_8px_30px_rgba(59,130,246,0.1),inset_0_1px_1px_rgba(255,255,255,0.8)] backdrop-blur-xl' 
                  : 'bg-white/60 dark:bg-white/[0.03] border-white/70 dark:border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.03),inset_0_1px_1px_rgba(255,255,255,0.8)] backdrop-blur-xl hover:bg-white/75 dark:hover:bg-white/[0.05]'
                }`}>
                {/* Specular top rim */}
                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/80 dark:via-white/15 to-transparent pointer-events-none rounded-t-[24px]" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors duration-300
                      ${options.productPreservation ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-white/80 dark:bg-slate-800 text-slate-400 shadow-sm border border-white/60 dark:border-white/10'}`}>
                      {options.productPreservation ? (
                        (options.preservationType === 'human') ? <ScanFace size={16} /> : <PackageCheck size={16} />
                      ) : (
                        <ShieldCheck size={16} />
                      )}
                    </div>
                    <div>
                      <h4 className={`text-[12px] font-bold transition-colors ${options.productPreservation ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-slate-200'}`}>
                        Preservation Mode
                      </h4>
                      <p className="text-[10px] text-slate-500 font-medium">
                        Preserve reference product or person
                      </p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    role="switch"
                    aria-checked={!!options.productPreservation}
                    onClick={() => setOptions(prev => {
                      const nextVal = !prev.productPreservation;
                      let nextText = prev.smartRefinementText;
                      const currentType = prev.preservationType || 'product';
                      if (nextVal && nextText) {
                        if (currentType === 'product') {
                          nextText = stripColorDescriptors(nextText);
                        } else if (currentType === 'human') {
                          nextText = stripBiometricDescriptors(nextText);
                        }
                      }
                      const nextActive = applyContextRelevanceToActiveFields(
                        prev.activeFields,
                        prev.lockedFields,
                        {
                          subject: prev.subject,
                          imageMedium: prev.imageMedium,
                          productPreservation: nextVal,
                          preservationType: currentType,
                          environment: prev.environment,
                          shadowStyle: prev.shadowStyle
                        },
                        true
                      );
                      return {
                        ...prev,
                        productPreservation: nextVal,
                        preservationType: currentType,
                        smartRefinementText: nextText,
                        activeFields: nextActive
                      };
                    })} 
                    className={`inline-flex items-center shrink-0 w-9 h-5 rounded-full p-[2px] apple-switch-track focus:outline-none cursor-pointer ${
                      options.productPreservation 
                        ? 'bg-blue-500/90 dark:bg-blue-500/85' 
                        : 'bg-slate-200/90 dark:bg-white/[0.08] ring-1 ring-inset ring-slate-300/70 dark:ring-white/[0.12]'
                    }`}
                  >
                    <span className={`block w-4 h-4 rounded-full apple-switch-thumb ${
                      options.productPreservation
                        ? 'translate-x-4 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                        : 'translate-x-0 bg-white dark:bg-slate-400 shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                    }`} />
                  </button>
                </div>

                {/* Instant 1-Click Segmented Selector + Workflow Summary (Revealed when Toggle is ON) */}
                {options.productPreservation && (
                  <div className="mt-3.5 pt-3 border-t border-blue-500/15 dark:border-blue-400/15 space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-black/[0.04] dark:bg-white/[0.05] rounded-xl border border-black/[0.05] dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => {
                          setOptions(prev => {
                            let nextText = prev.smartRefinementText;
                            if (nextText) {
                              nextText = stripColorDescriptors(nextText);
                            }
                            const nextActive = applyContextRelevanceToActiveFields(
                              prev.activeFields,
                              prev.lockedFields,
                              {
                                subject: prev.subject,
                                imageMedium: prev.imageMedium,
                                productPreservation: true,
                                preservationType: 'product',
                                environment: prev.environment,
                                shadowStyle: prev.shadowStyle
                              },
                              true
                            );
                            return {
                              ...prev,
                              preservationType: 'product',
                              smartRefinementText: nextText,
                              activeFields: nextActive
                            };
                          });
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          (options.preservationType || 'product') === 'product'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <PackageCheck size={13} className="shrink-0" />
                        <span className="truncate">Product Lock</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setOptions(prev => {
                            let nextText = prev.smartRefinementText;
                            if (nextText) {
                              nextText = stripBiometricDescriptors(nextText);
                            }
                            const nextActive = applyContextRelevanceToActiveFields(
                              prev.activeFields,
                              prev.lockedFields,
                              {
                                subject: prev.subject,
                                imageMedium: prev.imageMedium,
                                productPreservation: true,
                                preservationType: 'human',
                                environment: prev.environment,
                                shadowStyle: prev.shadowStyle
                              },
                              true
                            );
                            return {
                              ...prev,
                              preservationType: 'human',
                              smartRefinementText: nextText,
                              activeFields: nextActive
                            };
                          });
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          options.preservationType === 'human'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <ScanFace size={13} className="shrink-0" />
                        <span className="truncate">Person / Face</span>
                      </button>
                    </div>

                    <div className="px-2.5 py-2 rounded-xl bg-blue-500/[0.08] dark:bg-blue-500/[0.12] border border-blue-500/20 text-[10px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {(options.preservationType || 'product') === 'human' ? (
                        <>
                          <span className="font-bold text-blue-700 dark:text-blue-300">Prompt #1:</span> 100% Same-to-Same reference clone (exact face, hair, pose & outfit).{' '}
                          <span className="font-bold text-blue-700 dark:text-blue-300">Prompts #2+:</span> Same locked person in varied commercial poses & angles.
                        </>
                      ) : (
                        <>
                          <span className="font-bold text-blue-700 dark:text-blue-300">Prompt #1:</span> 100% Same-to-Same reference clone (exact packaging, label & scene).{' '}
                          <span className="font-bold text-blue-700 dark:text-blue-300">Prompts #2+:</span> Same locked product on varied commercial surfaces & angles.
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Smart Refinement Card */}
              <div className={`p-5 rounded-[24px] relative transition-all duration-300 border group overflow-hidden
                ${options.activeFields?.smartRefinement 
                  ? 'bg-blue-500/[0.07] dark:bg-blue-500/[0.12] border-blue-500/30 dark:border-blue-400/25 shadow-[0_8px_30px_rgba(59,130,246,0.1),inset_0_1px_1px_rgba(255,255,255,0.8)] backdrop-blur-xl' 
                  : 'bg-white/60 dark:bg-white/[0.03] border-white/70 dark:border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.03),inset_0_1px_1px_rgba(255,255,255,0.8)] backdrop-blur-xl hover:bg-white/75 dark:hover:bg-white/[0.05]'
                }`}>
                {/* Specular top rim */}
                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/80 dark:via-white/15 to-transparent pointer-events-none" />
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors duration-300
                      ${options.activeFields?.smartRefinement ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-white/80 dark:bg-slate-800 text-slate-400 shadow-sm border border-white/60 dark:border-white/10'}`}>
                      <Sparkles size={16} />
                    </div>
                    <div>
                      <h4 className={`text-[12px] font-bold transition-colors ${options.activeFields?.smartRefinement ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-slate-200'}`}>Smart Refinement</h4>
                      <p className="text-[10px] text-slate-500 font-medium">Extract settings and refine prompt</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    role="switch"
                    aria-checked={options.activeFields?.smartRefinement}
                    onClick={() => {
                      const nextSr = !options.activeFields?.smartRefinement;
                      if (!nextSr && autoRunMode) {
                        handleToggleAutoRun(false);
                      }
                      setOptions(prev => ({
                        ...prev,
                        activeFields: { ...prev.activeFields, smartRefinement: nextSr }
                      }));
                    }} 
                    className={`inline-flex items-center shrink-0 w-9 h-5 rounded-full p-[2px] apple-switch-track focus:outline-none cursor-pointer ${
                      options.activeFields?.smartRefinement 
                        ? 'bg-blue-500/90 dark:bg-blue-500/85' 
                        : 'bg-slate-200/90 dark:bg-white/[0.08] ring-1 ring-inset ring-slate-300/70 dark:ring-white/[0.12]'
                    }`}
                  >
                    <span className={`block w-4 h-4 rounded-full apple-switch-thumb ${
                      options.activeFields?.smartRefinement
                        ? 'translate-x-4 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                        : 'translate-x-0 bg-white dark:bg-slate-400 shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                    }`} />
                  </button>
                </div>

                {options.activeFields?.smartRefinement && (
                  <>
                    <div className="flex bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] rounded-xl p-1 gap-1 mb-4 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]">
                      <button onClick={() => setAutoFillMode('image')} className={`flex-1 py-1.5 text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${autoFillMode === 'image' ? 'bg-white dark:bg-white/[0.15] shadow-sm text-slate-900 dark:text-white border border-white/80 dark:border-white/10' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        {referencePdfFile ? <FileText size={12} /> : <Image size={12} />} Image / PDF
                      </button>
                      <button onClick={() => setAutoFillMode('text')} className={`flex-1 py-1.5 text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${autoFillMode === 'text' ? 'bg-white dark:bg-white/[0.15] shadow-sm text-slate-900 dark:text-white border border-white/80 dark:border-white/10' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                        <Type size={12} /> Text
                      </button>
                    </div>

                    {autoFillMode === 'image' ? (
                      referencePdfFile ? (
                        /* PDF Briefing Queue Card (Red -> Yellow -> Green) */
                        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.1] bg-white/75 dark:bg-white/[0.03] backdrop-blur-md overflow-hidden shadow-xs">
                          {/* Compact PDF Header */}
                          <div className="px-3 py-2 border-b border-black/[0.05] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-6 h-6 rounded-lg bg-red-500/12 border border-red-500/25 text-red-500 flex items-center justify-center shrink-0">
                                <FileText size={12} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate" title={referencePdfFile.name}>
                                  {referencePdfFile.name}
                                </p>
                                {(() => {
                                  const redCount = pdfIdeas.filter(i => i.status === 'pending').length;
                                  const yellowCount = pdfIdeas.filter(i => i.status === 'analyzed').length;
                                  const greenCount = pdfIdeas.filter(i => i.status === 'generated').length;
                                  return (
                                    <div className="flex items-center gap-2 text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                                      <span className="inline-flex items-center gap-1" title="Pending">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                        {redCount}
                                      </span>
                                      <span className="inline-flex items-center gap-1" title="Analyzed (Settings Ready)">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                        {yellowCount}
                                      </span>
                                      <span className="inline-flex items-center gap-1" title="Prompt Generated">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                        {greenCount}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={handleLoadMorePdfIdeas}
                                disabled={isExtractingPdfIdeas || isAnalyzing || isGenerating || !referencePdfContent}
                                className="px-2 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/25 text-[9.5px] font-bold flex items-center gap-0.5 transition-colors disabled:opacity-40 cursor-pointer"
                                title="Extract 5 more fresh image ideas from this PDF"
                              >
                                <Plus size={10} />
                                <span>5</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  clearPdfBrief();
                                  setErrorMessage(null);
                                  setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
                                }}
                                className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                                title="Remove PDF"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </div>

                          {/* Queue List */}
                          {isExtractingPdfIdeas && pdfIdeas.length === 0 ? (
                            <div className="p-5 flex flex-col items-center justify-center gap-2 text-center">
                              <Loader2 size={18} className="animate-spin text-blue-500" />
                              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                Extracting 5 image ideas from PDF...
                              </p>
                              <p className="text-[9.5px] text-slate-400">
                                Filtering Photo, 3D, Background &amp; Pattern concepts only
                              </p>
                            </div>
                          ) : pdfIdeas.length === 0 ? (
                            <div className="p-4 text-center space-y-2">
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                No image ideas loaded yet.
                              </p>
                              <button
                                type="button"
                                onClick={() => handlePdfBriefUpload(referencePdfFile)}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                              >
                                Retry Extraction
                              </button>
                            </div>
                          ) : (
                            <div className="p-2 space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar">
                              {pdfIdeas.map((idea, idx) => {
                                const isProcessing = processingPdfIdeaId === idea.id;
                                const isPicked = selectedPdfIdeaId === idea.id;
                                const statusDotClass =
                                  idea.status === 'generated'
                                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]'
                                    : idea.status === 'analyzed'
                                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                                      : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]';
                                const rowBorderClass =
                                  isPicked
                                    ? idea.status === 'generated'
                                      ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                                      : idea.status === 'analyzed'
                                        ? 'border-amber-400/55 bg-amber-400/[0.09]'
                                        : 'border-blue-500/50 bg-blue-500/[0.08]'
                                    : idea.status === 'generated'
                                      ? 'border-emerald-500/20 bg-emerald-500/[0.03] hover:bg-emerald-500/[0.07]'
                                      : idea.status === 'analyzed'
                                        ? 'border-amber-400/30 bg-amber-400/[0.05] hover:bg-amber-400/[0.09]'
                                        : 'border-red-500/20 bg-red-500/[0.03] hover:bg-red-500/[0.07]';
                                const mediumShort =
                                  idea.mediumHint === '3D & CGI'
                                    ? '3D'
                                    : idea.mediumHint === 'Art & Illustration'
                                      ? 'Art'
                                      : 'Photo';

                                return (
                                  <div
                                    key={idea.id}
                                    onClick={() => {
                                      manualPdfIdeaPickRef.current = idea.id;
                                      setSelectedPdfIdeaId(idea.id);
                                    }}
                                    title={idea.srDescription}
                                    className={`group flex items-start gap-2 px-2.5 py-2 rounded-xl border transition-all cursor-pointer ${rowBorderClass}`}
                                  >
                                    <div className="pt-1 shrink-0">
                                      {isProcessing ? (
                                        <Loader2 size={10} className="animate-spin text-amber-400" />
                                      ) : (
                                        <span className={`block w-2 h-2 rounded-full ${statusDotClass}`} />
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                                          {idx + 1}. {idea.title}
                                        </span>
                                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-slate-500 dark:text-slate-300 shrink-0">
                                          {mediumShort}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                        {idea.keyword}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemovePdfIdea(idea.id);
                                      }}
                                      className="p-0.5 rounded-md text-slate-400 opacity-60 group-hover:opacity-100 hover:text-red-500 hover:bg-red-500/10 transition-all shrink-0 cursor-pointer"
                                      title="Remove this idea"
                                    >
                                      <X size={11} />
                                    </button>
                                  </div>
                                );
                              })}
                              {isExtractingPdfIdeas && (
                                <div className="py-2 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-blue-500">
                                  <Loader2 size={11} className="animate-spin" />
                                  <span>Adding 5 more fresh ideas...</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingRefFile(true);
                          }}
                          onDragLeave={() => setIsDraggingRefFile(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingRefFile(false);
                            const f = e.dataTransfer?.files?.[0] || null;
                            handleReferenceFileSelected(f);
                          }}
                          className={`relative border-2 border-dashed rounded-2xl overflow-hidden text-center transition-colors flex items-center justify-center min-h-[8.5rem] ${
                            isDraggingRefFile
                              ? 'border-blue-500 bg-blue-500/10'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                          }`}
                        >
                          <input
                            type="file"
                            accept="image/jpeg, image/png, application/pdf"
                            onChange={(e) => {
                              const f = e.target.files?.[0] || null;
                              handleReferenceFileSelected(f);
                              e.target.value = '';
                            }}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-30"
                          />
                          {referenceImage && referenceImageUrl ? (
                            <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-slate-900/5 dark:bg-slate-900/50">
                              <img src={referenceImageUrl} alt="Preview Background" className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm pointer-events-none" />
                              <img src={referenceImageUrl} alt="Preview" className="relative z-10 w-full h-full object-contain pointer-events-none" />
                              
                              {/* Scanning Animation */}
                              {isAnalyzing && (
                                <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
                                  <div className="w-full h-0.5 bg-blue-500 shadow-[0_0_20px_4px_rgba(59,130,246,0.8)] absolute animate-[scan_1.5s_ease-in-out_infinite]" />
                                </div>
                              )}

                              {/* Remove Image Action */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReferenceImage(null);
                                  setErrorMessage(null);
                                  setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
                                }}
                                className="absolute top-2 right-2 z-40 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-colors shadow-md"
                                title="Remove image"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <div className="text-[11px] font-medium text-slate-500 flex flex-col items-center gap-1 p-6 relative z-10">
                              <Image size={18} className="text-slate-400 mb-1" />
                              <span>Drop, click, or paste (Ctrl+V) image / PDF</span>
                              <span className="text-[9px] text-slate-400">JPG, PNG, or Briefing PDF up to 10MB</span>
                            </div>
                          )}
                        </div>
                      )
                    ) : (
                      <div className="space-y-1">
                        <div className="relative">
                          <textarea 
                            value={options.smartRefinementText} 
                            onChange={(e) => { setOptions({...options, smartRefinementText: e.target.value, isFromImageReference: false}); setActiveAnalyzedPdfIdeaId(null); setErrorMessage(null); }} 
                            placeholder="Describe your concept (e.g. 'a moody cinematic shot of a businessman in rain')..." 
                            className="w-full h-24 bg-white/70 dark:bg-white/[0.04] backdrop-blur-md border border-white/80 dark:border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl pl-3.5 pr-9 py-2.5 text-[12px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500/20 transition-all resize-none custom-scrollbar" 
                          />
                          {options.smartRefinementText && (
                            <button
                              type="button"
                              onClick={() => {
                                setOptions(prev => ({...prev, smartRefinementText: ''}));
                                setActiveAnalyzedPdfIdeaId(null);
                                setErrorMessage(null);
                                setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
                              }}
                              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-slate-200/80 dark:bg-slate-800/90 hover:bg-red-500/15 dark:hover:bg-red-500/20 text-slate-400 hover:text-red-500 dark:hover:text-red-400 border border-black/5 dark:border-white/10 flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-90 z-20"
                              title="Clear prompt text"
                              aria-label="Clear prompt text"
                            >
                              <X size={12} strokeWidth={2.5} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between px-1 text-[10px] text-slate-400 font-medium">
                          <span>
                            {options.smartRefinementText.trim() 
                              ? `${options.smartRefinementText.trim().split(/\s+/).filter(Boolean).length} words` 
                              : 'Type concept or paste prompt'}
                          </span>
                          {options.smartRefinementText && (
                            <button
                              type="button"
                              onClick={() => {
                                setOptions(prev => ({ ...prev, smartRefinementText: '' }));
                                setActiveAnalyzedPdfIdeaId(null);
                                setErrorMessage(null);
                                setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
                              }}
                              className="hover:text-red-500 dark:hover:text-red-400 transition-colors cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {(() => {
                      const trimmedSrText = options.smartRefinementText.trim();
                      const isPdfModeActive = autoFillMode === 'image' && !!referencePdfFile;
                      const nextPdfIdea = isPdfModeActive ? resolveNextPdfIdea() : null;
                      const nextPdfIdeaNumber = nextPdfIdea ? pdfIdeas.findIndex(i => i.id === nextPdfIdea.id) + 1 : 0;
                      const allPdfIdeasDone = isPdfModeActive && pdfIdeas.length > 0 && pdfIdeas.every(i => i.status === 'generated');
                      const isReadyToGenerateYellow =
                        isPdfModeActive &&
                        !autoRunMode &&
                        !manualPdfIdeaPickRef.current &&
                        !!nextPdfIdea &&
                        nextPdfIdea.status === 'analyzed' &&
                        nextPdfIdea.id === activeAnalyzedPdfIdeaId;
                      const hasSrContent = autoFillMode === 'image'
                        ? (!!referenceImage || (!!referencePdfFile && pdfIdeas.length > 0))
                        : !!trimmedSrText;
                      const isSameRef =
                        !isPdfModeActive &&
                        hasSrContent &&
                        (autoFillMode === 'image'
                          ? (lastUsedReference.mode === 'image' || lastUsedReference.mode === 'both') && lastUsedReference.file === referenceImage
                          : (lastUsedReference.mode === 'text' || lastUsedReference.mode === 'both') && lastUsedReference.value === (trimmedSrText || null));
                      const isBusy = isAnalyzing || isGenerating || isExtractingPdfIdeas;
                      const isSrUsed = !isBusy && isSameRef && lastUsedReference.status === 'success';
                      const isSrFailed = !isBusy && isSameRef && lastUsedReference.status === 'error';
                      
                      return (
                        <div className="mt-3 space-y-2.5">
                          {/* Minimal 1-Click Auto-Run Toggle */}
                          <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Zap size={12} className={autoRunMode ? 'text-blue-500 shrink-0' : 'text-slate-400 shrink-0'} />
                              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">Auto-Run Mode</span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={autoRunMode}
                              onClick={() => handleToggleAutoRun(!autoRunMode)}
                              className={`inline-flex items-center shrink-0 w-7 h-4 rounded-full p-[2px] apple-switch-track focus:outline-none cursor-pointer ${
                                autoRunMode
                                  ? 'bg-blue-500/90 dark:bg-blue-500/85'
                                  : 'bg-slate-200/90 dark:bg-white/[0.08] ring-1 ring-inset ring-slate-300/70 dark:ring-white/[0.12]'
                              }`}
                              title={autoRunMode ? 'Auto-Run ON: analyzes, auto-fills visible settings & generates in 1 click' : 'Turn on Auto-Run to auto-analyze, auto-fill visible settings & generate in 1 click'}
                            >
                              <span className={`block w-3 h-3 rounded-full apple-switch-thumb ${
                                autoRunMode
                                  ? 'translate-x-3 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                                  : 'translate-x-0 bg-white dark:bg-slate-400 shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                              }`} />
                            </button>
                          </div>

                          <button 
                            type="button"
                            onClick={handleAutoFill}
                            disabled={isBusy || !hasSrContent}
                            className={`w-full h-9 py-1.5 px-3 rounded-xl font-semibold uppercase tracking-wider text-[10.5px] sm:text-[11px] flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] border disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap select-none ${
                              !hasSrContent
                                ? 'bg-slate-200/70 dark:bg-white/[0.05] text-slate-400 dark:text-slate-500 border-transparent' 
                                : isSrFailed
                                  ? 'bg-red-500/15 hover:bg-red-500/25 text-red-700 dark:text-red-300 border-red-500/40'
                                  : isSrUsed || allPdfIdeasDone
                                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                    : isReadyToGenerateYellow
                                      ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 border-amber-500/45 shadow-xs'
                                      : 'bg-blue-600 hover:bg-blue-500 text-white border-blue-500/40 shadow-xs'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 size={13} className="animate-spin shrink-0" />
                            ) : isSrFailed ? (
                              <AlertCircle size={13} className="shrink-0" strokeWidth={2.3} />
                            ) : isSrUsed || allPdfIdeasDone ? (
                              <Check size={13} className="shrink-0" strokeWidth={2.5} />
                            ) : autoRunMode || isReadyToGenerateYellow ? (
                              <Zap size={13} className="shrink-0" />
                            ) : (
                              <Sparkles size={13} className="shrink-0" />
                            )}
                            <span className="truncate">
                              {isExtractingPdfIdeas
                                ? 'Reading PDF Brief...'
                                : isAnalyzing 
                                  ? 'Analyzing...' 
                                  : isGenerating && (autoRunMode || isPdfModeActive)
                                    ? 'Generating...'
                                    : isPdfModeActive
                                      ? allPdfIdeasDone
                                        ? 'All Done • +5 More Ideas'
                                        : autoRunMode
                                          ? `Analyze & Generate (#${nextPdfIdeaNumber}/${pdfIdeas.length})`
                                          : isReadyToGenerateYellow
                                            ? `Generate Idea (#${nextPdfIdeaNumber}/${pdfIdeas.length})`
                                            : `Auto-Fill Idea (#${nextPdfIdeaNumber}/${pdfIdeas.length})`
                                      : isSrFailed
                                        ? 'Failed • Retry'
                                        : isSrUsed
                                          ? (autoRunMode ? 'Generated • Run Again' : 'Applied • Re-analyze')
                                          : autoRunMode
                                            ? 'Analyze & Generate'
                                            : (autoFillMode === 'image' ? 'Auto-Fill from Image' : 'Auto-Fill Settings')}
                            </span>
                          </button>
                          
                          {(isSrUsed || isSrFailed) && !isBusy && (
                            <div className="flex items-center justify-center pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (autoFillMode === 'image') {
                                    setReferenceImage(null);
                                    clearPdfBrief();
                                  } else {
                                    setOptions(prev => ({ ...prev, smartRefinementText: '' }));
                                  }
                                  setErrorMessage(null);
                                  setLastUsedReference({ mode: null, value: null, file: null, status: 'idle' });
                                }}
                                className="text-[10px] text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={10} />
                                <span>Reset Refinement</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                  </>
                )}
              </div>
            </div>

            {/* Config Sections (Always visible so user can inspect live Auto-Run changes) */}
            <div className="space-y-10">
              <section className="space-y-6">
                <header className="flex items-center gap-3 px-1">
                  <div className="w-1 h-4 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Identity & Character</h3>
                </header>
                <div className="space-y-5">
                    <CustomDropdown label="Primary Actor" value={options.subject} options={OPTIONS.subject} onChange={(val) => {
                      markFieldManual('subject');
                      setOptions(prev => ({
                        ...prev,
                        subject: val,
                        activeFields: applyContextRelevanceToActiveFields(
                          prev.activeFields,
                          prev.lockedFields,
                          {
                            subject: val,
                            imageMedium: prev.imageMedium,
                            productPreservation: prev.productPreservation,
                            preservationType: prev.preservationType,
                            environment: prev.environment,
                            shadowStyle: prev.shadowStyle
                          },
                          true
                        )
                      }));
                    }} icon={User} canToggle={true} isActive={options.activeFields?.subject} onToggle={(val) => toggleField('subject', val)} isLocked={options.lockedFields?.subject} onToggleLock={(val) => toggleLock('subject', val)} lockedPool={options.lockedPools?.subject} onUpdateLockedPool={(vals, pick) => updateLockedPool('subject', vals, pick)} />
                    {isAdvanced && isCulturalHeritageVisible && (
                       <CustomDropdown label="Cultural Context" value={options.characterBackground} options={OPTIONS.characterBackground} onChange={(val) => updateManualOption('characterBackground', val)} icon={Globe} canToggle={true} isActive={options.activeFields?.characterBackground} onToggle={(val) => toggleField('characterBackground', val)} isLocked={options.lockedFields?.characterBackground} onToggleLock={(val) => toggleLock('characterBackground', val)} lockedPool={options.lockedPools?.characterBackground} onUpdateLockedPool={(vals, pick) => updateLockedPool('characterBackground', vals, pick)} />
                    )}
                    {isAdvanced && <CustomDropdown label="Age Range" value={options.ageRange || 'Default / Auto'} options={OPTIONS.ageRange} onChange={(val) => updateManualOption('ageRange', val)} icon={User} canToggle={true} isActive={options.activeFields?.ageRange} onToggle={(val) => toggleField('ageRange', val)} isLocked={options.lockedFields?.ageRange} onToggleLock={(val) => toggleLock('ageRange', val)} lockedPool={options.lockedPools?.ageRange} onUpdateLockedPool={(vals, pick) => updateLockedPool('ageRange', vals, pick)} />}
                    {isAdvanced && <CustomDropdown label="Interaction" value={options.interaction || 'Default / Auto'} options={OPTIONS.interaction} onChange={(val) => updateManualOption('interaction', val)} icon={User} canToggle={true} isActive={options.activeFields?.interaction} onToggle={(val) => toggleField('interaction', val)} isLocked={options.lockedFields?.interaction} onToggleLock={(val) => toggleLock('interaction', val)} lockedPool={options.lockedPools?.interaction} onUpdateLockedPool={(vals, pick) => updateLockedPool('interaction', vals, pick)} />}
                    {isAdvanced && <CustomDropdown label="Target Market" value={options.targetMarket || 'Default / Auto'} options={OPTIONS.targetMarket} onChange={(val) => updateManualOption('targetMarket', val)} icon={Target} canToggle={true} isActive={options.activeFields?.targetMarket} onToggle={(val) => toggleField('targetMarket', val)} isLocked={options.lockedFields?.targetMarket} onToggleLock={(val) => toggleLock('targetMarket', val)} lockedPool={options.lockedPools?.targetMarket} onUpdateLockedPool={(vals, pick) => updateLockedPool('targetMarket', vals, pick)} />}
                 </div>
               </section>

               <div className="h-px bg-gradient-to-r from-transparent via-slate-200 dark:via-slate-800 to-transparent opacity-60" />

               <section className="space-y-6">
                 <header className="flex items-center gap-3 px-1">
                   <div className="w-1 h-4 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                   <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">World & Style</h3>
                 </header>
                 <div className="space-y-5">
                    <div className="pb-5 border-b border-dashed border-slate-200 dark:border-slate-800/60 mb-2">
                       <CustomDropdown label="Image Medium" value={options.imageMedium || 'Default / Auto'} options={OPTIONS.imageMedium} onChange={handleImageMediumChange} icon={Layers} canToggle={true} isActive={options.activeFields?.imageMedium} onToggle={(val) => toggleField('imageMedium', val)} isLocked={options.lockedFields?.imageMedium} onToggleLock={(val) => toggleLock('imageMedium', val)} lockedPool={options.lockedPools?.imageMedium} onUpdateLockedPool={(vals, pick) => updateLockedPool('imageMedium', vals, pick)} />
                    </div>
                    <CustomDropdown label="Visual Style" value={options.visualType} options={filteredVisualStyles} onChange={(val) => updateManualOption('visualType', val)} icon={Layers} canToggle={true} isActive={options.activeFields?.visualType} onToggle={(val) => toggleField('visualType', val)} isLocked={options.lockedFields?.visualType} onToggleLock={(val) => toggleLock('visualType', val)} lockedPool={options.lockedPools?.visualType} onUpdateLockedPool={(vals, pick) => updateLockedPool('visualType', vals, pick)} />
                    {isAdvanced && isMaterialFinishVisible && (
                       <CustomDropdown 
                         label="Material Finish" 
                         value={options.materialStyle} 
                         options={OPTIONS.materialStyle} 
                         onChange={(val) => updateManualOption('materialStyle', val)} 
                         icon={Paintbrush} 
                         canToggle={true} 
                         isActive={options.activeFields?.materialStyle} 
                         onToggle={(val) => toggleField('materialStyle', val)} isLocked={options.lockedFields?.materialStyle} onToggleLock={(val) => toggleLock('materialStyle', val)}
                         lockedPool={options.lockedPools?.materialStyle}
                         onUpdateLockedPool={(vals, pick) => updateLockedPool('materialStyle', vals, pick)}
                         highlight={isMaterialHighlighted}
                         helperText={materialHelperText}
                         deemphasize3DMaterials={options.imageMedium === 'Photography' || options.imageMedium === 'Art & Illustration'}
                       />
                    )}
                    {isAdvanced && <CustomDropdown label="Concept Focus" value={options.conceptFocus || 'Default / Auto'} options={OPTIONS.conceptFocus} onChange={(val) => updateManualOption('conceptFocus', val)} icon={Lightbulb} canToggle={true} isActive={options.activeFields?.conceptFocus} onToggle={(val) => toggleField('conceptFocus', val)} isLocked={options.lockedFields?.conceptFocus} onToggleLock={(val) => toggleLock('conceptFocus', val)} lockedPool={options.lockedPools?.conceptFocus} onUpdateLockedPool={(vals, pick) => updateLockedPool('conceptFocus', vals, pick)} />}
                    {isAdvanced && <CustomDropdown label="Authenticity" value={options.authenticity || 'Default / Auto'} options={OPTIONS.authenticity} onChange={(val) => updateManualOption('authenticity', val)} icon={Camera} canToggle={true} isActive={options.activeFields?.authenticity} onToggle={(val) => toggleField('authenticity', val)} isLocked={options.lockedFields?.authenticity} onToggleLock={(val) => toggleLock('authenticity', val)} lockedPool={options.lockedPools?.authenticity} onUpdateLockedPool={(vals, pick) => updateLockedPool('authenticity', vals, pick)} />}
                    <CustomDropdown label="Environment" value={options.environment} options={OPTIONS.environment} onChange={(val) => updateManualOption('environment', val)} icon={Box} canToggle={true} isActive={options.activeFields?.environment} onToggle={(val) => toggleField('environment', val)} isLocked={options.lockedFields?.environment} onToggleLock={(val) => toggleLock('environment', val)} lockedPool={options.lockedPools?.environment} onUpdateLockedPool={(vals, pick) => updateLockedPool('environment', vals, pick)} />
                    <CustomDropdown label="Color Mood" value={options.colorMood || 'Default / Auto'} options={OPTIONS.colorMood} onChange={(val) => updateManualOption('colorMood', val)} icon={Paintbrush} canToggle={true} isActive={options.activeFields?.colorMood} onToggle={(val) => toggleField('colorMood', val)} isLocked={options.lockedFields?.colorMood} onToggleLock={(val) => toggleLock('colorMood', val)} lockedPool={options.lockedPools?.colorMood} onUpdateLockedPool={(vals, pick) => updateLockedPool('colorMood', vals, pick)} helperText="Overall color temperature of the image" />
                 </div>
               </section>

               {isAdvanced && (
                 <>
                   <div className="h-px bg-gradient-to-r from-transparent via-slate-200 dark:via-slate-800 to-transparent opacity-60" />
                   <section className="space-y-6">
                     <header className="flex items-center gap-3 px-1">
                       <div className="w-1 h-4 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                       <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Optics & Technicals</h3>
                     </header>
                     <div className="space-y-5">
                        <CustomDropdown label="Quality & Camera" value={options.qualityCamera} options={OPTIONS.qualityCamera} onChange={(val) => updateManualOption('qualityCamera', val)} icon={Video} canToggle={true} isActive={options.activeFields?.qualityCamera} onToggle={(val) => toggleField('qualityCamera', val)} isLocked={options.lockedFields?.qualityCamera} onToggleLock={(val) => toggleLock('qualityCamera', val)} lockedPool={options.lockedPools?.qualityCamera} onUpdateLockedPool={(vals, pick) => updateLockedPool('qualityCamera', vals, pick)} />
                        <CustomDropdown label="Shot Framing" value={options.framing} options={OPTIONS.framing} onChange={(val) => updateManualOption('framing', val)} icon={Maximize} canToggle={true} isActive={options.activeFields?.framing} onToggle={(val) => toggleField('framing', val)} isLocked={options.lockedFields?.framing} onToggleLock={(val) => toggleLock('framing', val)} lockedPool={options.lockedPools?.framing} onUpdateLockedPool={(vals, pick) => updateLockedPool('framing', vals, pick)} />
                        <CustomDropdown label="Camera Elevation" value={options.cameraAngle} options={OPTIONS.cameraAngle} onChange={(val) => updateManualOption('cameraAngle', val)} icon={Camera} canToggle={true} isActive={options.activeFields?.cameraAngle} onToggle={(val) => toggleField('cameraAngle', val)} isLocked={options.lockedFields?.cameraAngle} onToggleLock={(val) => toggleLock('cameraAngle', val)} lockedPool={options.lockedPools?.cameraAngle} onUpdateLockedPool={(vals, pick) => updateLockedPool('cameraAngle', vals, pick)} />
                        <CustomDropdown label="Atmosphere" value={options.lighting} options={OPTIONS.lighting} onChange={(val) => updateManualOption('lighting', val)} icon={Sparkles} canToggle={true} isActive={options.activeFields?.lighting} onToggle={(val) => toggleField('lighting', val)} isLocked={options.lockedFields?.lighting} onToggleLock={(val) => toggleLock('lighting', val)} lockedPool={options.lockedPools?.lighting} onUpdateLockedPool={(vals, pick) => updateLockedPool('lighting', vals, pick)} />
                        <CustomDropdown label="Shadows" value={options.shadowStyle} options={OPTIONS.shadowStyle} onChange={(val) => updateManualOption('shadowStyle', val)} icon={Moon} canToggle={true} isActive={options.activeFields?.shadowStyle} onToggle={(val) => toggleField('shadowStyle', val)} isLocked={options.lockedFields?.shadowStyle} onToggleLock={(val) => toggleLock('shadowStyle', val)} lockedPool={options.lockedPools?.shadowStyle} onUpdateLockedPool={(vals, pick) => updateLockedPool('shadowStyle', vals, pick)} />
                     </div>
                   </section>
                 </>
               )}

              <div className="h-px bg-gradient-to-r from-transparent via-slate-200 dark:via-slate-800 to-transparent opacity-60" />

              <section className="space-y-6">
                <header className="flex items-center gap-3 px-1">
                  <div className="w-1 h-4 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                  <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Output Parameters</h3>
                </header>
                <div className="space-y-5">
                   <CustomDropdown label="Batch Quantity" value={options.quantity} options={currentQuantityOptions} onChange={(val) => setOptions(prev => ({...prev, quantity: val}))} icon={Settings2} />
                </div>
              </section>
            </div>
          </div>
        </div>

        {/* Action Button Docking Bar */}
        <div className="shrink-0 p-3.5 sm:p-4 md:p-5 bg-white/95 dark:bg-slate-950/95 lg:bg-white/90 lg:dark:bg-slate-950/90 backdrop-blur-2xl backdrop-saturate-[180%] border-t border-slate-200/80 dark:border-white/[0.08] shadow-[0_-8px_24px_rgba(0,0,0,0.04)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.4)] z-50 flex flex-col gap-2.5 relative">
          {/* Subtle top rim highlight */}
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/80 dark:via-white/20 to-transparent pointer-events-none" />

          {errorMessage && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl text-red-600 dark:text-red-400 text-[11px] flex items-start gap-2.5 shadow-sm">
               <div className="mt-0.5"><AlertCircle size={15} className="shrink-0 text-red-500" /></div>
               <div className="flex-1 font-medium leading-tight">{errorMessage}</div>
               <button 
                 type="button"
                 onClick={() => setErrorMessage(null)} 
                 className="p-1 rounded-lg hover:bg-red-500/10 text-red-500 hover:text-red-700 dark:hover:text-red-300 transition-colors shrink-0 cursor-pointer"
                 title="Dismiss error"
                 aria-label="Dismiss error"
               >
                 <X size={14} />
               </button>
            </div>
          )}
          <RunArchitectButton 
            onClick={() => handleGenerate()} 
            isGenerating={isGenerating} 
            label="Run Architect" 
            disabled={isGenerating} 
            hasError={!!errorMessage}
          />
        </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <main ref={mainScrollRef} className="flex-1 overflow-y-auto custom-scrollbar relative bg-transparent pt-16 z-10 transition-colors duration-500" style={mainCanvasBackgroundStyle}>
        {/* Quick Open Parameters Button when Sidebar is Collapsed on Desktop */}
        {!isSidebarOpen && (
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="hidden lg:flex items-center gap-2 fixed left-5 top-20 z-30 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.08] shadow-[0_4px_16px_rgba(0,0,0,0.08)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.4)] text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-500/30 transition-all cursor-pointer group active:scale-95 animate-in fade-in slide-in-from-left-2 duration-200"
            title="Open Architect Parameters (Sidebar)"
          >
            <PanelLeftOpen size={14} className="text-blue-500 group-hover:scale-110 transition-transform" />
            <span className="uppercase tracking-wider text-[10px]">Open Parameters</span>
          </button>
        )}
        {(isGenerating || isAnalyzing || isExtractingPdfIdeas || apiTrackerState.visible) && (() => {
          const liveModelValue = apiTrackerState.currentModel || options.model;
          const liveModelMatch = OPTIONS.model.find(m => m.value === liveModelValue);
          const liveModelDisplay = liveModelMatch ? liveModelMatch.label : liveModelValue;
          const liveEngine = (apiTrackerState.currentProvider || activeProvider).toUpperCase();
          const isAnalyzeStage = !isGenerating && (apiTrackerState.stage === 'analyzing' || isAnalyzing || isExtractingPdfIdeas);
          const elapsedSec = (trackerElapsedMs / 1000).toFixed(1);
          const remainingKeys = Math.max(0, apiTrackerState.totalKeys - apiTrackerState.currentKeyIndex);
          const engineBadgeColor =
            liveEngine === 'GROQ'
              ? 'text-orange-500 dark:text-orange-400 bg-orange-500/10 border-orange-500/25'
              : liveEngine === 'MISTRAL'
                ? 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/25'
                : liveEngine === 'OPENROUTER'
                  ? 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/25'
                  : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25';

          return (
          <div className={`fixed inset-0 ${isSidebarOpen ? 'lg:left-[340px] xl:left-[370px]' : 'left-0'} z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/45 dark:bg-black/65 pointer-events-none transition-all duration-300 animate-in fade-in`}>
            <div className="relative w-full max-w-[410px] pointer-events-auto">
              {/* Localized frosted blur directly underneath the loading card */}
              <div 
                aria-hidden="true" 
                className="absolute -inset-2.5 sm:-inset-3.5 rounded-[34px] backdrop-blur-2xl bg-white/15 dark:bg-black/40 shadow-2xl pointer-events-none transition-all duration-300" 
              />

              {/* Live Engine & API Monitor Card */}
              <div className="relative bg-gradient-to-b from-white/96 via-white/92 to-white/90 dark:from-[#0d162a]/97 dark:via-[#090f1d]/95 dark:to-[#060a14]/97 backdrop-blur-3xl backdrop-saturate-[180%] border border-white/90 dark:border-white/20 shadow-[0_32px_80px_rgba(0,0,0,0.35),0_8px_24px_rgba(0,0,0,0.15),inset_0_1px_2px_rgba(255,255,255,1)] dark:shadow-[0_40px_90px_rgba(0,0,0,0.85),0_8px_24px_rgba(0,0,0,0.5),inset_0_1px_1.5px_rgba(255,255,255,0.22)] rounded-[28px] p-5 sm:p-6 w-full overflow-hidden transition-all duration-300 diagnostic-card-reveal">
                {/* Apple Specular Top Rim Highlight */}
                <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/35 to-transparent pointer-events-none z-30" />

                {/* Glowing Horizontal Scanner Beam */}
                <div className="absolute left-0 right-0 h-[2px] pointer-events-none quantum-scanner-beam z-20">
                  <div className="h-full w-full bg-gradient-to-r from-transparent via-cyan-400 dark:via-cyan-300 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.95),0_0_24px_rgba(99,102,241,0.65)]" />
                  <div className="absolute -top-3.5 left-0 right-0 h-7 bg-gradient-to-b from-cyan-500/10 via-blue-500/15 to-transparent blur-[5px] pointer-events-none" />
                </div>

                {/* Monitor Header */}
                <div className="flex items-center gap-3.5 mb-4 relative z-10">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-blue-500/15 via-indigo-500/10 to-cyan-500/15 dark:from-blue-400/20 dark:via-indigo-400/15 dark:to-cyan-400/20 border border-blue-500/30 dark:border-cyan-400/30 shadow-[inset_0_1px_2px_rgba(255,255,255,0.7),0_4px_20px_rgba(56,189,248,0.25)] flex items-center justify-center shrink-0 relative overflow-visible">
                    <QuantumOrbitalCore size={36} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[12.5px] font-bold tracking-tight text-slate-900 dark:text-white uppercase truncate">
                        {isAnalyzeStage ? 'Analyzing Reference' : LOADING_STEPS[loadingStepIdx]}
                      </h3>
                      <span className="shrink-0 font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-white/[0.1] tabular-nums">
                        {elapsedSec}s
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </span>
                      <p className="text-[9.5px] font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                        {isAnalyzeStage ? 'LIVE MONITOR • VISION & CONTEXT' : 'LIVE MONITOR • AUTO-ROTATE ENGINE'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recessed Frosted Live Telemetry Tray */}
                <div className="bg-slate-100/95 dark:bg-black/60 border border-slate-200/90 dark:border-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)] rounded-2xl p-3.5 space-y-2.5 font-mono text-[11px] relative z-10">
                  {/* Live Engine */}
                  <div className="flex justify-between items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="opacity-75 text-[10px] uppercase tracking-wider font-semibold shrink-0">ENGINE</span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] uppercase font-bold tracking-wider ${engineBadgeColor}`}>
                      {liveEngine}
                    </span>
                  </div>

                  {/* Live Model */}
                  <div className="flex justify-between items-center gap-2 text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
                    <span className="opacity-75 text-[10px] uppercase tracking-wider font-semibold shrink-0">LIVE MODEL</span>
                    <span className="uppercase text-blue-600 dark:text-blue-400 font-bold truncate max-w-[230px] text-right" title={liveModelDisplay}>
                      {liveModelDisplay}
                    </span>
                  </div>

                  {/* Masked Active API Key (Never reveals full key) */}
                  {apiTrackerState.currentKeyLabel && (
                    <div className="flex justify-between items-center gap-2 text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
                      <span className="opacity-75 text-[10px] uppercase tracking-wider font-semibold flex items-center gap-1 shrink-0">
                        <ShieldCheck size={11} className="text-emerald-500" />
                        <span>ACTIVE API</span>
                      </span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-800 dark:text-slate-100 font-bold tracking-wide truncate">
                          {apiTrackerState.currentKeyLabel}
                        </span>
                        {apiTrackerState.totalKeys > 1 && (
                          <span className="shrink-0 text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-blue-500/12 text-blue-600 dark:text-blue-300 border border-blue-500/25 tabular-nums">
                            #{apiTrackerState.currentKeyIndex}/{apiTrackerState.totalKeys}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Multi-API Pool Live Counters */}
                  {apiTrackerState.totalKeys > 1 && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[9.5px] font-bold uppercase tracking-wider">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        STANDBY: {remainingKeys}
                      </span>
                      <span className={apiTrackerState.failedKeys.length > 0 ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'}>
                        SWITCHED: {apiTrackerState.failedKeys.length}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        POOL: {apiTrackerState.totalKeys} KEYS
                      </span>
                    </div>
                  )}
                </div>

                {/* Live Activity & Switch Feed */}
                <div className="mt-3 px-3 py-2.5 rounded-xl bg-slate-100/95 dark:bg-black/55 border border-slate-200/90 dark:border-white/10 font-mono relative z-10 space-y-1.5">
                  {apiTrackerState.events.slice(-2).map((ev, idx, arr) => {
                    const isLatest = idx === arr.length - 1;
                    const dotColor =
                      ev.tone === 'warn'
                        ? 'bg-amber-500'
                        : ev.tone === 'switch'
                          ? 'bg-cyan-400'
                          : ev.tone === 'retry'
                            ? 'bg-blue-400'
                            : 'bg-emerald-500';
                    return (
                      <div key={ev.id} className={`flex items-center gap-2 text-[9.5px] leading-tight ${isLatest ? 'text-slate-800 dark:text-slate-100 font-semibold' : 'text-slate-500 dark:text-slate-500'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor} ${isLatest ? 'animate-pulse' : 'opacity-60'}`} />
                        <span className="truncate uppercase">{ev.text}</span>
                      </div>
                    );
                  })}
                  <div className="pt-1 border-t border-slate-200/70 dark:border-white/[0.06] text-[10px] text-slate-800 dark:text-slate-200 flex items-center gap-2 leading-none">
                    <span className="text-blue-500 font-bold shrink-0">&gt;</span> 
                    <div className="flex-1 truncate font-semibold">
                      <span className="uppercase"><TerminalText text={apiTrackerState.statusMessage || (isAnalyzeStage ? 'ANALYZING REFERENCE...' : 'ESTABLISHING SECURE CONNECTION...')} /></span>
                    </div>
                    <span className="inline-block w-1.5 h-3 bg-blue-500 animate-pulse shrink-0 rounded-xs"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          );
        })()}

        <div className={`mx-auto px-3.5 sm:px-6 md:px-8 py-6 sm:py-10 md:py-14 min-h-full flex flex-col transition-all duration-300 ${containerMaxWidth}`}>
          {authUser && isAutoMigratingLocal && (
            <div className="mb-5 p-3.5 sm:p-4 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/30 backdrop-blur-xl flex items-center gap-2.5">
              <Loader2 size={16} className="text-blue-500 animate-spin shrink-0" />
              <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                Auto-encrypting &amp; syncing your local prompts and API keys to your account...
              </p>
            </div>
          )}

          {authUser && isCloudSyncing && batches.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
              <Loader2 size={28} className="animate-spin text-blue-500" />
              <p className="text-xs font-bold uppercase tracking-widest">Loading your saved prompts...</p>
            </div>
          ) : batches.length > 0 ? (
            <div className="flex flex-col gap-5 sm:gap-6 flex-1">
              
              {/* Responsive View Controls Toolbar */}
              <div className="w-full flex flex-wrap items-center justify-between gap-2">
                {/* Mobile / Tablet Compact Stats Counter */}
                <div className="flex lg:hidden items-center h-9 px-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.02)] gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <Layers size={12} className="text-slate-400" />
                    <span className="text-[12px] font-black text-slate-900 dark:text-white font-mono">{stats.total}</span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
                  </div>
                  <div className="w-px h-3 bg-slate-200/80 dark:bg-white/[0.1]" />
                  <div className="flex items-center gap-1.5">
                    <div className={`w-1.5 h-1.5 rounded-full ${stats.pending > 0 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                    <span className={`text-[12px] font-black font-mono ${stats.pending > 0 ? 'text-slate-900 dark:text-white' : 'text-emerald-500'}`}>{stats.pending}</span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Pending</span>
                  </div>
                </div>

                <div className="w-full sm:w-auto ml-auto flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 p-1.5 sm:p-2 px-2.5 sm:px-3 rounded-2xl bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
                  {/* View Size Scale */}
                  <div className="flex items-center p-0.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] shrink-0">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1.5 select-none hidden sm:inline">Scale</span>
                    <button
                      type="button"
                      onClick={() => setViewScale('compact')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${viewScale === 'compact' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="Compact Scale (Tighter cards & compact text)"
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewScale('normal')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${viewScale === 'normal' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="Balanced Scale (Standard readable sizing)"
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewScale('spacious')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${viewScale === 'spacious' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="Spacious Scale (Generous padding & larger text)"
                    >
                      L
                    </button>
                  </div>

                  {/* Grid Layout Switcher */}
                  <div className="flex items-center p-0.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] shrink-0">
                    <button
                      type="button"
                      onClick={() => setPromptLayout('auto')}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${promptLayout === 'auto' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="Auto Responsive (Adapts dynamically by screen width)"
                    >
                      <LayoutGrid size={12} />
                      <span className="hidden xs:inline">Auto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptLayout('single')}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${promptLayout === 'single' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="Single Column Feed"
                    >
                      <LayoutList size={12} />
                      <span className="hidden xs:inline">1-Col</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptLayout('grid')}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${promptLayout === 'grid' ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                      title="2 Columns Split Grid"
                    >
                      <Columns2 size={12} />
                      <span className="hidden xs:inline">2-Col</span>
                    </button>
                  </div>

                  {/* Card Truncation Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCompactMode(!isCompactMode);
                      setExpandedCardIds(new Set());
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer shrink-0"
                    title={isCompactMode ? "Show Full Prompts" : "Show 2-Line Preview"}
                  >
                    {isCompactMode ? <FoldVertical size={13} className="text-blue-500" /> : <UnfoldVertical size={13} className="text-blue-500" />}
                    <span>{isCompactMode ? 'Compact' : 'Full'}</span>
                  </button>
                </div>
              </div>

              {batches.map((batch, idx) => {
                const priorPromptsCount = batches.slice(idx + 1).reduce((acc, b) => acc + b.prompts.length, 0);
                return (
                  <div key={batch.id} className={`grid gap-4 sm:gap-5 ${gridClasses}`}>
                    {batch.prompts.map((p, pIdx) => {
                      const globalPromptNum = priorPromptsCount + pIdx + 1;
                      const isExpanded = !isCompactMode || expandedCardIds.has(p.id);
                      const isMasterClone = p.isMasterClone ?? (pIdx === 0);
                      return (
                        <div 
                          key={p.id} 
                          className={`bg-gradient-to-b from-white/90 via-white/80 to-white/70 dark:from-slate-900/80 dark:via-slate-900/70 dark:to-slate-950/80 backdrop-blur-2xl backdrop-saturate-[180%] border border-slate-200/80 dark:border-white/10 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.03),inset_0_1px_1.5px_rgba(255,255,255,0.95)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65),0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.12)] rounded-[22px] sm:rounded-[26px] ${cardScaleConfig.cardPadding} flex flex-col justify-between gap-3.5 sm:gap-4 hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-300 relative group overflow-hidden`}
                        >
                          {/* Apple Specular Top Rim Highlight */}
                          <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/20 to-transparent pointer-events-none" />

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <div className={`inline-flex items-center gap-1.5 ${cardScaleConfig.pillPadding} rounded-full bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7)]`}>
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500/80"></span>
                                <span className="font-mono font-bold tracking-widest text-slate-500 dark:text-slate-400 uppercase">
                                  #{globalPromptNum.toString().padStart(2, '0')}
                                </span>
                              </div>

                              {isMasterClone && (
                                <span
                                  className="inline-flex items-center justify-center p-0.5 text-amber-400"
                                  title="Reference Master Clone"
                                  aria-label="Reference Master Clone"
                                >
                                  <Star size={13} className="fill-amber-400 text-amber-400" />
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteIndividualPrompt(batch.id, p.id)}
                              className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 hover:bg-red-500/10 dark:hover:bg-red-500/15 transition-all opacity-60 sm:opacity-0 group-hover:opacity-100 cursor-pointer active:scale-90 shrink-0"
                              title="Remove this prompt"
                              aria-label="Remove this prompt"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          <div className="flex-1 flex flex-col justify-start">
                            <p className={`${cardScaleConfig.textSize} text-slate-800 dark:text-slate-200 select-text transition-all duration-200 ${!isExpanded ? 'line-clamp-2' : ''}`}>
                              {p.text}
                            </p>
                            {isCompactMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleCardExpand(p.id);
                                }}
                                className="inline-flex items-center gap-1 mt-2 self-start text-[10.5px] font-semibold text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer select-none group/toggle px-1.5 py-0.5 -ml-1.5 rounded-md hover:bg-blue-500/10 dark:hover:bg-blue-400/10"
                              >
                                <span>{isExpanded ? 'Show less' : 'Show full prompt'}</span>
                                {isExpanded ? (
                                  <ChevronUp size={12} className="transition-transform group-hover/toggle:-translate-y-0.5" />
                                ) : (
                                  <ChevronDown size={12} className="transition-transform group-hover/toggle:translate-y-0.5" />
                                )}
                              </button>
                            )}
                          </div>

                          <div className={`flex flex-col sm:flex-row sm:items-center justify-between ${cardScaleConfig.footerPadding} border-t border-black/[0.06] dark:border-white/[0.06] gap-2.5 sm:gap-3`}>
                             <div className="flex flex-col gap-0.5">
                               <span className={`${cardScaleConfig.metaSize} font-semibold text-slate-500 dark:text-slate-400 font-mono`}>
                                 {p.text.split(/\s+/).filter(Boolean).length} words
                                </span>
                               <span className={`${cardScaleConfig.metaSize} text-slate-400 dark:text-slate-500 font-mono tracking-tight`}>
                                 {new Date(batch.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}, {new Date(batch.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                               </span>
                             </div>
                             <button 
                               onClick={() => copyIndividual(batch.id, p.id, p.text)} 
                               className={`w-full sm:w-auto ${cardScaleConfig.buttonPadding} font-semibold uppercase tracking-wider transition-all duration-150 shrink-0 active:scale-[0.97] flex items-center justify-center text-center cursor-pointer ${
                                 p.copied 
                                   ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' 
                                   : 'bg-slate-900/90 text-white dark:bg-white/90 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white border border-black/10 dark:border-white/20 shadow-xs'
                               }`}
                             >
                               {p.copied ? <><Check size={12} className="inline mr-1" />Copied</> : 'Copy'}
                             </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center animate-welcome-reveal">
              <div className="w-24 h-24 bg-slate-100 dark:bg-slate-900 rounded-[36px] flex items-center justify-center text-slate-400 mb-8 border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/50 dark:shadow-black/50">
                <Terminal size={40} strokeWidth={1.5} />
              </div>
              <h2 className="text-4xl font-black uppercase tracking-tightest leading-tight mb-4 bg-gradient-to-br from-slate-900 to-slate-500 dark:from-white dark:to-slate-500 bg-clip-text text-transparent">Ready to Architect</h2>
              <p className="text-[14px] font-medium text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-16 opacity-60">Configure your parameters in the sidebar to build high-performance commercial stock prompts.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-2xl">
                <div className="bg-gradient-to-b from-white/90 via-white/80 to-white/70 dark:from-slate-900/70 dark:via-slate-900/60 dark:to-slate-950/70 backdrop-blur-2xl backdrop-saturate-[180%] border border-slate-200/80 dark:border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.9)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] p-8 rounded-[28px] text-left space-y-4 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group cursor-default relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/15 to-transparent pointer-events-none" />
                  <div className="w-10 h-10 bg-amber-500/10 rounded-2xl flex items-center justify-center text-amber-500 group-hover:scale-110 transition-transform duration-300 border border-amber-500/20"><Zap size={20} className="fill-current" /></div>
                  <h3 className="text-xs font-black uppercase tracking-widest group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">Production Grade</h3>
                  <p className="text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">Prompts are algorithmically optimized for Adobe Stock and Freepik guidelines.</p>
                </div>
                <div className="bg-gradient-to-b from-white/90 via-white/80 to-white/70 dark:from-slate-900/70 dark:via-slate-900/60 dark:to-slate-950/70 backdrop-blur-2xl backdrop-saturate-[180%] border border-slate-200/80 dark:border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.9)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] p-8 rounded-[28px] text-left space-y-4 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group cursor-default relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/15 to-transparent pointer-events-none" />
                  <div className="w-10 h-10 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-500 group-hover:scale-110 transition-transform duration-300 border border-blue-500/20"><Shield size={20} className="fill-current" /></div>
                  <h3 className="text-xs font-black uppercase tracking-widest group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">Dual Intelligence</h3>
                  <p className="text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">Seamlessly transition between Gemini Flash and Pro engines based on complexity.</p>
                </div>
              </div>
            </div>
          )}
          
          <footer className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-800/60 flex items-center justify-between gap-10">
            <div className="text-[10px] font-black uppercase tracking-[0.2em] opacity-30 flex items-center gap-2">
              <Shield size={12} />
              <span>© 2026 PROMPT MASTER . ARCHITECT SERIES</span>
            </div>
            <a href="https://t.me/designbd2" target="_blank" className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40 hover:opacity-100 flex items-center gap-2 transition-opacity">
               <Send size={12} />
               <span>Telegram Community</span>
            </a>
          </footer>
        </div>
        <div className="fixed bottom-4 right-3.5 sm:bottom-6 sm:right-6 md:bottom-8 md:right-8 z-[90] flex flex-col gap-2 sm:gap-2.5 pointer-events-none">
          <button 
            onClick={scrollToTop} 
            className={`pointer-events-auto p-2.5 sm:p-3.5 bg-white/85 dark:bg-slate-900/85 text-slate-800 dark:text-white backdrop-blur-2xl backdrop-saturate-[180%] border border-white/70 dark:border-white/10 rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.12),inset_0_1px_1px_rgba(255,255,255,0.8)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.15)] transition-all duration-300 ease-out transform hover:scale-110 active:scale-95 cursor-pointer ${showScrollTop ? 'translate-y-0 opacity-100 rotate-0' : 'translate-y-10 opacity-0 pointer-events-none'}`}
            title="Scroll to top"
            aria-label="Scroll to top"
          >
            <ChevronUp size={18} strokeWidth={2.5} className="sm:w-5 sm:h-5" />
          </button>
          <button 
            onClick={scrollToBottom} 
            className={`pointer-events-auto p-2.5 sm:p-3.5 bg-white/85 dark:bg-slate-900/85 text-slate-800 dark:text-white backdrop-blur-2xl backdrop-saturate-[180%] border border-white/70 dark:border-white/10 rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.12),inset_0_1px_1px_rgba(255,255,255,0.8)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.15)] transition-all duration-300 ease-out transform hover:scale-110 active:scale-95 cursor-pointer ${showScrollBottom ? 'translate-y-0 opacity-100 rotate-0' : '-translate-y-10 opacity-0 pointer-events-none'}`}
            title="Scroll to bottom"
            aria-label="Scroll to bottom"
          >
            <ChevronDown size={18} strokeWidth={2.5} className="sm:w-5 sm:h-5" />
          </button>
        </div>
      </main>

      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-[2500] flex items-center justify-center p-6 bg-black/50 backdrop-blur-md">
           <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-2xl border border-white/50 dark:border-white/10 shadow-[0_32px_64px_rgba(0,0,0,0.2)] dark:shadow-[0_32px_64px_rgba(0,0,0,0.6)] w-full max-w-sm rounded-[32px] p-8 space-y-6 shadow-2xl relative">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-slate-400 hover:text-slate-800 dark:hover:text-white transition-all shrink-0 cursor-pointer shadow-xs active:scale-95"
                title="Close"
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
              <div className="flex items-center gap-4 pr-6">
                <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center shrink-0"><Trash2 size={24} /></div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Reset Workspace</h3>
                </div>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                Are you sure you want to clear all history and restore default settings? This action cannot be undone.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setIsResetConfirmOpen(false)}
                  className="flex-1 py-3.5 px-4 rounded-xl text-[12px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={async () => {
                    setIsResetConfirmOpen(false);
                    const freshDefaults = getFreshDefaultOptions();
                    if (authUserRef.current && isProfileReadyRef.current) {
                      const allIds = batchesRef.current.flatMap(b => b.prompts.map(p => p.id));
                      if (allIds.length > 0) {
                        try {
                          await deletePromptsFromCloud(authUserRef.current.uid, allIds);
                        } catch (err) {
                          addToast(formatCloudError(err), 'error', 4000);
                        }
                      }
                      try {
                        await saveWorkspaceSettingsToCloud(authUserRef.current.uid, {
                          options: freshDefaults,
                          activeFields: {},
                          lockedFields: {},
                          autoRunMode: false,
                          isAdvanced: false,
                          activeKeyId,
                          isDarkMode,
                          viewScale,
                          promptLayout,
                          isCompactMode,
                          canvasBackground,
                        });
                      } catch (err) {
                        addToast(formatCloudError(err), 'error', 4000);
                      }
                    }
                    safeLocalStorage.removeItem('prompt_options');
                    safeLocalStorage.removeItem('prompt_session_history');
                    safeLocalStorage.removeItem('prompt_auto_run_mode');
                    safeLocalStorage.removeItem('prompt_auto_run_preset');
                    safeLocalStorage.removeItem('prompt_auto_filled_fields');
                    safeLocalStorage.removeItem('prompt_auto_run_auto_filled');
                    safeLocalStorage.removeItem('prompt_user_off_fields');
                    safeLocalStorage.setItem('use_system_api_key', 'false');
                    setAutoRunMode(false);
                    setAutoFilledFields({});
                    setUserOffFields({});
                    setOptions(freshDefaults);
                    setBatches([]);
                    setDisplayedPresets(getRandomPresets(4));
                    window.location.reload();
                  }}
                  className="flex-1 py-3.5 px-4 rounded-xl text-[12px] font-bold uppercase tracking-widest text-white bg-red-500 hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20"
                >
                  Confirm Reset
                </button>
              </div>
           </div>
        </div>
      )}

      {/* Clear All Prompts Confirmation Modal */}
      {isClearPromptsConfirmOpen && (
        <div 
          onClick={(e) => { if (e.target === e.currentTarget) setIsClearPromptsConfirmOpen(false); }}
          className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-2xl border border-slate-200/90 dark:border-white/10 shadow-[0_32px_64px_rgba(0,0,0,0.25)] dark:shadow-[0_32px_64px_rgba(0,0,0,0.7)] w-full max-w-sm rounded-[32px] p-7 space-y-6 relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Top Specular Rim */}
            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/90 dark:via-white/20 to-transparent pointer-events-none" />

            <button
              type="button"
              onClick={() => setIsClearPromptsConfirmOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-slate-400 hover:text-slate-800 dark:hover:text-white transition-all shrink-0 cursor-pointer shadow-xs active:scale-95"
              title="Close"
              aria-label="Close modal"
            >
              <X size={15} />
            </button>

            <div className="flex items-center gap-4 pr-6">
              <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center shrink-0 border border-red-500/20 shadow-sm">
                <Trash2 size={24} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Clear All Prompts?</h3>
                <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest mt-0.5">Permanent Deletion</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-400 font-medium leading-relaxed">
              Are you sure you want to clear all {batches.reduce((acc, b) => acc + (b.prompts?.length || 0), 0)} generated prompts from this workspace? This action cannot be undone.
            </p>

            <div className="flex gap-3 pt-1">
              <button 
                type="button"
                onClick={() => setIsClearPromptsConfirmOpen(false)}
                className="flex-1 py-3 px-4 rounded-xl text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/[0.08] transition-colors cursor-pointer active:scale-95 text-center"
              >
                No, Keep
              </button>
              <button 
                type="button"
                onClick={() => {
                  const totalPrompts = batches.reduce((acc, b) => acc + (b.prompts?.length || 0), 0);
                  const allIds = batchesRef.current.flatMap(b => b.prompts.map(p => p.id));
                  setBatches([]);
                  safeLocalStorage.setItem('prompt_session_history', '[]');
                  safeLocalStorage.removeItem('prompt_session_history');
                  setIsClearPromptsConfirmOpen(false);
                  if (authUserRef.current && isProfileReadyRef.current && allIds.length > 0) {
                    deletePromptsFromCloud(authUserRef.current.uid, allIds).catch((err) => {
                      addToast(formatCloudError(err), 'error', 4000);
                    });
                  }
                  addToast(`Cleared all ${totalPrompts} prompt${totalPrompts > 1 ? 's' : ''} from workspace.`, 'success', 3000);
                }}
                className="flex-1 py-3 px-4 rounded-xl text-[12px] font-bold uppercase tracking-wider text-white bg-red-500 hover:bg-red-600 transition-colors shadow-lg shadow-red-500/25 cursor-pointer active:scale-95 text-center"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear API Keys Confirmation Modal */}
      {isClearApiConfirmOpen && (
        <div 
          onClick={(e) => { if (e.target === e.currentTarget) setIsClearApiConfirmOpen(false); }}
          className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl rounded-3xl p-6 sm:p-7 max-w-md w-full relative overflow-hidden space-y-5 animate-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setIsClearApiConfirmOpen(false)}
              className="absolute top-4.5 right-4.5 sm:top-5 sm:right-5 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-slate-400 hover:text-slate-800 dark:hover:text-white transition-all shrink-0 cursor-pointer shadow-xs active:scale-95"
              title="Close"
              aria-label="Close modal"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0 border border-red-500/20">
                <Trash2 size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Clear Stored API Keys</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Permanently remove API keys from this device</p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Choose Scope to Clear:</label>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => setClearApiScope('all')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    clearApiScope === 'all'
                      ? 'border-red-500 bg-red-50/60 dark:bg-red-950/30 ring-2 ring-red-500/20'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">All Providers (Entire Vault)</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                      {apiKeys.length} keys
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">Clears all keys for Gemini, Groq, Mistral, and OpenRouter</p>
                </button>

                <button
                  type="button"
                  onClick={() => setClearApiScope('current')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    clearApiScope === 'current'
                      ? 'border-red-500 bg-red-50/60 dark:bg-red-950/30 ring-2 ring-red-500/20'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {PROVIDERS.find(p => p.id === activeProviderTab)?.name || activeProviderTab} Only
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                      {apiKeys.filter(k => k.provider === activeProviderTab).length} keys
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">Clears only keys for the active provider tab</p>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>
                {authUser
                  ? 'This will permanently delete these keys from your encrypted cloud account and this device. This action cannot be undone.'
                  : 'This will delete keys from local storage. This action cannot be undone.'}
              </span>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsClearApiConfirmOpen(false)}
                className="flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearApiKeys}
                className="flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-white bg-red-600 hover:bg-red-700 shadow-lg shadow-red-600/25 transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 size={14} />
                <span>Clear Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
      
      {isModalOpen && (
        <div 
          onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }}
          className="fixed inset-0 z-[2500] flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/60 dark:bg-black/75 backdrop-blur-2xl animate-in fade-in duration-200"
        >
          <div className="bg-gradient-to-b from-white/98 via-white/94 to-white/90 dark:from-[#0d162a]/98 dark:via-[#0a1122]/96 dark:to-[#070c18]/98 backdrop-blur-3xl backdrop-saturate-[200%] border border-white/90 dark:border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.25)] dark:shadow-[0_40px_100px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.15)] w-full max-w-[96vw] sm:max-w-2xl md:max-w-3xl lg:max-w-4xl max-h-[92vh] sm:max-h-[88vh] rounded-[24px] sm:rounded-[32px] p-0 relative overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Top Specular Rim */}
            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/35 to-transparent pointer-events-none" />
            
            {/* Header */}
            <div className="flex items-center justify-between p-4 sm:p-6 pb-3.5 sm:pb-4 border-b border-black/[0.04] dark:border-white/[0.06] shrink-0">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 bg-slate-950 dark:bg-white text-white dark:text-slate-950 rounded-2xl flex items-center justify-center shadow-lg shrink-0">
                  <Settings className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white tracking-wide truncate">System Configuration</h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 truncate">AI connectivity, display layouts, theme & workspace controls</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsModalOpen(false)} 
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl sm:rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-all shrink-0 cursor-pointer shadow-xs active:scale-95"
                title="Close (Esc)"
                aria-label="Close configuration"
              >
                <X size={18} />
              </button>
            </div>

            {/* Segmented Control Navigation Bar */}
            <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-black/[0.04] dark:border-white/[0.06] flex items-center shrink-0">
              <div className="flex items-center gap-1 p-1 bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] rounded-2xl w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setConfigActiveTab('api')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 sm:px-5 py-2 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                    configActiveTab === 'api'
                      ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-sm border border-white/80 dark:border-white/10'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Key size={13} className="shrink-0" />
                  <span className="truncate">API & AI Models</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfigActiveTab('preferences')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 sm:px-5 py-2 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                    configActiveTab === 'preferences'
                      ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-sm border border-white/80 dark:border-white/10'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal size={13} className="shrink-0" />
                  <span className="truncate">Display & Preferences</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfigActiveTab('account')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 sm:px-5 py-2 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                    configActiveTab === 'account'
                      ? 'bg-white dark:bg-white/15 text-blue-600 dark:text-blue-400 shadow-sm border border-white/80 dark:border-white/10'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <UserCheck size={13} className="shrink-0" />
                  <span className="truncate">Account & Sync</span>
                  {authUser && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  )}
                </button>
              </div>
            </div>
            
            {errorMessage && (
              <div className="mx-4 sm:mx-8 mt-4 sm:mt-6 p-3.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-start gap-3 shadow-sm">
                 <div className="mt-0.5"><AlertCircle size={16} className="shrink-0" /></div>
                 <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
                 <button
                   type="button"
                   onClick={() => setErrorMessage(null)}
                   className="p-1 rounded-lg hover:bg-red-500/10 text-red-500 hover:text-red-700 dark:hover:text-red-300 transition-colors shrink-0 cursor-pointer"
                   title="Dismiss error"
                   aria-label="Dismiss error"
                 >
                   <X size={14} />
                 </button>
              </div>
            )}

            {configActiveTab === 'api' ? (
              <div className="p-4 sm:p-8 flex-1 overflow-y-auto custom-scrollbar">
                {/* Provider Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.04] dark:border-white/[0.06] p-1.5 rounded-2xl mb-6 sm:mb-8">
                  {PROVIDERS.map(p => (
                    <button
                      key={p.id}
                      onClick={() => {
                        const targetProvider = p.id as 'gemini' | 'groq' | 'mistral' | 'openrouter';
                        setActiveProviderTab(targetProvider);
                        const modelsForProvider = OPTIONS.model.filter(m => m.provider === targetProvider);
                        if (modelsForProvider.length > 0 && !modelsForProvider.find(m => m.value === options.model)) {
                          setOptions(prev => ({...prev, model: modelsForProvider[0].value as any}));
                        }
                        // Also align activeKeyId to a key from the selected provider so UI selection & rotation stay in sync
                        const currentKey = apiKeys.find(k => k.id === activeKeyId);
                        if (!currentKey || currentKey.provider !== targetProvider) {
                          const providerKeys = apiKeys.filter(k => k.provider === targetProvider);
                          const bestKey = providerKeys.find(k => k.status === 'valid') || providerKeys.find(k => k.status !== 'invalid') || providerKeys[0];
                          if (bestKey) {
                            activeKeyIdRef.current = bestKey.id;
                            setActiveKeyId(bestKey.id);
                          }
                        }
                      }}
                      className={`py-2 sm:py-3 px-2 sm:px-4 rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-bold transition-all ${activeProviderTab === p.id ? 'bg-white/90 dark:bg-white/[0.15] text-blue-600 dark:text-blue-400 shadow-sm border border-white/80 dark:border-white/10' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                    >
                       <p.icon size={15} />
                       <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                </div>

                {/* Vault & Multi-Device Sync Banner */}
                <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-blue-500/[0.08] via-indigo-500/[0.05] to-cyan-500/[0.08] border border-blue-500/20 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-sm">
                      <Database size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">API Vault & Multi-Device Sync</h4>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          {apiKeys.length} saved
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Transfer keys between laptop & PC with automatic duplicate detection, refinement, or full clean
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => { setVaultInitialTab('import'); setIsVaultModalOpen(true); }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-all shadow-sm shadow-blue-600/25 active:scale-95 cursor-pointer"
                      title="Import keys from another PC or file with automatic duplicate detection"
                    >
                      <FileUp size={14} />
                      <span>Import Keys</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setVaultInitialTab('export'); setIsVaultModalOpen(true); }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold text-xs transition-all shadow-sm active:scale-95 cursor-pointer"
                      title="Export all stored keys to JSON file or clipboard"
                    >
                      <FileDown size={14} />
                      <span>Export Vault</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenClearConfirm('all')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-900/30 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 font-bold text-xs transition-all active:scale-95 cursor-pointer shadow-sm"
                      title="Safely clear all stored API keys from this device"
                    >
                      <Trash2 size={13} />
                      <span>Clear All</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
                {/* Left Column: Configuration */}
                <div className="space-y-6">
                  <div>
                    <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 tracking-widest uppercase mb-4">Configuration</h3>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Model Selection</label>
                        <select 
                          value={options.model} 
                          onChange={e => setOptions(prev => ({...prev, model: e.target.value as any}))}
                          className="w-full bg-white/70 dark:bg-white/[0.04] backdrop-blur-md border border-white/80 dark:border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 cursor-pointer appearance-none font-medium"
                        >
                          {OPTIONS.model.filter(m => m.provider === activeProviderTab).map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Add New API Key</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input 
                            type="password"
                            value={newKeyInput}
                            onChange={e => setNewKeyInput(e.target.value)}
                            placeholder={`sk-...`}
                            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 font-medium"
                          />
                          <button 
                            onClick={handleAddKey}
                            disabled={!newKeyInput.trim()}
                            className="px-6 py-3 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-xl transition-colors text-sm shrink-0"
                          >
                            Save
                          </button>
                        </div>
                      </div>

                      <a 
                        href={PROVIDER_LINKS[activeProviderTab]} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 w-full py-3 px-4 border border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl font-bold text-sm transition-colors mt-2"
                      >
                        <Key size={16} />
                        Get API Key from {PROVIDERS.find(p => p.id === activeProviderTab)?.name}
                      </a>

                      {/* Vercel vs Preview Domain Guidance */}
                      {activeProviderTab === 'gemini' ? (
                        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 space-y-1 mt-2">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Globe size={13} className="shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>Works on Vercel but fails here?</span>
                          </div>
                          <p className="text-[10.5px] leading-relaxed opacity-90">
                            If your Google Gemini API key has <strong>HTTP Referrer restrictions</strong> in Google Cloud Console (e.g. set to <code className="font-mono bg-black/5 dark:bg-white/10 px-1 py-0.2 rounded">*.vercel.app</code>), Google blocks requests from this AI Studio preview domain. In Google Cloud Console &gt; Credentials, edit the key and set <strong>Application restrictions</strong> to <em>None</em> or add this preview URL.
                          </p>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-800 dark:text-blue-300 space-y-1 mt-2">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Info size={13} className="shrink-0 text-blue-600 dark:text-blue-400" />
                            <span>{PROVIDERS.find(p => p.id === activeProviderTab)?.name} Key Configuration</span>
                          </div>
                          <p className="text-[10.5px] leading-relaxed opacity-90">
                            Ensure your API key is active and has sufficient quota/credits for chat completions. Keys are securely stored only in your local browser storage.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Stored Keys */}
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 tracking-widest uppercase">Stored Keys</h3>
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
                        {apiKeys.filter(k => k.provider === activeProviderTab).length}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => { setVaultInitialTab('import'); setIsVaultModalOpen(true); }}
                        className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors flex items-center gap-1 cursor-pointer"
                        title="Import API keys"
                      >
                        <FileUp size={12} />
                        <span className="hidden sm:inline">Import</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setVaultInitialTab('export'); setIsVaultModalOpen(true); }}
                        className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors flex items-center gap-1 cursor-pointer"
                        title="Export API keys"
                      >
                        <FileDown size={12} />
                        <span className="hidden sm:inline">Export</span>
                      </button>

                      {apiKeys.filter(k => k.provider === activeProviderTab).length > 0 && (
                        <button 
                          onClick={handleTestAllKeys}
                          disabled={isTestingAll}
                          className="text-xs font-bold text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer ml-1"
                        >
                           {isTestingAll ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                           Test All
                        </button>
                      )}

                      {apiKeys.filter(k => k.provider === activeProviderTab).length > 0 && (
                        <button 
                          type="button"
                          onClick={() => handleOpenClearConfirm('current')}
                          className="text-xs font-bold text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors flex items-center gap-1 cursor-pointer ml-1"
                          title={`Clear all ${PROVIDERS.find(p => p.id === activeProviderTab)?.name} keys`}
                        >
                          <Trash2 size={12} />
                          <span>Clear All</span>
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {testAllSummary && (
                    <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-xl text-blue-700 dark:text-blue-300 text-xs flex items-center justify-between shadow-sm">
                       <span className="font-medium">Checked {testAllSummary.total} keys</span>
                       <div className="flex gap-3 font-bold text-[11px]">
                         <span className="text-emerald-600 dark:text-emerald-400">{testAllSummary.valid} Valid</span>
                         <span className="text-red-600 dark:text-red-400">{testAllSummary.invalid} Invalid</span>
                       </div>
                    </div>
                  )}

                  <div className="flex-1 min-h-[250px] bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                    {apiKeys.filter(k => k.provider === activeProviderTab).length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-3 py-8">
                        <Key size={32} className="opacity-50" />
                        <p className="text-sm font-medium">No keys found for {PROVIDERS.find(p => p.id === activeProviderTab)?.name}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => { setVaultInitialTab('import'); setIsVaultModalOpen(true); }}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileUp size={13} />
                            <span>Import from PC or File</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-3 overflow-y-auto max-h-[250px] custom-scrollbar pr-2">
                          {apiKeys.filter(k => k.provider === activeProviderTab).map(k => (
                            <div key={k.id} className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border transition-colors gap-2.5 sm:gap-3 ${activeKeyId === k.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/10' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                                 <div
                                   onClick={() => {
                                     activeKeyIdRef.current = k.id;
                                     setActiveKeyId(k.id);
                                     const modelsForKey = OPTIONS.model.filter(m => m.provider === k.provider);
                                     if (modelsForKey.length > 0 && !modelsForKey.find(m => m.value === options.model)) {
                                       setOptions(prev => ({ ...prev, model: modelsForKey[0].value as any }));
                                     }
                                   }}
                                   className="flex items-center gap-2.5 overflow-hidden min-w-0 flex-1 cursor-pointer"
                                 >
                                   <div 
                                     className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${activeKeyId === k.id ? 'border-blue-500' : 'border-slate-300 dark:border-slate-600'}`}
                                   >
                                     {activeKeyId === k.id && <div className="w-2 h-2 bg-blue-500 rounded-full" />}
                                   </div>
                                   <span className="text-xs font-mono text-slate-700 dark:text-slate-300 shrink-0">
                                     {k.key.substring(0, 8)}...{k.key.substring(k.key.length - 4)}
                                   </span>
                                   <span className={`text-[9px] font-bold uppercase tracking-wider shrink-0 px-2 py-0.5 rounded-full ${k.status === 'valid' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' : k.status === 'invalid' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' : k.status === 'testing' ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                                      {k.status}
                                   </span>
                                   {k.status === 'invalid' && k.errorMessage && (
                                     <span 
                                       className="text-[10px] text-red-500 dark:text-red-400 font-medium truncate min-w-0 flex-1 flex items-center gap-1 cursor-help"
                                       title={k.errorMessage}
                                     >
                                       <AlertCircle size={10} className="shrink-0 text-red-500" />
                                       <span className="truncate">{k.errorMessage}</span>
                                     </span>
                                   )}
                                 </div>
                                 <div className="flex items-center justify-end gap-2 shrink-0 self-end sm:self-auto">
                                   <button 
                                     onClick={() => handleTestKey(k.id)} 
                                     disabled={k.status === 'testing'} 
                                     className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50 cursor-pointer"
                                   >
                                     {k.status === 'testing' ? 'Testing...' : 'Test'}
                                   </button>
                                   <button onClick={() => handleRemoveKey(k.id)} className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer">
                                     <Trash2 size={14} />
                                   </button>
                                 </div>
                            </div>
                          ))}
                        </div>

                        {/* Stored Keys Footer */}
                        <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{apiKeys.filter(k => k.provider === activeProviderTab).length} key(s) in active provider</span>
                          <div className="flex items-center gap-3">
                            {apiKeys.some(k => k.provider === activeProviderTab && k.status === 'invalid') && (
                              <button
                                type="button"
                                onClick={() => {
                                  const invalidKeys = apiKeysRef.current.filter(
                                    k => k.provider === activeProviderTab && k.status === 'invalid'
                                  );
                                  if (invalidKeys.length === 0) return;
                                  const invalidIds = invalidKeys.map(k => k.id);
                                  const invalidSet = new Set(invalidIds);
                                  const next = apiKeysRef.current.filter(k => !invalidSet.has(k.id));
                                  apiKeysRef.current = next;
                                  setApiKeys(next);
                                  if (!next.some(k => k.id === activeKeyId)) {
                                    const firstValid = next.find(k => k.provider === activeProviderTab && k.status === 'valid') || next[0];
                                    setActiveKeyId(firstValid ? firstValid.id : '');
                                  }
                                  if (authUserRef.current && isProfileReadyRef.current) {
                                    deleteApiKeysFromCloud(authUserRef.current.uid, invalidIds).catch((err) => {
                                      addToast(formatCloudError(err), 'error', 4000);
                                    });
                                  }
                                  addToast(`Removed ${invalidIds.length} invalid key(s).`, 'info', 3000);
                                }}
                                className="text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                              >
                                <ListX size={12} />
                                <span>Remove Invalid ({apiKeys.filter(k => k.provider === activeProviderTab && k.status === 'invalid').length})</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenClearConfirm('current')}
                              className="text-red-500 hover:text-red-600 dark:hover:text-red-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                            >
                              <Trash2 size={11} />
                              <span>Clear Provider Keys</span>
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            ) : configActiveTab === 'account' ? (
              /* Account & Cloud Sync Tab */
              <div className="p-4 sm:p-8 space-y-5 sm:space-y-6 flex-1 overflow-y-auto custom-scrollbar">
                {authUser ? (
                  <div className="space-y-5">
                    <div className="p-5 sm:p-6 rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-emerald-500/30 dark:border-emerald-400/20 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        {authUser.photoURL ? (
                          <img
                            src={authUser.photoURL}
                            alt={authUser.displayName || 'Account'}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-white/15 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white text-lg font-black flex items-center justify-center shrink-0">
                            {(authUser.displayName || authUser.email || 'U').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                              {authUser.displayName || authUser.email?.split('@')[0] || 'Signed In User'}
                            </h3>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Synced
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {authUser.email}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-2">
                            {isCloudSyncing
                              ? 'Syncing prompts, settings & encrypted keys...'
                              : `${stats.total} prompt${stats.total !== 1 ? 's' : ''} • ${apiKeys.length} encrypted API key${apiKeys.length !== 1 ? 's' : ''} • Settings synced`}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="px-4 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 transition-colors cursor-pointer shrink-0 active:scale-95"
                      >
                        Sign Out
                      </button>
                    </div>

                    {isAutoMigratingLocal && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/30 flex items-center gap-3">
                        <Loader2 size={18} className="text-blue-500 animate-spin shrink-0" />
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Auto-encrypting &amp; syncing your pre-login prompts and API keys to your account...
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08]">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                          <Lock size={14} className="text-emerald-500" />
                          <span>AES-256-GCM Vault</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          API keys are encrypted in your browser with AES-256-GCM before upload and bound to your account ID. Plaintext keys are never saved to cloud or browser storage while signed in.
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08]">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                          <Database size={14} className="text-blue-500" />
                          <span>Full Workspace Sync</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Your generated prompts, prompt builder parameters, Auto-Run mode, and encrypted API keys restore automatically whenever you sign in.
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08]">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                          <ShieldCheck size={14} className="text-cyan-500" />
                          <span>Zero-Leak Sign Out</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Database rules strictly lock every document to your verified Google account. Signing out wipes all keys and prompts from this device.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 sm:p-8 rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] flex flex-col items-center text-center space-y-5 max-w-lg mx-auto">
                    <div className="w-14 h-14 rounded-2xl bg-blue-500/12 border border-blue-500/25 text-blue-500 flex items-center justify-center shadow-sm">
                      <UserCheck size={26} />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                        Sign In to Sync Prompts, Settings &amp; API Keys
                      </h3>
                      <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Connect your Google account to securely encrypt and sync your API keys, prompt settings, and generated prompts across sessions.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleSignIn}
                      disabled={isSigningIn || !authReady}
                      className="w-full sm:w-auto min-w-[230px] px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/25 transition-all active:scale-95 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSigningIn ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <UserCheck size={15} />
                      )}
                      <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
                    </button>

                    {unauthorizedDomainHost && (
                      <div className="w-full text-left p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                        <div className="flex items-start gap-2">
                          <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
                          <div className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                            <p className="font-bold">Domain Authorization Required</p>
                            <p className="mt-0.5 text-amber-700/90 dark:text-amber-300/90">
                              Add this domain in Firebase Console → Authentication → Settings → Authorized domains, then sign in again:
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-black/40 text-[11px] font-mono text-slate-900 dark:text-amber-100 border border-amber-500/20">
                            {unauthorizedDomainHost}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(unauthorizedDomainHost);
                              addToast('Domain copied! Paste it into Firebase Authorized domains.', 'info', 3000);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                          >
                            <Copy size={11} />
                            <span>Copy</span>
                          </button>
                        </div>
                        <a
                          href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <span>Open Firebase Authorized Domains →</span>
                        </a>
                      </div>
                    )}

                    {(stats.total > 0 || apiKeys.length > 0) && (
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100/90 dark:bg-white/[0.04] px-3.5 py-2 rounded-xl border border-slate-200/70 dark:border-white/[0.06]">
                        Found{' '}
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {[
                            stats.total > 0 ? `${stats.total} local prompt${stats.total !== 1 ? 's' : ''}` : '',
                            apiKeys.length > 0 ? `${apiKeys.length} local API key${apiKeys.length !== 1 ? 's' : ''}` : '',
                          ]
                            .filter(Boolean)
                            .join(' & ')}
                        </span>{' '}
                        on this device — they will automatically encrypt &amp; sync to your account right after signing in.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Display & System Preferences Tab */
              <div className="p-4 sm:p-8 space-y-5 sm:space-y-6 flex-1 overflow-y-auto custom-scrollbar">
                {/* Section 1: Appearance & Theme */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                    <div>
                      <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Appearance & Theme</h3>
                      <p className="text-[11px] text-slate-500 font-medium">Switch between daytime clarity and dark visionOS mode</p>
                    </div>
                    <span className="self-start sm:self-auto text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {isDarkMode ? 'Night Mode' : 'Day Mode'}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    {/* Light Mode */}
                    <button
                      type="button"
                      onClick={() => setIsDarkMode(false)}
                      className={`flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        !isDarkMode 
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md' 
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${!isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <Sun size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">Daylight Mode</span>
                          {!isDarkMode && <Check size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Crisp frosted glass daylight theme</p>
                      </div>
                    </button>

                    {/* Dark Mode */}
                    <button
                      type="button"
                      onClick={() => setIsDarkMode(true)}
                      className={`flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        isDarkMode 
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md' 
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <Moon size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">Night Mode</span>
                          {isDarkMode && <Check size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Deep OLED visionOS dark glass</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="h-px bg-black/[0.04] dark:bg-white/[0.06]" />

                {/* Section 2: Workspace Background Pattern */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                    <div>
                      <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Workspace Background Pattern</h3>
                      <p className="text-[11px] text-slate-500 font-medium">Choose the texture and pattern of your main architect workspace canvas</p>
                    </div>
                    <span className="self-start sm:self-auto text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {canvasBackground === 'grid' ? 'Blueprint Grid' : canvasBackground === 'minimal' ? 'Studio Minimal' : 'Dot Matrix (Default)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Option 1: Dot Matrix */}
                    <button
                      type="button"
                      onClick={() => setCanvasBackground('dots')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer group ${
                        canvasBackground === 'dots'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 relative overflow-hidden ${canvasBackground === 'dots' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <div 
                          className="absolute inset-0 opacity-40" 
                          style={{ backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)', backgroundSize: '6px 6px' }} 
                        />
                        <CircleDot size={18} className="relative z-10" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Dot Matrix</span>
                          {canvasBackground === 'dots' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Subtle visionOS dots</p>
                      </div>
                    </button>

                    {/* Option 2: Blueprint Grid */}
                    <button
                      type="button"
                      onClick={() => setCanvasBackground('grid')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer group ${
                        canvasBackground === 'grid'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 relative overflow-hidden ${canvasBackground === 'grid' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <div 
                          className="absolute inset-0 opacity-35" 
                          style={{ backgroundImage: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)', backgroundSize: '7px 7px' }} 
                        />
                        <Grid3X3 size={18} className="relative z-10" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Blueprint Grid</span>
                          {canvasBackground === 'grid' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Architectural micro-grid</p>
                      </div>
                    </button>

                    {/* Option 3: Studio Minimal */}
                    <button
                      type="button"
                      onClick={() => setCanvasBackground('minimal')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer group ${
                        canvasBackground === 'minimal'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 relative overflow-hidden ${canvasBackground === 'minimal' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <div 
                          className="absolute inset-0 opacity-20 bg-gradient-to-tr from-transparent via-current to-transparent" 
                        />
                        <Sparkles size={18} className="relative z-10" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Studio Minimal</span>
                          {canvasBackground === 'minimal' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Smooth solid clean canvas</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="h-px bg-black/[0.04] dark:bg-white/[0.06]" />

                {/* Section 3: View Size & Card Scale */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                    <div>
                      <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Screen View Size & Card Scale</h3>
                      <p className="text-[11px] text-slate-500 font-medium">Adjust prompt card scale and typography to match your screen size</p>
                    </div>
                    <span className="self-start sm:self-auto text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {viewScale === 'compact' ? 'Compact (S)' : viewScale === 'spacious' ? 'Spacious (L)' : 'Balanced (M)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Compact Scale */}
                    <button
                      type="button"
                      onClick={() => setViewScale('compact')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        viewScale === 'compact'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${viewScale === 'compact' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <Rows3 size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Compact (S)</span>
                          {viewScale === 'compact' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Dense, tight card padding</p>
                      </div>
                    </button>

                    {/* Balanced Scale */}
                    <button
                      type="button"
                      onClick={() => setViewScale('normal')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        viewScale === 'normal'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${viewScale === 'normal' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <LayoutList size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Balanced (M)</span>
                          {viewScale === 'normal' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Optimal standard reading</p>
                      </div>
                    </button>

                    {/* Spacious Scale */}
                    <button
                      type="button"
                      onClick={() => setViewScale('spacious')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        viewScale === 'spacious'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${viewScale === 'spacious' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <UnfoldVertical size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Spacious (L)</span>
                          {viewScale === 'spacious' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Roomy cards & larger type</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="h-px bg-black/[0.04] dark:bg-white/[0.06]" />

                {/* Section 4: Canvas Layout */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Prompt Canvas Layout</h3>
                    <p className="text-[11px] text-slate-500 font-medium">Choose how generated prompt cards are arranged across columns</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Auto Responsive */}
                    <button
                      type="button"
                      onClick={() => setPromptLayout('auto')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        promptLayout === 'auto'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${promptLayout === 'auto' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <LayoutGrid size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Auto Grid</span>
                          {promptLayout === 'auto' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Smart screen adaptive</p>
                      </div>
                    </button>

                    {/* Single Column */}
                    <button
                      type="button"
                      onClick={() => setPromptLayout('single')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        promptLayout === 'single'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${promptLayout === 'single' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <LayoutList size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Single Column</span>
                          {promptLayout === 'single' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Linear reading feed</p>
                      </div>
                    </button>

                    {/* 2 Columns */}
                    <button
                      type="button"
                      onClick={() => setPromptLayout('grid')}
                      className={`flex items-center gap-3.5 p-3.5 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        promptLayout === 'grid'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${promptLayout === 'grid' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <Columns2 size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">2 Columns</span>
                          {promptLayout === 'grid' && <Check size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Side-by-side split</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="h-px bg-black/[0.04] dark:bg-white/[0.06]" />

                {/* Section 5: Card Prompt Density */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Card Prompt Density</h3>
                    <p className="text-[11px] text-slate-500 font-medium">Control whether prompt texts expand fully or stay neatly collapsed</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    {/* Full Prompts */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCompactMode(false);
                        setExpandedCardIds(new Set());
                      }}
                      className={`flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        !isCompactMode
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${!isCompactMode ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <UnfoldVertical size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">Full Prompts</span>
                          {!isCompactMode && <Check size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Display full prompt texts on all cards</p>
                      </div>
                    </button>

                    {/* 2-Line Compact */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCompactMode(true);
                        setExpandedCardIds(new Set());
                      }}
                      className={`flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-all text-left cursor-pointer ${
                        isCompactMode
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-900/20 ring-2 ring-blue-500/30 shadow-md'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${isCompactMode ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        <FoldVertical size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">2-Line Compact</span>
                          {isCompactMode && <Check size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">2-line preview with click to expand</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="h-px bg-black/[0.04] dark:bg-white/[0.06]" />

                {/* Section 6: Danger Zone / System Reset */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-red-500 uppercase tracking-wider">Danger Zone</h3>
                    <p className="text-[11px] text-slate-500 font-medium">Irreversible actions on current workspace data</p>
                  </div>

                  <div className="p-4 sm:p-5 rounded-2xl border border-red-500/25 bg-red-500/[0.04] dark:bg-red-500/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                        <Trash2 size={20} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">Reset Workspace & History</div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">Clear all generated prompt batches, restore parameter defaults, and clear history.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        setIsResetConfirmOpen(true);
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-500 hover:bg-red-600 text-white shadow-md shadow-red-500/25 transition-all shrink-0 active:scale-95 cursor-pointer text-center"
                    >
                      Reset Workspace
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {/* Standard International Modal Footer */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-black/[0.04] dark:border-white/[0.06] bg-slate-50/70 dark:bg-slate-950/60 backdrop-blur-xl flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0">
               <div className="flex items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                 <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                 <span>
                   {authUser
                     ? 'Real-time cloud sync active • Prompts, settings & encrypted API keys auto-save'
                     : 'Guest mode • Preferences & API keys are saved locally until you sign in'}
                 </span>
               </div>
               
               <div className="flex items-center justify-end gap-2.5 w-full sm:w-auto">
                 {configActiveTab === 'preferences' && (
                   <button
                     type="button"
                     onClick={() => {
                       setViewScale('normal');
                       setPromptLayout('auto');
                       setIsCompactMode(true);
                       setCanvasBackground('dots');
                     }}
                     className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                     title="Reset visual preferences to defaults"
                   >
                     <RotateCcw size={12} />
                     <span>Reset Display</span>
                   </button>
                 )}
                 <button 
                   type="button"
                   onClick={() => setIsModalOpen(false)} 
                   className="flex-1 sm:flex-initial px-6 py-2.5 bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 rounded-xl font-bold uppercase tracking-widest text-[11px] shadow-md active:scale-95 transition-all cursor-pointer text-center"
                 >
                   Done
                 </button>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* API Key Vault & Sync Modal */}
      <ApiKeyVaultModal
        isOpen={isVaultModalOpen}
        onClose={() => setIsVaultModalOpen(false)}
        apiKeys={apiKeys}
        activeProvider={activeProviderTab}
        onImportKeys={handleImportKeys}
        onCleanKeys={handleCleanKeys}
        addToast={addToast}
        initialTab={vaultInitialTab}
      />

      {/* Toast Notification Container */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 max-w-sm w-full pointer-events-none">
          {toasts.map(toast => (
            <div 
              key={toast.id} 
              className={`pointer-events-auto p-4 rounded-2xl border shadow-2xl flex items-start gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300 ${
                toast.type === 'retry' ? 'bg-slate-900/80 backdrop-blur-xl border-y border-x border-solid border-t-blue-400/50 border-x-blue-500/20 border-b-transparent text-blue-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' :
                toast.type === 'error' ? 'bg-red-950/80 backdrop-blur-xl border-y border-x border-solid border-t-red-400/50 border-x-red-500/20 border-b-transparent text-red-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' :
                toast.type === 'success' ? 'bg-emerald-950/80 backdrop-blur-xl border-y border-x border-solid border-t-emerald-400/50 border-x-emerald-500/20 border-b-transparent text-emerald-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' :
                'bg-slate-900/80 backdrop-blur-xl border-y border-x border-solid border-t-slate-600/50 border-x-slate-700/20 border-b-transparent text-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {toast.type === 'retry' ? (
                  <Loader2 size={16} className="animate-spin text-blue-400" />
                ) : toast.type === 'error' ? (
                  <AlertCircle size={16} className="text-red-400" />
                ) : toast.type === 'success' ? (
                  <Check size={16} className="text-emerald-400" />
                ) : (
                  <Info size={16} className="text-slate-400" />
                )}
              </div>
              <div className="flex-1 text-xs font-bold leading-normal select-none">
                {toast.message}
              </div>
              <button 
                type="button"
                onClick={() => removeToast(toast.id)} 
                className="p-1 rounded-lg opacity-60 hover:opacity-100 shrink-0 self-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Dismiss notification"
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}