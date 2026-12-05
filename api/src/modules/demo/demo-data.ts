import type { Role } from '../../shared/auth/auth-context.js';

export const DEMO_PASSWORD = 'Senha@123';

const img = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=70`;

export interface DemoProduct {
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
}

export interface DemoAccount {
  name: string;
  email: string;
  role: Role;
}

export interface DemoCompany {
  slug: string;
  name: string;
  users: DemoAccount[];
  products: DemoProduct[];
}

export const demoCompanies: DemoCompany[] = [
  {
    slug: 'aurora-tech',
    name: 'Aurora Tech',
    users: [
      { name: 'Ana Souza', email: 'admin@aurora.test', role: 'admin' },
      { name: 'Bruno Lima', email: 'user@aurora.test', role: 'user' },
    ],
    products: [
      {
        name: 'Notebook UltraFino 14"',
        description:
          'Notebook leve de 1,2 kg com tela 14" 2.8K, processador de 12 núcleos, 16 GB de RAM e SSD de 512 GB. Bateria para até 14 horas, ideal para trabalho remoto e viagens.',
        price: 6499.9,
        category: 'Notebooks',
        imageUrl: img('1496181133206-80ce9b88a853'),
      },
      {
        name: 'Notebook Gamer 16" RTX',
        description:
          'Tela 16" de 240 Hz, placa de vídeo dedicada com 8 GB, 32 GB de RAM e SSD de 1 TB. Teclado RGB por tecla e refrigeração com câmara de vapor para longas sessões de jogo.',
        price: 11999,
        category: 'Notebooks',
        imageUrl: img('1517336714731-489689fd1ca8'),
      },
      {
        name: 'Smartphone Nova X 256 GB',
        description:
          'Tela OLED de 6,4" a 120 Hz, câmera tripla de 50 MP com estabilização óptica, 256 GB de armazenamento, 5G e carregamento rápido de 45 W. Resistente a água (IP68).',
        price: 3899,
        category: 'Smartphones e Tablets',
        imageUrl: img('1511707171634-5f897ff02aa9'),
      },
      {
        name: 'Tablet Pro 11"',
        description:
          'Tablet com tela de 11" e 120 Hz, suporte a caneta e teclado magnético, 128 GB e Wi-Fi 6E. Ótimo para anotações, desenho e estudo.',
        price: 4299,
        category: 'Smartphones e Tablets',
        imageUrl: img('1544244015-0df4b3ffc6b0'),
      },
      {
        name: 'Fone Over-ear Bluetooth com ANC',
        description:
          'Cancelamento de ruído ativo híbrido, 40 horas de bateria, áudio de alta resolução e microfones para chamadas nítidas. Dobrável, acompanha estojo rígido.',
        price: 1299,
        category: 'Áudio',
        imageUrl: img('1505740420928-5e560c06d30e'),
      },
      {
        name: 'Fone TWS Pro',
        description:
          'Fone sem fio intra-auricular com cancelamento de ruído, modo ambiente, resistência a suor (IPX5) e estojo com carregamento por indução. Até 30 horas com o estojo.',
        price: 799,
        category: 'Áudio',
        imageUrl: img('1590658268037-6bf12165a8df'),
      },
      {
        name: "Caixa de Som Portátil à Prova d'Água",
        description:
          'Caixa de som Bluetooth com 20 W de potência, graves reforçados, 12 horas de bateria e certificação IP67 (pode ir para a piscina). Pareamento de duas caixas em estéreo.',
        price: 549.9,
        category: 'Áudio',
        imageUrl: img('1608043152269-423dbba4e7e1'),
      },
      {
        name: 'Smartwatch Fit',
        description:
          'Relógio inteligente leve com monitor de frequência cardíaca, oxigenação, sono e mais de 100 modos de exercício. Bateria de até 10 dias e pulseira de silicone branca.',
        price: 699,
        category: 'Wearables',
        imageUrl: img('1523275335684-37898b6baf30'),
      },
      {
        name: 'Smartwatch Sport GPS',
        description:
          'GPS de dupla frequência, tela AMOLED sempre ligada, resistência a 5 ATM para natação e mapas offline. Mede VO2 máx. e carga de treino.',
        price: 1899,
        category: 'Wearables',
        imageUrl: img('1546868871-7041f2a55e12'),
      },
      {
        name: 'Teclado Mecânico Sem Fio',
        description:
          'Teclado mecânico compacto (75%) com switches táteis, conexão Bluetooth e 2,4 GHz, teclas PBT e bateria de 200 horas. Layout ABNT2.',
        price: 589,
        category: 'Periféricos',
        imageUrl: img('1587829741301-dc798b83add3'),
      },
      {
        name: 'Mouse Ergonômico Sem Fio',
        description:
          'Mouse com formato ergonômico, sensor de 8.000 DPI, rolagem eletromagnética e conexão com até três dispositivos. Recarregável via USB-C.',
        price: 349,
        category: 'Periféricos',
        imageUrl: img('1527864550417-7fd91fc51a46'),
      },
      {
        name: 'Monitor 27" 4K',
        description:
          'Monitor IPS de 27" com resolução 4K, 99% sRGB, HDR400 e USB-C com 65 W de carga para notebook. Base com ajuste de altura e rotação.',
        price: 2799,
        category: 'Monitores',
        imageUrl: img('1527443224154-c4a3942d3acf'),
      },
    ],
  },
  {
    slug: 'casa-verde-cafe',
    name: 'Casa Verde Café',
    users: [
      { name: 'Carla Mendes', email: 'admin@casaverde.test', role: 'admin' },
      { name: 'Diego Rocha', email: 'user@casaverde.test', role: 'user' },
    ],
    products: [
      {
        name: 'Café Especial Mantiqueira 250 g',
        description:
          'Grão arábica da Serra da Mantiqueira (MG), torra média, notas de chocolate ao leite, caramelo e laranja. Pontuação SCA 86. Disponível em grão ou moído.',
        price: 54.9,
        category: 'Cafés especiais',
        imageUrl: img('1559056199-641a0ac8b55e'),
      },
      {
        name: 'Café Etiópia Yirgacheffe 250 g',
        description:
          'Café lavado da Etiópia, torra clara, floral e cítrico, com notas de jasmim, bergamota e mel. Excelente em métodos filtrados.',
        price: 79.9,
        category: 'Cafés especiais',
        imageUrl: img('1447933601403-0c6688de566e'),
      },
      {
        name: 'Blend da Casa para Espresso 1 kg',
        description:
          'Blend de cafés do Cerrado e do Sul de Minas, torra média-escura, corpo alto e crema persistente. Notas de cacau e castanhas. Ideal para espresso e bebidas com leite.',
        price: 149,
        category: 'Cafés especiais',
        imageUrl: img('1610889556528-9a770e32642f'),
      },
      {
        name: 'Kit Coado V60',
        description:
          'Suporte de cerâmica tipo V60, jarra de vidro de 600 ml, chaleira bico de ganso e 100 filtros de papel. Tudo para começar no café coado.',
        price: 289,
        category: 'Métodos de preparo',
        imageUrl: img('1442512595331-e89e73853f31'),
      },
      {
        name: 'Moedor Elétrico de Precisão',
        description:
          'Moedor com mós cônicas de aço, 40 níveis de moagem (do espresso à prensa francesa) e baixa retenção. Silencioso e fácil de limpar.',
        price: 899,
        category: 'Equipamentos',
        imageUrl: img('1611854779393-1b2da9d400fe'),
      },
      {
        name: 'Kit Barista Essencial',
        description:
          'Tamper de aço inox 58 mm, jarra para vaporizar leite de 350 ml, balança com timer e pano de microfibra. Para quem leva o espresso a sério.',
        price: 329,
        category: 'Equipamentos',
        imageUrl: img('1497935586351-b67a49e012bf'),
      },
      {
        name: 'Caneca Esmaltada Aventura 350 ml',
        description:
          'Caneca de metal esmaltado, leve e resistente, perfeita para camping e para o café da manhã. Estampa "The Adventure Begins".',
        price: 69.9,
        category: 'Xícaras e canecas',
        imageUrl: img('1572119865084-43c285814d63'),
      },
      {
        name: 'Caneca de Cerâmica Artesanal',
        description:
          'Caneca branca de cerâmica feita à mão, 300 ml, acabamento fosco por fora e vitrificado por dentro. Pode ir ao micro-ondas e à lava-louças.',
        price: 59.9,
        category: 'Xícaras e canecas',
        imageUrl: img('1514228742587-6b1558fcca3d'),
      },
      {
        name: 'Xícara de Vidro Dupla Parede',
        description:
          'Par de xícaras de vidro borossilicato com parede dupla: mantém a bebida quente e a mão fria. 250 ml cada.',
        price: 89.9,
        category: 'Xícaras e canecas',
        imageUrl: img('1521302080334-4bebac2763a6'),
      },
      {
        name: 'Cold Brew Concentrado 500 ml',
        description:
          'Café extraído a frio por 18 horas, concentrado e sem açúcar. Rende até 8 bebidas: misture com água, leite ou tônica. Mantenha refrigerado.',
        price: 39.9,
        category: 'Bebidas prontas',
        imageUrl: img('1461023058943-07fcbe16d735'),
      },
      {
        name: 'Chá Gelado de Hibisco e Limão',
        description:
          'Blend de hibisco, capim-limão e casca de limão-siciliano para preparo a frio. Sem cafeína, refrescante e levemente ácido. Pacote de 80 g.',
        price: 34.9,
        category: 'Chás',
        imageUrl: img('1556679343-c7306c1976bc'),
      },
      {
        name: 'Chá Preto Assam 100 g',
        description:
          'Chá preto indiano encorpado e maltado, ótimo puro ou com leite. Folhas inteiras, colheita de segunda safra.',
        price: 42.9,
        category: 'Chás',
        imageUrl: img('1544787219-7f47ccb76574'),
      },
    ],
  },
];
