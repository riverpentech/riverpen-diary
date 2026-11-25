import { NextResponse } from 'next/server';
import { and } from '@prisma/orm-postgres/orm-client';
import { db, safeRead } from '@/lib/prisma';
import { getServerAuthSession } from '@/lib/serverAuth';
import { parseDiaryTags } from '@/lib/diaryData';

type RouteContext = { params: Promise<{ id: string }> };

function failure(status: 'unauthenticated' | 'unavailable') {
    return NextResponse.json({ error: status === 'unauthenticated' ? 'Unauthorized' : 'Authentication service is temporarily unavailable.' }, { status: status === 'unauthenticated' ? 401 : 503 });
}

async function ownedEntry(id: string, userId: string) {
    return safeRead(
        async () => db.orm.public.DiaryEntry
            .where((entry) => and(entry.id.eq(id), entry.userId.eq(userId)))
            .select('id')
            .first(),
        null,
    );
}

export async function GET(request: Request, context: RouteContext) {
    const session = await getServerAuthSession(request.headers);
    if (session.status !== 'authenticated') return failure(session.status);
    const { id } = await context.params;
    const entry = await safeRead(
        async () => db.orm.public.DiaryEntry
            .where((diaryEntry) => and(diaryEntry.id.eq(id), diaryEntry.userId.eq(session.userId)))
            .include('tags', (tagLink) => tagLink.include('tag', (diaryTag) => diaryTag.select('name')))
            .include('attachments', (attachment) => attachment
                .select('id', 'fileUrl', 'fileType', 'fileName')
                .orderBy((row) => row.createdAt.asc()))
            .include('voiceRecordings', (recording) => recording.orderBy((row) => row.createdAt.desc()))
            .first(),
        null,
    );
    if (!entry) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
    return NextResponse.json({
        ...entry,
        tags: entry.tags.flatMap(({ tag }) => tag ? [tag.name] : []),
    }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: Request, context: RouteContext) {
    const session = await getServerAuthSession(request.headers);
    if (session.status !== 'authenticated') return failure(session.status);
    const { id } = await context.params;
    if (!await ownedEntry(id, session.userId)) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });

    const body = await request.json() as Record<string, unknown>;
    const tags = parseDiaryTags(body.tags);
    if (tags.error) return NextResponse.json({ error: tags.error }, { status: 400 });
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content : '';
    const contentText = typeof body.contentText === 'string' ? body.contentText : content.replace(/<[^>]+>/g, ' ').trim();
    const hasFavorite = typeof body.isFavorite === 'boolean';
    const hasArchived = typeof body.isArchived === 'boolean';
    const entry = await db.transaction(async (transaction) => {
        const tagRecords = await Promise.all(tags.tags.map((name) => transaction.orm.public.DiaryTag
            .where({ name, userId: session.userId })
            .select('id')
            .upsert({ create: { name, userId: session.userId }, update: {} })));
        await transaction.orm.public.DiaryEntryTag.where({ entryId: id }).deleteAll();
        await Promise.all(tagRecords.map((tag) => transaction.orm.public.DiaryEntryTag.create({
            entryId: id,
            tagId: tag.id,
        })));

        return transaction.orm.public.DiaryEntry
            .where((diaryEntry) => and(diaryEntry.id.eq(id), diaryEntry.userId.eq(session.userId)))
            .select('id')
            .update({
                title: title || null,
                content: content || null,
                contentText: contentText || null,
                mood: typeof body.mood === 'string' ? body.mood || null : null,
                location: typeof body.location === 'string' ? body.location || null : null,
                entryDate: typeof body.entryDate === 'string' && !Number.isNaN(Date.parse(body.entryDate)) ? new Date(body.entryDate) : undefined,
                hasVoice: body.hasVoice === true,
                ...(hasFavorite ? { isFavorite: body.isFavorite as boolean } : {}),
                ...(hasArchived ? { isArchived: body.isArchived as boolean } : {}),
                language: typeof body.language === 'string' ? body.language : undefined,
            });
    });
    if (!entry) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
    return NextResponse.json(entry);
}

export async function DELETE(request: Request, context: RouteContext) {
    const session = await getServerAuthSession(request.headers);
    if (session.status !== 'authenticated') return failure(session.status);
    const { id } = await context.params;
    if (!await ownedEntry(id, session.userId)) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
    await db.orm.public.DiaryEntry
        .where((entry) => and(entry.id.eq(id), entry.userId.eq(session.userId)))
        .delete();
    return NextResponse.json({ id });
}
