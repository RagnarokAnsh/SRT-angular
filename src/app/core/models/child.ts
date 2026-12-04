import type { IsoDate } from '../util/dates';
import type { ApiCenter } from './center';

/** A child as the API sends it. Height and weight arrive as strings. */
export interface ApiChild {
  id: number;
  name: string;
  date_of_birth: string;
  symbol: string;
  height_cm: string | number | null;
  weight_kg: string | number | null;
  language: string;
  anganwadi_id: number | null;
  age?: number | null;
  gender: string;
  aww_id?: number | null;
  anganwadi?: ApiCenter | null;
  created_at?: string;
  updated_at?: string;
}

/** Gender values the API uses for children. */
export const CHILD_GENDERS = ['Boy', 'Girl', 'N/A'] as const;
export type ChildGender = (typeof CHILD_GENDERS)[number];

/** Reads the values older records hold ("boy", "Male", "F", ...) as Boy, Girl or N/A. */
export function toChildGender(value: string): ChildGender | null {
  switch (value.trim().toLowerCase()) {
    case 'boy':
    case 'male':
    case 'm':
      return 'Boy';
    case 'girl':
    case 'female':
    case 'f':
      return 'Girl';
    case 'n/a':
    case 'na':
    case 'other':
      return 'N/A';
    default:
      return null;
  }
}

export interface Child {
  id: number;
  name: string;
  /** Null when the API sends no usable date (shown as missing, never replaced by today). */
  dateOfBirth: IsoDate | null;
  symbol: string;
  heightCm: number | null;
  weightKg: number | null;
  language: string;
  anganwadiId: number | null;
  centerName: string | null;
  gender: string;
  awwId: number | null;
  /** When the record was last saved (ms): its height and weight date from then or later. */
  updatedAt?: number | null;
}

/** What the child form produces. */
export interface ChildInput {
  name: string;
  dateOfBirth: IsoDate;
  gender: ChildGender;
  symbol: string;
  language: string;
  heightCm: number;
  weightKg: number;
  anganwadiId: number;
}

/** Validation limits for the child form. */
export const CHILD_LIMITS = {
  firstNameMax: 50,
  lastNameMax: 50,
  symbolMax: 20,
  languageMax: 30,
  /** New children must be `ageMin` to `ageMax` years old (whole years: a child of 6½ is 6). */
  ageMin: 2,
  ageMax: 6,
  heightCm: { min: 30, max: 200 },
  weightKg: { min: 5, max: 50 },
  decimals: 2,
} as const;
