import booksIndex from '../data/books/index.json';
import placesIndex from '../data/places/index.json';
import handsJson from '../data/hands.json';
import type { Book, BookSummary, Hand, Place, PlaceSummary } from './types';

const bookModules = import.meta.glob<Book>('../data/books/*.json', {
  eager: true,
  import: 'default',
});

const placeModules = import.meta.glob<Place>('../data/places/*.json', {
  eager: true,
  import: 'default',
});

const bookMap = new Map<string, Book>();
for (const book of Object.values(bookModules)) {
  if (book && typeof book === 'object' && 'id' in book && 'pages' in book) {
    bookMap.set(book.id, book);
  }
}

const placeMap = new Map<string, Place>();
for (const place of Object.values(placeModules)) {
  if (place && typeof place === 'object' && 'id' in place && 'works' in place) {
    placeMap.set(place.id, place);
  }
}

const bookOrder = new Map((booksIndex.books as BookSummary[]).map((book, index) => [book.id, index]));

export const books: Book[] = [...bookMap.values()].sort(
  (a, b) => (bookOrder.get(a.id) ?? 99) - (bookOrder.get(b.id) ?? 99),
);

export const places: Place[] = [...placeMap.values()].sort((a, b) => a.order - b.order);

export const hands = handsJson as Hand[];

export function getBook(id: string): Book | undefined {
  return bookMap.get(id);
}

export function getPlace(id: string): Place | undefined {
  return placeMap.get(id);
}

const allPages = books.flatMap((book) => book.pages);
const translatedPages = allPages.filter((page) => page.body);

export const stats = {
  books: books.length,
  pages: allPages.length,
  translated: translatedPages.length,
  regions: new Set(allPages.map((page) => page.regionGroup)).size,
  places: places.length,
  works: places.reduce((total, place) => total + place.works.length, 0),
  recordedWorks: places.reduce(
    (total, place) =>
      total + place.works.filter((work) => work.transcriptionStatus === 'verified').length,
    0,
  ),
};

export const kindLabels: Record<string, string> = {
  couplet: '对联',
  plaque: '匾额',
  carving: '石刻',
  wall: '壁题',
  sign: '招牌',
};

