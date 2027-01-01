let viewerPromise: Promise<typeof import('../components/Viewer3D/Viewer3D')> | null = null;

export function loadViewer3D() {
  if (!viewerPromise) {
    viewerPromise = import('../components/Viewer3D/Viewer3D');
  }
  return viewerPromise;
}
