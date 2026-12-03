export type DocCategory = 'geral' | '3d' | 'vfx' | '2d' | 'manga' | 'godot';

export interface DocSection {
  id: string;
  category?: DocCategory;
  title: string;
  subtitle: string;
  items: {
    heading: string;
    badge?: string;
    body?: string;
    bullets?: string[];
  }[];
}

export const STUDIO_DOCS: DocSection[] = [
  {
    id: 'fluxo_mestre',
    category: 'geral',
    title: '01. Comece Aqui: Pipeline Honesto Blender → Kuroi Studio → Godot 4',
    subtitle:
      'Cada ferramenta fazendo o que faz melhor: o Blender cuida de malha, pintura de pesos/dobras e texturas; o Kuroi Studio cuida da animação rápida, posing 3D universal, 2D Anime, Mangá HQ e VFX híbrido.',
    items: [
      {
        heading: 'O Fluxo Ideal em 4 Passos',
        badge: 'Pipeline Principal',
        body: 'Sem perder horas lutando contra sistemas frágeis de peso ou textura no navegador:',
        bullets: [
          'Passo 1 (No Blender): Modele, pinte as texturas e configure seu esqueleto + pintura de pesos (incluindo dobras de roupa). Se precisar ajustar peso/dobra depois, basta corrigir lá e reimportar o .GLB.',
          'Passo 2 (Aba 1 e 2 · Modelo .GLB & Posar): Traga qualquer .GLB (Rigify, VRM, Mixamo ou ossos customizados) para o Controlador Universal de Ossos com clique direto nas esferas, espaço Local/Global, Arco de Coluna e Presets de Mãos.',
          'Passo 3 (Aba 3 e 4 · Visual, Ref. 3D & VFX 2D+3D): Use Cel-Shading + Contorno Anime, carregue Folha de Referência 3D (da Net, arquivo ou vinda quadro a quadro do 2D) e combine efeitos 2D desenhados com 3D.',
          'Passo 4 (Timeline & Exportação): Ative Onion Skin 3D (Anterior e Posterior 0–5), selecione um Trecho de Quadros, exporte poses limpas para 2D/Mangá ou baixe o pacote pronto para Godot 4 (.GLB + .GD).',
        ],
      },
      {
        heading: 'Salvamento Instantâneo vs Arquivo (.kuroi.json)',
        badge: 'Ctrl+S / Ctrl+Shift+S',
        bullets: [
          'Ctrl+S (Rápido): Salva na hora no cache local (IndexedDB) sem abrir janela de download — ideal durante o trabalho contínuo.',
          'Ctrl+Shift+S ou botão "Salvar": Salva localmente E baixa o arquivo completo .kuroi.json com todos os .GLB, keyframes 3D, quadros 2D, pincéis customizados e páginas de mangá.',
          'Modo Leve (Topo): Reduz resolução e sombras em PCs fracos ou celulares sem alterar os arquivos exportados.',
        ],
      },
    ],
  },
  {
    id: 'studio3d_rig',
    category: '3d',
    title: '02. Estúdio 3D: Controlador Universal .GLB, Onion Skin & Folha de Referência',
    subtitle:
      'Compatível com qualquer hierarquia de ossos exportada do Blender (Rigify, VRM, Mixamo, robôs, criaturas ou armaduras próprias).',
    items: [
      {
        heading: 'Posing Universal em Qualquer .GLB + Controles de Personagem',
        badge: 'Rig Universal',
        bullets: [
          'HUD de Pose Flutuante: Botões sempre visíveis na tela para Girar (R), Puxar IK (G) — que dobra o braço/perna até o alvo sem nunca arrancar ou esticar o membro — e Mover Raiz (translada apenas o quadril/raiz), além de Local/Global, Espelhar (M) e Zerar.',
          'Clique Direto & Lista Espacial: Clique nas esferas azuis sobre o modelo ou filtre por Cabeça, Tronco, Braço E/D, Perna E/D e Extras (funciona inclusive em esqueletos com nomes codificados/japoneses).',
          'Limites Anatômicos + Arco de Coluna + Dedos: Impede torções impossíveis em joelhos/pescoço, curva toda a coluna em conjunto e fecha/abre dedos (Aberta, Relaxada, Punho, Apontar).',
          'Acessórios Rígidos em Osso: Prenda espadas, escudos ou outro .GLB diretamente em qualquer osso do .GLB ou do Boneco Guia sem deformar a malha.',
        ],
      },
      {
        heading: 'Listas de Animação (Clipes), Onion Skin & Ponte 3D ↔ 2D',
        badge: 'Animação 3D',
        bullets: [
          'Listas de Animação: Crie, renomeie, duplique e alterne entre vários clipes no mesmo projeto (Idle, Corrida, Golpe), salvos no .kuroi.json e exportados juntos para o Godot 4.',
          'Onion Skin Independente & + Interpolar: Ligue 0–5 quadros Anteriores (ciano) e Posteriores (verde) e gere quadros intermediários (+1q/+2q/+4q) também em .GLB.',
          'Ponte Bidirecional 3D ↔ 2D: Use "Ref → 3D" no 2D para trazer sua animação como folha guia atrás do 3D, ou "Seq. 3D → 2D" no 3D para mandar a sequência posada direto para a Mesa de Luz sincronizada do 2D.',
        ],
      },
    ],
  },
  {
    id: 'studio3d_vfx',
    category: 'vfx',
    title: '03. Estúdio 3D · VFX 2D + 3D & LookDev Anime',
    subtitle:
      'Junte efeitos desenhados à mão no Estúdio 2D com malhas e partículas 3D, presos a qualquer osso ou soltos no cenário.',
    items: [
      {
        heading: 'Juntar Animação 2D + 3D para Criar VFX',
        badge: 'VFX Híbrido',
        bullets: [
          'No Estúdio 2D, use "VFX → 3D" para mandar seus traços ou sequência animada em fundo transparente como Plano, Cruz 3D volumétrica ou Arco Curvado.',
          'Combine com presets 3D (Corte Anime, Espadão Caindo, Runa AoE, Raios Mangá, Anel de Impacto, Aura) ou carregue um .GLB como efeito/projétil.',
          'Prenda o VFX diretamente em qualquer osso (mão do personagem .GLB ou arma) e clique em "▶ Testar Golpe" para calibrar timing, cor e escala.',
        ],
      },
      {
        heading: 'Cel-Shading & Contorno Seguro para Transparência',
        badge: 'Visual Anime',
        bullets: [
          'Toon (2 ou 3 degraus) e Luz Dramática Mangá deixam o modelo pronto para renderização anime ou referência de desenho.',
          'Contorno (Outline) preserva cartões com alpha/transparência (cabelos e cílios feitos no Blender) sem criar blocos pretos.',
        ],
      },
    ],
  },
  {
    id: 'studio2d_anime',
    category: '2d',
    title: '04. Estúdio 2D Anime (Memória de Pincel, Pontas Agulha, Onion & Trecho)',
    subtitle:
      'Desenho e animação quadro a quadro com captura instantânea de traços/retículas, pontas ultra-finas e ponte dupla (VFX e Referência) para o 3D.',
    items: [
      {
        heading: 'Memória de Pincéis/Retículas & Pontas Ultra-Finas (Agulha)',
        badge: 'Pincéis & Vetor',
        bullets: [
          'Transformar Traço em Pincel/Retícula: Desenhe qualquer forma, textura ou retícula (ou selecione com M) e clique em "Capturar Traço/Seleção" — ela entra na sua memória de pontas para usar tanto no Pincel Raster quanto no Vetor!',
          'Pontas Finíssimas: Ajuste os sliders "Nitidez da Ponta" e "Afinamento Mínimo" para atingir traços agulha de nanquim/sketch com controle cirúrgico.',
          'Krita (.kpp/.bundle), .ABR/.GBR e Presets: Todos continuam editáveis e podem ser herdados pelo Pincel Vetor Livre.',
        ],
      },
      {
        heading: 'Onion Skin Anterior/Posterior & Seleção de Trecho',
        badge: 'Timeline 2D',
        bullets: [
          'Contagem Independente (0–5): Ative quadros Posteriores (verdes) mesmo quando ainda não houver nenhum quadro Anterior — ótimo para animação pose-to-pose reversa.',
          'Seletor de Trecho: Defina o intervalo (mínimo Último + Atual) para loop de reprodução ou envio direto ao VFX/Referência 3D e exportação.',
        ],
      },
    ],
  },
  {
    id: 'studio_manga',
    category: 'manga',
    title: '05. Estúdio de Mangá HQ (DPI Real, Proporção, Captura & Undo Completo)',
    subtitle:
      'Páginas B4, Tankōbon, A4 e Webtoon com resolução real de impressão (150/300/600 DPI) e histórico completo de desfazer.',
    items: [
      {
        heading: 'DPI Real Sem Distorção & Histórico Unificado',
        badge: 'Print Ready',
        bullets: [
          'Ao alternar entre 150, 300 e 600 DPI (ou mudar de B4 para A4/Tankōbon), o buffer real da página, quadros, canaletas e vetores são reescalados proporcionalmente sem quebrar posições.',
          'Ctrl+Z / Ctrl+Y agora cobrem pinceladas, vetores, cortes de quadro com faca, balões, formatos de página e camadas com alinhamento exato para .PSD e .ORA.',
          'Os mesmos pincéis capturados na memória, retículas e controle de pontas finas do Estúdio 2D também funcionam no Mangá.',
        ],
      },
    ],
  },
  {
    id: 'export_e_godot',
    category: 'godot',
    title: '06. Exportação: Godot 4, .GLB, .PSD/.ORA & Render para 2D/Mangá',
    subtitle:
      'Leve suas animações 3D (inclusive de esqueletos vindos do Blender), VFX e páginas 2D direto para seu jogo ou publicação.',
    items: [
      {
        heading: 'Godot 4 & Formatos Universais',
        badge: 'Jogos & Arte',
        bullets: [
          'Pacote Godot 4: Baixa o personagem .GLB com os keyframes animados na Timeline (incluindo ossos .GLB do Blender e Trecho selecionado), manifesto JSON e script KuroiModular3D.gd.',
          'Prefab Skill VFX Godot 4: Baixa o efeito 3D/2D + script KuroiSkillVFX.gd para instanciar ataques no jogo.',
          'Exports Gerais: .GLB, .glTF, .OBJ, Render PNG limpo para Mesa de Luz 2D / Camada 2D / Mangá, além de .PSD (camadas reais + DPI), .ORA, PNG e Vídeo .WebM.',
        ],
      },
    ],
  },
];
