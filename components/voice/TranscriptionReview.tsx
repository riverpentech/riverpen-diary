'use client';

import { useState, useEffect, useRef } from 'react';
import { Check, X, Expand, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

interface TranscriptionReviewProps {
    result?: { text?: string; language?: string; uncertainWords?: string[] };
    initialText?: string;
    audioUrl?: string;
    onRetry?: () => void;
    onRecordMore?: () => void;
    onInsert: (text: string, mode: 'append' | 'cursor' | 'replace') => void;
    onDiscard: () => void;
    hasContent: boolean;
    hasSelection: boolean;
}

/**
 * Persist last transcription to localStorage under key 'lastTranscription'.
 * Auto‑growing textarea and automatic scroll‑to‑bottom.
 */
export default function TranscriptionReview({
    result,
    initialText = '',
    audioUrl,
    onRetry,
    onRecordMore,
    onInsert,
    onDiscard,
    hasContent,
    hasSelection,
}: TranscriptionReviewProps) {
    const STORAGE_KEY = 'lastTranscription';
    const [text, setText] = useState<string>(() => {
        // Load from localStorage if available, otherwise use result or initialText
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return saved;
        }
        return result?.text || initialText;
    });
    const [isExpanded, setIsExpanded] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Save to localStorage whenever text changes
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(STORAGE_KEY, text);
        }
    }, [text]);

    // Auto‑grow textarea and scroll to bottom when text updates
    useEffect(() => {
        const el = textareaRef.current;
        if (el) {
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
            // Scroll to bottom
            el.scrollTop = el.scrollHeight;
        }
    }, [text]);

    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(text);
        } catch (e) {
            console.error('Copy failed', e);
        }
    };

    return (
        <div className="space-y-4">
            {audioUrl && <audio controls src={audioUrl} className="w-full" />}
            {result?.language && (
                <p className="text-xs text-muted-foreground">
                    Detected language: {result.language}
                </p>
            )}
            <div className="flex items-center">
                <Textarea
                    ref={textareaRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Review or type a transcription before inserting it."
                    className="flex-1 overflow-y-auto resize-none"
                />
                <Button variant="outline" size="icon" className="ml-2" onClick={copyToClipboard} title="Copy">
                    <Copy className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" className="ml-2" onClick={() => setIsExpanded(true)} aria-label="Expand transcription">
                    <Expand className="h-5 w-5" />
                </Button>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button onClick={() => onInsert(text.trim(), 'append')} disabled={!text.trim()}>
                    <Check className="mr-2 h-4 w-4" />
                    {hasContent ? 'Append to entry' : 'Insert into diary'}
                </Button>
                {hasContent && (
                    <Button variant="outline" onClick={() => onInsert(text.trim(), 'cursor')} disabled={!text.trim()}>
                        Insert at cursor
                    </Button>
                )}
                {hasSelection && (
                    <Button variant="outline" onClick={() => onInsert(text.trim(), 'replace')} disabled={!text.trim()}>
                        Replace selection
                    </Button>
                )}
                {onRecordMore && (
                    <Button variant="outline" onClick={onRecordMore}>
                        Record more
                    </Button>
                )}
                {onRetry && (
                    <Button variant="outline" onClick={onRetry}>
                        Try again
                    </Button>
                )}
                <Button variant="ghost" onClick={onDiscard}>
                    <X className="mr-2 h-4 w-4" />
                    Discard
                </Button>
            </div>

            {/* Expanded modal for very long text */}
            <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>Review Transcription</DialogTitle>
                        <DialogDescription>Scroll and edit the full transcription before inserting.</DialogDescription>
                    </DialogHeader>
                    <Textarea
                        ref={textareaRef as any}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        className="w-full h-96 resize-none overflow-y-auto"
                    />
                    <div className="flex flex-wrap gap-2 mt-4">
                        <Button onClick={() => { onInsert(text.trim(), 'append'); setIsExpanded(false); }} disabled={!text.trim()}>
                            <Check className="mr-2 h-4 w-4" />
                            {hasContent ? 'Append to entry' : 'Insert into diary'}
                        </Button>
                        {hasContent && (
                            <Button variant="outline" onClick={() => { onInsert(text.trim(), 'cursor'); setIsExpanded(false); }} disabled={!text.trim()}>
                                Insert at cursor
                            </Button>
                        )}
                        {hasSelection && (
                            <Button variant="outline" onClick={() => { onInsert(text.trim(), 'replace'); setIsExpanded(false); }} disabled={!text.trim()}>
                                Replace selection
                            </Button>
                        )}
                        {onRecordMore && (
                            <Button variant="outline" onClick={() => { onRecordMore(); setIsExpanded(false); }}>
                                Record more
                            </Button>
                        )}
                        {onRetry && (
                            <Button variant="outline" onClick={onRetry}>
                                Try again
                            </Button>
                        )}
                        <Button variant="ghost" onClick={() => setIsExpanded(false)}>
                            <X className="mr-2 h-4 w-4" />Close
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

