import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Lightbulb, Sparkles, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const TIPS = [
  { title: "Modo estudo", text: "Registre o tempo por assunto. Estudo, descanso e interrupções ficam separados no histórico; ao finalizar, preencha o diário de concentração.", to: "/estudar" },
  { title: "Planejador", text: "Escolha quantas matérias estudar em cada dia e quais serão elas. Gere a semana e edite os assuntos, atividades e duração dos blocos.", to: "/planejador" },
  { title: "Preparação PRF", text: "Organize disciplinas e conteúdos do edital, acompanhe seu domínio e registre questões para identificar o que merece mais atenção.", to: "/prf" },
  { title: "Revisões espaçadas", text: "Consulte os assuntos que precisam de revisão. Os intervalos são ajustáveis e seus resultados ajudam a definir a próxima revisão.", to: "/revisoes" },
  { title: "Diário de Concentração", text: "Veja seus obstáculos mais frequentes e estratégias de estudo a partir das respostas registradas ao final das sessões.", to: "/diario" },
  { title: "Meu Desempenho", text: "Compare horários, disciplinas, acertos e concentração. Os gráficos mostram padrões dos seus registros, sem afirmar causas.", to: "/desempenho" },
  { title: "Orientador de Estudos", text: "Receba sugestões para organizar a rotina. Confira a proposta antes de confirmar qualquer substituição do seu cronograma.", to: "/orientador" },
  { title: "Medicação", text: "Registre suas tomadas e consulte a linha do tempo. As janelas de efeito são referências aproximadas, não garantias nem orientações médicas.", to: "/medicacao" },
  { title: "Dados e ajustes", text: "Ajuste metas e lembretes, teste o som dos avisos, exporte relatórios e salve ou restaure um backup dos seus dados.", to: "/dados" },
  { title: "Minha conta", text: "Entre com o Google para sincronizar seus registros privados entre aparelhos. Sem conta, você continua estudando com dados salvos neste dispositivo.", to: "/auth" },
  { title: "Painel de evolução", text: "Acompanhe horas semanais e mensais, questões, acertos, conteúdos dominados, revisões pendentes, consistência e progresso das suas metas.", to: "/" },
  { title: "Histórico de estudos", text: "Cada sessão registra dia, horários, disciplina e assunto. Consulte o tempo de estudo, de descanso e de interrupções, destacadas em vermelho.", to: "/estudar" },
  { title: "Checklist do edital", text: "Marque tópicos e subtópicos concluídos, busque assuntos e acrescente conteúdos próprios. O registro de estudo e as revisões continuam separados da sua lista.", to: "/prf" },
  { title: "Avisos e som", text: "Ative lembretes de estudo, revisões e horários cadastrados. Os pop-ups aparecem no app; som e avisos fora dele dependem do navegador e do Android.", to: "/dados" },
  { title: "Backup e relatórios", text: "Exporte e restaure seus registros em JSON ou gere um relatório PDF dos estudos, sem registros de medicação. A importação pede confirmação antes de substituir dados.", to: "/dados" },
  { title: "Metas de preparação", text: "Defina horas totais, horas semanais, percentual de acertos e data da prova. O progresso do painel é um indicador da rotina, não uma previsão de aprovação.", to: "/dados" },
  { title: "Instalação no Android", text: "No site publicado, use o Chrome para instalar o FocusStudy ou adicioná-lo à tela inicial. Lembretes não são disparados quando o navegador está fechado.", to: "/dados" },
  { title: "Modo noturno", text: "Use o botão de lua ou sol para mudar a aparência. Sua escolha fica salva neste aparelho sem alterar seus registros de estudos.", to: "/" },
  { title: "Privacidade e análise com IA", text: "A análise com IA é opcional e recebe só um resumo agregado dos estudos, sem notas pessoais nem dados de medicação. Seus registros da conta são privados.", to: "/orientador" },
] as const;

const MESSAGES = [
  "Você não precisa fazer tudo hoje. Um bloco de cada vez também constrói uma boa preparação.",
  "Constância vale mais que um dia perfeito. Retome de onde parou e reconheça cada avanço.",
  "Errar uma questão revela o próximo assunto a revisar. Use o erro como ponto de partida, não como julgamento.",
  "Descansar faz parte da rotina. Voltar com calma também é seguir em frente.",
  "Compare seu progresso com o seu próprio caminho. Cada conteúdo compreendido é uma conquista.",
];

export function DashboardTips() {
  const [index, setIndex] = useState(0);
  const [messageIndex, setMessageIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  useEffect(() => {
    if (paused || interacting) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setIndex((current) => (current + 1) % TIPS.length);
      setMessageIndex((current) => (current + 1) % MESSAGES.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [paused, interacting]);
  const tip = TIPS[index] ?? TIPS[0];

  return (
    <section aria-labelledby="dashboard-tips-title" className="border-y py-5" onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)} onFocusCapture={() => setInteracting(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="dashboard-tips-title" className="flex items-center gap-2 text-base font-semibold"><Lightbulb className="size-5 text-primary" />Dicas e inspiração</h2>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-1 text-xs tabular text-muted-foreground">{index + 1}/{TIPS.length}</span>
          <Button variant="ghost" size="icon" aria-label={paused ? "Retomar alternância automática" : "Pausar alternância automática"} title={paused ? "Retomar alternância automática" : "Pausar alternância automática"} aria-pressed={paused} onClick={() => setPaused((current) => !current)}>{paused ? <Play className="size-4" /> : <Pause className="size-4" />}</Button>
          <Button variant="ghost" size="icon" aria-label="Dica anterior" title="Dica anterior" onClick={() => setIndex((i) => (i + TIPS.length - 1) % TIPS.length)}><ArrowLeft className="size-4" /></Button>
          <Button variant="ghost" size="icon" aria-label="Próxima dica" title="Próxima dica" onClick={() => setIndex((i) => (i + 1) % TIPS.length)}><ArrowRight className="size-4" /></Button>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex min-h-44 flex-col items-start" aria-live="polite">
          <h3 className="text-sm font-semibold">{tip.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{tip.text}</p>
          <Button asChild variant="link" className="mt-2 h-auto p-0"><Link to={tip.to}>Abrir {tip.title}<ArrowRight className="size-4" /></Link></Button>
        </div>
        <div className="flex min-h-44 flex-col items-start border-l-2 border-highlight pl-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-accent-foreground"><Sparkles className="size-4" />Um incentivo para hoje</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-foreground" aria-live="polite">{MESSAGES[messageIndex]}</p>
          <Button variant="ghost" size="sm" className="mt-2 px-0 text-primary hover:bg-transparent" onClick={() => setMessageIndex((i) => (i + 1) % MESSAGES.length)}>Outra mensagem<ArrowRight className="size-4" /></Button>
        </div>
      </div>
    </section>
  );
}