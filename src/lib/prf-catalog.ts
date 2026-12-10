import type { Subject, Topic } from "./types";

/** Study reference, not a substitute for the current official exam notice. */
export const PRF_CONTENTS: Record<string, Record<string, string[]>> = {
  portugues: {
    "Interpretação de texto": ["Compreensão", "Inferência", "Tipologia textual", "Gêneros textuais", "Ideias principais e secundárias", "Argumentação e intenção comunicativa"],
    "Ortografia e acentuação": ["Ortografia oficial", "Acordo ortográfico", "Regras de acentuação", "Emprego do hífen"],
    "Classes de palavras": ["Substantivos e adjetivos", "Artigos e numerais", "Pronomes", "Verbos e tempos verbais", "Advérbios", "Preposições e conjunções"],
    "Sintaxe da oração e do período": ["Termos da oração", "Coordenação e subordinação", "Orações reduzidas", "Funções sintáticas", "Colocação pronominal"],
    "Concordância e regência": ["Concordância nominal", "Concordância verbal", "Regência nominal", "Regência verbal"],
    "Crase": ["Casos obrigatórios", "Casos proibidos", "Casos facultativos"],
    "Pontuação": ["Vírgula", "Ponto e vírgula", "Dois-pontos", "Travessão e parênteses", "Efeitos de sentido"],
    "Coesão e coerência": ["Referência e substituição", "Conectivos", "Sequenciação textual", "Relações lógico-semânticas"],
    "Semântica e reescrita": ["Sinonímia e antonímia", "Polissemia e ambiguidade", "Denotação e conotação", "Reescrita de frases", "Vozes verbais"],
    "Redação oficial": ["Características da comunicação oficial", "Padrão ofício", "Formas de tratamento", "Clareza, concisão e impessoalidade"],
    "Fonética, fonologia e ortoépia": ["Fonema e letra", "Encontros vocálicos e consonantais", "Dígrafos", "Divisão silábica", "Prosódia e ortoépia"],
    "Formação e estrutura das palavras": ["Radicais e afixos", "Derivação", "Composição", "Outros processos de formação", "Estrutura e flexão vocabular"],
    "Variação linguística e figuras de linguagem": ["Níveis e registros de linguagem", "Variação regional e social", "Figuras de palavras", "Figuras de pensamento", "Figuras de construção"],
    "Redação e argumentação": ["Planejamento do texto", "Tese e argumentos", "Coesão entre parágrafos", "Progressão temática", "Revisão e reescrita"],
  },
  transito: {
    "CTB — Disposições gerais e SNT": ["Disposições preliminares", "Órgãos do Sistema Nacional de Trânsito", "Competências da PRF", "Competências dos órgãos executivos", "Educação para o trânsito"],
    "Normas gerais de circulação e conduta": ["Preferência e ultrapassagem", "Velocidade e distância de segurança", "Parada e estacionamento", "Uso de luzes e buzina", "Pedestres e ciclistas", "Condução de motocicletas"],
    "Sinalização de trânsito": ["Sinalização vertical", "Sinalização horizontal", "Dispositivos auxiliares", "Sinais luminosos", "Gestos e sinais sonoros", "Ordem de prevalência"],
    "Veículos e registro/licenciamento": ["Classificação dos veículos", "Equipamentos obrigatórios", "Identificação veicular", "Registro e transferência", "Licenciamento", "Dimensões, peso e transporte de cargas"],
    "Habilitação": ["Categorias de habilitação", "Formação de condutores", "Exames e renovação", "Permissão para dirigir", "Suspensão e cassação", "Cursos especializados"],
    "Infrações e penalidades": ["Gravidade das infrações", "Medidas administrativas", "Multas e pontuação", "Processo administrativo", "Autuação e notificações", "Defesa e recursos"],
    "Crimes de trânsito": ["Disposições gerais", "Homicídio e lesão culposa", "Embriaguez ao volante", "Omissão de socorro", "Fuga do local", "Competição não autorizada"],
    "Resoluções do CONTRAN": ["Fiscalização de alcoolemia", "Transporte de crianças", "Equipamentos e segurança", "Documentos e identificação", "Fiscalização de velocidade", "Normas indicadas no edital"],
    "Engenharia e operação de trânsito": ["Segurança viária", "Policiamento e fiscalização", "Obras e eventos na via", "Transporte de produtos perigosos"],
    "Processo administrativo de trânsito": ["Auto de infração", "Notificação da autuação e da penalidade", "Defesa prévia", "Juntas e recursos administrativos", "Prescrição e prazos"],
    "Transporte e segurança viária": ["Transporte coletivo e individual", "Transporte escolar e de passageiros", "Transporte de cargas e requisitos especiais", "Fatores de risco e prevenção de sinistros"],
  },
  constitucional: {
    "Princípios fundamentais": ["Fundamentos da República", "Objetivos fundamentais", "Princípios das relações internacionais"],
    "Direitos e garantias fundamentais": ["Art. 5º", "Remédios constitucionais", "Direitos sociais", "Nacionalidade", "Direitos políticos", "Partidos políticos"],
    "Organização do Estado": ["Federação", "União, estados e municípios", "Repartição de competências", "Intervenção federal"],
    "Administração Pública (arts. 37–41)": ["Princípios constitucionais", "Concurso público", "Acumulação de cargos", "Servidores públicos", "Estabilidade e remuneração"],
    "Segurança pública (art. 144)": ["Órgãos de segurança pública", "Atribuições da PRF", "Polícia federal", "Polícias estaduais e guardas"],
    "Organização dos Poderes": ["Poder Legislativo", "Poder Executivo", "Poder Judiciário", "Funções essenciais à Justiça"],
    "Teoria e controle constitucional": ["Classificações das constituições", "Poder constituinte", "Aplicabilidade das normas", "Controle de constitucionalidade"],
    "Defesa do Estado e das instituições democráticas": ["Estado de defesa", "Estado de sítio", "Forças Armadas"],
    "Ordem econômica e financeira": ["Princípios gerais da atividade econômica", "Política urbana", "Política agrícola e fundiária", "Sistema financeiro nacional"],
    "Ordem social": ["Seguridade social", "Educação, cultura e desporto", "Ciência e tecnologia", "Meio ambiente", "Família, criança, adolescente, jovem e idoso"],
    "Finanças públicas e orçamento constitucional": ["Normas gerais de finanças públicas", "Plano plurianual", "Lei de diretrizes orçamentárias", "Lei orçamentária anual", "Fiscalização contábil, financeira e orçamentária"],
  },
  administrativo: {
    "Princípios da Administração": ["Princípios expressos", "Princípios implícitos", "Regime jurídico administrativo"],
    "Atos administrativos": ["Elementos e atributos", "Classificação e espécies", "Anulação e revogação", "Convalidação"],
    "Poderes administrativos": ["Poder hierárquico", "Poder disciplinar", "Poder regulamentar", "Poder de polícia", "Abuso de poder"],
    "Agentes públicos e Lei 8.112/90": ["Provimento e vacância", "Direitos e vantagens", "Deveres e proibições", "Responsabilidades", "Processo administrativo disciplinar"],
    "Improbidade administrativa": ["Atos de improbidade", "Elemento subjetivo", "Sanções", "Procedimento e prescrição"],
    "Responsabilidade civil do Estado": ["Responsabilidade objetiva", "Excludentes e atenuantes", "Omissão estatal", "Direito de regresso"],
    "Organização administrativa": ["Administração direta e indireta", "Autarquias e fundações", "Empresas públicas e sociedades de economia mista", "Descentralização e desconcentração"],
    "Licitações e contratos": ["Lei 14.133/2021", "Princípios e fases", "Modalidades", "Contratação direta", "Execução e fiscalização", "Sanções e extinção"],
    "Serviços públicos": ["Conceitos e princípios", "Concessão e permissão", "Delegação e prestação"],
    "Controle e processo administrativo": ["Controle interno e externo", "Controle judicial", "Lei 9.784/1999", "Recursos administrativos"],
    "Bens públicos": ["Classificação", "Afetação e desafetação", "Uso privativo", "Alienação e imprescritibilidade"],
    "Intervenção do Estado na propriedade": ["Limitação administrativa", "Servidão e requisição", "Ocupação temporária", "Tombamento", "Desapropriação"],
    "Terceiro setor e parcerias": ["Organizações sociais", "Organizações da sociedade civil de interesse público", "Termos de colaboração e fomento", "Controle e prestação de contas"],
    "Responsabilização administrativa": ["Processo administrativo sancionador", "Acordos de leniência", "Responsabilidade de pessoas jurídicas", "Prescrição e sanções"],
  },
  penal: {
    "Aplicação da lei penal": ["Princípios penais", "Lei penal no tempo", "Lei penal no espaço", "Tempo e lugar do crime", "Conflito aparente de normas"],
    "Teoria do crime": ["Tipicidade", "Dolo e culpa", "Ilicitude e excludentes", "Culpabilidade", "Consumação e tentativa", "Desistência e arrependimento", "Erro de tipo e de proibição", "Concurso de pessoas"],
    "Crimes contra a pessoa": ["Homicídio", "Lesão corporal", "Perigo para a vida e saúde", "Crimes contra a honra", "Crimes contra a liberdade individual"],
    "Crimes contra o patrimônio": ["Furto", "Roubo e extorsão", "Apropriação indébita", "Estelionato", "Receptação", "Dano"],
    "Crimes contra a Administração Pública": ["Peculato", "Concussão", "Corrupção", "Prevaricação", "Resistência e desobediência", "Desacato", "Crimes contra a administração da Justiça"],
    "Penas e punibilidade": ["Espécies de pena", "Aplicação da pena", "Concurso de crimes", "Extinção da punibilidade", "Prescrição"],
    "Crimes contra a fé pública": ["Moeda falsa", "Falsificação de documentos", "Falsidade ideológica", "Uso de documento falso"],
    "Crimes contra a dignidade sexual": ["Estupro", "Importunação sexual", "Crimes contra vulneráveis"],
    "Crimes contra a paz pública": ["Incitação ao crime", "Apologia de crime", "Associação criminosa", "Constituição de milícia privada"],
    "Contravenções penais": ["Disposições gerais", "Contravenções referentes à pessoa", "Contravenções referentes ao patrimônio", "Contravenções relativas à paz pública"],
    "Execução penal": ["Assistência ao preso", "Direitos e deveres na execução", "Regimes e progressão", "Remição e saídas previstas em lei", "Faltas e sanções disciplinares", "Livramento condicional e medidas de segurança"],
  },
  "processual-penal": {
    "Inquérito policial": ["Características", "Instauração", "Diligências", "Indiciamento", "Prazos e encerramento", "Arquivamento"],
    "Prova": ["Meios de prova", "Provas ilícitas", "Corpo de delito e perícias", "Cadeia de custódia", "Busca e apreensão", "Reconhecimento de pessoas", "Interrogatório e testemunhas"],
    "Prisão e medidas cautelares": ["Prisão em flagrante", "Prisão preventiva e temporária", "Medidas cautelares diversas", "Liberdade provisória e fiança", "Audiência de custódia"],
    "Ação penal": ["Ação pública", "Ação privada", "Condições e princípios", "Denúncia e queixa", "Acordo de não persecução penal"],
    "Aplicação da lei processual": ["Princípios e garantias", "Lei processual no tempo", "Sistemas processuais"],
    "Competência e sujeitos processuais": ["Critérios de competência", "Juiz e Ministério Público", "Acusado e defensor", "Assistente de acusação"],
    "Procedimentos e atos processuais": ["Procedimento comum", "Citação e intimação", "Sentença", "Nulidades", "Recursos", "Habeas corpus"],
    "Tribunal do júri": ["Crimes de competência do júri", "Pronúncia e impronúncia", "Preparação do plenário", "Quesitação e julgamento"],
    "Procedimentos especiais": ["Procedimentos previstos no CPP", "Procedimento dos crimes funcionais", "Procedimento dos crimes contra a honra", "Juizados especiais criminais"],
    "Cooperação jurídica internacional": ["Cartas rogatórias", "Auxílio direto", "Extradição", "Transferência de pessoas condenadas"],
  },
  "direitos-humanos": {
    "Teoria geral dos direitos humanos": ["Conceito e características", "Dimensões dos direitos", "Dignidade da pessoa humana", "Universalidade e indivisibilidade"],
    "Declaração Universal dos Direitos Humanos": ["Direitos civis e políticos", "Direitos econômicos, sociais e culturais", "Igualdade e não discriminação"],
    "Pacto de San José da Costa Rica": ["Direitos protegidos", "Garantias judiciais", "Comissão Interamericana", "Corte Interamericana"],
    "Sistemas de proteção": ["Sistema global da ONU", "Sistema interamericano", "Tratados e incorporação no Brasil", "Controle de convencionalidade"],
    "Direitos humanos e atividade policial": ["Uso da força", "Proteção de pessoas detidas", "Prevenção da tortura", "Grupos vulneráveis", "Enfrentamento à discriminação"],
    "Direito internacional humanitário": ["Conflitos armados e proteção de civis", "Convenções de Genebra", "Proteção de prisioneiros e feridos", "Limites e princípios humanitários"],
    "Refúgio, migração e apatridia": ["Estatuto dos refugiados", "Proteção complementar", "Direitos de migrantes", "Prevenção da apatridia"],
    "Direitos das pessoas com deficiência": ["Convenção sobre os Direitos das Pessoas com Deficiência", "Acessibilidade e inclusão", "Igualdade e não discriminação", "Adaptações razoáveis"],
  },
  "legislacao-especial": {
    "Lei de Drogas (11.343/06)": ["Sistema de políticas públicas", "Porte para consumo", "Tráfico e condutas equiparadas", "Associação para o tráfico", "Investigação e procedimento"],
    "Estatuto do Desarmamento (10.826/03)": ["Registro e posse", "Porte de arma", "Crimes e penas", "Comércio e tráfico de armas"],
    "Abuso de autoridade (13.869/19)": ["Sujeitos e finalidade específica", "Condutas típicas", "Penas e efeitos da condenação"],
    "Crimes hediondos (8.072/90)": ["Rol de crimes", "Equiparados", "Regime e progressão", "Restrições legais"],
    "ECA — aspectos penais": ["Direitos fundamentais", "Ato infracional", "Medidas socioeducativas", "Crimes previstos no ECA"],
    "Lei Maria da Penha": ["Formas de violência", "Medidas protetivas", "Atendimento policial", "Procedimentos e crimes"],
    "Tortura (Lei 9.455/97)": ["Modalidades", "Omissão", "Causas de aumento", "Efeitos da condenação"],
    "Organizações criminosas (Lei 12.850/13)": ["Conceito", "Meios de obtenção de prova", "Colaboração premiada", "Ação controlada"],
    "Crimes ambientais (Lei 9.605/98)": ["Responsabilidade", "Crimes contra fauna e flora", "Poluição", "Sanções"],
    "Juizados especiais criminais (Lei 9.099/95)": ["Infrações de menor potencial ofensivo", "Termo circunstanciado", "Transação penal", "Suspensão condicional do processo"],
    "Preconceito e discriminação (Lei 7.716/89)": ["Condutas típicas", "Racismo", "Proteção contra discriminação"],
    "Identificação criminal e interceptação": ["Lei 12.037/2009", "Lei 9.296/1996", "Requisitos e limites"],
    "Lavagem de dinheiro (Lei 9.613/98)": ["Tipos penais", "Medidas assecuratórias", "Comunicação de operações", "Deveres de prevenção e controle"],
    "Estatuto da Pessoa Idosa": ["Direitos fundamentais", "Medidas de proteção", "Crimes contra a pessoa idosa", "Acesso à Justiça"],
    "Crimes contra as relações de consumo": ["Tipos penais do CDC", "Responsabilidade de fornecedores", "Publicidade e práticas abusivas", "Proteção coletiva do consumidor"],
  },
  rlm: {
    "Proposições e conectivos": ["Proposições simples e compostas", "Conjunção e disjunção", "Condicional e bicondicional", "Tabelas-verdade"],
    "Equivalências e negações": ["Leis de De Morgan", "Negação de condicionais", "Equivalências lógicas", "Quantificadores"],
    "Análise combinatória": ["Princípio fundamental da contagem", "Permutações", "Arranjos", "Combinações"],
    "Probabilidade": ["Espaço amostral", "Eventos", "Probabilidade condicional", "Independência", "União e interseção"],
    "Porcentagem e razão/proporção": ["Razão e proporção", "Regra de três", "Porcentagens", "Variações percentuais", "Juros simples e compostos"],
    "Argumentação lógica": ["Validade de argumentos", "Dedução", "Diagramas lógicos", "Tautologia e contradição", "Regras de inferência"],
    "Conjuntos e funções": ["Operações com conjuntos", "Funções de primeiro e segundo grau", "Equações e inequações", "Sistemas lineares"],
    "Estatística e sequências": ["Média, mediana e moda", "Gráficos e tabelas", "Progressões aritméticas", "Progressões geométricas", "Medidas de dispersão", "Variáveis e distribuições"],
    "Geometria": ["Áreas e perímetros", "Volumes", "Semelhança de triângulos", "Relações métricas"],
    "Aritmética fundamental": ["Operações e propriedades", "Múltiplos e divisores", "Frações e números decimais", "Potenciação e radiciação", "Sistemas de numeração"],
  },
  informatica: {
    "Redes e internet": ["Tipos de rede", "TCP/IP e protocolos", "Navegadores", "Correio eletrônico", "Busca na internet", "Intranet e extranet"],
    "Segurança da informação": ["Princípios de segurança", "Malware", "Phishing e engenharia social", "Firewall e antivírus", "Criptografia e certificados", "Backup"],
    "Sistemas operacionais": ["Windows", "Linux", "Arquivos e diretórios", "Permissões", "Comandos e ferramentas"],
    "Aplicativos de escritório": ["Editores de texto", "Planilhas e fórmulas", "Apresentações", "Microsoft Office", "LibreOffice"],
    "Computação em nuvem": ["Modelos de serviço", "Modelos de implantação", "Armazenamento e compartilhamento", "Sincronização"],
    "Hardware e software": ["Componentes do computador", "Memória e armazenamento", "Periféricos", "Tipos de software"],
    "Dados e tecnologias digitais": ["Bancos de dados", "Dados abertos", "Inteligência artificial: conceitos", "Proteção de dados pessoais", "Modelagem relacional", "Tabelas, chaves e relacionamentos", "Consultas e operações básicas", "Integridade e transações"],
    "Sistemas de numeração e representação digital": ["Sistema binário e hexadecimal", "Conversão entre bases", "Representação de caracteres", "Codificações ASCII e Unicode", "Unidades de armazenamento"],
    "Desenvolvimento e formatos digitais": ["Lógica de programação", "Algoritmos e fluxogramas", "Formatos de arquivos", "Metadados e interoperabilidade"],
    "Governança, privacidade e proteção de dados": ["Governança de tecnologia da informação", "Princípios de privacidade", "Bases legais e direitos do titular", "Gestão de incidentes e riscos"],
  },
  fisica: {
    "Cinemática": ["MRU", "MRUV", "Gráficos do movimento", "Queda livre", "Movimento circular", "Vetores e movimento relativo"],
    "Dinâmica — Leis de Newton": ["Primeira, segunda e terceira leis", "Forças e equilíbrio", "Atrito", "Plano inclinado", "Força centrípeta"],
    "Trabalho, energia e potência": ["Trabalho de uma força", "Energia cinética", "Energia potencial", "Conservação da energia", "Potência e rendimento"],
    "Quantidade de movimento e colisões": ["Impulso", "Quantidade de movimento", "Conservação", "Colisões elásticas e inelásticas"],
    "Gravitação e equilíbrio": ["Gravitação universal", "Leis de Kepler", "Torque", "Equilíbrio de corpos rígidos"],
    "Fluidos e termologia": ["Pressão e densidade", "Princípios de Pascal e Arquimedes", "Temperatura e calor", "Dilatação e calorimetria", "Vazão e equação da continuidade", "Gases e transformações", "Leis da termodinâmica", "Máquinas térmicas e rendimento"],
    "Ondas e eletricidade": ["Ondas e som", "Óptica geométrica", "Corrente e resistência", "Lei de Ohm", "Potência elétrica", "Oscilações e movimento harmônico", "Efeito Doppler", "Carga, campo e potencial elétrico", "Circuitos elétricos", "Campo magnético e indução eletromagnética"],
    "Física aplicada ao trânsito": ["Distância de frenagem", "Tempo de reação", "Curvas e aderência", "Colisões e segurança"],
  },
  etica: {
    "Ética e moral": ["Conceitos e diferenças", "Valores e princípios", "Ética e cidadania", "Ética profissional"],
    "Decreto 1.171/94": ["Regras deontológicas", "Deveres do servidor", "Vedações", "Comissões de ética"],
    "Lei de Acesso à Informação": ["Transparência ativa e passiva", "Pedidos de acesso", "Informações sigilosas", "Informações pessoais"],
    "Conduta e integridade pública": ["Conflito de interesses", "Decreto 6.029/2007", "Probidade e responsabilidade", "Atendimento ao cidadão", "Respeito e não discriminação"],
    "Regime disciplinar do servidor": ["Deveres e proibições", "Responsabilidades", "Penalidades", "Sindicância e processo disciplinar"],
    "Proteção de dados pessoais no setor público": ["Lei Geral de Proteção de Dados", "Tratamento de dados pelo poder público", "Bases legais e direitos do titular", "Responsabilidades dos agentes públicos"],
  },
};

// Immutable name registry for the index-based topic IDs already present in stored data.
// Keep these lists unchanged; all topics outside this registry receive name-based IDs.
const LEGACY_REFERENCE_TOPIC_NAMES: Record<string, string[]> = {
  portugues: ["Interpretação de texto", "Ortografia e acentuação", "Classes de palavras", "Sintaxe da oração e do período", "Concordância e regência", "Crase", "Pontuação", "Coesão e coerência", "Semântica e reescrita", "Redação oficial"],
  transito: ["CTB — Disposições gerais e SNT", "Normas gerais de circulação e conduta", "Sinalização de trânsito", "Veículos e registro/licenciamento", "Habilitação", "Infrações e penalidades", "Crimes de trânsito", "Resoluções do CONTRAN", "Engenharia e operação de trânsito"],
  constitucional: ["Princípios fundamentais", "Direitos e garantias fundamentais", "Organização do Estado", "Administração Pública (arts. 37–41)", "Segurança pública (art. 144)", "Organização dos Poderes", "Teoria e controle constitucional", "Defesa do Estado e das instituições democráticas"],
  administrativo: ["Princípios da Administração", "Atos administrativos", "Poderes administrativos", "Agentes públicos e Lei 8.112/90", "Improbidade administrativa", "Responsabilidade civil do Estado", "Organização administrativa", "Licitações e contratos", "Serviços públicos", "Controle e processo administrativo"],
  penal: ["Aplicação da lei penal", "Teoria do crime", "Crimes contra a pessoa", "Crimes contra o patrimônio", "Crimes contra a Administração Pública", "Penas e punibilidade", "Crimes contra a fé pública", "Crimes contra a dignidade sexual"],
  "processual-penal": ["Inquérito policial", "Prova", "Prisão e medidas cautelares", "Ação penal", "Aplicação da lei processual", "Competência e sujeitos processuais", "Procedimentos e atos processuais"],
  "direitos-humanos": ["Teoria geral dos direitos humanos", "Declaração Universal dos Direitos Humanos", "Pacto de San José da Costa Rica", "Sistemas de proteção", "Direitos humanos e atividade policial"],
  "legislacao-especial": ["Lei de Drogas (11.343/06)", "Estatuto do Desarmamento (10.826/03)", "Abuso de autoridade (13.869/19)", "Crimes hediondos (8.072/90)", "ECA — aspectos penais", "Lei Maria da Penha", "Tortura (Lei 9.455/97)", "Organizações criminosas (Lei 12.850/13)", "Crimes ambientais (Lei 9.605/98)", "Juizados especiais criminais (Lei 9.099/95)", "Preconceito e discriminação (Lei 7.716/89)", "Identificação criminal e interceptação"],
  rlm: ["Proposições e conectivos", "Equivalências e negações", "Análise combinatória", "Probabilidade", "Porcentagem e razão/proporção", "Argumentação lógica", "Conjuntos e funções", "Estatística e sequências", "Geometria"],
  informatica: ["Redes e internet", "Segurança da informação", "Sistemas operacionais", "Aplicativos de escritório", "Computação em nuvem", "Hardware e software", "Dados e tecnologias digitais"],
  fisica: ["Cinemática", "Dinâmica — Leis de Newton", "Trabalho, energia e potência", "Quantidade de movimento e colisões", "Gravitação e equilíbrio", "Fluidos e termologia", "Ondas e eletricidade", "Física aplicada ao trânsito"],
  etica: ["Ética e moral", "Decreto 1.171/94", "Lei de Acesso à Informação", "Conduta e integridade pública"],
};

function normalizeName(value: string): string {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
}

function stableSegment(value: string): string {
  return normalizeName(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function catalogTopicId(subjectId: string, name: string): string {
  const legacyNames = LEGACY_REFERENCE_TOPIC_NAMES[subjectId] ?? [];
  const legacyIndex = legacyNames.findIndex((legacyName) => normalizeName(legacyName) === normalizeName(name));
  return legacyIndex >= 0 ? `${subjectId}-ref-t${legacyIndex + 1}` : `${subjectId}-ref-${stableSegment(name)}`;
}

export function catalogSubtopicId(topicCatalogId: string, name: string): string {
  return `${topicCatalogId}-${stableSegment(name)}`;
}

function referenceTopic(id: string, name: string, names: string[]): Topic {
  return {
    id,
    name,
    catalogId: id,
    subtopics: names.map((value) => {
      const subtopicId = catalogSubtopicId(id, value);
      return { id: subtopicId, catalogId: subtopicId, name: value, done: false };
    }),
    learnedAt: null,
    stage: 0,
    ease: 1,
    lastReview: null,
    nextReview: null,
    flagged: false,
    reviews: [],
  };
}

export function expandReferenceSubjects(
  subjects: Subject[],
  deletedContentIds: readonly string[] = [],
  catalog: Record<string, Record<string, string[]>> = PRF_CONTENTS,
): Subject[] {
  const deleted = new Set(deletedContentIds);
  return subjects
    .filter((subject) => !deleted.has(subject.id))
    .map((subject) => {
      const contents = catalog[subject.id];
      const topics = subject.topics
        .filter((topic) => !deleted.has(topic.id) && !(topic.catalogId && deleted.has(topic.catalogId)))
        .map((topic) => ({
          ...topic,
          subtopics: topic.subtopics.filter((subtopic) => !deleted.has(subtopic.id) && !(subtopic.catalogId && deleted.has(subtopic.catalogId))),
        }));
      if (!contents) return { ...subject, topics };

      for (const [name, subtopics] of Object.entries(contents)) {
        const topicCatalogId = catalogTopicId(subject.id, name);
        if (deleted.has(topicCatalogId)) continue;
        const existingIndex = topics.findIndex((topic) =>
          topic.catalogId === topicCatalogId || topic.id === topicCatalogId || normalizeName(topic.name) === normalizeName(name),
        );
        if (existingIndex < 0) {
          topics.push(referenceTopic(topicCatalogId, name, subtopics));
          continue;
        }

        const existing = topics[existingIndex]!;
        const knownSubtopics = [...existing.subtopics];
        const seenNames = new Set(knownSubtopics.map((subtopic) => normalizeName(subtopic.name)));
        for (const subtopicName of subtopics) {
          const subtopicCatalogId = catalogSubtopicId(topicCatalogId, subtopicName);
          if (deleted.has(subtopicCatalogId)) continue;
          const legacyIndex = subtopics.findIndex((candidate) => normalizeName(candidate) === normalizeName(subtopicName));
          const legacyId = `${existing.id}-ref-s${legacyIndex + 1}`;
          const existingSubtopicIndex = knownSubtopics.findIndex((subtopic) =>
            normalizeName(subtopic.name) === normalizeName(subtopicName) || subtopic.id === legacyId || subtopic.catalogId === subtopicCatalogId,
          );
          if (existingSubtopicIndex >= 0) {
            const matched = knownSubtopics[existingSubtopicIndex]!;
            if (!matched.catalogId) knownSubtopics[existingSubtopicIndex] = { ...matched, catalogId: subtopicCatalogId };
            seenNames.add(normalizeName(subtopicName));
            continue;
          }
          if (deleted.has(legacyId) || seenNames.has(normalizeName(subtopicName))) continue;
          knownSubtopics.push({ id: subtopicCatalogId, catalogId: subtopicCatalogId, name: subtopicName, done: false });
          seenNames.add(normalizeName(subtopicName));
        }
        topics[existingIndex] = { ...existing, catalogId: existing.catalogId ?? topicCatalogId, subtopics: knownSubtopics };
      }
      return { ...subject, topics };
    });
}

export function setTopicChecklist(topic: Topic, checked: boolean, updatedAt = new Date().toISOString()): Topic {
  return { ...topic, checklistDone: checked, subtopics: topic.subtopics.map((sub) => ({ ...sub, done: checked, doneUpdatedAt: updatedAt })) };
}

export function topicChecklistChecked(topic: Topic): boolean {
  return topic.subtopics.length > 0 ? topic.subtopics.every((sub) => sub.done) : topic.checklistDone === true;
}
