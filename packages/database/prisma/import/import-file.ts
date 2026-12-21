// The import file's format (format 1), built outside the repo from the real
// listings and read from the git-ignored packages/database/data/ folder.

export interface ImportReview {
  externalId: string;
  authorName: string;
  rating: number;
  foodRating: number | null;
  serviceRating: number | null;
  valueRating: number | null;
  quietRating: number | null;
  body: string;
  daysAgo: number; // How long before the first import the review was posted
}

export interface ImportHours {
  dayOfWeek: number;
  opensAt: number;
  closesAt: number;
}

export interface ImportBranch {
  externalId: string;
  name: string;
  area: string; // Area slug
  mapUrl: string | null;
  phone: string | null;
  avgPricePerPerson: number | null;
  tags: string[]; // Tag slugs
  openingHours: ImportHours[];
  reviews: ImportReview[];
}

export interface ImportRestaurant {
  externalId: string;
  name: string;
  description: string | null;
  cuisine: string; // Cuisine slug
  branches: ImportBranch[];
}

export interface ImportFile {
  externalSource: string;
  restaurants: ImportRestaurant[];
}

export class ImportFileError extends Error {}

type Obj = Record<string, unknown>;

function fail(path: string, problem: string): never {
  throw new ImportFileError(`${path}: ${problem}`);
}

function object(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'must be an object');
  }
  return value as Obj;
}

function list(o: Obj, key: string, path: string): unknown[] {
  const value = o[key];
  if (!Array.isArray(value)) fail(`${path}.${key}`, 'must be a list');
  return value;
}

function text(o: Obj, key: string, path: string, max = 500): string {
  const value = o[key];
  if (typeof value !== 'string' || !value.trim()) {
    fail(`${path}.${key}`, 'must be a non-empty string');
  }
  if (value.length > max)
    fail(`${path}.${key}`, `must be at most ${max} characters`);
  // Postgres text can't hold a null byte
  if (value.includes('\0'))
    fail(`${path}.${key}`, 'must not contain a null byte');
  return value;
}

function optionalText(
  o: Obj,
  key: string,
  path: string,
  max = 500,
): string | null {
  return o[key] === null || o[key] === undefined
    ? null
    : text(o, key, path, max);
}

function int(
  o: Obj,
  key: string,
  path: string,
  min: number,
  max: number,
): number {
  const value = o[key];
  if (
    !Number.isInteger(value) ||
    (value as number) < min ||
    (value as number) > max
  ) {
    fail(`${path}.${key}`, `must be a whole number from ${min} to ${max}`);
  }
  return value as number;
}

function optionalInt(
  o: Obj,
  key: string,
  path: string,
  min: number,
  max: number,
) {
  return o[key] === null || o[key] === undefined
    ? null
    : int(o, key, path, min, max);
}

function hours(value: unknown, path: string): ImportHours {
  const o = object(value, path);
  const opensAt = int(o, 'opensAt', path, 0, 1439);
  return {
    dayOfWeek: int(o, 'dayOfWeek', path, 0, 6),
    opensAt,
    closesAt: int(o, 'closesAt', path, opensAt + 1, opensAt + 1440),
  };
}

function review(value: unknown, path: string): ImportReview {
  const o = object(value, path);
  return {
    externalId: text(o, 'externalId', path),
    authorName: text(o, 'authorName', path, 100),
    rating: int(o, 'rating', path, 1, 5),
    foodRating: optionalInt(o, 'foodRating', path, 1, 5),
    serviceRating: optionalInt(o, 'serviceRating', path, 1, 5),
    valueRating: optionalInt(o, 'valueRating', path, 1, 5),
    quietRating: optionalInt(o, 'quietRating', path, 1, 5),
    body: text(o, 'body', path, 2000),
    daysAgo: int(o, 'daysAgo', path, 0, 3650),
  };
}

function branch(value: unknown, path: string): ImportBranch {
  const o = object(value, path);
  return {
    externalId: text(o, 'externalId', path),
    name: text(o, 'name', path, 200),
    area: text(o, 'area', path),
    mapUrl: optionalText(o, 'mapUrl', path, 2000),
    phone: optionalText(o, 'phone', path, 50),
    avgPricePerPerson: optionalInt(o, 'avgPricePerPerson', path, 1, 10_000),
    tags: list(o, 'tags', path).map((t, i) =>
      text({ t }, 't', `${path}.tags[${i}]`),
    ),
    openingHours: list(o, 'openingHours', path).map((h, i) =>
      hours(h, `${path}.openingHours[${i}]`),
    ),
    reviews: list(o, 'reviews', path).map((v, i) =>
      review(v, `${path}.reviews[${i}]`),
    ),
  };
}

function restaurant(value: unknown, path: string): ImportRestaurant {
  const o = object(value, path);
  return {
    externalId: text(o, 'externalId', path),
    name: text(o, 'name', path, 200),
    description: optionalText(o, 'description', path, 5000),
    cuisine: text(o, 'cuisine', path),
    branches: list(o, 'branches', path).map((b, i) =>
      branch(b, `${path}.branches[${i}]`),
    ),
  };
}

/** Checks the whole file before anything is written, and returns it typed. */
export function parseImportFile(json: unknown): ImportFile {
  const o = object(json, 'file');
  if (o.format !== 1) fail('file.format', 'must be 1');
  const file: ImportFile = {
    externalSource: text(o, 'externalSource', 'file', 50),
    restaurants: list(o, 'restaurants', 'file').map((r, i) =>
      restaurant(r, `restaurants[${i}]`),
    ),
  };

  // A re-import finds each record by its externalId, so each must appear once
  const seen = new Set<string>();
  const once = (kind: string, id: string) => {
    if (seen.has(`${kind}:${id}`)) fail(kind, `externalId ${id} appears twice`);
    seen.add(`${kind}:${id}`);
  };
  for (const r of file.restaurants) {
    once('restaurant', r.externalId);
    for (const b of r.branches) {
      once('branch', b.externalId);
      b.reviews.forEach((v) => once('review', v.externalId));
    }
  }
  return file;
}
