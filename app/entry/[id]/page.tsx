import { connection } from 'next/server';
import { notFound, redirect } from 'next/navigation';
import AuthServiceUnavailable from '@/components/home/AuthServiceUnavailable';
import EntryEditorClient, { type InitialEntry } from '@/components/entry/EntryEditorClient';
import { and } from '@prisma/orm-postgres/orm-client';
import { db, isDbHealthy, safeRead } from '@/lib/prisma';
import { getServerAuthSession } from '@/lib/serverAuth';

type EntryParams = Promise<{ id: string }>;
type EntrySearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export const instant = false;

export default async function EntryPage({
    params,
    searchParams,
}: {
    params: EntryParams;
    searchParams: EntrySearchParams;
}) {
    await connection();
    const session = await getServerAuthSession();
    if (session.status === 'unauthenticated') redirect('/signin');
    if (session.status === 'unavailable') return <AuthServiceUnavailable />;
    const { id } = await params;
    const { retry } = await searchParams;

    // Keep the entry page renderable when the database is unavailable.
    const entry = await safeRead(
        async () => db.orm.public.DiaryEntry
            .where((diaryEntry) => and(diaryEntry.id.eq(id), diaryEntry.userId.eq(session.userId)))
            .include('tags', (tagLink) => tagLink.include('tag', (diaryTag) => diaryTag.select('name')))
            .include('attachments', (attachment) => attachment
                .select('id', 'fileUrl', 'fileType', 'fileName')
                .orderBy((row) => row.createdAt.asc()))
            .include('voiceRecordings', (recording) => recording.select('id').orderBy((row) => row.createdAt.desc()))
            .first(),
        null,
        { retryWhenUnhealthy: retry === '1' },
    );

    // If the DB is down, entry will be null – show a friendly fallback UI
    if (!entry) {
        if (!isDbHealthy()) {
            return (
                <div className="p-8 text-center">
                    <h2 className="text-xl font-semibold mb-4">Database Unavailable</h2>
                    <p className="text-muted-foreground">We cannot reach the database at the moment. Please try again later.</p>
                    <a
                        className="mt-4 inline-block px-4 py-2 bg-primary text-white rounded"
                        href={`/entry/${encodeURIComponent(id)}?retry=1`}
                    >
                        Retry
                    </a>
                </div>
            );
        }
        // DB is healthy but entry truly missing
        notFound();
    }

    const initialEntry: InitialEntry = {
        id: entry.id,
        title: entry.title || '',
        content: entry.content || '',
        entryDate: entry.entryDate.toISOString(),
        mood: entry.mood || '',
        location: entry.location || '',
        language: entry.language || 'en',
        hasVoice: entry.hasVoice,
        isFavorite: entry.isFavorite,
        isArchived: entry.isArchived,
        tags: entry.tags.flatMap(({ tag }) => tag ? [tag.name] : []),
        attachments: entry.attachments,
    };

    return <EntryEditorClient initialPrompt="" initialMood={entry.mood || ''} initialVoiceMode={false} initialEntry={initialEntry} />;
}
