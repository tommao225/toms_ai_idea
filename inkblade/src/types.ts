export interface BookPage {
  no: number;
  title: string;
  region: string;
  regionGroup: string;
  hasLocationShot: boolean;
  body?: string;
  bodySource?: string;
  image?: string;
}

export interface Book {
  id: string;
  title: string;
  seal: string;
  category: string;
  hand: string;
  handStatus: 'documented' | 'inferred' | 'unknown';
  script: string | null;
  carrier: string;
  summary: string;
  featured: boolean;
  source: string;
  sourceNote: string;
  pageCount: number;
  regions: string[];
  pages: BookPage[];
  gameCode?: string;
  gameDescription?: string;
  gameTitle?: string;
  coverImage?: string | null;
  coverKind?: 'page' | 'book';
  coverLabel?: string;
}

export interface BookSummary {
  id: string;
  title: string;
  seal: string;
  category: string;
  pageCount: number;
  regions: string[];
  featured: boolean;
}

export type WorkKind = 'couplet' | 'plaque' | 'carving' | 'wall' | 'sign';

export interface SourceLink {
  label: string;
  url: string;
}

export interface PlaceWork {
  id: string;
  kind: WorkKind;
  title: string;
  location: string;
  carrier: string;
  script: string | null;
  transcription: string | null;
  transcriptionStatus: 'verified' | 'reported' | 'pending';
  image: string | null;
  imageStatus: 'have' | 'pending';
  certainty: 'documented' | 'located' | 'reported';
  note: string;
  evidence?: string[];
  sources: SourceLink[];
  instances?: number;
}

export interface Place {
  id: string;
  name: string;
  order: number;
  summary: string;
  sourceNote: string;
  works: PlaceWork[];
}

export interface PlaceSummary {
  id: string;
  name: string;
  order: number;
  summary: string;
  workCount: number;
  kinds: Record<string, number>;
}

export interface Hand {
  id: string;
  name: string;
  role: string;
  script: string;
  font: 'brush' | 'cursive' | 'serif' | 'kai';
  sample: string;
  note: string;
  bookId: string;
  confidence: 'documented' | 'inferred';
}
