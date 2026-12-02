import type { Source, SourceSpec } from './types';

export function decodeEntities(s: string): string;
export function htmlToText(html: unknown): string;
export function bodyOf(item: unknown, part?: string): { title: string; text: string };
export function hashText(text: string): string;
export function readSource(spec: SourceSpec): Promise<Source>;
export function pool<T, R>(items: T[], worker: (item: T) => Promise<R>, concurrency?: number): Promise<R[]>;
