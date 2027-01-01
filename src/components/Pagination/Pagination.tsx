import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TRANSLATIONS } from '../../i18n/translations';
import type { Lang } from '../../types/catalog';
import './Pagination.css';

interface PaginationProps {
  page: number;
  totalPages: number;
  lang: Lang;
  onPageChange: (page: number) => void;
  onScrollTop?: () => void;
}

function buildPages(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '...')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('...');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  lang,
  onPageChange,
  onScrollTop,
}: PaginationProps) {
  const t = TRANSLATIONS[lang];
  if (totalPages <= 1) return null;

  const go = (next: number) => {
    onPageChange(next);
    if (onScrollTop) {
      onScrollTop();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination-info">{t.pageOf(page, totalPages)}</span>
      <div className="pagination-controls">
        <button
          type="button"
          className="page-btn"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>{t.prev}</span>
        </button>

        {buildPages(page, totalPages).map((entry, idx) =>
          entry === '...' ? (
            <span key={`e-${idx}`} className="page-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={`page-btn ${entry === page ? 'is-active' : ''}`}
              aria-current={entry === page ? 'page' : undefined}
              onClick={() => go(entry)}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          className="page-btn"
          disabled={page >= totalPages}
          onClick={() => go(page + 1)}
        >
          <span>{t.next}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
