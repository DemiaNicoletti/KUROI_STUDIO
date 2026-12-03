import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Download,
  FileText,
  FolderOpen,
  HelpCircle,
  Layers,
  Pencil,
  Zap,
} from 'lucide-react';
import { StudioMode } from './types/studio';
import { Anim2DHandle, Anim2DStudio } from './components/Anim2DStudio';
import { MangaStudio, MangaStudioHandle } from './components/MangaStudio';
import { Studio3D, Studio3DHandle } from './components/Studio3D';
import { DocsModal } from './components/DocsModal';
import { QuickStartModal } from './components/QuickStartModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import {
  AutoBackupPayload,
  clearAutoBackup,
  loadAutoBackup,
  saveAutoBackup,
} from './utils/localBackup';

export default function App() {
  const [mode, setMode] = useState<StudioMode>('anim2d');
  const [docsOpen, setDocsOpen] = useState(false);
  const [quickStartOpen, setQuickStartOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kuroi_quickstart_seen') !== '1';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kuroi_lite_mode');
      if (saved === '1' || saved === 'true') return true;
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // ignore storage failure
    }
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
    const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
    return (typeof mem === 'number' && mem <= 4) || cores <= 4 || narrow;
  });
  const [pendingBackup, setPendingBackup] = useState<AutoBackupPayload | null>(null);
  const [mangaPanelsSummary, setMangaPanelsSummary] = useState<
    { id: string; index: number; hasArt: boolean }[]
  >([]);
  const pendingBackupRef = useRef<AutoBackupPayload | null>(null);
  pendingBackupRef.current = pendingBackup;

  const toastTimerRef = useRef<number | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const animRef = useRef<Anim2DHandle | null>(null);
  const mangaRef = useRef<MangaStudioHandle | null>(null);
  const studio3dRef = useRef<Studio3DHandle | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Cross-module bridges
  const handleSend2DToManga = useCallback(
    (dataUrl: string, target: 'panel' | 'background' = 'panel') => {
      mangaRef.current?.insertArtworkFromBridge(dataUrl, undefined, target);
      setMode('manga');
      notify(
        target === 'background'
          ? 'Quadro 2D aplicado como fundo da folha de Mangá!'
          : 'Quadro 2D enviado para o quadro selecionado no Mangá!'
      );
    },
    [notify]
  );

  const handleSendMangaArtTo2D = useCallback(
    (src: string) => {
      if (!src) return;
      animRef.current?.insertImageToActiveLayer(src);
      setMode('anim2d');
      notify('Arte do quadro aberta na camada ativa do Estúdio 2D!');
    },
    [notify]
  );

  const handleSendFrame2DTo3D = useCallback(
    (dataUrl: string) => {
      studio3dRef.current?.loadSpriteFrom2D(dataUrl);
      setMode('studio3d');
      notify('Quadro 2D aplicado no plano 3D!');
    },
    [notify]
  );

  const handleSendSequenceTo3D = useCallback(
    (frames: string[]) => {
      studio3dRef.current?.loadSequenceFrom2D(frames);
      setMode('studio3d');
      notify(`Sequência de ${frames.length} quadros enviada para o Estúdio 3D!`);
    },
    [notify]
  );

  const handleSendVFX2DTo3D = useCallback(
    (frames: string[], name?: string) => {
      studio3dRef.current?.loadVFXFrom2D(frames, name);
      setMode('studio3d');
      notify(
        frames.length > 1
          ? `VFX 2D animado (${frames.length} quadros) enviado para o Estúdio 3D!`
          : 'VFX desenhado 2D transformado em VFX 3D!'
      );
    },
    [notify]
  );

  const handleSendRefSequence2DTo3D = useCallback(
    (frames: string[], name?: string) => {
      studio3dRef.current?.loadReferenceSequenceFrom2D(frames, name);
      setMode('studio3d');
    },
    []
  );

  const handleCapture3DToLightbox = useCallback(
    (dataUrl: string) => {
      if (!dataUrl) return;
      animRef.current?.setLightboxImage(dataUrl);
      setMode('anim2d');
      notify('Pose 3D limpa enviada para a Mesa de Luz 2D!');
    },
    [notify]
  );

  const handleCapture3DSequenceToLightbox = useCallback(
    (frames: string[], name?: string) => {
      if (!frames || frames.length === 0) return;
      animRef.current?.setLightboxSequence(frames, name);
      setMode('anim2d');
      notify(`Sequência 3D (${frames.length} quadros) enviada para a Mesa de Luz 2D!`);
    },
    [notify]
  );

  const handleCapture3DTo2DLayer = useCallback(
    (dataUrl: string) => {
      if (!dataUrl) return;
      animRef.current?.insertImageToActiveLayer(dataUrl);
      setMode('anim2d');
      notify('Pose 3D aplicada na camada ativa do Estúdio 2D!');
    },
    [notify]
  );

  const handleCapture3DToManga = useCallback(
    (dataUrl: string, targetPanelIndex?: number | 'background') => {
      if (!dataUrl) return;
      if (targetPanelIndex === 'background') {
        mangaRef.current?.insertArtworkFromBridge(dataUrl, undefined, 'background');
        setMode('manga');
        notify('Pose 3D aplicada como Fundo da folha de Mangá!');
      } else {
        const idx = typeof targetPanelIndex === 'number' ? targetPanelIndex : undefined;
        mangaRef.current?.insertArtworkFromBridge(dataUrl, undefined, 'panel', idx);
        setMode('manga');
        notify(
          typeof idx === 'number'
            ? `Pose 3D inserida no Quadro ${idx + 1} do Mangá!`
            : 'Pose 3D inserida dentro do quadro selecionado no Mangá!'
        );
      }
    },
    [notify]
  );

  // Unified Project Save / Open (.kuroi.json) + Local IndexedDB Auto-Backup
  const buildProjectPayload = useCallback(
    (): AutoBackupPayload => ({
      version: '1.0.0',
      savedAt: new Date().toISOString(),
      activeMode: mode,
      anim2d: animRef.current?.exportProjectData() || null,
      manga: mangaRef.current?.exportProjectData() || null,
      studio3d: studio3dRef.current?.exportProjectData() || null,
    }),
    [mode]
  );

  const handleSaveLocalQuick = useCallback(async () => {
    const payload = buildProjectPayload();
    const ok = await saveAutoBackup(payload);
    setPendingBackup(null);
    notify(ok ? 'Sessão salva no cache local! (Botão Salvar ou Ctrl+Shift+S baixa .kuroi.json)' : 'Não foi possível salvar no cache local.');
  }, [buildProjectPayload, notify]);

  const handleSaveProject = useCallback(() => {
    const payload = buildProjectPayload();
    void saveAutoBackup(payload);
    setPendingBackup(null);
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `projeto_kuroi_studio.kuroi.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Projeto unificado salvo (.kuroi.json) e no cache local!');
  }, [buildProjectPayload, notify]);

  const handleOpenProject = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.anim2d) await animRef.current?.importProjectData(parsed.anim2d);
      if (parsed.manga) await mangaRef.current?.importProjectData(parsed.manga);
      if (parsed.studio3d) await studio3dRef.current?.importProjectData(parsed.studio3d);
      if (parsed.activeMode) setMode(parsed.activeMode);
      setPendingBackup(null);
      notify('Projeto carregado com sucesso!');
    } catch {
      notify('Arquivo de projeto inválido ou corrompido.');
    }
  };

  const handleRestoreAutoBackup = async () => {
    if (!pendingBackup) return;
    try {
      if (pendingBackup.anim2d) await animRef.current?.importProjectData(pendingBackup.anim2d);
      if (pendingBackup.manga) await mangaRef.current?.importProjectData(pendingBackup.manga);
      if (pendingBackup.studio3d) await studio3dRef.current?.importProjectData(pendingBackup.studio3d);
      if (pendingBackup.activeMode) setMode(pendingBackup.activeMode);
      setPendingBackup(null);
      notify('Sessão local anterior restaurada!');
    } catch {
      setPendingBackup(null);
      notify('Não foi possível restaurar a sessão anterior.');
    }
  };

  const handleDiscardAutoBackup = async () => {
    setPendingBackup(null);
    await clearAutoBackup();
  };

  useEffect(() => {
    try {
      localStorage.setItem('kuroi_lite_mode', liteMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [liteMode]);

  useEffect(() => {
    let cancelled = false;
    loadAutoBackup().then((backup) => {
      if (!cancelled && backup && (backup.anim2d || backup.manga || backup.studio3d)) {
        setPendingBackup(backup);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let idleHandle: number | null = null;
    const scheduleIdleSave = () => {
      if (pendingBackupRef.current) return;
      const exec = () => {
        if (pendingBackupRef.current) return;
        const payload = buildProjectPayload();
        void saveAutoBackup(payload);
      };
      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(exec, { timeout: 2500 });
      } else {
        idleHandle = window.setTimeout(exec, 350);
      }
    };
    const timer = window.setInterval(scheduleIdleSave, 90000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (pendingBackupRef.current) return;
        const payload = buildProjectPayload();
        void saveAutoBackup(payload);
      }
    };
    window.addEventListener('pagehide', onVisibility);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      if (idleHandle !== null) {
        const win = window as unknown as { cancelIdleCallback?: (id: number) => void };
        if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(idleHandle);
        else window.clearTimeout(idleHandle);
      }
      window.removeEventListener('pagehide', onVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [buildProjectPayload]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) handleSaveProject();
        else void handleSaveLocalQuick();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [handleSaveProject, handleSaveLocalQuick]);

  const navTabs: { id: StudioMode; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    {
      id: 'anim2d',
      label: 'Animação & Rig 2D',
      shortLabel: '2D / Rig',
      icon: <Pencil className="h-4 w-4" />,
    },
    {
      id: 'manga',
      label: 'Páginas de Mangá',
      shortLabel: 'Mangá',
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      id: 'studio3d',
      label: 'Estúdio 3D & Rig',
      shortLabel: '3D IK/FK',
      icon: <Box className="h-4 w-4" />,
    },
  ];

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#12141a] text-slate-100 select-none">
      <input
        ref={projectInputRef}
        type="file"
        accept=".json,.kuroi.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleOpenProject(f);
          e.target.value = '';
        }}
      />

      {/* Unified Top Studio Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#151820] px-3 sm:px-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4f8ff7] text-white shadow-sm">
            <Layers className="h-4 w-4" />
          </div>
          <div className="leading-none">
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Kuroi Studio
            </span>
            <span className="hidden sm:block text-[10px] text-slate-400">
              Animação 2D · Mangá · Rig 3D
            </span>
          </div>
        </div>

        {/* Desktop Mode Switcher */}
        <nav
          aria-label="Módulos do estúdio"
          className="hidden md:flex items-center gap-1 rounded-lg border border-white/10 bg-[#101218] p-1"
        >
          {navTabs.map((t) => {
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setMode(t.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#4f8ff7] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Project & Docs Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton />

          <button
            onClick={() => {
              setLiteMode((prev) => {
                const next = !prev;
                notify(
                  next
                    ? 'Modo Leve ativado — menos consumo de GPU/RAM no 3D!'
                    : 'Modo Leve desativado — qualidade máxima ativa.'
                );
                return next;
              });
            }}
            className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              liteMode
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-[#1e222d] text-slate-300 hover:border-white/25'
            }`}
            title="Modo Leve: reduz resolução 3D e sombras para rodar suave em PC fraco e celular"
          >
            <Zap className={`h-3.5 w-3.5 ${liteMode ? 'text-emerald-300' : 'text-slate-400'}`} />
            <span className="hidden lg:inline">{liteMode ? 'Leve: ON' : 'Modo Leve'}</span>
          </button>

          <button
            onClick={() => projectInputRef.current?.click()}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#1e222d] px-2.5 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap"
            title="Abrir projeto .kuroi.json"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden sm:inline">Abrir</span>
          </button>

          <button
            onClick={handleSaveProject}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#1e222d] px-2.5 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap"
            title="Salvar projeto unificado (.kuroi.json) — Ctrl+S"
          >
            <Download className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden sm:inline">Salvar</span>
          </button>

          <button
            onClick={() => setQuickStartOpen(true)}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#1e222d] px-2 text-xs font-medium text-sky-200 hover:border-[#38bdf8]/60 whitespace-nowrap"
            title="Guia Rápido (30s) para começar sem ler o manual"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden lg:inline">Guia Rápido</span>
          </button>

          <button
            onClick={() => setDocsOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 px-2.5 text-xs font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25 whitespace-nowrap"
            title="Documentação técnica, requisitos e atalhos"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Docs & Atalhos</span>
          </button>
        </div>
      </header>

      {/* Slim non-overlapping Auto-Backup strip right below header */}
      {pendingBackup && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#38bdf8]/35 bg-[#161b26] px-3 py-1 text-xs text-slate-200">
          <span className="truncate">
            Sessão local salva às{' '}
            <strong className="text-[#38bdf8]">
              {new Date(pendingBackup.savedAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleRestoreAutoBackup}
              className="rounded bg-[#4f8ff7] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#3b7be3]"
            >
              Restaurar
            </button>
            <button
              onClick={handleDiscardAutoBackup}
              className="rounded border border-white/15 bg-[#232734] px-2 py-0.5 text-[11px] text-slate-300 hover:text-white"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Main Studio Workspace (all 3 kept mounted to preserve WebGL & offscreen buffers) */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <div className={mode === 'anim2d' ? 'h-full w-full block' : 'hidden'}>
          <Anim2DStudio
            active={mode === 'anim2d'}
            onSendToManga={handleSend2DToManga}
            onSendFrameTo3D={handleSendFrame2DTo3D}
            onSendSequenceTo3D={handleSendSequenceTo3D}
            onSendVFXTo3D={handleSendVFX2DTo3D}
            onSendRefSequenceTo3D={handleSendRefSequence2DTo3D}
            notify={notify}
            studioRef={animRef}
          />
        </div>

        <div className={mode === 'manga' ? 'h-full w-full block' : 'hidden'}>
          <MangaStudio
            active={mode === 'manga'}
            onSendPanelArtTo2D={handleSendMangaArtTo2D}
            onPanelsSummaryChange={setMangaPanelsSummary}
            notify={notify}
            studioRef={mangaRef}
          />
        </div>

        <div className={mode === 'studio3d' ? 'h-full w-full block' : 'hidden'}>
          <Studio3D
            active={mode === 'studio3d'}
            liteMode={liteMode}
            mangaPanels={mangaPanelsSummary}
            onCaptureTo2DLightbox={handleCapture3DToLightbox}
            onCaptureSequenceTo2DLightbox={handleCapture3DSequenceToLightbox}
            onCaptureTo2DLayer={handleCapture3DTo2DLayer}
            onCaptureToManga={handleCapture3DToManga}
            notify={notify}
            studioRef={studio3dRef}
          />
        </div>

        <OfflineIndicator />

        {/* Non-intrusive Toast Notification */}
        {toast && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-16 md:bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#4f8ff7]/40 bg-[#181b23]/95 px-4 py-2 text-xs font-medium text-white shadow-xl"
          >
            {toast}
          </div>
        )}
      </main>

      {/* Mobile Bottom Thumb Bar (<= 56px, >= 44px touch targets) */}
      <nav
        aria-label="Navegação mobile"
        className="flex md:hidden h-14 shrink-0 items-center justify-around border-t border-white/10 bg-[#151820] px-2"
      >
        {navTabs.map((t) => {
          const active = mode === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setMode(t.id)}
              className={`flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                active ? 'bg-[#4f8ff7]/20 text-[#38bdf8]' : 'text-slate-400'
              }`}
            >
              {t.icon}
              <span>{t.shortLabel}</span>
            </button>
          );
        })}
        <button
          onClick={() => setDocsOpen(true)}
          className="flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-slate-400"
        >
          <FileText className="h-4 w-4" />
          <span>Docs</span>
        </button>
      </nav>

      {/* First-Run 30s Visual Guide (No 2000-line doc reading required!) */}
      <QuickStartModal
        open={quickStartOpen}
        onClose={(dontShowAgain) => {
          setQuickStartOpen(false);
          if (dontShowAgain) {
            try {
              localStorage.setItem('kuroi_quickstart_seen', '1');
            } catch {
              // ignore
            }
          }
        }}
        onPickMode={(m) => setMode(m)}
        onOpenFullDocs={() => setDocsOpen(true)}
      />

      {/* Complete Technical Documentation & Shortcuts Modal */}
      <DocsModal open={docsOpen} onClose={() => setDocsOpen(false)} />
    </div>
  );
}
