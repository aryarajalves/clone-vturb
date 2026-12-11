import type { DocTopic } from './types'

export const DOCS_TOPICS_CORE: DocTopic[] = [
  {
    id: 'primeiros-passos',
    title: 'Primeiros Passos & Criação de Vídeos',
    subtitle: 'Como adicionar seu primeiro vídeo em Meus vídeos e configurar a capa',
    category: 'Comece Aqui',
    iconName: 'PlayCircle',
    badge: 'Essencial',
    summary: 'Aprenda a subir vídeos em MP4/WebM ou informar uma URL externa de CDN e configurar uma capa (thumbnail) de alta conversão.',
    image: '/help-screenshots/primeiros-passos.png',
    imageCaption: 'Tela Meus vídeos: lista paginada com seus vídeos, quantidade de plays, seleção em massa e botão "+ Novo Vídeo".',
    secondaryImage: '/help-screenshots/video-create.png',
    secondaryImageCaption: 'Tela de criação de vídeo: envie o arquivo MP4 do seu computador ou informe a URL direta da mídia.',
    steps: [
      {
        stepNumber: 1,
        title: 'Clique em "+ Novo Vídeo" em Meus vídeos',
        description: 'Na tela principal "Meus vídeos", clique no botão vermelho "+ Novo Vídeo" no canto superior direito para abrir a criação de vídeo.',
      },
      {
        stepNumber: 2,
        title: 'Envie o arquivo ou cole a URL da mídia',
        description: 'Você pode fazer upload direto de um arquivo MP4/WebM ou informar o link direto de uma CDN/armazenamento.',
        detail: 'Recomendamos vídeos em MP4 (H.264) para carregamento rápido e compatibilidade em 100% dos navegadores desktop e mobile.',
      },
      {
        stepNumber: 3,
        title: 'Defina o Título e a Capa (Thumbnail)',
        description: 'Escolha um nome fácil de identificar e adicione uma imagem de capa em 16:9 (horizontal) ou 9:16 (vertical).',
        detail: 'Uma boa capa aumenta significativamente a taxa de clique (Play Rate) antes do início do vídeo.',
      },
      {
        stepNumber: 4,
        title: 'Crie e personalize no editor',
        description: 'Após salvar, clique em "Editar" no vídeo criado para acessar todas as abas de configuração, controles, pixels, segurança e métricas.',
      },
    ],
    tips: [
      {
        type: 'tip',
        title: 'Dica de Desempenho',
        message: 'Para VSLs longas (acima de 15 minutos), mantenha o arquivo bem comprimido em H.264 para iniciar instantaneamente mesmo em conexões 4G.',
      },
    ],
  },
  {
    id: 'configuracoes-cta',
    title: 'Configurações do Vídeo & Botão de CTA',
    subtitle: 'Troque mídia, ajuste aparência básica e configure o botão de compra dentro do player',
    category: 'Configuração',
    iconName: 'Sliders',
    badge: 'Conversão',
    summary: 'Na aba Configurações você gerencia os dados do vídeo em 3 sub-abas: Mídia & Vídeo, Aparência do Player e Botão de CTA & Pitch.',
    image: '/help-screenshots/configuracoes-cta.png',
    imageCaption: 'Sub-aba Botão de CTA & Pitch: ative o botão de conversão, arraste o slider de 00:00 até a duração do vídeo e veja a prévia ao vivo.',
    steps: [
      {
        stepNumber: 1,
        title: 'Abra a aba "Configurações" do vídeo',
        description: 'Dentro do editor do vídeo, selecione "Configurações" na barra lateral esquerda para acessar as 3 sub-abas: Mídia & Vídeo, Aparência do Player e Botão de CTA & Pitch.',
      },
      {
        stepNumber: 2,
        title: 'Ative o Botão de Chamada para Ação (CTA)',
        description: 'Na sub-aba "Botão de CTA & Pitch", marque "CTA Ativado" para exibir um botão clicável diretamente sobre o player no momento da oferta.',
      },
      {
        stepNumber: 3,
        title: 'Escolha o tempo usando o Slider de Delay',
        description: 'Arraste o controle deslizante entre 00:00 (início) e a duração total do vídeo para definir o segundo exato em que o botão deve aparecer.',
      },
      {
        stepNumber: 4,
        title: 'Defina o texto, link de destino e salve',
        description: 'Informe o texto do botão (ex.: "Quero Garantir Minha Vaga") e o link do checkout ou WhatsApp, confira a prévia e clique em "Salvar Configurações".',
      },
    ],
    tips: [
      {
        type: 'info',
        title: 'CTA no Player vs Conteúdo Oculto na Página',
        message: 'O Botão de CTA aparece dentro do próprio player de vídeo. Se quiser revelar seções inteiras da sua página externa (preço, bônus, checkout), use também a aba "Conteúdo Oculto".',
      },
    ],
  },
  {
    id: 'estilizacao-player',
    title: 'Estilização & Capítulos do Player',
    subtitle: 'Personalize cores, cantos arredondados, proporção 16:9/9:16, controles e capítulos',
    category: 'Design & Visual',
    iconName: 'Palette',
    badge: 'Customização',
    summary: 'Adapte o visual do player à identidade da sua marca com cor primária, border-radius, controles individuais, proporção e marcadores de capítulos.',
    image: '/help-screenshots/estilizacao-player.png',
    imageCaption: 'Aba Estilização: escolha cor primária, formato 16:9 ou 9:16, arredondamento, controles visíveis e capítulos com prévia em tempo real.',
    steps: [
      {
        stepNumber: 1,
        title: 'Abra a aba "Estilização" no menu lateral do vídeo',
        description: 'Clique em "Estilização" para abrir o painel visual com prévia ao vivo do player.',
      },
      {
        stepNumber: 2,
        title: 'Defina cor primária, proporção e bordas',
        description: 'Escolha a cor de destaque do player, alterne entre Widescreen (16:9) ou Vertical (9:16) e ajuste os cantos arredondados (border-radius).',
      },
      {
        stepNumber: 3,
        title: 'Controle quais botões ficam visíveis',
        description: 'Ligue ou desligue individualmente barra de progresso, avançar/voltar 10s, volume, tempo restante, controle de velocidade e tela cheia.',
      },
      {
        stepNumber: 4,
        title: 'Adicione Capítulos na barra de progresso (opcional)',
        description: 'Ative os Capítulos para dividir a barra do vídeo em seções nomeadas (ex.: 00:00 Introdução, 05:00 Oferta) e clique em salvar.',
      },
    ],
    tips: [
      {
        type: 'tip',
        title: 'Conversão em Mobile',
        message: 'Para tráfego vindo de Reels, Stories ou TikTok, o formato vertical 9:16 ocupa melhor a tela do celular e aumenta a retenção.',
      },
    ],
  },
  {
    id: 'modo-turbo',
    title: 'Modo Turbo (Aceleração Inteligente)',
    subtitle: 'Acelere a VSL de forma sutil para aumentar retenção sem distorcer o tom da voz',
    category: 'Mecânicas de Conversão',
    iconName: 'Zap',
    badge: 'Alta Conversão',
    summary: 'Ative a reprodução acelerada padrão (ex.: 1.1x a 1.5x) para entregar sua mensagem com mais ritmo e aumentar quem chega até a oferta.',
    image: '/help-screenshots/modo-turbo.png',
    imageCaption: 'Controles → Turbo: ative o Modo Turbo e selecione a velocidade padrão sincronizada automaticamente com o player.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse "Controles" → "Turbo"',
        description: 'Na barra lateral do vídeo, expanda "Controles" e clique em "Turbo".',
      },
      {
        stepNumber: 2,
        title: 'Ative a chave do Modo Turbo',
        description: 'Ligue o switch principal. O indicador na barra lateral mudará de "Off" para "On".',
      },
      {
        stepNumber: 3,
        title: 'Escolha a velocidade desejada',
        description: 'Selecione a taxa de velocidade ideal (como 1.1x, 1.25x ou 1.5x). O controle de velocidade do player já abre sincronizado nessa taxa.',
        detail: 'Os navegadores modernos preservam o tom vocal natural (sem efeito "voz fina") em velocidades leves.',
      },
      {
        stepNumber: 4,
        title: 'Salve as configurações',
        description: 'Clique em salvar. A nova velocidade passa a valer imediatamente no vídeo incorporado no seu site.',
      },
    ],
    tips: [
      {
        type: 'info',
        title: 'Velocidade recomendada para VSL',
        message: 'Velocidades entre 1.10x e 1.20x costumam aumentar a retenção até o pitch sem que o visitante perceba que o vídeo está acelerado.',
      },
    ],
  },
  {
    id: 'smart-autoplay',
    title: 'Smart Autoplay & Autoplay Direto',
    subtitle: 'Inicie o vídeo automaticamente mesmo com as restrições de áudio dos navegadores',
    category: 'Mecânicas de Conversão',
    iconName: 'Volume2',
    badge: 'Essencial',
    summary: 'Escolha entre iniciar o vídeo mutado com uma chamada chamativa ("Clique para ouvir") ou tentar reprodução direta com áudio e banner de desbloqueio.',
    image: '/help-screenshots/smart-autoplay.png',
    imageCaption: 'Controles → Smart Autoplay: configure o modo de início automático, texto da chamada, cores e reinício ao desmutar.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse "Controles" → "Smart Autoplay"',
        description: 'No menu lateral do vídeo, abra "Controles" e selecione "Smart Autoplay".',
      },
      {
        stepNumber: 2,
        title: 'Ative e escolha o modo de funcionamento',
        description: 'Use "Smart Autoplay" (inicia mudo com overlay personalizável de ativar som) ou "Autoplay Direto" (tenta iniciar com som e exibe banner de desbloqueio caso o navegador bloqueie).',
      },
      {
        stepNumber: 3,
        title: 'Personalize texto, cor e reinício do vídeo',
        description: 'Edite o texto do botão (ex.: "CLIQUE PARA OUVIR"), a cor de destaque e escolha se o vídeo deve voltar para 00:00 assim que o visitante ativar o áudio.',
      },
      {
        stepNumber: 4,
        title: 'Salve as alterações',
        description: 'Clique em salvar para aplicar imediatamente na sua página de vendas.',
      },
    ],
    tips: [
      {
        type: 'warning',
        title: 'Política de Áudio dos Navegadores',
        message: 'Chrome e Safari bloqueiam autoplay com som antes da primeira interação do usuário. O Smart Autoplay garante que o vídeo comece rodando na hora e chame atenção para o clique.',
      },
    ],
  },
  {
    id: 'pitch-delay-cta',
    title: 'Conteúdo Oculto (Pitch Delay)',
    subtitle: 'Esconda blocos específicos da sua página de vendas e revele-os no segundo exato do pitch',
    category: 'Mecânicas de Conversão',
    iconName: 'Clock',
    badge: 'Vendas',
    summary: 'Mantenha botões de compra, preços e bônus ocultos até o momento da oferta, enquanto o restante da página continua visível desde o início.',
    image: '/help-screenshots/pitch-delay-cta.png',
    imageCaption: 'Controles → Conteúdo Oculto: slider de 00:00 até a duração do vídeo, seletor CSS (.delay-pitch), auto-scroll e persistência.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse "Controles" → "Conteúdo Oculto"',
        description: 'Na barra lateral do vídeo, clique em "Controles" e selecione "Conteúdo Oculto", depois ative o switch principal.',
      },
      {
        stepNumber: 2,
        title: 'Defina o momento da oferta no Slider',
        description: 'Arraste o slider entre 00:00 e a duração total do vídeo para escolher o segundo exato em que a oferta será liberada.',
      },
      {
        stepNumber: 3,
        title: 'Marque apenas o que deseja esconder com a classe CSS',
        description: 'Por padrão, toda a sua página fica visível. Adicione a classe delay-pitch (ou o seletor configurado) somente nas seções/botões que devem esperar o pitch.',
        detail: 'Dica: agrupe preço, botão de compra, bônus e garantia dentro de uma única seção pai e aplique delay-pitch apenas nela.',
      },
      {
        stepNumber: 4,
        title: 'Configure Auto-Scroll e Persistência',
        description: 'Ative o Auto-Scroll para rolar até a oferta quando ela aparecer e a Persistência para que visitantes que recarreguem a página já vejam a oferta liberada.',
      },
    ],
    codeExample: {
      language: 'html',
      code: '<style>\n  .delay-pitch { display: none; }\n</style>\n\n<section class="delay-pitch">\n  <a href="https://seulinkdecheckout.com" class="btn-comprar">\n    QUERO GARANTIR MINHA VAGA AGORA!\n  </a>\n</section>',
      caption: 'Apenas elementos com a classe .delay-pitch começam ocultos — todo o restante da página permanece visível.',
    },
    tips: [
      {
        type: 'tip',
        title: 'Sincronização Automática com o Embedding',
        message: 'O código da aba Embedding já escuta o aviso do player automaticamente. Sempre que você mudar o tempo no slider aqui, seu site atualiza na hora sem precisar trocar o código.',
      },
    ],
  },
]
