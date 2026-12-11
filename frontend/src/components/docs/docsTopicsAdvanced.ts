import type { DocTopic } from './types'

export const DOCS_TOPICS_ADVANCED: DocTopic[] = [
  {
    id: 'player-flutuante',
    title: 'Player Flutuante (Picture-in-Picture)',
    subtitle: 'Mantenha o vídeo visível no canto da tela enquanto o visitante rola a página',
    category: 'Mecânicas de Conversão',
    iconName: 'Tv',
    badge: 'Engajamento',
    summary: 'Quando o visitante desce a página além do vídeo, o player vira um mini-player flutuante no canto escolhido para não perder a atenção.',
    image: '/help-screenshots/player-flutuante.png',
    imageCaption: 'Controles → Player Flutuante: escolha a posição na tela, largura do mini-player e se o visitante pode fechá-lo.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse "Controles" → "Player Flutuante"',
        description: 'No editor do vídeo, expanda "Controles" e selecione "Player Flutuante".',
      },
      {
        stepNumber: 2,
        title: 'Ative o Player Flutuante',
        description: 'Ligue o switch para habilitar o modo Picture-in-Picture automático ao rolar a página.',
      },
      {
        stepNumber: 3,
        title: 'Defina posição e largura',
        description: 'Escolha em qual canto o mini-player vai flutuar (ex.: inferior direito) e a largura em pixels (padrão 320px).',
      },
      {
        stepNumber: 4,
        title: 'Configure o botão de fechar e salve',
        description: 'Decida se o visitante poderá fechar o mini-player clicando no botão "X" e salve as configurações.',
      },
    ],
  },
  {
    id: 'pixels-rastreamento',
    title: 'Pixels & Rastreamento de Eventos',
    subtitle: 'Dispare eventos automáticos para Meta/Facebook Pixel, Google Analytics 4 e TikTok Pixel',
    category: 'Analytics & Vendas',
    iconName: 'Target',
    badge: 'Novo',
    summary: 'Envie eventos de engajamento da sua VSL (Pitch atingido, 25%, 50%, 75% e 100% assistidos) direto para suas plataformas de anúncio.',
    image: '/help-screenshots/pixels-rastreamento.png',
    imageCaption: 'Aba Pixels & Rastreamento: configure IDs do Facebook Pixel, Google Analytics 4 (GA4) e TikTok Pixel.',
    steps: [
      {
        stepNumber: 1,
        title: 'Abra "Pixels & Rastreamento" na barra lateral do vídeo',
        description: 'Clique em "Pixels & Rastreamento" e ative o switch principal para liberar os campos de integração.',
      },
      {
        stepNumber: 2,
        title: 'Informe seus IDs de rastreamento',
        description: 'Preencha o Pixel ID do Facebook/Meta, o Measurement ID do Google Analytics 4 (ex.: G-XXXXXXXXXX) e/ou o ID do TikTok Pixel.',
      },
      {
        stepNumber: 3,
        title: 'Disparo automático nos marcos do vídeo',
        description: 'Conforme o visitante assiste à VSL, o player envia automaticamente os eventos de pitch, 25%, 50%, 75% e 100% para a página.',
      },
      {
        stepNumber: 4,
        title: 'Salve e crie públicos personalizados',
        description: 'Clique em salvar. Use esses eventos no gerenciador de anúncios para fazer remarketing para quem chegou até o pitch ou assistiu mais de 50% do vídeo.',
      },
    ],
    tips: [
      {
        type: 'tip',
        title: 'Remarketing de Alta Conversão',
        message: 'Criar um público de remarketing para quem disparou o evento de "pitch" ou "75%" costuma gerar o menor custo por compra das campanhas.',
      },
    ],
  },
  {
    id: 'seguranca-dominios',
    title: 'Segurança & Domínios (Anti-Pirataria)',
    subtitle: 'Restrinja em quais sites seu vídeo pode rodar e bloqueie downloads não autorizados',
    category: 'Proteção',
    iconName: 'Shield',
    badge: 'Segurança',
    summary: 'Evite que terceiros copiem o embed da sua VSL para outros sites usando whitelist de domínios autorizados e proteção Anti-Download.',
    image: '/help-screenshots/seguranca-dominios.png',
    imageCaption: 'Aba Segurança & Domínios: adicione os domínios autorizados e mantenha o bloqueio de download/clique direito ativo.',
    steps: [
      {
        stepNumber: 1,
        title: 'Abra "Segurança & Domínios" na barra lateral do vídeo',
        description: 'Selecione "Segurança & Domínios" no editor do vídeo e ative a chave de proteção.',
      },
      {
        stepNumber: 2,
        title: 'Adicione seus domínios autorizados',
        description: 'Digite cada domínio onde a VSL pode ser reproduzida (ex.: seusite.com.br, oferta.seusite.com.br) e clique para adicionar à lista.',
        detail: 'Se alguém tentar incorporar o vídeo em qualquer outro domínio fora da lista, o player exibirá automaticamente a tela "Reprodução Não Autorizada" sem carregar o vídeo.',
      },
      {
        stepNumber: 3,
        title: 'Mantenha a Proteção Anti-Download ativada',
        description: 'O recurso Anti-Download desabilita o botão de download nativo do navegador e bloqueia o menu de clique direito sobre o player.',
      },
      {
        stepNumber: 4,
        title: 'Salve as configurações',
        description: 'Clique em salvar. As regras de domínio entram em vigor instantaneamente.',
      },
    ],
    tips: [
      {
        type: 'warning',
        title: 'Atenção ao testar em subdomínios',
        message: 'Lembre-se de incluir todos os domínios e subdomínios reais onde a página será publicada (ex.: www.seusite.com e seusite.com) para não bloquear sua própria página.',
      },
    ],
  },
  {
    id: 'incorporacao-embed',
    title: 'Como Incorporar no seu Site (Embedding)',
    subtitle: 'Copie o código uma única vez e cole no Elementor, WordPress, HTML ou qualquer construtor',
    category: 'Instalação & Integração',
    iconName: 'Code',
    badge: 'Instalação',
    summary: 'Gere o código de incorporação completo com suporte automático a Conteúdo Oculto, Player Flutuante e Pixels sem precisar mexer no código depois.',
    image: '/help-screenshots/incorporacao-embed.png',
    imageCaption: 'Aba Embedding: escolha o tamanho do player, visualize a prévia e copie o código pronto para colar no seu site.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse a aba "Embedding" no menu lateral do vídeo',
        description: 'Dentro do editor do vídeo, clique em "Embedding" na barra lateral esquerda.',
      },
      {
        stepNumber: 2,
        title: 'Ajuste a largura e o comportamento responsivo',
        description: 'Escolha entre 100% responsivo ou uma largura fixa (ex.: 640px, 800px, 960px) de acordo com o layout da sua página de vendas.',
      },
      {
        stepNumber: 3,
        title: 'Copie o código completo',
        description: 'Clique no botão de copiar para obter o bloco contendo o <iframe> do player e o <script> inteligente de comunicação com a página.',
      },
      {
        stepNumber: 4,
        title: 'Cole no bloco HTML da sua página',
        description: 'No Elementor, WordPress, ClickFunnels ou página HTML, adicione um bloco "HTML Personalizado" e cole o código copiado.',
      },
    ],
    tips: [
      {
        type: 'info',
        title: 'Cole uma única vez',
        message: 'Você não precisa copiar o código novamente ao alterar cores, Modo Turbo, Smart Autoplay, Conteúdo Oculto ou Pixels — o player sincroniza tudo automaticamente.',
      },
    ],
  },
  {
    id: 'metricas-leads',
    title: 'Métricas, Retenção & Contatos (Leads)',
    subtitle: 'Acompanhe curva de retenção por período, partes da VSL e lista paginada de leads',
    category: 'Analytics & Vendas',
    iconName: 'BarChart2',
    badge: 'Analytics',
    summary: 'Analise visualizações, plays únicos, Play Rate, retenção segundo a segundo e veja exatamente quais leads assistiram até a oferta.',
    image: '/help-screenshots/metricas-leads.png',
    imageCaption: 'Aba Métricas: filtros de período, indicadores de conversão, curva de retenção e acompanhamento de contatos/leads.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse a aba "Métricas" do vídeo',
        description: 'No menu lateral do vídeo, clique em "Métricas" para abrir o painel de desempenho.',
      },
      {
        stepNumber: 2,
        title: 'Filtre por período e analise os indicadores',
        description: 'Alterne o filtro de período (Hoje, 7 dias, 30 dias ou Todo o período) para comparar Impressões, Plays Únicos, Play Rate, Retenção no Pitch e Cliques no CTA.',
      },
      {
        stepNumber: 3,
        title: 'Inspecione a Curva de Retenção e Partes da VSL',
        description: 'Passe o mouse sobre o gráfico de retenção para identificar onde os visitantes abandonam o vídeo e configure Partes da VSL para medir cada bloco do roteiro.',
      },
      {
        stepNumber: 4,
        title: 'Acompanhe os Leads capturados',
        description: 'Ao passar parâmetros na URL do embed (?name=...&phone=...&lead_id=...) ou via integração, o SmartVSL registra nome, telefone, tempo assistido, % máximo e se o lead chegou na oferta.',
      },
    ],
    tips: [
      {
        type: 'tip',
        title: 'Recuperação de vendas no 1 a 1',
        message: 'Use a lista de leads que chegaram na oferta para acionar sua equipe de atendimento no WhatsApp e recuperar vendas indecisas.',
      },
    ],
  },
  {
    id: 'gestao-usuarios',
    title: 'Gestão de Usuários & Equipe',
    subtitle: 'Crie usuários diretamente na plataforma, envie convites e gerencie acessos com paginação',
    category: 'Administração',
    iconName: 'Users',
    badge: 'Equipe',
    summary: 'Adicione membros da equipe manualmente (sem precisar confirmar e-mail) ou por link de convite, com paginação real e exclusão em massa.',
    image: '/help-screenshots/gestao-usuarios.png',
    imageCaption: 'Gestão de Usuário: botões "Criar Usuário" e "Criar Convite", abas paginadas e seleção em massa de todas as páginas.',
    steps: [
      {
        stepNumber: 1,
        title: 'Acesse "Gestão de Usuário" na barra lateral',
        description: 'Clique em "Gestão de Usuário" na seção Segurança & Acesso (disponível para Administradores).',
      },
      {
        stepNumber: 2,
        title: 'Crie um usuário diretamente em "Criar Usuário"',
        description: 'Clique no botão "Criar Usuário" (à esquerda de "Criar Convite"), informe Nome, E-mail, Telefone (opcional) e uma senha forte com no mínimo 12 caracteres (maiúscula, minúscula, número e caractere especial).',
        detail: 'A conta é criada imediatamente, sem necessidade de enviar e-mail de confirmação para o usuário.',
      },
      {
        stepNumber: 3,
        title: 'Ou envie um link em "Criar Convite"',
        description: 'Se preferir que a própria pessoa defina a senha, clique em "Criar Convite", escolha o papel (Admin ou Usuário) e envie o link gerado.',
      },
      {
        stepNumber: 4,
        title: 'Gerencie Usuários Ativos e Convites com paginação',
        description: 'Navegue entre as páginas das listagens e use a seleção em massa (inclusive selecionando todas as páginas de uma vez) quando precisar remover vários registros.',
      },
    ],
    tips: [
      {
        type: 'warning',
        title: 'Boas práticas de acesso',
        message: 'Conceda permissão de "Administrador" apenas para pessoas de confiança da operação; para editores e assistentes, utilize o perfil padrão de usuário.',
      },
    ],
  },
]
