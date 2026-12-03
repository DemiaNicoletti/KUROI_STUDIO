import React, { useMemo, useState } from 'react';
import { X, BookOpen, Keyboard, Smartphone, Layers, Search } from 'lucide-react';
import { DocCategory, STUDIO_DOCS } from '../data/documentationContent';

interface DocsModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_FILTERS: { id: 'all' | DocCategory; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'geral', label: 'Comece Aqui & Dúvidas' },
  { id: '3d', label: 'Estúdio 3D & Rig' },
  { id: 'vfx', label: 'VFX & Skills 3D' },
  { id: 'godot', label: 'Godot 4 & Exportação' },
  { id: '2d', label: 'Estúdio 2D Anime' },
  { id: 'manga', label: 'Mangá HQ' },
];

export const DocsModal: React.FC<DocsModalProps> = ({ open, onClose }) => {
  const [activeTab, setActiveTab] = useState<'docs' | 'shortcuts'>('docs');
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | DocCategory>('all');

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STUDIO_DOCS.filter((sec) => {
      if (catFilter !== 'all' && sec.category !== catFilter) return false;
      if (!q) return true;
      if (
        sec.title.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q)
      ) {
        return true;
      }
      return sec.items.some(
        (it) =>
          it.heading.toLowerCase().includes(q) ||
          (it.body && it.body.toLowerCase().includes(q)) ||
          (it.bullets && it.bullets.some((b) => b.toLowerCase().includes(q)))
      );
    });
  }, [searchQuery, catFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Manual e Atalhos do Kuroi Studio"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#181b22] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-[#4f8ff7]" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Manual Completo & Atalhos do Kuroi Studio
              </h2>
              <p className="text-[11px] text-slate-400">
                Guia passo a passo de tudo o que o app faz — do Blender e desenho 2D até a Godot 4.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Fechar documentação"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#14171d] px-5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('docs')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'docs'
                  ? 'bg-[#4f8ff7] text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Layers className="h-4 w-4" />
              Manual Passo a Passo
            </button>
            <button
              onClick={() => setActiveTab('shortcuts')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'shortcuts'
                  ? 'bg-[#4f8ff7] text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Keyboard className="h-4 w-4" />
              Atalhos (2D / 3D / Mobile)
            </button>
          </div>

          {activeTab === 'docs' && (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar dúvida, botão ou recurso..."
                className="w-full rounded-lg border border-white/10 bg-[#1c202a] py-1.5 pl-8 pr-7 text-xs text-white placeholder-slate-500 outline-none focus:border-[#4f8ff7]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-white"
                  aria-label="Limpar busca"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {activeTab === 'docs' && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#151820] px-5 py-2">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCatFilter(cat.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  catFilter === cat.id
                    ? 'border border-[#38bdf8]/50 bg-[#4f8ff7]/20 text-[#38bdf8]'
                    : 'border border-white/10 bg-[#1e222c] text-slate-300 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-8">
          {activeTab === 'docs' ? (
            filteredDocs.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#1e222c] p-6 text-center text-sm text-slate-400">
                Nenhum tópico encontrado para "{searchQuery}". Limpe a busca ou troque o filtro acima.
              </div>
            ) : (
              filteredDocs.map((section) => (
                <section
                  key={section.id}
                  className="space-y-4 border-b border-white/10 pb-7 last:border-b-0"
                >
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {section.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">{section.subtitle}</p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    {section.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-white/10 bg-[#1e222c] p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-100">
                            {item.heading}
                          </h4>
                          {item.badge && (
                            <span className="text-[11px] font-medium text-[#38bdf8] whitespace-nowrap shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {item.body && (
                          <p className="text-xs leading-relaxed text-slate-300">
                            {item.body}
                          </p>
                        )}
                        {item.bullets && (
                          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                            {item.bullets.map((b, bi) => (
                              <li key={bi} className="flex gap-2">
                                <span className="text-[#4f8ff7]">•</span>
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#1e222c] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Keyboard className="h-4 w-4 text-[#4f8ff7]" />
                  Estúdio 2D Anime & Mangá HQ
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    ['B', 'Pincel / Lápis / G-Pen / Krita ativo'],
                    ['V', 'Vetor Texturizado (herda Lápis/Carvão/Krita)'],
                    ['E', 'Alternar Borracha ↔ Último Pincel (estilo Krita)'],
                    ['L / G / S', 'Linha Reta / Balde (2D) ou Quadros / Retícula (Mangá)'],
                    ['K', 'Rig Cut-Out 2D (2D) / Faca Livre (Mangá)'],
                    ['I / M / N', 'Conta-gotas / Seleção Retangular / Novo Quadro (N)'],
                    ['X / O / H ou Tab', 'Simetria X / Onion Skin / Tela Limpa (H ou Tab)'],
                    ['+ / - / F / 5', 'Zoom + / - / Ajustar (F) / Zerar Rotação (5)'],
                    ['R / Shift+R', 'Girar Folha +15° / -15°'],
                    ['[ / ]', 'Diminuir / Aumentar tamanho do pincel'],
                    ['Delete / Esc', 'Limpar seleção / excluir item / cancelar ação'],
                    ['Ctrl + D', 'Duplicar quadro atual (2D)'],
                    ['Ctrl + S / Ctrl+Shift+S', 'Salvar rápido local (Cache) / Baixar .kuroi.json'],
                    ['Ctrl + Z / Ctrl + Y', 'Desfazer / Refazer (Raster, Vetor, Cut-Out, Mangá)'],
                    ['← / → e Enter', 'Navegar quadros e Play/Pause (2D)'],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between border-b border-white/5 pb-1.5"
                    >
                      <span className="text-slate-300">{desc}</span>
                      <kbd className="font-mono-num rounded border border-white/15 bg-[#12141a] px-2 py-0.5 text-[11px] text-[#38bdf8]">
                        {k}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-5">
                <div className="rounded-lg border border-white/10 bg-[#1e222c] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Keyboard className="h-4 w-4 text-[#4f8ff7]" />
                    Estúdio 3D: Posar .GLB Universal, VFX & Timeline
                  </div>
                  <div className="space-y-2 text-xs">
                    {[
                      ['Ctrl + Z / Ctrl + Y', 'Desfazer / Refazer Pose (.GLB/Guia) e Transformações'],
                      ['G / R / S (Blender)', 'Puxar IK ou Mover / Girar / Local↔Global (Posar) ou Escala (Montar/VFX)'],
                      ['Tab / M / A', 'Posar↔Montar / Espelhar Pose (E↔D) / Zerar Pose'],
                      ['I / Shift+D / Del', 'Gravar Keyframe / Duplicar Pose +4q / Remover Keyframe'],
                      ['← → / Espaço', 'Frame Anterior-Próximo / Play-Pause Animação 3D'],
                      ['1 / 3 / 7 / 0 / F ou .', 'Frente (Shift+1 Costas) / Lado / Topo / 3-4 / Enquadrar'],
                      ['H', 'Ocultar ou mostrar gizmos e esferas de osso'],
                    ].map(([k, desc]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between border-b border-white/5 pb-1.5"
                      >
                        <span className="text-slate-300">{desc}</span>
                        <kbd className="font-mono-num rounded border border-white/15 bg-[#12141a] px-2 py-0.5 text-[11px] text-[#38bdf8]">
                          {k}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#1e222c] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Smartphone className="h-4 w-4 text-[#38bdf8]" />
                    Gestos Touch, Celular, Modo Leve & Uso Offline
                  </div>
                  <div className="space-y-2 text-xs text-slate-300">
                    <p>
                      • <strong className="text-white">Pinça & Toque 2 Dedos (2D e Mangá):</strong> Zoom, mover folha e desfazer rápido com toque duplo simultâneo.
                    </p>
                    <p>
                      • <strong className="text-white">HUD Flutuante Mobile (2D, Mangá & 3D):</strong> Botões de polegar (Desfazer/Refazer, Zoom +/−/Fit, Pincel −/+, IK/FK/Pesos, Key, Mover/Girar/Escala e vistas 1F/3L/7T/3-4) funcionam sem teclado.
                    </p>
                    <p>
                      • <strong className="text-white">Modo Leve + Cache Offline (PWA):</strong> Ative "Modo Leve" no topo para poupar GPU/RAM em PCs fracos e celulares; o projeto salva automaticamente no navegador e pode ser fixado como atalho sem instalar nada.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
