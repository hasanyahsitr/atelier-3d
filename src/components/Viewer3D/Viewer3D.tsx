import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Camera,
  Grid3X3,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SunMedium,
  TriangleAlert,
  Waypoints,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { formatBytes, TRANSLATIONS } from '../../i18n/translations';
import type { Lang, ViewerMetrics } from '../../types/catalog';
import './Viewer3D.css';

export type BackdropPreset = 'light' | 'neutral' | 'dark';

const BACKDROPS: Record<BackdropPreset, string> = {
  light: '#EFEDE8',
  neutral: '#DCD9D1',
  dark: '#15161A',
};

const BACKDROP_ORDER: BackdropPreset[] = ['light', 'neutral', 'dark'];
const ANIM_SPEEDS: Array<0.5 | 1 | 1.5> = [0.5, 1, 1.5];

interface AnimClipInfo {
  index: number;
  name: string;
  duration: number;
}

function formatClipLabel(name: string): string {
  const cleaned = name.replace(/[_|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'Clip';
}

interface Viewer3DProps {
  glbUrl: string;
  assetId?: string;
  lang: Lang;
  variant?: 'workbench' | 'fullscreen';
  initialBackdrop?: BackdropPreset;
  onExpandFullscreen?: () => void;
  metricsSummary?: string | null;
  onLoaded: (metrics: ViewerMetrics) => void;
}

function buildPrecisionGrid(backdrop: BackdropPreset): THREE.GridHelper {
  if (backdrop === 'dark') {
    return new THREE.GridHelper(10, 20, 0x2b2d35, 0x1e2027);
  }
  if (backdrop === 'neutral') {
    return new THREE.GridHelper(10, 20, 0xb2afa7, 0xcbc8c0);
  }
  return new THREE.GridHelper(10, 20, 0xc5c1b8, 0xdedbd3);
}

function disposeSceneResources(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) materials.add(mat);
    }
  });

  for (const mat of materials) {
    for (const value of Object.values(mat)) {
      if (value instanceof THREE.Texture) {
        textures.add(value);
      }
    }
    mat.dispose();
  }

  for (const tex of textures) tex.dispose();
}

export function Viewer3D({
  glbUrl,
  assetId = 'model',
  lang,
  variant = 'workbench',
  initialBackdrop = 'light',
  onExpandFullscreen,
  metricsSummary,
  onLoaded,
}: Viewer3DProps) {
  const t = TRANSLATIONS[lang];
  const shellRef = useRef<HTMLDivElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  const [backdrop, setBackdrop] = useState<BackdropPreset>(initialBackdrop);
  const manualBackdropRef = useRef(false);
  const [wireframe, setWireframe] = useState(false);
  const [showBox, setShowBox] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [animClips, setAnimClips] = useState<AnimClipInfo[]>([]);
  const [activeClipIdx, setActiveClipIdx] = useState(0);
  const [animPlaying, setAnimPlaying] = useState(true);
  const [animSpeed, setAnimSpeed] = useState<0.5 | 1 | 1.5>(1);

  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const boxHelperRef = useRef<THREE.Box3Helper | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const gridScaleRef = useRef(1);
  const controlsRef = useRef<OrbitControls | null>(null);
  const resetCamFnRef = useRef<(() => void) | null>(null);
  const captureFnRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<((durationMs?: number) => void) | null>(null);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<THREE.AnimationAction[]>([]);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const lastTickTimeRef = useRef<number>(0);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const animPlayingRef = useRef(animPlaying);
  animPlayingRef.current = animPlaying;
  const animSpeedRef = useRef(animSpeed);
  animSpeedRef.current = animSpeed;
  const wireframeRef = useRef(wireframe);
  wireframeRef.current = wireframe;
  const showBoxRef = useRef(showBox);
  showBoxRef.current = showBox;
  const showGridRef = useRef(showGrid);
  showGridRef.current = showGrid;
  const backdropRef = useRef(backdrop);
  backdropRef.current = backdrop;
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const isDarkBackdrop = backdrop === 'dark';
  const isWorkbench = variant === 'workbench';

  useEffect(() => {
    if (!manualBackdropRef.current) {
      setBackdrop(initialBackdrop);
    }
  }, [initialBackdrop]);

  useEffect(() => {
    const container = canvasWrapRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;
    let isLoopRunning = false;
    let keepAliveUntil = 0;
    let latestTotalBytes = 0;
    setLoading(true);
    setLoadError(null);
    setProgress(null);
    setAnimClips([]);
    setActiveClipIdx(0);
    setAnimPlaying(true);
    animPlayingRef.current = true;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setLoading(false);
      setLoadError(err instanceof Error ? err.message : 'WebGL initialization failed');
      return;
    }

    const dprCap = window.innerWidth < 768 ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.replaceChildren(renderer.domElement);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BACKDROPS[backdropRef.current]);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.01, 2000);
    camera.position.set(2.4, 1.8, 2.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.05;
    controlsRef.current = controls;

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeef2f7, 0.65);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    const grid = buildPrecisionGrid(backdropRef.current);
    grid.position.y = 0;
    grid.visible = showGridRef.current;
    scene.add(grid);
    gridRef.current = grid;
    gridScaleRef.current = 1;

    lastTickTimeRef.current = performance.now();

    // Synchronous snapshot without preserveDrawingBuffer performance penalty
    captureFnRef.current = () => {
      try {
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `${assetId}-atelier3d.png`;
        link.click();
      } catch {
        // ignore tainted canvas or capture errors
      }
    };

    const tick = () => {
      if (cancelled) {
        isLoopRunning = false;
        return;
      }
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastTickTimeRef.current) / 1000, 0), 0.05);
      lastTickTimeRef.current = now;

      const hasActiveAnim = Boolean(mixerRef.current) && animPlayingRef.current;
      if (hasActiveAnim && mixerRef.current) {
        mixerRef.current.update(dt);
      }

      const changed = controls.update();
      renderer.render(scene, camera);
      if (autoRotateRef.current || hasActiveAnim || changed || now < keepAliveUntil) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        isLoopRunning = false;
      }
    };

    const requestRender = (durationMs = 700) => {
      if (cancelled) return;
      keepAliveUntil = Math.max(keepAliveUntil, performance.now() + durationMs);
      if (!isLoopRunning) {
        lastTickTimeRef.current = performance.now();
        isLoopRunning = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };
    requestRenderRef.current = requestRender;

    const onControlsWake = () => requestRender(700);
    controls.addEventListener('start', onControlsWake);
    controls.addEventListener('change', onControlsWake);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');

    const gltfLoader = new GLTFLoader();
    gltfLoader.setCrossOrigin('anonymous');
    gltfLoader.setDRACOLoader(dracoLoader);

    const fitCameraToBox = (box: THREE.Box3) => {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 0.05);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const distance = (maxDim / (2 * Math.tan(fovRad / 2))) * (isWorkbench ? 1.55 : 1.6);

      camera.near = Math.max(maxDim / 500, 0.001);
      camera.far = Math.max(maxDim * 80, 100);
      camera.updateProjectionMatrix();

      camera.position.set(
        center.x + distance * 0.72,
        center.y + distance * 0.48,
        center.z + distance * 0.85
      );
      controls.target.copy(center);
      controls.minDistance = maxDim * 0.15;
      controls.maxDistance = maxDim * 12;
      controls.update();
      requestRender(700);
    };

    const loadModel = async () => {
      try {
        await MeshoptDecoder.ready;
        if (cancelled) return;
        gltfLoader.setMeshoptDecoder(MeshoptDecoder);

        gltfLoader.load(
          glbUrl,
          (gltf) => {
            if (cancelled) {
              disposeSceneResources(gltf.scene);
              return;
            }

            const wrapper = new THREE.Group();
            const model = gltf.scene;
            wrapper.add(model);

            // Prevent animated skinned characters from frustum-culling mid-clip
            if (gltf.animations && gltf.animations.length > 0) {
              model.traverse((obj) => {
                if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
                  obj.frustumCulled = false;
                }
              });
            }

            model.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(model);
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);

            model.position.x -= rawCenter.x;
            model.position.z -= rawCenter.z;
            model.position.y -= rawBox.min.y;
            wrapper.updateMatrixWorld(true);

            const positionedBox = new THREE.Box3().setFromObject(wrapper);
            scene.add(wrapper);
            modelGroupRef.current = wrapper;

            const footprint = Math.max(rawSize.x, rawSize.z, rawSize.y, 0.25);
            const gridSpan = Math.pow(10, Math.ceil(Math.log10(footprint * 3)));
            const scale = gridSpan / 10;
            gridScaleRef.current = scale;
            if (gridRef.current) {
              gridRef.current.scale.setScalar(scale);
            }

            const boxColor = backdropRef.current === 'dark' ? 0xd8d8e0 : 0x141518;
            const boxHelper = new THREE.Box3Helper(positionedBox, boxColor);
            boxHelper.visible = showBoxRef.current;
            scene.add(boxHelper);
            boxHelperRef.current = boxHelper;

            let triangles = 0;
            let meshes = 0;
            const matSet = new Set<THREE.Material>();
            wrapper.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              meshes += 1;
              const geom = mesh.geometry;
              if (geom) {
                if (geom.index) {
                  triangles += Math.floor(geom.index.count / 3);
                } else {
                  const pos = geom.attributes.position;
                  if (pos) triangles += Math.floor(pos.count / 3);
                }
              }
              const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of list) {
                if (!mat) continue;
                matSet.add(mat);
                if ('wireframe' in mat) {
                  (mat as THREE.MeshStandardMaterial).wireframe = wireframeRef.current;
                }
              }
            });

            if (triangles > 150000) {
              autoRotateRef.current = false;
              controls.autoRotate = false;
              setAutoRotate(false);
            }

            // Initialize live glTF animation playback if embedded clips exist
            if (gltf.animations && gltf.animations.length > 0) {
              const mixer = new THREE.AnimationMixer(model);
              mixer.timeScale = animSpeedRef.current;
              const actions = gltf.animations.map((clip) => mixer.clipAction(clip));

              const clipsMeta: AnimClipInfo[] = gltf.animations.map((clip, index) => ({
                index,
                name: clip.name || `Clip ${index + 1}`,
                duration: clip.duration,
              }));

              let defaultIdx = clipsMeta.findIndex((c) => /idle/i.test(c.name));
              if (defaultIdx === -1) defaultIdx = clipsMeta.findIndex((c) => /walk/i.test(c.name));
              if (defaultIdx === -1) defaultIdx = clipsMeta.findIndex((c) => /run/i.test(c.name));
              if (defaultIdx === -1) defaultIdx = 0;

              const initialAction = actions[defaultIdx];
              initialAction.reset().play();
              mixer.update(0);

              mixerRef.current = mixer;
              actionsRef.current = actions;
              activeActionRef.current = initialAction;
              animPlayingRef.current = true;
              setAnimClips(clipsMeta);
              setActiveClipIdx(defaultIdx);
              setAnimPlaying(true);
            } else {
              mixerRef.current = null;
              actionsRef.current = [];
              activeActionRef.current = null;
              setAnimClips([]);
            }

            resetCamFnRef.current = () => fitCameraToBox(positionedBox);
            fitCameraToBox(positionedBox);
            requestRender(
              gltf.animations && gltf.animations.length > 0
                ? 1200
                : triangles > 150000
                  ? 120
                  : 900
            );

            setLoading(false);
            onLoadedRef.current({
              triangles,
              meshes,
              materials: matSet.size,
              animations: gltf.animations?.length ?? 0,
              glbBytes: latestTotalBytes > 0 ? latestTotalBytes : undefined,
              dimensions: { x: rawSize.x, y: rawSize.y, z: rawSize.z },
            });
          },
          (evt) => {
            if (cancelled) return;
            if (evt.total > 0) latestTotalBytes = evt.total;
            setProgress({ loaded: evt.loaded, total: evt.total });
          },
          (err) => {
            if (cancelled) return;
            setLoading(false);
            setLoadError(err instanceof Error ? err.message : 'GLB load error');
          }
        );
      } catch (err) {
        if (cancelled) return;
        setLoading(false);
        setLoadError(err instanceof Error ? err.message : 'Meshopt init error');
      }
    };

    void loadModel();
    requestRender(300);

    const resizeObserver = new ResizeObserver(() => {
      if (cancelled || !container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender(250);
    });
    resizeObserver.observe(container);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsWake);
      controls.removeEventListener('change', onControlsWake);
      controls.dispose();
      dracoLoader.dispose();
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      actionsRef.current = [];
      activeActionRef.current = null;
      if (modelGroupRef.current) {
        disposeSceneResources(modelGroupRef.current);
        modelGroupRef.current = null;
      }
      if (boxHelperRef.current) {
        boxHelperRef.current.geometry.dispose();
        (boxHelperRef.current.material as THREE.Material).dispose();
        boxHelperRef.current = null;
      }
      if (gridRef.current) {
        gridRef.current.geometry.dispose();
        (gridRef.current.material as THREE.Material).dispose();
        gridRef.current = null;
      }
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      sceneRef.current = null;
      controlsRef.current = null;
      resetCamFnRef.current = null;
      captureFnRef.current = null;
      requestRenderRef.current = null;
    };
  }, [glbUrl, assetId, loadAttempt, isWorkbench]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.background = new THREE.Color(BACKDROPS[backdrop]);

    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      (gridRef.current.material as THREE.Material).dispose();
    }
    const nextGrid = buildPrecisionGrid(backdrop);
    nextGrid.scale.setScalar(gridScaleRef.current);
    nextGrid.visible = showGridRef.current;
    scene.add(nextGrid);
    gridRef.current = nextGrid;

    if (boxHelperRef.current) {
      const mat = boxHelperRef.current.material as THREE.LineBasicMaterial;
      mat.color.set(backdrop === 'dark' ? 0xd8d8e0 : 0x141518);
    }

    requestRenderRef.current?.(200);
  }, [backdrop]);

  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) {
        if ('wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
    requestRenderRef.current?.(200);
  }, [wireframe]);

  useEffect(() => {
    if (boxHelperRef.current) boxHelperRef.current.visible = showBox;
    requestRenderRef.current?.(200);
  }, [showBox]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
    requestRenderRef.current?.(200);
  }, [showGrid]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
    if (autoRotate) requestRenderRef.current?.(300);
  }, [autoRotate]);

  useEffect(() => {
    if (mixerRef.current) {
      mixerRef.current.timeScale = animSpeed;
    }
    if (animPlaying) requestRenderRef.current?.(300);
  }, [animSpeed, animPlaying]);

  useEffect(() => {
    if (animPlaying) {
      lastTickTimeRef.current = performance.now();
      requestRenderRef.current?.(500);
    }
  }, [animPlaying]);

  const handleSelectClip = useCallback((nextIdx: number) => {
    const actions = actionsRef.current;
    const mixer = mixerRef.current;
    const nextAction = actions[nextIdx];
    if (!nextAction || !mixer) return;
    const prevAction = activeActionRef.current;
    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(0.2);
      nextAction.reset().fadeIn(0.2).play();
    } else {
      nextAction.reset().play();
    }
    activeActionRef.current = nextAction;
    setActiveClipIdx(nextIdx);
    if (!animPlayingRef.current) {
      mixer.update(0);
    }
    requestRenderRef.current?.(400);
  }, []);

  const cycleAnimSpeed = useCallback(() => {
    setAnimSpeed((prev) => {
      const idx = ANIM_SPEEDS.indexOf(prev);
      return ANIM_SPEEDS[(idx + 1) % ANIM_SPEEDS.length];
    });
  }, []);

  useEffect(() => {
    const onFs = () => setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const cycleBackdrop = useCallback(() => {
    manualBackdropRef.current = true;
    setBackdrop((prev) => {
      const idx = BACKDROP_ORDER.indexOf(prev);
      return BACKDROP_ORDER[(idx + 1) % BACKDROP_ORDER.length];
    });
  }, []);

  const handleFullscreenClick = useCallback(async () => {
    if (onExpandFullscreen) {
      onExpandFullscreen();
      return;
    }
    try {
      if (!document.fullscreenElement && shellRef.current) {
        await shellRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if fullscreen denied
    }
  }, [onExpandFullscreen]);

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.loaded / progress.total) * 100))
      : null;

  const backdropTitle =
    backdrop === 'light'
      ? `${t.cycleBackdrop} (${t.backdropLight})`
      : backdrop === 'neutral'
        ? `${t.cycleBackdrop} (${t.backdropNeutral})`
        : `${t.cycleBackdrop} (${t.backdropDark})`;

  return (
    <div
      ref={shellRef}
      className={`viewer-shell is-${variant} ${isDarkBackdrop ? 'is-dark-bg' : 'is-light-bg'}`}
      style={{ background: BACKDROPS[backdrop] }}
    >
      <div className="viewer-canvas-wrap" ref={canvasWrapRef} />

      {loading && (
        <div className="viewer-top-progress" role="progressbar" aria-label={t.loadingModel}>
          <div
            className={`viewer-top-progress-fill ${pct === null ? 'is-indeterminate' : ''}`}
            style={pct !== null ? { width: `${pct}%` } : undefined}
          />
        </div>
      )}

      <div className="viewer-hud-tools" role="toolbar" aria-label="3D tools">
        <button
          type="button"
          className={`hud-btn ${wireframe ? 'is-active' : ''}`}
          aria-pressed={wireframe}
          aria-label={t.wireframe}
          title={t.wireframe}
          onClick={() => setWireframe((v) => !v)}
        >
          <Waypoints size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`hud-btn ${showBox ? 'is-active' : ''}`}
          aria-pressed={showBox}
          aria-label={t.boundingBox}
          title={t.boundingBox}
          onClick={() => setShowBox((v) => !v)}
        >
          <BoxSelect size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`hud-btn ${showGrid ? 'is-active' : ''}`}
          aria-pressed={showGrid}
          aria-label={t.grid}
          title={t.grid}
          onClick={() => setShowGrid((v) => !v)}
        >
          <Grid3X3 size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`hud-btn ${autoRotate ? 'is-active' : ''}`}
          aria-pressed={autoRotate}
          aria-label={t.autoRotate}
          title={t.autoRotate}
          onClick={() => setAutoRotate((v) => !v)}
        >
          <RotateCw size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="hud-btn"
          aria-label={backdropTitle}
          title={backdropTitle}
          onClick={cycleBackdrop}
        >
          <SunMedium size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="hud-btn"
          aria-label={t.screenshot3d}
          title={t.screenshot3d}
          disabled={loading || Boolean(loadError)}
          onClick={() => captureFnRef.current?.()}
        >
          <Camera size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="hud-btn"
          aria-label={t.resetCamera}
          title={t.resetCamera}
          onClick={() => resetCamFnRef.current?.()}
        >
          <RotateCcw size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="hud-btn"
          aria-label={onExpandFullscreen ? t.expandFullscreen : t.fullscreen}
          title={onExpandFullscreen ? t.expandFullscreen : t.fullscreen}
          onClick={handleFullscreenClick}
        >
          {isBrowserFullscreen && !onExpandFullscreen ? (
            <Minimize2 size={14} aria-hidden="true" />
          ) : (
            <Maximize2 size={14} aria-hidden="true" />
          )}
        </button>
      </div>

      {!loading && !loadError && animClips.length > 0 && (
        <div className="viewer-anim-bar" role="group" aria-label={t.animationClipLabel}>
          <button
            type="button"
            className={`viewer-anim-btn ${animPlaying ? 'is-active' : ''}`}
            aria-pressed={animPlaying}
            aria-label={animPlaying ? t.pauseAnimation : t.playAnimation}
            title={animPlaying ? t.pauseAnimation : t.playAnimation}
            onClick={() => setAnimPlaying((v) => !v)}
          >
            {animPlaying ? (
              <Pause size={12} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={12} fill="currentColor" aria-hidden="true" />
            )}
          </button>

          <select
            className="viewer-anim-select"
            aria-label={t.animationClipLabel}
            value={activeClipIdx}
            onChange={(e) => handleSelectClip(Number(e.target.value))}
          >
            {animClips.map((clip) => (
              <option key={clip.index} value={clip.index}>
                {formatClipLabel(clip.name)} ({clip.duration.toFixed(1)}s)
              </option>
            ))}
          </select>

          <button
            type="button"
            className="viewer-anim-speed"
            aria-label={t.animationSpeed}
            title={t.animationSpeed}
            onClick={cycleAnimSpeed}
          >
            {animSpeed}×
          </button>
        </div>
      )}

      {(loading || metricsSummary || !isWorkbench) && !loadError && (
        <div className="viewer-hud-telemetry" aria-live="polite">
          {loading
            ? progress && progress.total > 0
              ? `${pct}% · ${formatBytes(progress.loaded, lang)} / ${formatBytes(progress.total, lang)}`
              : t.loadingModel
            : metricsSummary || t.viewerHint}
        </div>
      )}

      {loadError && !loading && (
        <div className="viewer-error-overlay" role="alert">
          <TriangleAlert size={24} aria-hidden="true" />
          <strong>{t.viewerErrorTitle}</strong>
          <p>{t.viewerErrorHint}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setLoadAttempt((n) => n + 1)}
          >
            {t.retry}
          </button>
        </div>
      )}
    </div>
  );
}
