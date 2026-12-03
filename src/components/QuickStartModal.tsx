import React, { useState } from 'react';
import { BookOpen, Box, HelpCircle, Pencil, Smartphone, Sparkles, X } from 'lucide-react';
import type { StudioMode } from '../types/studio';

interface QuickStartModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onPickMode: (mode: StudioMode) => void;
  onOpenFullDocs: () => void;
}

export const QuickStartModal: React.FC<QuickStartModalProps> = ({
  open,
  onClose,
  onPickMode,
  onOpenFullDocs,
}) => {
  const [dontShow, setDontShow] = useState(true);

  if (!open) return null;

  const cards: {
    mode: StudioMode;
    title: string;
    badge: string;
    icon: React.ReactNode;
    steps: string[];
    shortcuts: string;
    accent: string;
  }[] = [
    {
      mode: 'anim2d',
      title: '1. Desenhar & Animar 2D',
      badge: 'Estilo Krita',
      icon: <Pencil className="h-5 w-5 text-[#38bdf8]" />,
      accent: 'border-[#38bdf8]/35 hover:border-[#38bdf8]',
      steps: [
        'Escolha um pincel à esquerda (ou Vetor) e desenhe direto na folha.',
        'Clique em + Quadro na barra inferior para criar o próximo quadro e ative Onion para ver o rascunho anterior.',
        'Aperte ▶ Play para testar sua animação ou envie direto como VFX → 3D.',
      ],
      shortcuts: 'B Pincel · E Borracha (alterna) · [ ] Tamanho · Espaço Mover · 5 Desgirar · Ctrl+Z Desfazer',
    },
    {
      mode: 'manga',
      title: '2. Montar Página de Mangá',
      badge: 'Quadros & Retículas',
      icon: <BookOpen className="h-5 w-5 text-emerald-300" />,
      accent: 'border-emerald-400/35 hover:border-emerald-400',
      steps: [
        'Clique nos botões Q1, Q2, Q3, Q4 (ou direto no quadro) para escolher onde desenhar.',
        'Use Faca (K) para fatiar quadros com um risco, ou adicione balões e retículas.',
        'No Estúdio 3D, escolha Q1..Q4 ao lado de Mangá para jogar a pose direto no quadro certo.',
      ],
      shortcuts: 'B Pincel · E Borracha · K Faca · S Retícula · G Selecionar Quadro · R Girar folha',
    },
    {
      mode: 'studio3d',
      title: '3. Posar 3D & Blender (.GLB)',
      badge: 'Estilo Blender + IK',
      icon: <Box className="h-5 w-5 text-amber-300" />,
      accent: 'border-amber-400/35 hover:border-amber-400',
      steps: [
        'Clique em + .GLB (ou arraste seu arquivo do Blender sem Draco) para carregar o personagem.',
        'Clique direto no braço, perna ou cabeça: Puxar IK (G) dobra sem soltar a junta; Girar (R) roda o osso.',
        'Grave com + Pose (I), avance na barra embaixo, mude a pose e aperte ▶ Animar ou Seq. 3D → 2D.',
      ],
      shortcuts: 'G Puxar IK/Mover · R Girar · M Espelhar · I Gravar Pose · 1/3/7/0 Câmeras · F Enquadrar',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Guia Rápido do Kuroi Studio"
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#161922] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4f8ff7]/20 text-[#38bdf8]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                Comece em 30 segundos — sem ler manual
              </h2>
              <p className="text-[11px] text-slate-400">
                Clique em qualquer estúdio abaixo para abrir direto onde você quer começar.
              </p>
            </div>
          </div>
          <button
            onClick={() => onClose(dontShow)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Fechar guia rápido"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            {cards.map((c) => (
              <button
                key={c.mode}
                type="button"
                onClick={() => {
                  onPickMode(c.mode);
                  onClose(dontShow);
                }}
                className={`group flex flex-col justify-between rounded-xl border bg-[#1c202b] p-4 text-left transition-all hover:bg-[#222736] ${c.accent}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#12141a] border border-white/10">
                      {c.icon}
                    </div>
                    <span className="rounded-md bg-[#12141a] px-2 py-0.5 text-[10px] font-medium text-slate-300 border border-white/10">
                      {c.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-white group-hover:text-[#38bdf8] transition-colors">
                    {c.title}
                  </h3>
                  <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                    {c.steps.map((st, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <span className="font-mono-num text-[#38bdf8] shrink-0">•</span>
                        <span>{st}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 space-y-2 border-t border-white/10 pt-2.5">
                  <p className="text-[10px] leading-snug text-slate-400 font-mono-num">{c.shortcuts}</p>
                  <div className="text-xs font-semibold text-[#38bdf8] group-hover:underline">
                    Abrir este estúdio →
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#12141a] px-3.5 py-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#38bdf8] shrink-0" />
              <span>
                <strong className="text-white">No celular/tablet:</strong> Use 2 dedos (pinça) para dar zoom e girar a folha, toque com 2 dedos para desfazer e ligue o <strong className="text-emerald-300">Modo Leve</strong> no topo para deixar o 3D fluido.
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#141720] px-4 py-3 sm:px-6">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(e) => setDontShow(e.target.checked)}
              className="accent-[#4f8ff7]"
            />
            Não mostrar automaticamente ao abrir (fica salvo no botão <HelpCircle className="inline h-3.5 w-3.5 text-[#38bdf8]" /> acima)
          </label>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => {
                onClose(dontShow);
                onOpenFullDocs();
              }}
              className="rounded-lg border border-white/15 bg-[#1e222d] px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/30"
            >
              Ver Todos os Atalhos
            </button>
            <button
              type="button"
              onClick={() => onClose(dontShow)}
              className="rounded-lg bg-[#4f8ff7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
            >
              Começar Agora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
