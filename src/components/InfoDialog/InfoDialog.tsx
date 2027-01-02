import { useCallback, useEffect, useRef } from 'react';
import { ExternalLink, Globe, Heart, X } from 'lucide-react';
import { AUTHOR_LINKS } from '../../config/author';
import { TRANSLATIONS } from '../../i18n/translations';
import type { Lang } from '../../types/catalog';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import { handleSpaLinkClick } from '../../utils/navigation';
import { AtelierLogo } from '../AtelierLogo/AtelierLogo';
import './InfoDialog.css';

interface InfoDialogProps {
  isOpen: boolean;
  lang: Lang;
  onClose: () => void;
}

export function InfoDialog({ isOpen, lang, onClose }: InfoDialogProps) {
  const t = TRANSLATIONS[lang];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onCloseRef.current();
      return;
    }
    void closeTopLayer(dialog);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();

    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    const handleClose = () => onCloseRef.current();
    const detachFallback = attachLightDismissFallback(dialog, () => {
      void closeTopLayer(dialog);
    });

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    return () => {
      detachFallback();
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) dialog.close();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="info-dialog"
      closedby="any"
      aria-labelledby="info-dialog-title"
    >
      <div className="info-head">
        <div className="info-brand">
          <AtelierLogo size={24} />
          <h2 id="info-dialog-title">{t.aboutTitle}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className="icon-btn"
          onClick={requestClose}
          aria-label={t.closeModal}
        >
          <X size={16} />
        </button>
      </div>

      <div className="info-body">
        <p className="info-lead">{t.aboutLead}</p>

        <section className="info-section">
          <h3>{t.aboutUsageTitle}</h3>
          <dl className="info-usage-list">
            <div className="info-usage-row">
              <dt>{t.aboutUsageBlender}</dt>
              <dd>{t.aboutUsageBlenderDesc}</dd>
            </div>
            <div className="info-usage-row">
              <dt>{t.aboutUsageWeb}</dt>
              <dd>{t.aboutUsageWebDesc}</dd>
            </div>
            <div className="info-usage-row">
              <dt>{t.aboutUsageUsd}</dt>
              <dd>{t.aboutUsageUsdDesc}</dd>
            </div>
          </dl>
        </section>

        <section className="info-section">
          <h3>{t.aboutLicenseTitle}</h3>
          <p className="info-text">{t.aboutLicenseBody}</p>
          <div className="info-links">
            <a
              href="https://huggingface.co/datasets/nvidia/simready-assets"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>NVIDIA SimReady (CC BY 4.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://kenney.nl/assets?q=3d"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Kenney 3D (CC0 1.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://3d.si.edu"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Smithsonian 3D (CC0 1.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://quaternius.com"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Quaternius 3D (CC0 1.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://polyhaven.com/models"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Poly Haven (CC0 1.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://science.nasa.gov/3d-resources/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>NASA 3D (Public Domain)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://huggingface.co/datasets/codepawl/scanned-objects-glb"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Google GSO (CC BY 4.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Amazon ABO (CC BY 4.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://polygone.art/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Google Poly (CC BY 3.0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://objaverse.allenai.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>Objaverse Clean (CC BY / CC0)</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://huggingface.co/codepawl"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>codepawl GLB Packs</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="/developers"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  requestClose();
                }
                handleSpaLinkClick(e, '/developers');
              }}
              className="btn-secondary btn-compact"
            >
              <span>API &amp; MCP Portal</span>
            </a>
          </div>
        </section>

        <section className="info-section">
          <h3>{t.makerSectionTitle}</h3>
          <p className="info-text">{t.makerLead}</p>
          <div className="info-links">
            <a
              href={AUTHOR_LINKS.website}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <Globe size={12} aria-hidden="true" />
              <span>{AUTHOR_LINKS.websiteLabel}</span>
            </a>
            <a
              href={AUTHOR_LINKS.githubProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>GitHub ({AUTHOR_LINKS.handle})</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href={AUTHOR_LINKS.githubRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-compact"
            >
              <span>{t.sourceCodeLabel}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href={AUTHOR_LINKS.sponsors}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary btn-compact"
            >
              <Heart size={12} aria-hidden="true" />
              <span>{t.sponsorsFullLabel}</span>
            </a>
          </div>
        </section>

        <section className="info-section">
          <h3>{t.aboutShortcutsTitle}</h3>
          <div className="info-kbd-row">
            <span><kbd>⌘K</kbd> {t.searchLabel}</span>
            <span><kbd>↑↓←→</kbd> {lang === 'tr' ? 'Gezin' : 'Navigate'}</span>
            <span><kbd>R</kbd> {t.randomModel}</span>
            <span><kbd>/</kbd> {lang === 'tr' ? 'Hızlı odak' : 'Focus'}</span>
          </div>
        </section>
      </div>
    </dialog>
  );
}
