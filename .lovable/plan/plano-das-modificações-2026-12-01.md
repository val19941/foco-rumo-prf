# Plano das modificações

## Cronômetro e histórico
- Separar descanso e interrupção: cada botão inicia e encerra seu próprio período, enquanto o tempo de estudo efetivo fica descontado.
- Mostrar os três contadores durante a sessão e salvar descanso e interrupções junto com cada registro.
- Adicionar ao Modo estudo um histórico por dia, com horário de início e fim, disciplina e conteúdo, tempo estudado, descanso e interrupções destacadas em vermelho.

## Planejador mais ágil
- Adicionar a configuração “Matérias por dia” e mostrar em cada dia quais matérias foram escolhidas.
- Limitar a distribuição automática a essa quantidade, preservando prioridades e variedade na semana.
- Permitir editar disciplina, conteúdo, atividade e duração de cada bloco já criado, sem refazer o cronograma inteiro.

## Conta e dados
- Criar uma tela pública de entrada com o botão oficial “Continuar com o Google”.
- Manter o aplicativo utilizável sem conta; ao entrar, mostrar conta conectada, situação da sincronização e opção de sair.
- Guardar uma cópia privada dos dados da aplicação vinculada ao usuário, com acesso restrito ao próprio usuário e sincronização automática após alterações.
- Conservar os dados no aparelho para uso offline; aplicar à primeira entrada a escolha do usuário sobre enviar ou não os registros locais.
- Criar perfil somente se a opção de nome/foto for confirmada.

## Verificação
- Testar os cálculos de estudo, descanso e interrupção e o limite de matérias por dia.
- Conferir no navegador a edição do plano, uma sessão com pausas/interrupções e o histórico resultante.
- Testar o acesso Google disponível no ambiente e informar claramente qualquer etapa que depender de publicação.

## Detalhes técnicos
- Estender os tipos e o armazenamento local sem apagar registros existentes; campos novos recebem zero quando ausentes.
- Criar uma tabela privada de dados por usuário no Lovable Cloud, com permissões e políticas restritas ao titular.
- Usar o fluxo Google gerenciado pelo Lovable Cloud e sincronização com controle de data da última alteração.
