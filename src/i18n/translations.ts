import type { CatalogAsset, Lang } from '../types/catalog';
import { getAssetLicense, getAssetSource } from '../utils/media';

export const TRANSLATIONS = {
  tr: {
    skipToContent: 'Kataloğa geç',
    brandTitle: 'ATELIER',
    brandMarkSuffix: '3D',
    docTitleDefault: 'ATELIER 3D — 11.984 Açık Kaynak 3D Model Stüdyosu',
    themeLight: 'Açık tema',
    themeDark: 'Koyu tema',
    commandSearchPlaceholder: 'Model, kaynak, CC0 veya paket ara…',
    commandPaletteTitle: 'Hızlı Arama ve Komut Paleti',
    commandPalettePlaceholder: 'Model adı, ID, kaynak veya kategori yazın…',
    commandPaletteHint: '↑↓ gezin · Enter seç · Esc kapat',
    commandPaletteModels: 'Modeller',
    commandPaletteDisciplines: 'Disiplinler & Paketler',
    commandPaletteEmpty: 'Sonuç bulunamadı',
    searchLabel: 'Model ara',
    clearSearch: 'Aramayı temizle',
    statusAll: 'Tümü',
    statusGlb: 'GLB',
    statusUsd: 'USD',
    statusGlbLong: 'Canlı 3D (GLB)',
    statusUsdLong: 'OpenUSD Arşiv',
    sourcesLabel: 'Kaynaklar',
    licenseLabel: 'Lisans',
    licenseAll: 'Tümü',
    licenseCc0: 'CC0 · Kamu Malı',
    licenseCc0Short: 'CC0',
    licenseCcBy: 'CC BY 4.0',
    licenseCcByShort: 'CC BY',
    animatedOnlyLabel: 'Animasyonlu 3D',
    animationClipLabel: 'Animasyon klibi',
    playAnimation: 'Oynat',
    pauseAnimation: 'Duraklat',
    animationSpeed: 'Oynatma hızı',
    quickCc0: 'CC0',
    quickSimReady: 'SimReady',
    collection: 'Koleksiyon',
    categories: 'Disiplinler & Paketler',
    formatLabel: 'Format',
    viewAndSortLabel: 'Görünüm & Sırala',
    allCategories: 'Tümü',
    allSubcategories: 'Tüm alt kategoriler',
    sortLabel: 'Sırala',
    sortFeatured: 'Öne Çıkanlar',
    sortNameAsc: 'Ada Göre (A–Z)',
    sortSizeAsc: 'Boyut (Küçük→Büyük)',
    sortSizeDesc: 'Boyut (Büyük→Küçük)',
    densityLabel: 'Yoğunluk',
    densityComfortable: 'Standart',
    densityCompact: 'Sıkı',
    viewGrid: 'Izgara görünümü',
    viewList: 'Tablo görünümü',
    toggleRail: 'Filtre panelini aç/kapat',
    toggleInspector: 'İnceleyici panelini aç/kapat',
    randomModel: 'Rastgele 3D model',
    aboutTooltip: 'Hakkında & Lisans',
    aboutTitle: 'ATELIER 3D Hakkında',
    aboutLead:
      'Dört açık kaynak 3D arşivini (NVIDIA SimReady, Kenney 3D, Smithsonian Open Access 3D ve Quaternius 3D) tek bir hızlı stüdyoda birleştiren, 11.984 modelin tamamını tarayıcıda canlı WebGL ile inceleyebileceğiniz katalog.',
    aboutUsageTitle: 'Nasıl Kullanılır?',
    aboutUsageBlender: 'Blender / Unity / Unreal / Godot',
    aboutUsageBlenderDesc:
      'Hafif web GLB veya Kenney/Smithsonian/Quaternius için düz (Meshopt\'suz) Engine GLB indirin.',
    aboutUsageWeb: 'Web / Three.js / model-viewer / MCP',
    aboutUsageWebDesc:
      'İnceleyici içinden Three.js, R3F ve HTML kodunu kopyalayın; AI ajanları için /api/mcp ve /llms.txt uç noktalarını kullanın.',
    aboutUsageUsd: 'Ham OpenUSD & CC0 Arşivleri',
    aboutUsageUsdDesc:
      'SimReady fizik paketleri (478,8 GB) Hugging Face üzerinde; Kenney, Smithsonian ve Quaternius ise CC0 1.0 kamu malı lisansıyla sunulur.',
    aboutLicenseTitle: 'Lisanslar & Atıf',
    aboutLicenseBody:
      'NVIDIA SimReady varlıkları CC BY 4.0 lisansıyla atıf gerektirir. Kenney 3D, Smithsonian Open Access 3D ve Quaternius 3D modelleri CC0 1.0 (Kamu Malı) lisanslıdır. WebGL GLB katmanları codepawl/simready-glb, kenney-glb, smithsonian-3d-glb ve quaternius-glb paketleriyle sunulmaktadır; Smithsonian adı ve logosu marka hakkı kapsamındadır.',
    aboutShortcutsTitle: 'Klavye Kısayolları',
    filtersLabel: 'Filtreler',
    closePanel: 'Paneli kapat',
    showingRange: (start: number, end: number, total: number) =>
      `${start.toLocaleString('tr-TR')}–${end.toLocaleString('tr-TR')} / ${total.toLocaleString('tr-TR')}`,
    showingCount: (total: number) => `${total.toLocaleString('tr-TR')} model`,
    pageOf: (page: number, pages: number) => `Sayfa ${page} / ${pages}`,
    prev: 'Önceki',
    next: 'Sonraki',
    prevModel: 'Önceki model',
    nextModel: 'Sonraki model',
    badgeUsd: 'USD',
    badgeReview: 'Kategori Kontrolü',
    save: 'Kaydet',
    saved: 'Kaydedildi',
    emptyTitle: 'Eşleşen model bulunamadı',
    emptyDesc: 'Arama terimini değiştirin veya aktif filtreleri sıfırlayın.',
    resetFilters: 'Sıfırla',
    loadErrorTitle: 'Katalog yüklenemedi',
    retry: 'Tekrar Dene',
    closeModal: 'Pencereyi kapat',
    loadingModel: 'GLB indiriliyor & Meshopt çözülüyor…',
    loadingModelNoSize: '3D motoru hazırlanıyor…',
    viewerErrorTitle: '3D model tarayıcıda açılamadı',
    viewerErrorHint: 'Ağ bağlantısı kesilmiş veya kaynak geçici olarak yanıt vermiyor olabilir.',
    backdropLight: 'Açık Stüdyo',
    backdropNeutral: 'Nötr Gri',
    backdropDark: 'Koyu Stüdyo',
    cycleBackdrop: 'Stüdyo ışığını değiştir',
    wireframe: 'Tel Kafes',
    boundingBox: 'Sınır Kutusu',
    grid: 'Izgara',
    autoRotate: 'Otomatik Döndür',
    resetCamera: 'Kamerayı Sıfırla',
    screenshot3d: 'PNG ekran görüntüsü kaydet',
    fullscreen: 'Tam Ekran',
    expandFullscreen: 'Geniş İnceleyici',
    preview2dMode: '2D',
    live3dMode: '3D',
    usdPendingTitle: 'Canlı 3D Hazırlanıyor',
    usdPendingDesc: 'Ham OpenUSD formatında arşivlenmiştir.',
    specDimensions: 'Boyut',
    specGeometry: 'Geometri',
    specFormat: 'Format',
    specPhysics: 'Fizik / USD ZIP',
    specLicenseSource: 'Lisans / Kaynak',
    simReadyRigidBody: 'SimReady',
    trianglesShort: 'üçgen',
    meshesShort: 'mesh',
    materialsShort: 'materyal',
    animatedLabel: 'Animasyonlu',
    riggedLabel: 'Rig\'li',
    dimensions: 'Gerçek Ölçüler (G × Y × D)',
    assetId: 'Model ID',
    sourceLabel: 'Kaynak',
    authorLabel: 'Üretici / Müze',
    category: 'Disiplin / Grup',
    subcategory: 'Paket / Bölüm',
    rawUsdSize: 'Ham USD',
    zipSize: 'USD ZIP',
    sha256: 'SHA-256',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    shareLink: 'Bağlantıyı kopyala',
    downloadGlb: 'GLB İndir',
    downloadEngineGlb: 'Düz Engine GLB',
    downloadCollisionGlb: 'Collision GLB (Fizik)',
    openSourcePage: 'Kaynak Sayfası',
    openUsdZip: 'OpenUSD (.zip)',
    downloadUsd: 'OpenUSD (HF)',
    devSnippetLabel: 'Geliştirici Kodu & GLB URL',
    copyGlbUrl: 'URL Kopyala',
    copyCode: 'Kodu Kopyala',
    copyEmbedCode: 'Embed Kopyala',
    saveToCollection: 'Koleksiyona Ekle',
    removeFromCollection: 'Koleksiyondan Çıkar',
    detailsDrawerTitle: 'Kod, Embed & Lisans',
    attributionTitle: 'Kaynak & Lisans Notu',
    attributionTitleCc0: 'CC0 1.0 Kamu Malı (İsteğe Bağlı Atıf)',
    attributionNote: 'Ticari ve kişisel projelerde bu atıf metnini koruyarak kullanabilirsiniz.',
    attributionNoteCc0: 'CC0 1.0 — atıf zorunlu değildir; ticari ve kişisel kullanıma tamamen serbesttir.',
    collectionTitle: 'Koleksiyon',
    collectionEmpty: 'Koleksiyonunuz henüz boş.',
    collectionEmptyHint:
      'Modelleri yer imi simgesiyle toplayıp ZIP, JSON veya bağlantı listesi olarak dışa aktarabilirsiniz.',
    downloadZip: 'ZIP İndir',
    downloadingZip: (done: number, total: number) => `ZIP hazırlanıyor (${done}/${total})…`,
    zipLimitHint:
      'Tarayıcı ZIP sınırı: en fazla 50 model / 250 MB. Daha büyük listeler için JSON Dışa Aktar kullanın.',
    zipError: (failed: number) => `${failed} model indirilemedi; tekrar deneyin.`,
    zipSuccess: (count: number) => `${count} model ZIP olarak indirildi`,
    exportJson: 'JSON Dışa Aktar',
    copyLinks: 'Bağlantıları Kopyala',
    clearAll: 'Tümünü Temizle',
    remove: 'Kaldır',
    footerSource: 'Kaynak:',
    footerConverted: 'GLB:',
    builtBy: 'Geliştiren',
    makerSectionTitle: 'Geliştirici & Destek',
    makerLead: 'Hasan Yahşi tarafından açık kaynak olarak geliştirildi.',
    sponsorLabel: 'Destekle',
    sponsorsFullLabel: 'GitHub Sponsors',
    sourceCodeLabel: 'Kaynak Kod',
    viewerHint: 'Sol tık: Döndür · Tekerlek: Yakınlaştır · Sağ tık: Kaydır',
    keyboardHint: '↑↓←→ gezin · R rastgele · ⌘K ara',
    catalogAria: 'Model kataloğu',
    colAsset: 'Model',
    colCategory: 'Grup',
    colFormat: 'Lisans',
    colSize: 'Boyut',
    colActions: 'İşlem',
    openCatalogFallback: 'Model seçilmedi',
    heroTitle: 'Açık Kaynak 3D Stüdyosu',
    heroSubtitle: (total: number) =>
      `${total.toLocaleString('tr-TR')} canlı WebGL GLB modeli — kayıt yok, reklam yok, anında indir veya MCP ile ajanına bağla.`,
    heroArchivesCount: (n: number) => `${n} arşiv`,
    heroApiLink: 'API & MCP',
    animatedChip: 'Animasyonlu',
    filtersButton: 'Filtreler',
  },
  en: {
    skipToContent: 'Skip to catalog',
    brandTitle: 'ATELIER',
    brandMarkSuffix: '3D',
    docTitleDefault: 'ATELIER 3D — 11,984 Open 3D Assets (SimReady + CC0)',
    themeLight: 'Light theme',
    themeDark: 'Dark theme',
    commandSearchPlaceholder: 'Search model, source, CC0, or kit…',
    commandPaletteTitle: 'Quick Search & Command Palette',
    commandPalettePlaceholder: 'Type model name, ID, source, or kit…',
    commandPaletteHint: '↑↓ move · Enter select · Esc close',
    commandPaletteModels: 'Assets',
    commandPaletteDisciplines: 'Disciplines & Kits',
    commandPaletteEmpty: 'No matching results',
    searchLabel: 'Search models',
    clearSearch: 'Clear search',
    statusAll: 'All',
    statusGlb: 'GLB',
    statusUsd: 'USD',
    statusGlbLong: 'Live 3D (GLB)',
    statusUsdLong: 'OpenUSD Archive',
    sourcesLabel: 'Sources',
    licenseLabel: 'License',
    licenseAll: 'All',
    licenseCc0: 'CC0 Public Domain',
    licenseCc0Short: 'CC0',
    licenseCcBy: 'CC BY 4.0',
    licenseCcByShort: 'CC BY',
    animatedOnlyLabel: 'Animated 3D',
    animationClipLabel: 'Animation clip',
    playAnimation: 'Play',
    pauseAnimation: 'Pause',
    animationSpeed: 'Playback speed',
    quickCc0: 'CC0',
    quickSimReady: 'SimReady',
    collection: 'Collection',
    categories: 'Disciplines & Kits',
    formatLabel: 'Format',
    viewAndSortLabel: 'View & Sort',
    allCategories: 'All',
    allSubcategories: 'All subcategories',
    sortLabel: 'Sort',
    sortFeatured: 'Featured',
    sortNameAsc: 'Name (A–Z)',
    sortSizeAsc: 'Size (Low→High)',
    sortSizeDesc: 'Size (High→Low)',
    densityLabel: 'Density',
    densityComfortable: 'Standard',
    densityCompact: 'Compact',
    viewGrid: 'Grid view',
    viewList: 'Table view',
    toggleRail: 'Toggle filter sidebar',
    toggleInspector: 'Toggle inspector pane',
    randomModel: 'Random 3D model',
    aboutTooltip: 'About & License',
    aboutTitle: 'About ATELIER 3D',
    aboutLead:
      'A unified monochrome web studio for browsing 11,984 open-source 3D assets across NVIDIA SimReady, Kenney 3D (CC0), Smithsonian Open Access 3D (CC0), and Quaternius 3D (CC0)—all live in WebGL.',
    aboutUsageTitle: 'How to Use',
    aboutUsageBlender: 'Blender / Unity / Unreal / Godot',
    aboutUsageBlenderDesc:
      'Download lightweight Web GLB directly, or plain Engine GLB (no meshopt) for Kenney, Smithsonian & Quaternius.',
    aboutUsageWeb: 'Web / Three.js / model-viewer / MCP',
    aboutUsageWebDesc:
      'Copy Three.js, R3F, or HTML snippets from the inspector, or connect AI agents via /api/mcp and /llms.txt.',
    aboutUsageUsd: 'Raw OpenUSD & CC0 Archives',
    aboutUsageUsdDesc:
      'SimReady physics zips (478.8 GB) stay on Hugging Face; Kenney, Smithsonian & Quaternius are public-domain CC0 1.0.',
    aboutLicenseTitle: 'Licenses & Attribution',
    aboutLicenseBody:
      'NVIDIA SimReady assets are CC BY 4.0 (keep attribution). Kenney 3D, Smithsonian Open Access 3D, and Quaternius 3D assets are CC0 1.0 (Public Domain). WebGL GLB packs are served from codepawl/simready-glb, kenney-glb, smithsonian-3d-glb, and quaternius-glb. Not endorsed by the Smithsonian Institution; Smithsonian name and logos remain trademarked.',
    aboutShortcutsTitle: 'Keyboard Shortcuts',
    filtersLabel: 'Filters',
    closePanel: 'Close panel',
    showingRange: (start: number, end: number, total: number) =>
      `${start.toLocaleString('en-US')}–${end.toLocaleString('en-US')} / ${total.toLocaleString('en-US')}`,
    showingCount: (total: number) => `${total.toLocaleString('en-US')} assets`,
    pageOf: (page: number, pages: number) => `Page ${page} / ${pages}`,
    prev: 'Prev',
    next: 'Next',
    prevModel: 'Previous model',
    nextModel: 'Next model',
    badgeUsd: 'USD',
    badgeReview: 'Category Review',
    save: 'Save',
    saved: 'Saved',
    emptyTitle: 'No matching models found',
    emptyDesc: 'Try another search query or reset active filters.',
    resetFilters: 'Reset',
    loadErrorTitle: 'Failed to load catalog',
    retry: 'Retry',
    closeModal: 'Close dialog',
    loadingModel: 'Downloading GLB & decoding Meshopt…',
    loadingModelNoSize: 'Initializing 3D engine…',
    viewerErrorTitle: 'Could not open 3D model',
    viewerErrorHint: 'Network may have dropped or the host is temporarily unavailable.',
    backdropLight: 'Light Studio',
    backdropNeutral: 'Neutral Gray',
    backdropDark: 'Dark Studio',
    cycleBackdrop: 'Cycle studio backdrop',
    wireframe: 'Wireframe',
    boundingBox: 'Bounds',
    grid: 'Grid',
    autoRotate: 'Auto-rotate',
    resetCamera: 'Reset camera',
    screenshot3d: 'Save PNG snapshot',
    fullscreen: 'Fullscreen',
    expandFullscreen: 'Expand Inspector',
    preview2dMode: '2D',
    live3dMode: '3D',
    usdPendingTitle: 'Live 3D Queued',
    usdPendingDesc: 'Archived as raw OpenUSD.',
    specDimensions: 'Dimensions',
    specGeometry: 'Geometry',
    specFormat: 'Format',
    specPhysics: 'Physics / USD ZIP',
    specLicenseSource: 'License / Source',
    simReadyRigidBody: 'SimReady',
    trianglesShort: 'tris',
    meshesShort: 'meshes',
    materialsShort: 'mats',
    animatedLabel: 'Animated',
    riggedLabel: 'Rigged',
    dimensions: 'Real-World Dimensions (W × H × D)',
    assetId: 'Asset ID',
    sourceLabel: 'Source',
    authorLabel: 'Creator / Museum',
    category: 'Discipline / Group',
    subcategory: 'Kit / Division',
    rawUsdSize: 'Raw USD',
    zipSize: 'USD ZIP',
    sha256: 'SHA-256',
    copy: 'Copy',
    copied: 'Copied',
    shareLink: 'Copy link',
    downloadGlb: 'Download GLB',
    downloadEngineGlb: 'Plain Engine GLB',
    downloadCollisionGlb: 'Collision GLB',
    openSourcePage: 'Source Page',
    openUsdZip: 'OpenUSD (.zip)',
    downloadUsd: 'OpenUSD (HF)',
    devSnippetLabel: 'Developer Snippets & GLB URL',
    copyGlbUrl: 'Copy URL',
    copyCode: 'Copy Code',
    copyEmbedCode: 'Copy Embed',
    saveToCollection: 'Add to Collection',
    removeFromCollection: 'Remove from Collection',
    detailsDrawerTitle: 'Code, Embed & License',
    attributionTitle: 'Source & License Notice',
    attributionTitleCc0: 'CC0 1.0 Public Domain (Optional Credit)',
    attributionNote: 'Retain this attribution notice for personal or commercial use.',
    attributionNoteCc0: 'CC0 1.0 — no attribution required; free for personal and commercial use.',
    collectionTitle: 'Collection',
    collectionEmpty: 'Your collection is empty.',
    collectionEmptyHint: 'Bookmark models to download as ZIP, export JSON, or copy URLs.',
    downloadZip: 'Download ZIP',
    downloadingZip: (done: number, total: number) => `Building ZIP (${done}/${total})…`,
    zipLimitHint:
      'Browser ZIP limit: up to 50 models / 250 MB. Use Export JSON for larger batches.',
    zipError: (failed: number) => `${failed} model(s) failed to fetch; please retry.`,
    zipSuccess: (count: number) => `Downloaded ${count} models as ZIP`,
    exportJson: 'Export JSON',
    copyLinks: 'Copy Links',
    clearAll: 'Clear All',
    remove: 'Remove',
    footerSource: 'Sources:',
    footerConverted: 'GLB:',
    builtBy: 'Built by',
    makerSectionTitle: 'Maker & Support',
    makerLead: 'Built open-source by Hasan Yahşi.',
    sponsorLabel: 'Sponsor',
    sponsorsFullLabel: 'GitHub Sponsors',
    sourceCodeLabel: 'Source',
    viewerHint: 'Drag: Orbit · Wheel: Zoom · Right drag: Pan',
    keyboardHint: '↑↓←→ navigate · R random · ⌘K search',
    catalogAria: 'Model catalog',
    colAsset: 'Asset',
    colCategory: 'Group',
    colFormat: 'License',
    colSize: 'Size',
    colActions: 'Action',
    openCatalogFallback: 'No model selected',
    heroTitle: 'Open-Source 3D Studio',
    heroSubtitle: (total: number) =>
      `${total.toLocaleString('en-US')} live WebGL GLB models — no sign-up, zero ads, instant download or connect to AI agents via MCP.`,
    heroArchivesCount: (n: number) => `${n} archives`,
    heroApiLink: 'API & MCP',
    animatedChip: 'Animated',
    filtersButton: 'Filters',
  },
} as const;

export function formatBytes(bytes: number, lang: Lang): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })} GB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
  }
  if (bytes >= 1_000) {
    return `${(bytes / 1_000).toLocaleString(locale, { maximumFractionDigits: 0 })} KB`;
  }
  return `${bytes} B`;
}

export function formatNumber(value: number, lang: Lang): string {
  return value.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
}

export function formatCompactTris(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

export function formatDims(d: { x: number; y: number; z: number }, lang: Lang): string {
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
  const maxDim = Math.max(d.x, d.y, d.z);
  if (maxDim < 1) {
    const f = (v: number) => (v * 100).toLocaleString(locale, { maximumFractionDigits: 1 });
    return `${f(d.x)} × ${f(d.y)} × ${f(d.z)} cm`;
  }
  const f = (v: number) =>
    v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${f(d.x)} × ${f(d.y)} × ${f(d.z)} m`;
}

export function buildAttributionText(assetId: string, hasGlb: boolean): string {
  const base = `"${assetId}" from NVIDIA SimReady Assets (https://huggingface.co/datasets/nvidia/simready-assets), licensed under CC BY 4.0.`;
  if (!hasGlb) return base;
  return `${base} Web-optimized GLB preview via codepawl/simready-glb (https://huggingface.co/datasets/codepawl/simready-glb).`;
}

export function buildAssetAttribution(asset: CatalogAsset): string {
  const src = getAssetSource(asset);
  const lic = getAssetLicense(asset);
  if (src === 'kenney') {
    const url = asset.sourceUrl || 'https://kenney.nl/assets?q=3d';
    return `"${asset.title}" from ${asset.sub} by Kenney (${url}), ${lic} (Public Domain — crediting Kenney is appreciated, not required). Web GLB via codepawl/kenney-glb.`;
  }
  if (src === 'quaternius') {
    const url = asset.sourceUrl || 'https://quaternius.com';
    return `"${asset.title}" from ${asset.sub} by Quaternius (${url}), ${lic} (Public Domain — crediting Quaternius is appreciated, not required). Web GLB via codepawl/quaternius-glb.`;
  }
  if (src === 'smithsonian') {
    const author = asset.author || 'Smithsonian Institution';
    return `"${asset.title}" — ${author}, Smithsonian Open Access (https://3d.si.edu), ${lic}. Not endorsed by the Smithsonian Institution; Smithsonian name, logo, and any depicted third-party marks remain excluded from CC0 (see https://www.si.edu/termsofuse). Web GLB via codepawl/smithsonian-3d-glb.`;
  }
  return buildAttributionText(asset.id, asset.hasGlb);
}

export function getSourceDisplayLabel(
  source: 'simready' | 'kenney' | 'smithsonian' | 'quaternius'
): string {
  if (source === 'kenney') return 'Kenney';
  if (source === 'smithsonian') return 'Smithsonian';
  if (source === 'quaternius') return 'Quaternius';
  return 'SimReady';
}
