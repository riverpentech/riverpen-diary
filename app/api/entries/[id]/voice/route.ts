import { NextResponse } from 'next/server';

export async function POST() {
    // Audio persistence is intentionally disabled for now. Keep this route as the future
    // integration point when hosted voice files should be stored again.
    return NextResponse.json({ error: 'Audio persistence is currently disabled.' }, { status: 410 });
}
