import { useState, useEffect, memo } from 'react';
import { ensureLanguage, isSupportedLanguage, type SupportedLanguage } from '../utils/shikiHighlighter';
import { createLogger } from '../utils/logger';

const log = createLogger('HighlightedCodeBlock');

interface HighlightedCodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
}

const HighlightedCodeBlock = memo(({ code, language, filename }: HighlightedCodeBlockProps) => {
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function highlight(lang: SupportedLanguage) {
      try {
        const highlighter = await ensureLanguage(lang);
        const html = highlighter.codeToHtml(code, {
          lang,
          theme: 'github-dark',
        });
        if (!cancelled) {
          setHighlightedHtml(html);
        }
      } catch (error) {
        // The plain <pre> below stays on screen, so the failure is invisible
        // otherwise: a broken grammar chunk would unstyle every code block on
        // the blog with no operator signal. Logged with the raw Error too so
        // the logger can hand Sentry a real capture target.
        log.error('highlight_failed', {
          language: lang,
          errorMessage: error instanceof Error ? error.message : String(error),
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    // An absent or unsupported language used to fall back to 'text', which has
    // no grammar to tokenize with — yet still pulled the whole highlighter down
    // to produce what the plain <pre> below already renders.
    const lang = language && isSupportedLanguage(language) ? language : null;
    if (code && lang) {
      highlight(lang);
    }

    return () => {
      cancelled = true;
    };
  }, [code, language]);

  // Always on black, whatever the page theme: the highlighter's palette is a dark
  // one. A hairline frame, a caption bar when there is something to caption.
  return (
    <div className="band-ink my-8 border border-ink/20">
      {(filename || language) && (
        <div className="label-mono flex items-center justify-between gap-4 border-b border-ink/20 px-4 py-2.5 text-muted">
          {filename ? <span className="normal-case tracking-normal text-ink">{filename}</span> : <span />}
          {language && <span>{language}</span>}
        </div>
      )}
      {highlightedHtml ? (
        // Safe: Shiki generates HTML from its own tokenizer on CMS-authored code strings.
        // No user-supplied content flows through this path.
        <div
          className="[&>pre]:overflow-x-auto [&>pre]:bg-transparent! [&>pre]:p-4 [&>pre]:font-mono [&>pre]:text-[0.8125rem] [&>pre]:leading-[1.7] md:[&>pre]:p-5"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      ) : (
        <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-[1.7] text-muted md:p-5">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
});

HighlightedCodeBlock.displayName = 'HighlightedCodeBlock';

export default HighlightedCodeBlock;
