import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Lightbulb, Sparkles } from "lucide-react";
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
  { title: "Painel de evolução", text: "Acompanhe horas na semana e no mês, questões, acertos, conteúdos dominados, revisões pendentes, consistência e progresso em relação às suas metas.", to: "/" },
  { title: "Histórico de estudo", text: "Consulte suas sessões por dia, horário, matéria e assunto. O histórico separa estudo e descanso e destaca em vermelho o tempo das interrupções.", to: "/estudar" },
  { title: "Avisos e som", text: "Ative lembretes de estudo, revisão e medicação, teste o pop-up e escolha se quer o som próprio. Avisos fora do aplicativo dependem das permissões do celular.", to: "/dados" },
  { title: "Backup e relatórios", text: "Exporte um backup JSON para guardar seus registros e importe quando precisar restaurá-los. Gere também um relatório PDF do seu acompanhamento.", to: "/dados" },
  { title: "Metas e rotina", text: "Defina disponibilidade semanal, duração dos blocos e descansos, meta de horas, meta de acertos, data da prova e intervalos de revisão nos ajustes.", to: "/dados" },
  { title: "Análise por IA", text: "Peça uma análise ao orientador usando somente um resumo dos estudos. Dados de medicação e notas pessoais não são enviados; nenhuma sugestão altera sua prescrição.", to: "/orientador" },
  { title: "Modo noturno", text: "Alterne entre aparência clara e noturna pelo botão de lua ou sol. Sua escolha fica salva neste aparelho, sem alterar seus registros de estudo.", to: "/" },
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
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setIndex((i) => (i + 1) % TIPS.length);
      setMessageIndex((i) => (i + 1) % MESSAGES.length);
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);
  const tip = TIPS[index] ?? TIPS[0];

  return (
    <section aria-labelledby="dashboard-tips-title" className="border-y py-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="dashboard-tips-title" className="flex items-center gap-2 text-base font-semibold"><Lightbulb className="size-5 text-primary" />Dicas e inspiração</h2>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-1 text-xs tabular text-muted-foreground">{index + 1}/{TIPS.length}</span>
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