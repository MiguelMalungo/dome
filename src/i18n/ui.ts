// All site copy, in European Portuguese (pt) and English (en).
// Keep both languages in sync: every key must exist in both.

import { withBase } from '../lib/url';

export type Lang = 'pt' | 'en';

const pt = {
  meta: {
    title: 'D’OME | Domos geodésicos em madeira, em kit ou chave na mão',
    description:
      'Kits de domos geodésicos em madeira para montar por si, triângulo a triângulo, ou construídos por nós. Casas, estúdios e refúgios com menos material e menos impacto.',
  },
  nav: {
    how: 'Como funciona',
    models: 'Modelos',
    covers: 'Revestimentos',
    sustainability: 'Sustentabilidade',
    services: 'Construímos',
    faq: 'Perguntas',
    quote: 'Pedir orçamento',
    menu: 'Menu',
    close: 'Fechar',
    switchLabel: 'English',
    skip: 'Saltar para o conteúdo',
  },
  hero: {
    // Two lines on wide screens, four on phones.
    title: [
      ['Uma casa', 'que se monta'],
      ['triângulo', 'a triângulo.'],
    ],
    lead: 'Kits de domos geodésicos em madeira, cortados e numerados, para montar com as suas mãos. Ou com as nossas.',
    ctaPrimary: 'Ver modelos',
    ctaSecondary: 'Pedir orçamento',
    captions: [
      ['Primeiro,', 'a estrutura.'],
      ['Depois,', 'a casa.'],
      ['E a luz', 'acesa.'],
    ],
    count: 'de 105 painéis',
    altFrame: 'Estrutura de um domo geodésico em madeira, feita de triângulos aparafusados, sobre uma plataforma num prado com sobreiros',
    altNight: 'O mesmo domo terminado, ao anoitecer, com as janelas triangulares iluminadas por dentro',
    tip: { A: 'Triângulo A, um de 75 iguais', B: 'Triângulo B, um de 30 iguais' },
  },
  facts: [
    { value: '105', label: 'triângulos de estrutura em madeira, em apenas 2 formatos' },
    { pre: 'Cerca de', value: '18 %', label: 'menos parede e cobertura do que uma casa retangular com a mesma área e volume', note: '1' },
    { pre: 'Perto de', value: '1 tonelada', label: 'de CO₂ guardada em cada metro cúbico de madeira', note: '2' },
    { value: '0 gruas:', label: 'os triângulos montam-se à mão, com ferramentas comuns' },
  ],
  how: {
    eyebrow: 'Como funciona',
    title: 'Do kit ao domo, em quatro passos.',
    steps: [
      {
        title: 'Escolha o modelo',
        text: 'Três diâmetros (4, 6 e 8 m) e quatro revestimentos. Ajudamos a escolher de acordo com o terreno, o uso e o orçamento.',
        alt: 'Desenho de um domo de 6 m de diâmetro ao lado de uma pessoa de 1,75 m',
      },
      {
        title: 'Receba o kit',
        text: 'Triângulos de estrutura em madeira, fáceis de montar, e os painéis de revestimento: tudo pré-cortado, numerado e agrupado por anel, com ligadores, parafusaria e manual ilustrado.',
        alt: 'Desenho dos 105 triângulos de estrutura empilhados e agrupados por anel',
      },
      {
        title: 'Prepare a base',
        text: 'Uma plataforma em madeira sobre sapatas ou estacas: menos betão e menos impacto no solo. Fazemos o projeto da base consigo.',
        alt: 'Desenho de uma plataforma de madeira redonda sobre estacas, com as pilhas de triângulos à volta',
      },
      {
        title: 'Monte anel a anel',
        text: 'Do chão para o topo, cada anel trava o seguinte. O manual mostra o lugar de cada triângulo e estamos a um telefonema de distância.',
        alt: 'Desenho da estrutura completa do domo, montada sobre a plataforma',
      },
    ],
    ring: 'Anel',
    of: 'de',
    placed: 'triângulos no lugar',
    drag: 'Arraste para rodar',
    panelsTitle: 'Só dois formatos de triângulo.',
    panelsText: 'A geometria 3V 5/8 usa 105 triângulos de estrutura em madeira, de apenas dois tipos, que se aparafusam uns aos outros. Os painéis de revestimento seguem as mesmas duas formas. Menos peças diferentes, menos enganos.',
    frameA: 'Triângulo A',
    frameB: 'Triângulo B',
    perDome: 'por domo',
    sidesTitle: 'Medidas dos lados',
  },
  models: {
    eyebrow: 'Modelos',
    title: 'Três tamanhos, a mesma geometria.',
    lead: 'Todos os domos D’OME usam a mesma geometria geodésica 3V 5/8: muito estável, com paredes que sobem quase na vertical antes de curvar.',
    diameter: 'Diâmetro',
    floor: 'Área de chão',
    height: 'Altura',
    items: {
      '4': { name: 'D’OME 4', use: 'Estúdio de jardim, escritório, quarto de glamping.', plan: 'Planta de exemplo: cama, secretária e poltrona' },
      '6': { name: 'D’OME 6', use: 'Cabana, casa de hóspedes, atelier.', plan: 'Planta de exemplo: quarto, casa de banho, cozinha e mesa para quatro' },
      '8': { name: 'D’OME 8', use: 'Casa de família, com espaço para mezanino.', plan: 'Planta de exemplo: quarto, casa de banho, cozinha, mesa para seis, sala e escada para o mezanino' },
    },
    scale: 'Tudo à mesma escala. A pessoa mede 1,75 m.',
    plans: 'Plantas de exemplo',
    cta: 'Pedir orçamento',
    other: 'Precisa de outra medida? Fale connosco.',
  },
  covers: {
    eyebrow: 'Revestimentos',
    title: 'A mesma estrutura, quatro peles.',
    lead: 'A estrutura em madeira é sempre a mesma. O revestimento decide como vai viver o seu domo.',
    items: [
      {
        id: 'osb',
        name: 'OSB',
        sub: 'Para viver todo o ano',
        text: 'Painéis OSB sobre a estrutura, isolamento em fibra de madeira, membrana respirável e acabamento exterior em shingle de madeira.',
        tags: ['Habitação permanente', 'Isolamento térmico'],
        alt: 'Domo em OSB com acabamento em shingle de madeira e janelas triangulares, num prado com sobreiros',
      },
      {
        id: 'cork',
        name: 'Cortiça',
        sub: 'Natural e isolante',
        text: 'Placas de aglomerado de cortiça expandida sobre a estrutura. Isolam o domo e ficam à vista como acabamento exterior.',
        tags: ['Habitação permanente', 'Isolamento natural'],
        alt: 'O mesmo domo revestido a placas de cortiça escura, com janelas triangulares',
      },
      {
        id: 'fabric',
        name: 'Tecido técnico',
        sub: 'Leve, rápido, sazonal',
        text: 'Membrana técnica tensionada sobre a estrutura de madeira. Montagem rápida, luz filtrada, ideal para glamping, eventos e verão.',
        tags: ['Montagem rápida', 'Glamping e eventos'],
        alt: 'O mesmo domo revestido a tecido técnico claro, tensionado sobre a estrutura',
      },
      {
        id: 'glass',
        name: 'Vidro',
        sub: 'Para ver o céu',
        text: 'Triângulos de vidro duplo em caixilho de madeira. Estufas, jardins de inverno e salas com o céu por teto.',
        tags: ['Luz natural', 'Estufa ou sala'],
        alt: 'O mesmo domo todo em vidro, com a estrutura de madeira à vista',
      },
    ],
    mix: 'Pode combinar: um domo em OSB com alguns triângulos de vidro, por exemplo. Qualquer painel pode ser janela.',
    pick: 'Revestimento',
    windows: 'Janelas',
    presets: { none: 'Nenhuma', pentagons: 'Pentágonos', sky: 'Topo de vidro' },
    light: 'Hora do dia',
    day: 'Dia',
    night: 'Noite',
    hint: 'Escolha um triângulo na imagem: passa a ser janela.',
    summary: { none: '{cover}, sem janelas', some: '{cover} com {n} triângulos de vidro', one: '{cover} com 1 triângulo de vidro', all: 'Os 105 triângulos em vidro' },
    use: 'Pedir orçamento assim',
  },
  sustainability: {
    eyebrow: 'Sustentabilidade',
    title: 'Construir leve, com um material que cresce.',
    points: [
      {
        title: 'A madeira guarda carbono',
        text: 'As árvores retiram CO₂ do ar e a madeira mantém-no armazenado durante toda a vida do edifício: cerca de uma tonelada por metro cúbico.',
        note: '2',
      },
      {
        title: 'Pouca superfície para muito espaço',
        text: 'A esfera encerra o maior volume com a menor superfície. Uma D’OME tem cerca de 18 % menos parede e cobertura expostas ao frio e ao calor do que uma casa retangular com a mesma área e volume.',
        note: '1',
      },
      {
        title: 'Pouco desperdício em obra',
        text: 'Os triângulos e os painéis chegam cortados à medida. No terreno quase não há sobras nem entulho.',
      },
      {
        title: 'Fundações leves',
        text: 'Uma plataforma de madeira sobre sapatas ou estacas usa muito menos betão e deixa o solo praticamente intacto.',
      },
      {
        title: 'Desmontável e reutilizável',
        text: 'As ligações são aparafusadas. O domo pode ser desmontado, mudado de sítio ou ampliado, e a madeira volta a ser útil.',
      },
      {
        title: 'Madeira de origem responsável',
        text: 'Trabalhamos com madeira de florestas geridas de forma sustentável, com certificação FSC® ou PEFC.',
      },
    ],
    compare: 'A mesma área de chão e o mesmo volume. Contada em triângulos iguais aos nossos, a casa retangular gasta 129 em paredes e cobertura. O domo fecha com 105.',
    compareAlt: 'Desenho à escala de um domo de 6 m e de uma casa retangular com a mesma área e volume, e 129 triângulos: 105 cheios e 24 vazios',
    dome: 'Domo',
    box: 'Casa retangular',
    sources: 'Fontes',
    footnotes: [
      'Cálculo D’OME: domo geodésico 3V 5/8 comparado com um volume retangular de planta quadrada com a mesma área de chão e o mesmo volume interior (paredes + cobertura).',
      'Deutschland.de, “Building with wood in Germany: 10 facts”.',
    ],
    sourceUrl: 'https://www.deutschland.de/en/topic/environment/building-with-wood-in-germany-10-facts',
  },
  services: {
    eyebrow: 'Construímos por si',
    title: 'Faça você, faça connosco, ou deixe connosco.',
    items: [
      {
        id: 'kit',
        name: 'Kit D’OME',
        who: 'Para quem gosta de construir',
        text: 'Kit completo, manual ilustrado e apoio por telefone e videochamada durante toda a montagem.',
      },
      {
        id: 'assisted',
        name: 'Montagem assistida',
        who: 'Para construir acompanhado',
        text: 'Um montador D’OME trabalha com a sua equipa no terreno até a estrutura estar de pé e fechada.',
      },
      {
        id: 'turnkey',
        name: 'Chave na mão',
        who: 'Para quem quer só as chaves',
        text: 'Tratamos de tudo: base, estrutura, revestimento, portas e janelas. Construímos por um valor fechado no orçamento.',
      },
    ],
    legend: 'Triângulos a ocre: mãos da nossa equipa no terreno.',
    note: 'O preço depende do modelo, do revestimento e da localização. Peça um orçamento sem compromisso.',
  },
  faq: {
    eyebrow: 'Perguntas frequentes',
    title: 'Antes de começar.',
    items: [
      {
        q: 'Preciso de licença para construir um domo?',
        a: 'Depende do tamanho, do uso e do município. Uma habitação precisa, em regra, de licenciamento na câmara municipal; estruturas pequenas ou amovíveis podem ter regras mais simples. Ajudamos a preparar a documentação técnica para o seu processo.',
      },
      {
        q: 'Quanto tempo demora a montar?',
        a: 'Depende do modelo, do revestimento e de quantas pessoas ajudam. A estrutura sobe depressa; o revestimento e os acabamentos são o que leva mais tempo. No orçamento damos-lhe uma estimativa para o seu caso.',
      },
      {
        q: 'Que ferramentas são precisas?',
        a: 'Aparafusadora, escadote, um andaime simples para os anéis superiores, nível e equipamento de proteção. A lista completa vem no manual.',
      },
      {
        q: 'É confortável no inverno e no verão?',
        a: 'Com os revestimentos isolados, em OSB ou cortiça, sim: menos superfície exterior significa menos perdas de calor no inverno e menos ganhos no verão. O tecido técnico é pensado para uso sazonal.',
      },
      {
        q: 'Posso acrescentar janelas, portas ou combinar revestimentos?',
        a: 'Sim. Qualquer triângulo pode ser envidraçado e a entrada pode ser desenhada à medida.',
      },
      {
        q: 'Onde entregam?',
        a: 'Em Portugal continental. Para outros destinos, incluindo o resto da Europa, fale connosco.',
      },
    ],
  },
  quote: {
    eyebrow: 'Orçamento',
    title: 'Conte-nos o que imagina.',
    lead: 'Respondemos com uma proposta para o seu terreno e o seu projeto.',
    name: 'Nome',
    email: 'Email',
    phone: 'Telefone',
    location: 'Localização do terreno',
    locationHint: 'Concelho ou região',
    model: 'Modelo',
    cover: 'Revestimento',
    service: 'Serviço',
    message: 'Mensagem',
    messageHint: 'Para que vai usar o domo? Tem já terreno e prazo em mente?',
    unsure: 'Ainda não sei',
    mixed: 'Combinado',
    config: 'A sua escolha',
    clear: 'Retirar',
    consent: 'Aceito que a D’OME use estes dados apenas para responder ao meu pedido.',
    submit: 'Enviar pedido',
    required: 'obrigatório',
    optional: 'opcional',
    or: 'Ou escreva-nos para',
    errors: {
      name: 'Diga-nos o seu nome.',
      email: 'Precisamos de um email válido para lhe responder.',
      consent: 'Precisamos do seu acordo para usar estes dados.',
    },
  },
  thanks: {
    title: 'Obrigado!',
    text: 'Recebemos o seu pedido e respondemos em breve.',
    back: 'Voltar ao início',
  },
  notFound: {
    title: 'Falta aqui um triângulo.',
    text: 'A página que procura não existe ou mudou de sítio.',
    back: 'Voltar ao início',
  },
  privacy: {
    title: 'Política de privacidade',
    description: 'Que dados pessoais o site da D’OME recolhe, para quê, e como pode pedir que sejam corrigidos ou apagados.',
    intro: 'Este site recolhe apenas o que nos envia no pedido de orçamento. Não usamos cookies nem publicidade.',
    sections: [
      {
        title: 'Quem trata os seus dados',
        text: ['A D’OME. Para qualquer questão sobre os seus dados, escreva para {email}.'],
      },
      {
        title: 'O que recolhemos, e para quê',
        text: [
          'No formulário de orçamento: nome, email e, se os indicar, telefone, localização do terreno, as suas escolhas e a mensagem. Usamos estes dados apenas para responder ao seu pedido e preparar o orçamento, com base no consentimento que dá ao enviar.',
          'Nas visitas: números agregados e anónimos sobre as páginas vistas e a velocidade do site, sem cookies e sem o identificar.',
        ],
      },
      {
        title: 'Quem mais os recebe',
        text: [
          'O formulário é entregue por email através do serviço FormSubmit (formsubmit.co) às caixas de correio que a D’OME usa para tratar pedidos. O site está alojado na Vercel, que também fornece as estatísticas de visitas. Estes serviços podem tratar dados fora da União Europeia.',
          'Não vendemos nem cedemos os seus dados a mais ninguém.',
        ],
      },
      {
        title: 'Durante quanto tempo',
        text: ['Guardamos o pedido enquanto for preciso para lhe responder e acompanhar o seu projeto. Pode pedir que o apaguemos em qualquer altura.'],
      },
      {
        title: 'Os seus direitos',
        text: [
          'Pode pedir acesso aos seus dados, corrigi-los, apagá-los, limitar ou opor-se ao seu uso, recebê-los num formato reutilizável e retirar o consentimento. Basta escrever para {email}.',
          'Se achar que não tratámos bem os seus dados, pode apresentar queixa à Comissão Nacional de Proteção de Dados (www.cnpd.pt).',
        ],
      },
    ],
  },
  footer: {
    tagline: 'Domos geodésicos em madeira',
    images: 'As imagens são ilustrações criadas a partir da geometria real dos nossos domos.',
    privacy: 'Privacidade',
    rights: 'Todos os direitos reservados.',
  },
};

const en: typeof pt = {
  meta: {
    title: 'D’OME | Wooden geodesic domes, as a kit or turnkey',
    description:
      'Wooden geodesic dome kits you build yourself, triangle by triangle, or that we build for you. Homes, studios and retreats with less material and less impact.',
  },
  nav: {
    how: 'How it works',
    models: 'Models',
    covers: 'Covers',
    sustainability: 'Sustainability',
    services: 'We build',
    faq: 'FAQ',
    quote: 'Get a quote',
    menu: 'Menu',
    close: 'Close',
    switchLabel: 'Português',
    skip: 'Skip to content',
  },
  hero: {
    title: [
      ['A home', 'you build'],
      ['triangle', 'by triangle.'],
    ],
    lead: 'Wooden geodesic dome kits, cut and numbered, ready to build with your own hands. Or with ours.',
    ctaPrimary: 'See the models',
    ctaSecondary: 'Get a quote',
    captions: [
      ['First,', 'the structure.'],
      ['Then,', 'the home.'],
      ['And the', 'lights on.'],
    ],
    count: 'of 105 panels',
    altFrame: 'Timber structure of a geodesic dome, made of bolted triangles, on a deck in a meadow with cork oaks',
    altNight: 'The same dome finished, at dusk, with its triangular windows lit from inside',
    tip: { A: 'Triangle A, one of 75 alike', B: 'Triangle B, one of 30 alike' },
  },
  facts: [
    { value: '105', label: 'wooden structure triangles, in just 2 shapes' },
    { pre: 'About', value: '18%', label: 'less wall and roof than a box-shaped house with the same floor area and volume', note: '1' },
    { pre: 'Around', value: '1 tonne', label: 'of CO₂ stored in every cubic metre of wood', note: '2' },
    { value: '0 cranes:', label: 'the triangles go up by hand, with ordinary tools' },
  ],
  how: {
    eyebrow: 'How it works',
    title: 'From kit to dome in four steps.',
    steps: [
      {
        title: 'Choose your model',
        text: 'Three diameters (4, 6 and 8 m) and four covers. We help you choose for your site, your use and your budget.',
        alt: 'Drawing of a dome 6 m in diameter next to a person 1.75 m tall',
      },
      {
        title: 'Receive the kit',
        text: 'Easy-to-assemble wooden structure triangles and the cover panels: all pre-cut, numbered and grouped by ring, with connectors, fixings and an illustrated manual.',
        alt: 'Drawing of the 105 structure triangles, stacked and grouped by ring',
      },
      {
        title: 'Prepare the base',
        text: 'A timber platform on pad footings or ground screws: less concrete, less impact on the soil. We design the base with you.',
        alt: 'Drawing of a round timber platform on ground screws, with the stacks of triangles around it',
      },
      {
        title: 'Build ring by ring',
        text: 'From the ground up, each ring locks the next. The manual shows where every triangle goes and we are a phone call away.',
        alt: 'Drawing of the complete dome structure standing on its platform',
      },
    ],
    ring: 'Ring',
    of: 'of',
    placed: 'triangles in place',
    drag: 'Drag to turn',
    panelsTitle: 'Just two triangle shapes.',
    panelsText: 'The 3V 5/8 geometry uses 105 wooden structure triangles of only two types, bolted to each other. The cover panels follow the same two shapes. Fewer different parts, fewer mistakes.',
    frameA: 'Triangle A',
    frameB: 'Triangle B',
    perDome: 'per dome',
    sidesTitle: 'Side lengths',
  },
  models: {
    eyebrow: 'Models',
    title: 'Three sizes, one geometry.',
    lead: 'Every D’OME uses the same 3V 5/8 geodesic geometry: very stable, with walls that rise almost vertically before they curve.',
    diameter: 'Diameter',
    floor: 'Floor area',
    height: 'Height',
    items: {
      '4': { name: 'D’OME 4', use: 'Garden studio, home office, glamping room.', plan: 'Example plan: bed, desk and armchair' },
      '6': { name: 'D’OME 6', use: 'Cabin, guest house, workshop.', plan: 'Example plan: bedroom, bathroom, kitchen and a table for four' },
      '8': { name: 'D’OME 8', use: 'Family home, with room for a mezzanine.', plan: 'Example plan: bedroom, bathroom, kitchen, table for six, living room and stairs to the mezzanine' },
    },
    scale: 'All drawn to the same scale. The person is 1.75 m tall.',
    plans: 'Example floor plans',
    cta: 'Get a quote',
    other: 'Need a different size? Talk to us.',
  },
  covers: {
    eyebrow: 'Covers',
    title: 'One structure, four skins.',
    lead: 'The timber structure is always the same. The cover decides how your dome will live.',
    items: [
      {
        id: 'osb',
        name: 'OSB',
        sub: 'For living all year',
        text: 'OSB panels over the structure, wood-fibre insulation, a breathable membrane and a wooden shingle finish outside.',
        tags: ['Permanent home', 'Insulated'],
        alt: 'OSB dome with a wooden shingle finish and triangular windows, in a meadow with cork oaks',
      },
      {
        id: 'cork',
        name: 'Cork',
        sub: 'Natural and insulating',
        text: 'Expanded cork agglomerate boards over the structure. They insulate the dome and stay exposed as the outside finish.',
        tags: ['Permanent home', 'Natural insulation'],
        alt: 'The same dome clad in dark cork boards, with triangular windows',
      },
      {
        id: 'fabric',
        name: 'Technical fabric',
        sub: 'Light, quick, seasonal',
        text: 'A tensioned technical membrane over the timber structure. Quick to put up, softly lit, ideal for glamping, events and summer.',
        tags: ['Quick to build', 'Glamping and events'],
        alt: 'The same dome covered in light technical fabric, stretched over the structure',
      },
      {
        id: 'glass',
        name: 'Glass',
        sub: 'To see the sky',
        text: 'Double-glazed triangles in timber frames. Greenhouses, winter gardens and living rooms with the sky as the ceiling.',
        tags: ['Daylight', 'Greenhouse or living room'],
        alt: 'The same dome all in glass, with the timber structure showing through',
      },
    ],
    mix: 'You can combine them: an OSB dome with a few glass triangles, for example. Any panel can be a window.',
    pick: 'Cover',
    windows: 'Windows',
    presets: { none: 'None', pentagons: 'Pentagons', sky: 'Glass top' },
    light: 'Time of day',
    day: 'Day',
    night: 'Night',
    hint: 'Pick a triangle in the picture: it becomes a window.',
    summary: { none: '{cover}, no windows', some: '{cover} with {n} glass triangles', one: '{cover} with 1 glass triangle', all: 'All 105 triangles in glass' },
    use: 'Get a quote for this',
  },
  sustainability: {
    eyebrow: 'Sustainability',
    title: 'Build light, with a material that grows.',
    points: [
      {
        title: 'Wood stores carbon',
        text: 'Trees take CO₂ out of the air and the wood keeps it stored for the whole life of the building: around one tonne per cubic metre.',
        note: '2',
      },
      {
        title: 'Little surface, lots of space',
        text: 'A sphere encloses the most volume with the least surface. A D’OME has about 18% less wall and roof exposed to cold and heat than a box-shaped house with the same floor area and volume.',
        note: '1',
      },
      {
        title: 'Little waste on site',
        text: 'Triangles and panels arrive cut to size. There are almost no offcuts or rubble on your land.',
      },
      {
        title: 'Light foundations',
        text: 'A timber platform on pad footings or ground screws uses far less concrete and leaves the soil almost untouched.',
      },
      {
        title: 'Take it apart, use it again',
        text: 'All joints are bolted. The dome can be taken down, moved or extended, and the wood stays useful.',
      },
      {
        title: 'Responsibly sourced timber',
        text: 'We work with timber from sustainably managed forests, certified FSC® or PEFC.',
      },
    ],
    compare: 'Same floor area, same volume. Counted in triangles like ours, the box-shaped house takes 129 for its walls and roof. The dome closes with 105.',
    compareAlt: 'Scale drawing of a 6 m dome and a box-shaped house with the same floor area and volume, and 129 triangles: 105 solid and 24 empty',
    dome: 'Dome',
    box: 'Box-shaped house',
    sources: 'Sources',
    footnotes: [
      'D’OME calculation: 3V 5/8 geodesic dome compared with a square-plan box of the same floor area and interior volume (walls + roof).',
      'Deutschland.de, “Building with wood in Germany: 10 facts”.',
    ],
    sourceUrl: 'https://www.deutschland.de/en/topic/environment/building-with-wood-in-germany-10-facts',
  },
  services: {
    eyebrow: 'We build for you',
    title: 'Build it yourself, build it with us, or leave it to us.',
    items: [
      {
        id: 'kit',
        name: 'D’OME kit',
        who: 'For people who like to build',
        text: 'The complete kit, an illustrated manual and phone and video support for the whole build.',
      },
      {
        id: 'assisted',
        name: 'Assisted build',
        who: 'For building with a guide',
        text: 'A D’OME builder works with your team on site until the structure is standing and closed.',
      },
      {
        id: 'turnkey',
        name: 'Turnkey',
        who: 'For people who just want the keys',
        text: 'We handle everything: base, structure, cover, doors and windows, for a fixed price agreed in the quote.',
      },
    ],
    legend: 'Ochre triangles: our team’s hands on site.',
    note: 'Price depends on the model, the cover and the location. Ask for a free quote, with no obligation.',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Before you start.',
    items: [
      {
        q: 'Do I need planning permission for a dome?',
        a: 'It depends on the size, the use and the municipality. A home generally needs a building permit from the local council; small or removable structures may have simpler rules. We help prepare the technical documents for your application.',
      },
      {
        q: 'How long does it take to build?',
        a: 'It depends on the model, the cover and how many people help. The frame goes up quickly; the cover and finishes take the most time. Your quote includes an estimate for your project.',
      },
      {
        q: 'Which tools do I need?',
        a: 'A drill-driver, a stepladder, simple scaffolding for the upper rings, a level and safety gear. The full list is in the manual.',
      },
      {
        q: 'Is it comfortable in winter and summer?',
        a: 'With the insulated covers, OSB or cork, yes: less outside surface means less heat lost in winter and less gained in summer. The technical fabric is designed for seasonal use.',
      },
      {
        q: 'Can I add windows and doors, or combine covers?',
        a: 'Yes. Any triangle can be glazed and the entrance can be designed to order.',
      },
      {
        q: 'Where do you deliver?',
        a: 'Mainland Portugal. For other destinations, including the rest of Europe, get in touch.',
      },
    ],
  },
  quote: {
    eyebrow: 'Quote',
    title: 'Tell us what you have in mind.',
    lead: 'We reply with a proposal for your site and your project.',
    name: 'Name',
    email: 'Email',
    phone: 'Phone',
    location: 'Site location',
    locationHint: 'Town or region',
    model: 'Model',
    cover: 'Cover',
    service: 'Service',
    message: 'Message',
    messageHint: 'What will you use the dome for? Do you already have land and a timeline?',
    unsure: 'Not sure yet',
    mixed: 'Combined',
    config: 'Your choice',
    clear: 'Remove',
    consent: 'I agree that D’OME may use this information only to reply to my request.',
    submit: 'Send request',
    required: 'required',
    optional: 'optional',
    or: 'Or write to us at',
    errors: {
      name: 'Please tell us your name.',
      email: 'We need a valid email address to reply to you.',
      consent: 'We need your agreement to use this information.',
    },
  },
  thanks: {
    title: 'Thank you!',
    text: 'We have received your request and will reply soon.',
    back: 'Back to the home page',
  },
  notFound: {
    title: 'There’s a triangle missing here.',
    text: 'The page you are looking for does not exist or has moved.',
    back: 'Back to the home page',
  },
  privacy: {
    title: 'Privacy policy',
    description: 'What personal data the D’OME website collects, what for, and how to have it corrected or deleted.',
    intro: 'This site only collects what you send us in the quote request. We use no cookies and no advertising.',
    sections: [
      {
        title: 'Who handles your data',
        text: ['D’OME. For any question about your data, write to {email}.'],
      },
      {
        title: 'What we collect, and what for',
        text: [
          'In the quote form: your name, email and, if you give them, phone number, site location, choices and message. We use this only to reply to your request and prepare the quote, based on the consent you give when you send it.',
          'From visits: aggregated, anonymous figures about the pages viewed and the speed of the site, without cookies and without identifying you.',
        ],
      },
      {
        title: 'Who else receives it',
        text: [
          'The form is delivered by email through FormSubmit (formsubmit.co) to the mailboxes D’OME uses to handle requests. The site is hosted by Vercel, which also provides the visit statistics. These services may process data outside the European Union.',
          'We do not sell your data or pass it on to anyone else.',
        ],
      },
      {
        title: 'For how long',
        text: ['We keep your request for as long as we need it to reply and follow up on your project. You can ask us to delete it at any time.'],
      },
      {
        title: 'Your rights',
        text: [
          'You can ask to see your data, correct it, delete it, restrict or object to its use, receive it in a reusable format, and withdraw your consent. Just write to {email}.',
          'If you think we have not handled your data well, you can complain to the Portuguese data protection authority, the CNPD (www.cnpd.pt).',
        ],
      },
    ],
  },
  footer: {
    tagline: 'Wooden geodesic domes',
    images: 'The pictures are illustrations made from the real geometry of our domes.',
    privacy: 'Privacy',
    rights: 'All rights reserved.',
  },
};

export const ui = { pt, en };
export const t = (lang: Lang) => ui[lang];
export const paths = {
  pt: { home: withBase('/'), thanks: withBase('/obrigado/'), privacy: withBase('/privacidade/') },
  en: { home: withBase('/en/'), thanks: withBase('/en/thanks/'), privacy: withBase('/en/privacy/') },
} as const;
/** 'missing' is the 404 page: it has no address of its own, so its links lead home. */
export type Page = keyof (typeof paths)['pt'] | 'missing';
export const pathOf = (lang: Lang, page: Page) => paths[lang][page === 'missing' ? 'home' : page];
