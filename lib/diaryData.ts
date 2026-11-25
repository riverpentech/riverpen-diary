import { and } from '@prisma/orm-postgres/orm-client';
import { db } from '@/lib/prisma';

export type DiaryTab = 'all' | 'pinned' | 'archived';

export interface DiaryFilters {
    tab: DiaryTab;
    mood?: string;
    tag?: string;
}

export const DIARY_PAGE_SIZE = 20;

export function buildDiaryQuery(userId: string, filters: DiaryFilters) {
    return db.orm.public.DiaryEntry.where((entry) => and(
        entry.userId.eq(userId),
        entry.isArchived.eq(filters.tab === 'archived'),
        ...(filters.tab === 'pinned' ? [entry.isFavorite.eq(true)] : []),
        ...(filters.mood ? [entry.mood.eq(filters.mood)] : []),
        ...(filters.tag
            ? [entry.tags.some((tagLink) => tagLink.tag.some((tag) => tag.name.eq(filters.tag!)))]
            : []),
    ));
}

export function buildDiaryListQuery(
    userId: string,
    filters: DiaryFilters,
    cursor?: { id: string; entryDate: Date },
) {
    const query = buildDiaryQuery(userId, filters)
        .orderBy((entry) => entry.entryDate.desc())
        .orderBy((entry) => entry.id.desc())
        .limit(DIARY_PAGE_SIZE + 1);

    return cursor ? query.cursor({ entryDate: cursor.entryDate, id: cursor.id }) : query;
}

export function isValidDiaryCursor(cursor: unknown): cursor is string {
    return typeof cursor === 'string' && /^[A-Za-z0-9_-]{1,191}$/.test(cursor);
}

export function parseDiaryTags(value: unknown): { tags: string[]; error?: string } {
    if (value === undefined) return { tags: [] };
    if (!Array.isArray(value)) return { tags: [], error: 'Tags must be a list of names.' };
    if (value.length > 12) return { tags: [], error: 'An entry can have at most 12 tags.' };

    const tags: string[] = [];
    const seen = new Set<string>();

    for (const valueItem of value) {
        if (typeof valueItem !== 'string') {
            return { tags: [], error: 'Tags must be non-empty names of at most 50 characters.' };
        }

        const name = valueItem.trim();
        if (!name || name.length > 50) {
            return { tags: [], error: 'Tags must be non-empty names of at most 50 characters.' };
        }

        const normalized = name.toLowerCase();
        if (!seen.has(normalized)) {
            seen.add(normalized);
            tags.push(name);
        }
    }

    return { tags };
}
