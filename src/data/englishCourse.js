// Curso de Inglês para falantes de português — conteúdo 100% original.
// Método: blocos de sentido (chunks). Em vez de traduzir palavra por palavra,
// o aluno guarda a frase inteira como uma peça pronta e aprende a trocar
// uma peça de cada vez para produzir frases novas.

export const ENGLISH_COURSE_META = {
  id: "ingles",
  title: "Curso de Inglês",
  subtitle: "Inglês prático em blocos de sentido, sem traduzir palavra por palavra",
  icon: "language-outline",
};

// Monta uma pergunta variando a posição da resposta correta entre A, B, C e D,
// para o aluno ler as opções em vez de decorar a letra.
let _posIndex = 0;
const _posPattern = [2, 0, 3, 1, 1, 3, 0, 2, 2, 3, 1, 0];
const q = (prompt, correct, wrongs, explanation) => {
  const pos = _posPattern[_posIndex % _posPattern.length];
  _posIndex += 1;
  const labels = [...wrongs];
  labels.splice(pos, 0, correct);
  return {
    prompt,
    choices: labels.map((label, i) => ({ code: "ABCD"[i], label })),
    answer: "ABCD"[pos],
    explanation,
  };
};

const sec = (id, eyebrow, title, body, bullets, illustration) => ({
  id,
  type: "article",
  eyebrow,
  title,
  body,
  bullets,
  illustration,
});

const lesson = (o) => ({
  id: o.id,
  title: o.title,
  subtitle: o.subtitle,
  icon: o.icon,
  xp: o.xp,
  moduleTitle: o.moduleTitle,
  moduleIndex: o.moduleIndex,
  products: [],
  sections: o.sections,
  tests: [
    {
      id: o.id + "-test",
      title: "Pratique os blocos",
      objective: o.objective,
      questions: o.questions,
    },
  ],
  finalExam: o.finalExam,
});

export const buildEnglishCourse = () => {
  _posIndex = 0;
  return [
    // ============================================================
    // MÓDULO 1 — Cumprimentos e apresentações
    // ============================================================
    lesson({
      id: "en-m1-l1",
      title: "Cumprimentar sem travar",
      subtitle: "Módulo 1 · Cumprimentos e apresentações",
      icon: "hand-left-outline",
      xp: 20,
      moduleTitle: "Cumprimentos e apresentações",
      moduleIndex: 1,
      objective: "Cumprimentar e responder como você está usando blocos prontos.",
      sections: [
        sec(
          "en-m1-l1-s1",
          "Bloco de sentido",
          "Guarde a frase inteira, não as palavras",
          "Em português dizemos «como vai você?», mas em inglês o bloco pronto é How are you? — ele funciona como uma peça só, igual a um «tudo bem?». Se você tentar montar palavra por palavra, sai algo como «How go you?», que ninguém fala. Por isso, nesta lição você não decora palavras soltas: decora o bloco inteiro e a resposta que vem junto com ele.",
          [
            "Hello! / Hi! — Olá! / Oi!",
            "Good morning. — Bom dia. (até o meio-dia)",
            "Good afternoon. — Boa tarde.",
            "Good evening. — Boa noite. (ao chegar, cumprimentando)",
            "How are you? — Como você está? / Tudo bem?",
            "I'm fine, thanks. — Estou bem, obrigado(a).",
          ],
          "chat"
        ),
        sec(
          "en-m1-l1-s2",
          "Monte frases novas",
          "Troque só o final do bloco",
          "O padrão é I'm + como você está. Você mantém o começo I'm e troca só a última peça: I'm fine, I'm good, I'm tired. Repare que em inglês não se diz «I am with tired» nem «I have fine»: o bloco é sempre I'm + a palavra do estado. Repita em voz alta três vezes cada variação, como se estivesse respondendo de verdade.",
          [
            "I'm fine. — Estou bem.",
            "I'm good. — Estou bem. (bem comum no dia a dia)",
            "I'm tired. — Estou cansado(a).",
            "I'm busy. — Estou ocupado(a).",
            "And you? — E você?",
            "Nice to meet you. — Prazer em conhecer você.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Alguém diz: “Good morning! How are you?” Qual é a resposta mais natural?",
          "I'm fine, thanks. And you?",
          ["I have fine, thanks.", "How go you too?", "Good night, I am with fine."],
          "How are you? é um bloco pronto e a resposta pronta é I'm fine, thanks. And you? devolve a pergunta."
        ),
        q(
          "Monte a frase: você quer dizer «Prazer em conhecer você».",
          "Nice to meet you.",
          ["Nice to know you yesterday.", "Pleasure to meet your name.", "I am nice meeting you."],
          "Nice to meet you é o bloco usado na primeira vez que você conhece alguém."
        ),
        q(
          "Complete o bloco: “Good _____, everyone!” (são 9h da manhã)",
          "morning",
          ["night", "evening", "afternoon"],
          "De manhã o bloco é Good morning. Good evening é ao chegar à noite, e Good night é ao se despedir para dormir."
        ),
        q(
          "Qual frase significa «Estou cansado» do jeito que um nativo fala?",
          "I'm tired.",
          ["I am with tired.", "I have tired.", "I tired am."],
          "O padrão é I'm + estado: I'm tired. Nada de traduzir o «estou com» do português."
        ),
        q(
          "Você chega a um lugar às 19h e quer cumprimentar. O que você diz?",
          "Good evening!",
          ["Good night, see you in bed!", "Good morning!", "Good afternoon yesterday!"],
          "Ao chegar à noite, cumprimenta-se com Good evening. Good night é despedida, como «boa noite, até amanhã»."
        ),
        q(
          "Traduza a ideia, não as palavras: «Oi, tudo bem?»",
          "Hi, how are you?",
          ["Hi, all good you are?", "Hi, everything well?", "Hi, how go you?"],
          "A ideia «tudo bem?» em inglês vive dentro do bloco How are you?, não numa tradução palavra por palavra."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete com o bloco certo — “I'm _____, thanks.” (você está bem)",
          "fine",
          ["with fine", "have fine", "fine am"],
          "I'm fine é o bloco completo: I'm + estado, sem «with» e sem «have»."
        ),
        q(
          "Revisão: são 15h. Qual cumprimento combina com o horário?",
          "Good afternoon!",
          ["Good morning!", "Good night!", "Good evening, good sleep!"],
          "À tarde o bloco é Good afternoon."
        ),
        q(
          "Revisão: alguém acabou de se apresentar a você. Resposta natural:",
          "Nice to meet you too.",
          ["I meet you nice also yesterday.", "Good night to meet you.", "I am with pleasure you."],
          "Nice to meet you too devolve o prazer de conhecer a pessoa; o too no final faz o papel do «também»."
        ),
      ],
    }),
    lesson({
      id: "en-m1-l2",
      title: "Apresentar você em 4 blocos",
      subtitle: "Módulo 1 · Cumprimentos e apresentações",
      icon: "person-outline",
      xp: 20,
      moduleTitle: "Cumprimentos e apresentações",
      moduleIndex: 1,
      objective: "Dizer seu nome, de onde você é, onde mora e com o que trabalha.",
      sections: [
        sec(
          "en-m1-l2-s1",
          "Bloco de sentido",
          "My name is… é uma peça só",
          "«Meu nome é Ana» vira My name is Ana — até aqui parece tradução direta. O problema aparece em «sou do Brasil»: quem traduz palavra por palavra diz «I am of Brazil». O bloco certo é I'm from Brazil, porque from carrega a ideia de origem. Guarde cada apresentação como uma peça inteira e só troque o nome, o lugar ou a profissão.",
          [
            "My name is Ana. — Meu nome é Ana.",
            "I'm from Brazil. — Sou do Brasil.",
            "I live in São Paulo. — Moro em São Paulo.",
            "I work with computers. — Trabalho com computadores.",
            "What's your name? — Qual é o seu nome?",
            "Where are you from? — De onde você é?",
          ],
          "people"
        ),
        sec(
          "en-m1-l2-s2",
          "Monte frases novas",
          "Troque uma peça de cada vez",
          "Veja o molde: I'm from + lugar, I live in + cidade, I work as a + profissão. Trocando só a última peça você cria frases novas sem pensar em gramática: I'm from Portugal, I live in Lisbon, I work as a painter. Atenção: profissão pede a antes — I work as a painter, nunca «I work as painter».",
          [
            "I'm from Portugal. — Sou de Portugal.",
            "I live in Lisbon. — Moro em Lisboa.",
            "I work as a painter. — Trabalho como pintor.",
            "I work as a teacher. — Trabalho como professor(a).",
            "What do you do? — O que você faz? (profissão)",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Sou do Brasil».",
          "I'm from Brazil.",
          ["I am of Brazil.", "I from Brazil am.", "My origin is Brazil of."],
          "Origem se diz com o bloco I'm from + lugar. O «de» do português não vira «of» aqui."
        ),
        q(
          "Alguém pergunta: “Where are you from?” O que a pessoa quer saber?",
          "De onde você é",
          ["Onde você mora agora", "Qual é o seu nome", "Com o que você trabalha"],
          "Where are you from? pergunta a origem. Para moradia atual, seria Where do you live?"
        ),
        q(
          "Complete o bloco: “I work as _____ painter.”",
          "a",
          ["the one", "of", "— (nada)"],
          "Profissão em inglês pede a: I work as a painter."
        ),
        q(
          "Qual é a forma natural de dizer «Moro em Lisboa»?",
          "I live in Lisbon.",
          ["I live at Lisbon city.", "I am living of Lisbon.", "My house lives Lisbon."],
          "O bloco é I live in + cidade. In acompanha cidades e países."
        ),
        q(
          "Numa conversa, perguntam: “What do you do?” A resposta que combina é:",
          "I work as a builder.",
          ["I do fine, thanks.", "I do from Brazil.", "I am doing my name."],
          "What do you do? pergunta a profissão, então a resposta usa I work as a…"
        ),
        q(
          "Traduza a ideia: «Meu nome é Carlos, prazer!»",
          "My name is Carlos, nice to meet you!",
          ["My name Carlos is, pleasure!", "I call me Carlos, pleasure!", "The name of me is Carlos, nice!"],
          "My name is… + Nice to meet you são os dois blocos prontos dessa situação."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I'm _____ São Tomé.” (origem)",
          "from",
          ["of", "with", "in of"],
          "I'm from + lugar é o bloco de origem."
        ),
        q(
          "Revisão: qual pergunta pede o nome da pessoa?",
          "What's your name?",
          ["Where are you from?", "What do you do?", "How are you from?"],
          "What's your name? é o bloco para perguntar o nome."
        ),
        q(
          "Revisão: monte «Trabalho como eletricista».",
          "I work as an electrician.",
          ["I work as electrician.", "I am work electrician.", "I work of electrician."],
          "I work as a/an + profissão; antes de som de vogal, a vira an: an electrician."
        ),
      ],
    }),
    lesson({
      id: "en-m1-l3",
      title: "Gentilezas e despedidas",
      subtitle: "Módulo 1 · Cumprimentos e apresentações",
      icon: "heart-outline",
      xp: 20,
      moduleTitle: "Cumprimentos e apresentações",
      moduleIndex: 1,
      objective: "Pedir licença, agradecer e se despedir com naturalidade.",
      sections: [
        sec(
          "en-m1-l3-s1",
          "Bloco de sentido",
          "You're welcome não é «você é bem-vindo»",
          "Quando alguém agradece, a resposta pronta é You're welcome — que ao pé da letra pareceria «você é bem-vindo», mas na prática significa «de nada». É a prova de que bloco não se traduz palavra por palavra: guarda-se a situação junto com a frase. O mesmo vale para Excuse me, que serve para pedir licença e chamar atenção com educação.",
          [
            "Please. — Por favor.",
            "Thank you very much. — Muito obrigado(a).",
            "You're welcome. — De nada.",
            "Excuse me. — Com licença. / Desculpe chamar.",
            "I'm sorry. — Desculpe. (pedindo desculpa)",
            "No problem. — Sem problema.",
          ],
          "chat"
        ),
        sec(
          "en-m1-l3-s2",
          "Monte frases novas",
          "See you + quando",
          "Para se despedir, o molde é See you + momento: See you later (até logo), See you tomorrow (até amanhã), See you on Monday (até segunda). Troque só o final e você já tem despedida para qualquer situação. E para desejar um bom dia ao sair: Have a good day!",
          [
            "See you later. — Até logo.",
            "See you tomorrow. — Até amanhã.",
            "See you on Monday. — Até segunda-feira.",
            "Have a good day! — Tenha um bom dia!",
            "Goodbye! / Bye! — Tchau!",
          ],
          "routine"
        ),
      ],
      questions: [
        q(
          "Alguém diz: “Thank you very much!” Resposta natural:",
          "You're welcome.",
          ["You are welcome to my house.", "Thanks you too much.", "Please welcome."],
          "You're welcome é o bloco «de nada», mesmo que a tradução literal engane."
        ),
        q(
          "Você precisa passar por um corredor apertado. O que você diz?",
          "Excuse me, please.",
          ["Sorry me pass.", "Licence for me pass.", "I am excuse."],
          "Excuse me é o bloco para pedir licença e chamar atenção com educação."
        ),
        q(
          "Complete o bloco: “See you _____.” (você volta amanhã)",
          "tomorrow",
          ["yesterday", "later tomorrow night sleep", "goodbye"],
          "See you + momento: See you tomorrow = até amanhã."
        ),
        q(
          "Monte a frase: «Tenha um bom dia!»",
          "Have a good day!",
          ["Have one day good!", "You have day good!", "Good day have you!"],
          "Have a good day! é o bloco pronto de despedida durante o dia."
        ),
        q(
          "Você pisou no pé de alguém sem querer. O bloco certo é:",
          "I'm sorry!",
          ["Excuse my foot please thank you.", "I am with sorry.", "Sorry is me."],
          "I'm sorry pede desculpa por algo que aconteceu; Excuse me chama atenção ou pede licença."
        ),
        q(
          "Traduza a ideia: «Até logo, obrigado por tudo!»",
          "See you later, thanks for everything!",
          ["Until later, obliged for all!", "See you late, thanks of everything!", "To logo, thank you for all things of."],
          "See you later + thanks for everything: dois blocos prontos, nenhuma tradução palavra por palavra."
        ),
      ],
      finalExam: [
        q(
          "Revisão: «Muito obrigado» em inglês natural é:",
          "Thank you very much.",
          ["Very obliged thank you.", "Thanks much very.", "I thank you with much."],
          "Thank you very much é o bloco completo de agradecimento forte."
        ),
        q(
          "Revisão: complete — “See you _____ Monday.”",
          "on",
          ["in", "at of", "— (nada)"],
          "Dias da semana pedem on: See you on Monday."
        ),
        q(
          "Revisão: a pessoa diz “I'm sorry I'm late.” Você responde com gentileza:",
          "No problem.",
          ["You're welcome late.", "Excuse me problem.", "Good night problem."],
          "No problem aceita o pedido de desculpa de forma leve e natural."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 2 — Blocos com I am / I'm
    // ============================================================
    lesson({
      id: "en-m2-l1",
      title: "I'm hungry: sensações sem «com»",
      subtitle: "Módulo 2 · Blocos com I am / I'm",
      icon: "restaurant-outline",
      xp: 25,
      moduleTitle: "Blocos com I am / I'm",
      moduleIndex: 2,
      objective: "Dizer fome, sede, cansaço e pressa com I'm + sensação.",
      sections: [
        sec(
          "en-m2-l1-s1",
          "Bloco de sentido",
          "«Estou com fome» não tem «com» em inglês",
          "Este é o erro clássico de quem traduz do português: «estou com fome» vira «I am with hunger» ou «I have hungry». Em inglês, fome é um estado que você «é» naquele momento: I'm hungry. O mesmo vale para sede, cansaço e pressa — tudo entra no molde I'm + sensação, como uma peça única.",
          [
            "I'm hungry. — Estou com fome.",
            "I'm thirsty. — Estou com sede.",
            "I'm tired. — Estou cansado(a).",
            "I'm in a hurry. — Estou com pressa.",
            "I'm late. — Estou atrasado(a).",
            "I'm ready. — Estou pronto(a).",
          ],
          "food"
        ),
        sec(
          "en-m2-l1-s2",
          "Monte frases novas",
          "Um molde, muitas sensações",
          "O molde é I'm + sensação. Troque só a última peça: I'm busy (ocupado), I'm happy (feliz), I'm worried (preocupado). Para deixar mais forte, coloque very antes da sensação: I'm very tired. E para negar, o bloco vira I'm not + sensação: I'm not hungry — «não estou com fome».",
          [
            "I'm busy. — Estou ocupado(a).",
            "I'm happy. — Estou feliz.",
            "I'm worried. — Estou preocupado(a).",
            "I'm very tired. — Estou muito cansado(a).",
            "I'm not hungry. — Não estou com fome.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Estou com sede».",
          "I'm thirsty.",
          ["I am with thirst.", "I have thirsty.", "I thirst am."],
          "Sede também é estado: I'm thirsty, sem «with» e sem «have»."
        ),
        q(
          "Alguém diz: “I'm in a hurry!” O que a pessoa quer dizer?",
          "Estou com pressa",
          ["Estou com fome", "Estou atrasado para dormir", "Estou pronto"],
          "I'm in a hurry é o bloco «estou com pressa»."
        ),
        q(
          "Complete o bloco: “I'm _____ hungry, thanks.” (você não quer comer)",
          "not",
          ["no", "with no", "never of"],
          "A negação entra no meio do bloco: I'm not hungry."
        ),
        q(
          "Qual frase um nativo diria para «Estou muito cansado»?",
          "I'm very tired.",
          ["I am with much tired.", "I have very tired.", "I'm tired very much of."],
          "Very vem antes da sensação: I'm very tired."
        ),
        q(
          "Na conversa: “Are you ready?” — “Yes, _____.”",
          "I'm ready",
          ["I have ready", "I am with ready", "ready I have"],
          "A resposta repete o bloco: I'm ready."
        ),
        q(
          "Traduza a ideia: «Desculpe, estou atrasado».",
          "Sorry, I'm late.",
          ["Sorry, I am with late.", "Sorry, I have late.", "Sorry, late is me."],
          "I'm late é o bloco «estou atrasado» — estado, não posse."
        ),
      ],
      finalExam: [
        q(
          "Revisão: «Estou com fome» do jeito certo:",
          "I'm hungry.",
          ["I have hungry.", "I am with hungry.", "Hungry is with me."],
          "I'm hungry: o molde I'm + sensação resolve tudo."
        ),
        q(
          "Revisão: complete — “I'm _____ busy today.” (muito ocupado)",
          "very",
          ["much of", "with", "have"],
          "Very reforça a sensação: I'm very busy."
        ),
        q(
          "Revisão: o que significa “I'm not tired”?",
          "Não estou cansado",
          ["Estou muito cansado", "Não tenho cansaço ontem", "Estou com pressa"],
          "I'm not + sensação nega o estado: I'm not tired."
        ),
      ],
    }),
    lesson({
      id: "en-m2-l2",
      title: "I'm at work, I'm on my way",
      subtitle: "Módulo 2 · Blocos com I am / I'm",
      icon: "location-outline",
      xp: 25,
      moduleTitle: "Blocos com I am / I'm",
      moduleIndex: 2,
      objective: "Dizer onde você está e que já está a caminho.",
      sections: [
        sec(
          "en-m2-l2-s1",
          "Bloco de sentido",
          "Onde você está também é bloco",
          "«Estou no trabalho» em inglês é I'm at work — repare que não há «the»: o bloco é at work, at home, at school, como se fossem lugares-atividade, não prédios. Quem traduz palavra por palavra diz «I am in the work» e soa estranho. Guarde o bloco com a preposição junto, porque ela faz parte da peça.",
          [
            "I'm at work. — Estou no trabalho.",
            "I'm at home. — Estou em casa.",
            "I'm on my way. — Estou a caminho.",
            "I'm in the car. — Estou no carro.",
            "I'm here. — Estou aqui.",
            "I'm almost there. — Estou quase chegando.",
          ],
          "travel"
        ),
        sec(
          "en-m2-l2-s2",
          "Monte frases novas",
          "Troque o lugar, mantenha o molde",
          "O molde I'm at + lugar-atividade aceita work, home e school sem «the». Já para lugares específicos, o bloco muda: I'm at the airport, I'm at the hotel. E para tranquilizar quem espera: I'm on my way e I'm almost there são os dois blocos que você mais vai usar no telefone.",
          [
            "I'm at school. — Estou na escola.",
            "I'm at the airport. — Estou no aeroporto.",
            "I'm at the hotel. — Estou no hotel.",
            "I'm not at home. — Não estou em casa.",
            "Where are you? — Onde você está?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Estou no trabalho».",
          "I'm at work.",
          ["I am in the work.", "I stay work.", "Work is with me."],
          "O bloco é I'm at work, sem «the» e com at fazendo parte da peça."
        ),
        q(
          "Alguém liga e pergunta: “Where are you?” Você já saiu e está indo. Resposta natural:",
          "I'm on my way.",
          ["I am in the way of me.", "I go way now me.", "My way is I."],
          "I'm on my way é o bloco «estou a caminho»."
        ),
        q(
          "Complete o bloco: “I'm _____ home now.”",
          "at",
          ["in the", "on of", "with"],
          "Em casa é at home, outro bloco sem «the»."
        ),
        q(
          "Qual frase significa «Estou quase chegando»?",
          "I'm almost there.",
          ["I am near to arrive of.", "Almost I arrive there is.", "I have almost arrival."],
          "I'm almost there tranquiliza quem está esperando por você."
        ),
        q(
          "Você está no aeroporto. Como você avisa?",
          "I'm at the airport.",
          ["I'm at airport of.", "I am in airport the.", "Airport is at me."],
          "Lugar específico pede the: I'm at the airport."
        ),
        q(
          "Traduza a ideia: «Não estou em casa, estou no carro».",
          "I'm not at home, I'm in the car.",
          ["I no stay home, I stay car.", "Not I home, car with me.", "I am not of home, I am of car."],
          "I'm not at home + I'm in the car: dois blocos de lugar prontos."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I'm _____ my way.”",
          "on",
          ["in", "at of", "with"],
          "On my way é a peça fixa: I'm on my way."
        ),
        q(
          "Revisão: «Estou aqui» em inglês é:",
          "I'm here.",
          ["I stay here of.", "Here is me.", "I have here."],
          "I'm here é o bloco curto para dizer que você chegou."
        ),
        q(
          "Revisão: qual bloco NÃO leva «the»?",
          "I'm at work.",
          ["I'm at the hotel.", "I'm at the airport.", "I'm in the car."],
          "Work, home e school são lugares-atividade: at work, sem the."
        ),
      ],
    }),
    lesson({
      id: "en-m2-l3",
      title: "Are you ready? Perguntar e negar",
      subtitle: "Módulo 2 · Blocos com I am / I'm",
      icon: "help-circle-outline",
      xp: 25,
      moduleTitle: "Blocos com I am / I'm",
      moduleIndex: 2,
      objective: "Perguntar estados com Are you…? e responder curto.",
      sections: [
        sec(
          "en-m2-l3-s1",
          "Bloco de sentido",
          "A pergunta vira o bloco de cabeça para baixo",
          "Você já sabe dizer I'm ready. Para perguntar, o bloco se inverte: Are you ready? Não existe «You are ready?» como pergunta normal, nem «Do you ready?» — o are simplesmente pula para a frente. E a resposta curta é Yes, I am ou No, I'm not: não repita a frase inteira toda vez, o bloco curto soa muito mais natural.",
          [
            "Are you ready? — Você está pronto(a)?",
            "Are you busy? — Você está ocupado(a)?",
            "Are you okay? — Você está bem?",
            "Yes, I am. — Sim, estou.",
            "No, I'm not. — Não, não estou.",
            "I'm not sure. — Não tenho certeza.",
          ],
          "question"
        ),
        sec(
          "en-m2-l3-s2",
          "Monte frases novas",
          "Are you + qualquer estado",
          "O molde Are you + estado serve para tudo que você aprendeu: Are you hungry? Are you tired? Are you at home? Para falar de outra pessoa, troque a peça da frente: Is he ready? (ele), Is she busy? (ela). E I'm sure / I'm not sure são blocos de ouro para opinar sem travar.",
          [
            "Are you hungry? — Você está com fome?",
            "Is he ready? — Ele está pronto?",
            "Is she busy? — Ela está ocupada?",
            "I'm sure. — Tenho certeza.",
            "Are you sure? — Você tem certeza?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a pergunta: «Você está ocupado?»",
          "Are you busy?",
          ["You are busy?", "Do you busy?", "Busy you are?"],
          "A pergunta inverte o bloco: Are you + estado."
        ),
        q(
          "“Are you tired?” — resposta curta e natural para «não»:",
          "No, I'm not.",
          ["No, I not tired am.", "No, tired no.", "No, I have not tired."],
          "No, I'm not é a resposta curta padrão para perguntas com Are you…?"
        ),
        q(
          "Complete o bloco: “_____ she busy?” (ela está ocupada?)",
          "Is",
          ["Are", "Do", "Have"],
          "Para he/she o bloco começa com Is: Is she busy?"
        ),
        q(
          "O que significa “I'm not sure”?",
          "Não tenho certeza",
          ["Não estou pronto", "Não estou em casa", "Não estou com pressa"],
          "I'm not sure é o bloco para quando você não sabe ao certo."
        ),
        q(
          "Na conversa: “Are you okay?” Você está bem. Resposta natural:",
          "Yes, I'm fine, thanks.",
          ["Yes, I have okay.", "Okay is with me yes.", "I am okay of thanks."],
          "Yes, I'm fine, thanks combina a resposta curta com o bloco de estado."
        ),
        q(
          "Traduza a ideia: «Ele está pronto?»",
          "Is he ready?",
          ["Are he ready?", "He is ready question?", "Do he ready?"],
          "Is he + estado pergunta sobre ele; Are é só para you/we/they."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “Are you _____?” (com fome)",
          "hungry",
          ["with hungry", "have hungry", "hunger of"],
          "Are you hungry? usa o mesmo estado do bloco I'm hungry."
        ),
        q(
          "Revisão: resposta curta para “Are you ready?” dizendo que sim:",
          "Yes, I am.",
          ["Yes, I ready have.", "Yes, ready am I of.", "Yes, I am with ready."],
          "Yes, I am é a resposta curta natural."
        ),
        q(
          "Revisão: «Tenho certeza» em inglês é:",
          "I'm sure.",
          ["I have sure.", "I am with sure.", "Sure is mine."],
          "I'm sure / I'm not sure são blocos prontos de opinião."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 3 — Família e pessoas
    // ============================================================
    lesson({
      id: "en-m3-l1",
      title: "This is my brother",
      subtitle: "Módulo 3 · Família e pessoas",
      icon: "people-outline",
      xp: 20,
      moduleTitle: "Família e pessoas",
      moduleIndex: 3,
      objective: "Apresentar familiares e amigos com This is my…",
      sections: [
        sec(
          "en-m3-l1-s1",
          "Bloco de sentido",
          "Apresentar alguém é This is…",
          "Para apresentar uma pessoa, o bloco é This is my brother — mesmo que «this» ao pé da letra seja «isto». Quem traduz palavra por palavra diz «He is my brother» apontando para a pessoa, o que soa como descrição, não apresentação. Guarde: apresentando = This is…; falando da pessoa depois = He is… / She is…",
          [
            "This is my mother. — Esta é minha mãe.",
            "This is my father. — Este é meu pai.",
            "This is my brother. — Este é meu irmão.",
            "This is my sister. — Esta é minha irmã.",
            "This is my friend. — Este(a) é meu amigo(a).",
            "This is my wife. / my husband. — Minha esposa. / Meu marido.",
          ],
          "people"
        ),
        sec(
          "en-m3-l1-s2",
          "Monte frases novas",
          "This is my + pessoa",
          "O molde This is my + pessoa aceita qualquer familiar: son (filho), daughter (filha), boss (chefe), neighbor (vizinho). Para apresentar duas pessoas ou mais, o bloco muda para These are…: These are my parents (meus pais). Repita apresentando fotos da sua família em voz alta — é assim que o bloco gruda.",
          [
            "This is my son. — Este é meu filho.",
            "This is my daughter. — Esta é minha filha.",
            "These are my parents. — Estes são meus pais.",
            "These are my friends. — Estes são meus amigos.",
            "This is my boss. — Este é meu chefe.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Você está apresentando sua irmã a um colega. Monte a frase:",
          "This is my sister.",
          ["She is my sister presenting.", "This sister is of me.", "My sister this is here."],
          "Apresentando alguém, o bloco é This is my + pessoa."
        ),
        q(
          "O que significa “These are my parents”?",
          "Estes são meus pais",
          ["Este é meu pai", "Aqueles são meus amigos", "Estes são meus filhos"],
          "These are… apresenta mais de uma pessoa; parents = pai e mãe juntos."
        ),
        q(
          "Complete o bloco: “This is my _____.” (meu marido)",
          "husband",
          ["wife", "brother of marriage", "man of me"],
          "Husband é marido; wife é esposa. São peças fixas do bloco."
        ),
        q(
          "Qual frase apresenta seu filho corretamente?",
          "This is my son.",
          ["This is my child man.", "He this is my son here.", "My son this presents."],
          "This is my son: molde de apresentação + son (filho)."
        ),
        q(
          "Na conversa, alguém apresenta: “This is my friend, Lucas.” Resposta natural:",
          "Nice to meet you, Lucas.",
          ["Nice to meet your friend of you.", "Hello friend of him.", "I meet Lucas nice yesterday."],
          "Nice to meet you é a resposta pronta ao conhecer alguém apresentado."
        ),
        q(
          "Traduza a ideia: «Estes são meus amigos».",
          "These are my friends.",
          ["This are my friends.", "These is my friends.", "My friends these are of me."],
          "Plural pede These are…; singular, This is…"
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “This is my _____.” (minha mãe)",
          "mother",
          ["father", "sister of mother", "mom of me is"],
          "Mother é mãe; father é pai."
        ),
        q(
          "Revisão: apresentar o chefe:",
          "This is my boss.",
          ["This boss is of me.", "He presents my boss.", "Boss this is mine."],
          "This is my boss usa o mesmo molde da família."
        ),
        q(
          "Revisão: qual bloco apresenta UMA pessoa?",
          "This is my daughter.",
          ["These are my daughter.", "These is my daughters one.", "This are my daughter."],
          "Uma pessoa: This is…; várias: These are…"
        ),
      ],
    }),
    lesson({
      id: "en-m3-l2",
      title: "He is, she is, his, her",
      subtitle: "Módulo 3 · Família e pessoas",
      icon: "person-circle-outline",
      xp: 25,
      moduleTitle: "Família e pessoas",
      moduleIndex: 3,
      objective: "Falar dele e dela sem confundir his e her.",
      sections: [
        sec(
          "en-m3-l2-s1",
          "Bloco de sentido",
          "His é dele, her é dela — sempre",
          "Em português, «seu irmão» pode ser dele ou dela; em inglês, a peça muda conforme o dono: his brother (irmão dele), her brother (irmão dela). O erro típico é usar his para todo mundo. Outro bloco que salva: He's… e She's… descrevem a pessoa — He's tall (ele é alto), She's kind (ela é gentil).",
          [
            "He's my brother. — Ele é meu irmão.",
            "She's my sister. — Ela é minha irmã.",
            "His name is Pedro. — O nome dele é Pedro.",
            "Her name is Maria. — O nome dela é Maria.",
            "He's tall. — Ele é alto.",
            "She's very kind. — Ela é muito gentil.",
          ],
          "people"
        ),
        sec(
          "en-m3-l2-s2",
          "Monte frases novas",
          "Troque a pessoa, ajuste a peça",
          "O molde é He's/She's + descrição ou lugar: He's at work, She's at home, They're busy (eles estão ocupados). E o possessivo acompanha o dono, não a coisa: her father é o pai dela, mesmo sendo homem. Pense «de quem é?» antes de escolher his ou her.",
          [
            "He's at work. — Ele está no trabalho.",
            "She's at home. — Ela está em casa.",
            "They're busy. — Eles estão ocupados.",
            "Her father is tall. — O pai dela é alto.",
            "His mother is kind. — A mãe dele é gentil.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «O nome dela é Maria».",
          "Her name is Maria.",
          ["His name is Maria.", "She name is Maria.", "The name of her Maria is."],
          "Dela = her: Her name is Maria."
        ),
        q(
          "O que significa “He's at work”?",
          "Ele está no trabalho",
          ["Ela está no trabalho", "Ele está em casa", "Eles estão ocupados"],
          "He's = he is: ele está. She's seria ela."
        ),
        q(
          "Complete o bloco: “_____ father is tall.” (o pai dela)",
          "Her",
          ["His", "She", "He"],
          "O possessivo segue o dono: pai dela = her father."
        ),
        q(
          "Qual frase diz «Eles estão ocupados»?",
          "They're busy.",
          ["He's busy they.", "They is busy.", "Busy are of them."],
          "They're + estado descreve o grupo: They're busy."
        ),
        q(
          "Na conversa: “Is she your sister?” — “Yes, _____.”",
          "she is",
          ["her is", "she are", "is she yes"],
          "A resposta curta repete she is: Yes, she is."
        ),
        q(
          "Traduza a ideia: «A mãe dele é muito gentil».",
          "His mother is very kind.",
          ["Her mother is very kind of him.", "He mother is much kind.", "Mother of he is very kind."],
          "Dele = his, mesmo falando da mãe: His mother…"
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “_____ name is Pedro.” (o nome dele)",
          "His",
          ["Her", "He", "Him of"],
          "Dele = his: His name is Pedro."
        ),
        q(
          "Revisão: «Ela é minha irmã» em inglês:",
          "She's my sister.",
          ["Her is my sister.", "She sister mine is.", "Is she my sister yes."],
          "She's + pessoa descreve quem ela é."
        ),
        q(
          "Revisão: o que significa “She's at home”?",
          "Ela está em casa",
          ["Ele está em casa", "Ela está no trabalho", "A casa dela é grande"],
          "She's at home: ela + at home, o bloco de lugar que você já conhece."
        ),
      ],
    }),
    lesson({
      id: "en-m3-l3",
      title: "I have two children",
      subtitle: "Módulo 3 · Família e pessoas",
      icon: "home-outline",
      xp: 25,
      moduleTitle: "Família e pessoas",
      moduleIndex: 3,
      objective: "Falar da sua família com I have e perguntar com Do you have…?",
      sections: [
        sec(
          "en-m3-l3-s1",
          "Bloco de sentido",
          "I have é para o que você «tem» na família",
          "Sensação era I'm hungry, mas família é posse: I have two children (tenho dois filhos). Repare que children já é o plural de child — nada de «childs». E no dia a dia, muita gente diz kids para filhos/crianças: I have two kids soa bem natural numa conversa.",
          [
            "I have two children. — Tenho dois filhos.",
            "I have a brother. — Tenho um irmão.",
            "I have a sister. — Tenho uma irmã.",
            "I'm married. — Sou casado(a).",
            "I'm single. — Sou solteiro(a).",
            "I don't have children. — Não tenho filhos.",
          ],
          "people"
        ),
        sec(
          "en-m3-l3-s2",
          "Monte frases novas",
          "Do you have…? pergunta sem traduzir",
          "Para perguntar, o bloco é Do you have…? — esse do não se traduz, ele só abre a pergunta: Do you have children? Do you have a brother? E para quantidade: How many children do you have? Guarde a pergunta inteira como peça, igual você fez com How are you?",
          [
            "Do you have children? — Você tem filhos?",
            "Do you have a brother? — Você tem irmão?",
            "How many children do you have? — Quantos filhos você tem?",
            "I have one daughter. — Tenho uma filha.",
            "We have a big family. — Temos uma família grande.",
          ],
          "question"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Tenho dois filhos».",
          "I have two children.",
          ["I have two childs.", "I am with two children.", "Two children have me."],
          "Children já é plural; I have + família é o molde."
        ),
        q(
          "Alguém pergunta: “Do you have children?” O que a pessoa quer saber?",
          "Se você tem filhos",
          ["Quantos anos seus filhos têm", "Onde seus filhos moram", "Se você é casado"],
          "Do you have…? pergunta se a pessoa tem aquilo."
        ),
        q(
          "Complete o bloco: “How _____ children do you have?”",
          "many",
          ["much", "old", "have"],
          "Quantidade de coisas contáveis usa How many…?"
        ),
        q(
          "Qual frase significa «Não tenho filhos»?",
          "I don't have children.",
          ["I have no children of me.", "I not have children.", "Children I don't."],
          "A negação é I don't have…: o don't faz o trabalho do «não»."
        ),
        q(
          "Na conversa: “Are you married?” — “Yes, _____.”",
          "I am",
          ["I have married", "married is me", "I do married"],
          "Married é estado com I'm, então a resposta curta é Yes, I am."
        ),
        q(
          "Traduza a ideia: «Tenho uma irmã e um irmão».",
          "I have a sister and a brother.",
          ["I have one sister and one brother of me.", "Sister and brother have I.", "I am with a sister and brother."],
          "I have a… + and + a… monta a família peça por peça."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I _____ a brother.”",
          "have",
          ["am with", "has", "having of"],
          "Família é posse: I have a brother."
        ),
        q(
          "Revisão: perguntar «Você tem irmã?»",
          "Do you have a sister?",
          ["Have you sister question?", "You have a sister yes?", "Are you have a sister?"],
          "Do you have…? é o bloco de pergunta de posse."
        ),
        q(
          "Revisão: “I'm single” significa:",
          "Sou solteiro(a)",
          ["Tenho um filho", "Estou sozinho em casa", "Sou casado"],
          "Single/married são estados com I'm: I'm single, I'm married."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 4 — Rotina e horários
    // ============================================================
    lesson({
      id: "en-m4-l1",
      title: "Minha rotina em blocos",
      subtitle: "Módulo 4 · Rotina e horários",
      icon: "sunny-outline",
      xp: 25,
      moduleTitle: "Rotina e horários",
      moduleIndex: 4,
      objective: "Contar seu dia com verbos de rotina no presente.",
      sections: [
        sec(
          "en-m4-l1-s1",
          "Bloco de sentido",
          "Rotina não usa I'm: I wake up",
          "«Eu acordo cedo» não é «I am wake up early» — rotina usa o verbo direto: I wake up early. O I'm que você aprendeu é para estado e lugar; para ação que se repete todo dia, o bloco é I + verbo. Outro detalhe: wake up é acordar (abrir os olhos) e get up é levantar da cama; são dois blocos diferentes.",
          [
            "I wake up early. — Acordo cedo.",
            "I get up at six. — Levanto às seis.",
            "I go to work. — Vou para o trabalho.",
            "I start work at eight. — Começo a trabalhar às oito.",
            "I finish work at five. — Termino de trabalhar às cinco.",
            "I go home. — Vou para casa.",
          ],
          "routine"
        ),
        sec(
          "en-m4-l1-s2",
          "Monte frases novas",
          "I + verbo + quando",
          "O molde I + verbo aceita qualquer ação da rotina: I have breakfast (tomo café da manhã), I take a shower (tomo banho), I go to bed (vou dormir). Para fechar a frase, acrescente o quando: every day (todo dia), in the morning (de manhã), at night (à noite). Repare: have breakfast é bloco — nada de «I eat the breakfast of morning».",
          [
            "I have breakfast at home. — Tomo café da manhã em casa.",
            "I take a shower. — Tomo banho.",
            "I have lunch at work. — Almoço no trabalho.",
            "I go to bed late. — Vou dormir tarde.",
            "I work every day. — Trabalho todo dia.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Acordo cedo todo dia».",
          "I wake up early every day.",
          ["I am wake up early every day.", "I wake early up day every.", "Early wake is me every day."],
          "Rotina é I + verbo: I wake up early every day."
        ),
        q(
          "O que significa “I finish work at five”?",
          "Termino de trabalhar às cinco",
          ["Começo a trabalhar às cinco", "Vou para casa às cinco da manhã", "Trabalho cinco dias"],
          "Finish work = terminar o trabalho; start work seria começar."
        ),
        q(
          "Complete o bloco: “I go _____ work by bus.”",
          "to",
          ["for the", "at of", "— (nada)"],
          "Ir para o trabalho é go to work; mas ir para casa é go home, sem to."
        ),
        q(
          "Qual frase diz «Tomo café da manhã em casa»?",
          "I have breakfast at home.",
          ["I eat the morning coffee in house.", "Breakfast is with me home.", "I am breakfast at home."],
          "Have breakfast é o bloco; at home você já conhece."
        ),
        q(
          "Na conversa: “What time do you get up?” Resposta natural:",
          "I get up at six.",
          ["I get up in six hours of.", "Get up is six me.", "I am get up six."],
          "What time…? pede a hora, e a resposta repete o bloco com at + hora."
        ),
        q(
          "Traduza a ideia: «Vou dormir tarde».",
          "I go to bed late.",
          ["I go sleep late of bed.", "I am go to bed late.", "Late bed goes me."],
          "Go to bed é o bloco «ir dormir/para a cama»."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I _____ work at eight.” (começo)",
          "start",
          ["am start", "starts of", "starting me"],
          "I start work at eight: rotina sem I'm."
        ),
        q(
          "Revisão: «Vou para casa» em inglês é:",
          "I go home.",
          ["I go to home.", "I go at home of.", "Home goes me."],
          "Go home não leva to — é exceção que faz parte do bloco."
        ),
        q(
          "Revisão: diferença entre wake up e get up:",
          "Wake up é acordar; get up é levantar da cama",
          ["São exatamente iguais sempre", "Wake up é dormir; get up é acordar", "Get up é ir ao trabalho"],
          "Você pode wake up às seis e só get up às seis e meia."
        ),
      ],
    }),
    lesson({
      id: "en-m4-l2",
      title: "What time is it?",
      subtitle: "Módulo 4 · Rotina e horários",
      icon: "time-outline",
      xp: 25,
      moduleTitle: "Rotina e horários",
      moduleIndex: 4,
      objective: "Perguntar e dizer as horas e os dias sem confundir at, in e on.",
      sections: [
        sec(
          "en-m4-l2-s1",
          "Bloco de sentido",
          "At seven, in the morning, on Monday",
          "Hora, parte do dia e dia da semana têm preposições próprias que fazem parte do bloco: at seven (às sete), in the morning (de manhã), on Monday (na segunda). Quem traduz o «na» de «na segunda» como «in» diz «in Monday» e erra. Não tente deduzir: guarde cada bloco com sua preposição grudada.",
          [
            "What time is it? — Que horas são?",
            "It's seven o'clock. — São sete horas.",
            "It's seven thirty. — São sete e meia.",
            "At seven. — Às sete.",
            "In the morning. — De manhã.",
            "On Monday. — Na segunda-feira.",
          ],
          "routine"
        ),
        sec(
          "en-m4-l2-s2",
          "Monte frases novas",
          "Troque a hora, mantenha o at",
          "O molde at + hora serve para qualquer compromisso: at noon (ao meio-dia), at night (à noite — repare, night foge do in), at eight thirty. Para dias: on Tuesday, on Friday, on the weekend (no fim de semana). Monte suas frases reais: I start work at eight on Monday.",
          [
            "At noon. — Ao meio-dia.",
            "At night. — À noite.",
            "In the afternoon. — À tarde.",
            "On Friday. — Na sexta-feira.",
            "On the weekend. — No fim de semana.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Começo às sete e meia».",
          "I start at seven thirty.",
          ["I start in seven and half.", "I start at seven and middle.", "Start is me seven thirty."],
          "Hora com minutos se diz direto: seven thirty, sempre com at."
        ),
        q(
          "Alguém pergunta: “What time is it?” O que a pessoa quer?",
          "Saber que horas são",
          ["Saber o dia da semana", "Saber quanto custa", "Saber onde você está"],
          "What time is it? é o bloco para perguntar as horas."
        ),
        q(
          "Complete o bloco: “See you _____ Friday.”",
          "on",
          ["in", "at of", "with"],
          "Dia da semana pede on: on Friday."
        ),
        q(
          "Qual bloco significa «de manhã»?",
          "In the morning",
          ["At the morning", "On morning", "Morning of in"],
          "Partes do dia usam in the…: in the morning, in the afternoon. Night é exceção: at night."
        ),
        q(
          "Na conversa: “What time do you finish work?” — “_____ five.”",
          "At",
          ["In", "On", "Of"],
          "Hora exata pede at: At five."
        ),
        q(
          "Traduza a ideia: «Trabalho no fim de semana».",
          "I work on the weekend.",
          ["I work in the weekend of.", "Weekend work is me.", "I am work weekend."],
          "On the weekend é o bloco fixo para fim de semana."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “It's eight _____.” (oito horas em ponto)",
          "o'clock",
          ["hours", "clock of", "time"],
          "Hora em ponto usa o'clock: It's eight o'clock."
        ),
        q(
          "Revisão: «ao meio-dia» em inglês é:",
          "At noon",
          ["In noon", "On the noon", "Noon of at"],
          "Noon é meio-dia e pede at: at noon."
        ),
        q(
          "Revisão: qual bloco está certo?",
          "In the afternoon",
          ["At the afternoon", "On afternoon", "In afternoon of"],
          "In the afternoon segue o molde in the + parte do dia."
        ),
      ],
    }),
    lesson({
      id: "en-m4-l3",
      title: "Always, usually, never",
      subtitle: "Módulo 4 · Rotina e horários",
      icon: "repeat-outline",
      xp: 25,
      moduleTitle: "Rotina e horários",
      moduleIndex: 4,
      objective: "Dizer com que frequência você faz as coisas.",
      sections: [
        sec(
          "en-m4-l3-s1",
          "Bloco de sentido",
          "A frequência entra antes do verbo",
          "«Eu geralmente acordo cedo» vira I usually wake up early — usually entra antes do verbo, colado nele. Quem traduz a ordem do português diz «I wake up usually early» e a frase tropeça. Guarde o bloco inteiro: I usually…, I always…, I never… — a frequência faz parte da peça.",
          [
            "I always wake up early. — Sempre acordo cedo.",
            "I usually go to work by bus. — Geralmente vou ao trabalho de ônibus.",
            "I sometimes work on Saturday. — Às vezes trabalho no sábado.",
            "I never work on Sunday. — Nunca trabalho no domingo.",
            "I'm always busy. — Estou sempre ocupado(a).",
          ],
          "routine"
        ),
        sec(
          "en-m4-l3-s2",
          "Monte frases novas",
          "Com I'm, a frequência muda de lugar",
          "Repare na virada: com verbo de ação, a frequência vem antes (I usually work); com I'm, ela vem depois (I'm usually busy). Não decore regra solta — decore os dois blocos: I usually + verbo e I'm usually + estado. Troque a frequência para mudar a intensidade: always (sempre), usually (geralmente), sometimes (às vezes), never (nunca).",
          [
            "I usually have lunch at work. — Geralmente almoço no trabalho.",
            "I'm usually tired at night. — Geralmente estou cansado à noite.",
            "She always helps me. — Ela sempre me ajuda.",
            "We never work at night. — Nunca trabalhamos à noite.",
            "How often do you work? — Com que frequência você trabalha?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Geralmente acordo cedo».",
          "I usually wake up early.",
          ["I wake up usually early.", "Usually early wake me.", "I am usually wake up early."],
          "A frequência vem antes do verbo: I usually wake up…"
        ),
        q(
          "O que significa “I never work on Sunday”?",
          "Nunca trabalho no domingo",
          ["Sempre trabalho no domingo", "Às vezes trabalho no domingo", "Não trabalho hoje"],
          "Never = nunca; o bloco inteiro é I never + verbo."
        ),
        q(
          "Complete o bloco: “I'm _____ busy.” (sempre ocupado)",
          "always",
          ["always of", "with always", "have always"],
          "Com I'm, a frequência vem depois: I'm always busy."
        ),
        q(
          "Qual frase diz «Às vezes trabalho no sábado»?",
          "I sometimes work on Saturday.",
          ["I work sometimes in Saturday of.", "Sometimes work is me Saturday.", "I am sometimes work Saturday."],
          "I sometimes + verbo + on Saturday: três blocos que você já conhece juntos."
        ),
        q(
          "Na conversa: “How often do you go to the gym?” Resposta natural:",
          "I usually go three times a week.",
          ["I go often how gym.", "How often is me gym.", "I am often go gym."],
          "How often…? pede frequência; a resposta usa I usually…"
        ),
        q(
          "Traduza a ideia: «Ela sempre me ajuda».",
          "She always helps me.",
          ["She helps always me.", "Always she help of me.", "She is always help me."],
          "She always + verbo: a frequência antes da ação, e helps ganha o s de he/she."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “We _____ work at night.” (nunca)",
          "never",
          ["never of", "with never", "are never of"],
          "We never + verbo: frequência antes da ação."
        ),
        q(
          "Revisão: qual frase está na ordem certa?",
          "I'm usually tired at night.",
          ["I usually am tired at night.", "Usually I'm tired of night.", "Tired usually am I night."],
          "Com I'm, usually vem depois: I'm usually tired."
        ),
        q(
          "Revisão: “How often…?” pergunta sobre:",
          "Frequência",
          ["Preço", "Horário exato", "Lugar"],
          "How often…? = com que frequência…?"
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 5 — Comida e pedidos
    // ============================================================
    lesson({
      id: "en-m5-l1",
      title: "I'd like a coffee, please",
      subtitle: "Módulo 5 · Comida e pedidos",
      icon: "cafe-outline",
      xp: 20,
      moduleTitle: "Comida e pedidos",
      moduleIndex: 5,
      objective: "Pedir comida e bebida com educação usando I'd like…",
      sections: [
        sec(
          "en-m5-l1-s1",
          "Bloco de sentido",
          "I'd like é o «eu queria» educado",
          "«Eu quero um café» traduzido ao pé da letra vira I want a coffee — gramaticalmente certo, mas soa como ordem, meio rude num restaurante. O bloco que os nativos usam é I'd like a coffee, please, o nosso «eu queria um café, por favor». Guarde I'd like como peça única; nem precisa pensar que ele esconde um would.",
          [
            "I'd like a coffee, please. — Eu queria um café, por favor.",
            "I'd like some water. — Eu queria um pouco de água.",
            "Can I have the menu, please? — Pode me trazer o cardápio, por favor?",
            "A table for two, please. — Uma mesa para dois, por favor.",
            "What would you like? — O que você gostaria?",
          ],
          "food"
        ),
        sec(
          "en-m5-l1-s2",
          "Monte frases novas",
          "I'd like + o que você quer",
          "O molde I'd like + comida/bebida aceita qualquer troca: I'd like a sandwich, I'd like some rice, I'd like a juice. Repare: some entra antes de coisas que não se contam uma a uma (water, rice), e a/an antes de itens únicos (a coffee, a sandwich). Some a frase com please no final e você soa educado em qualquer lugar.",
          [
            "I'd like a sandwich. — Eu queria um sanduíche.",
            "I'd like some rice. — Eu queria um pouco de arroz.",
            "I'd like a juice, please. — Eu queria um suco, por favor.",
            "Can I have some bread? — Pode me trazer um pouco de pão?",
            "I'd like chicken, please. — Eu queria frango, por favor.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte o pedido educado: «Eu queria um café, por favor».",
          "I'd like a coffee, please.",
          ["I want coffee now please of.", "Give me one coffee please want.", "Coffee for me want please."],
          "I'd like… é o bloco educado; I want soa como ordem."
        ),
        q(
          "O garçom pergunta: “What would you like?” Ele quer saber:",
          "O que você gostaria de pedir",
          ["Quanto você quer pagar", "Onde você quer sentar", "Se você gostou da comida"],
          "What would you like? abre o pedido; responda com I'd like…"
        ),
        q(
          "Complete o bloco: “I'd like _____ water, please.”",
          "some",
          ["a", "one water of", "many"],
          "Água não se conta em unidades: some water."
        ),
        q(
          "Qual frase pede o cardápio com educação?",
          "Can I have the menu, please?",
          ["Give menu for me.", "Menu I want now.", "Can menu have me please?"],
          "Can I have…? + please é o bloco para pedir algo a alguém."
        ),
        q(
          "Você chega ao restaurante com outra pessoa. O que você diz?",
          "A table for two, please.",
          ["Table two persons me please.", "I want table of two.", "Two table for we please."],
          "A table for two é o bloco pronto da entrada do restaurante."
        ),
        q(
          "Traduza a ideia: «Eu queria um suco, por favor».",
          "I'd like a juice, please.",
          ["I want juice of please.", "Juice I would want please.", "For me juice please want."],
          "I'd like a juice, please: o mesmo molde, só trocou a bebida."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “_____ like some rice, please.”",
          "I'd",
          ["I am", "Me", "Have I"],
          "I'd like abre o pedido educado."
        ),
        q(
          "Revisão: por que evitar I want a coffee num restaurante?",
          "Soa como ordem; I'd like é educado",
          ["Está gramaticalmente errado", "Coffee não se pede assim", "Want só serve para pessoas"],
          "I want não é erro de gramática, é de tom: I'd like resolve."
        ),
        q(
          "Revisão: pedir pão com o bloco Can I have…?",
          "Can I have some bread, please?",
          ["Can bread have me please?", "Have I bread can please?", "Bread can I of please?"],
          "Can I have + item + please monta qualquer pedido."
        ),
      ],
    }),
    lesson({
      id: "en-m5-l2",
      title: "How much is it? A conta, por favor",
      subtitle: "Módulo 5 · Comida e pedidos",
      icon: "receipt-outline",
      xp: 25,
      moduleTitle: "Comida e pedidos",
      moduleIndex: 5,
      objective: "Perguntar preço, pedir a conta e dizer se é para levar.",
      sections: [
        sec(
          "en-m5-l2-s1",
          "Bloco de sentido",
          "A conta nos EUA é check",
          "«Quanto custa?» é How much is it? — bloco inteiro, sem tentar traduzir o «custa». E atenção: nos Estados Unidos, a conta do restaurante é the check, não the bill (bill aparece mais em contas de luz, telefone). Pedir a conta vira Can I have the check, please?, usando o bloco que você já conhece.",
          [
            "How much is it? — Quanto custa?",
            "Can I have the check, please? — Pode trazer a conta, por favor?",
            "Do you have a menu in English? — Vocês têm cardápio em inglês?",
            "It's five dollars. — São cinco dólares.",
            "Can I pay by card? — Posso pagar com cartão?",
          ],
          "food"
        ),
        sec(
          "en-m5-l2-s2",
          "Monte frases novas",
          "For here or to go?",
          "Em lanchonetes, a pergunta que você vai ouvir é For here or to go? — «para comer aqui ou para levar?». Responda com o bloco curto: To go, please ou For here, please. E Do you have…? serve para perguntar se tem algo: Do you have soup? Do you have a vegetarian option?",
          [
            "For here or to go? — Para aqui ou para levar?",
            "To go, please. — Para levar, por favor.",
            "For here, please. — Para comer aqui, por favor.",
            "Do you have soup? — Vocês têm sopa?",
            "Cash or card? — Dinheiro ou cartão?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a pergunta: «Quanto custa isso?»",
          "How much is it?",
          ["How much cost this of?", "What price is of it?", "How many money it is?"],
          "How much is it? é o bloco inteiro de preço."
        ),
        q(
          "Você terminou de comer nos EUA e quer a conta. O que você diz?",
          "Can I have the check, please?",
          ["Can I have the bill of light please?", "Check me the account please.", "I want pay of food now."],
          "Nos EUA a conta do restaurante é the check."
        ),
        q(
          "Complete o bloco: “Do you _____ soup?”",
          "have",
          ["has", "are", "having of"],
          "Do you have…? pergunta se o lugar tem algo."
        ),
        q(
          "O atendente pergunta: “For here or to go?” Você vai levar. Resposta:",
          "To go, please.",
          ["For go here please.", "Go to me please.", "Here go of please."],
          "To go = para levar; for here = para comer no local."
        ),
        q(
          "Na conversa: “How much is it?” — “_____ five dollars.”",
          "It's",
          ["Is of", "Have", "Are"],
          "O preço responde com It's + valor: It's five dollars."
        ),
        q(
          "Traduza a ideia: «Posso pagar com cartão?»",
          "Can I pay by card?",
          ["Can I pay with card of?", "I can pay card question?", "Pay by card is me?"],
          "Can I pay by card? é o bloco fixo; by card, não with card."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “How _____ is it?”",
          "much",
          ["many", "old", "have"],
          "Preço usa How much…?"
        ),
        q(
          "Revisão: «para comer aqui» em inglês é:",
          "For here",
          ["To here eat", "Here of for", "Eat here go"],
          "For here responde à pergunta For here or to go?"
        ),
        q(
          "Revisão: perguntar se tem opção vegetariana:",
          "Do you have a vegetarian option?",
          ["Have you vegetarian of option?", "Vegetarian option is you?", "Do option vegetarian have?"],
          "Do you have…? + item monta a pergunta."
        ),
      ],
    }),
    lesson({
      id: "en-m5-l3",
      title: "I like it, sem açúcar, por favor",
      subtitle: "Módulo 5 · Comida e pedidos",
      icon: "thumbs-up-outline",
      xp: 25,
      moduleTitle: "Comida e pedidos",
      moduleIndex: 5,
      objective: "Dizer o que você gosta e ajustar o pedido ao seu gosto.",
      sections: [
        sec(
          "en-m5-l3-s1",
          "Bloco de sentido",
          "I like, I don't like — sem «of»",
          "«Eu gosto de café» não leva «of»: é I like coffee, direto. O «de» do português simplesmente some. Para negar, o bloco é I don't like…: I don't like spicy food (não gosto de comida apimentada). E quando a comida está boa, o elogio pronto é It's delicious!",
          [
            "I like coffee. — Eu gosto de café.",
            "I don't like spicy food. — Não gosto de comida apimentada.",
            "It's delicious! — Está delicioso!",
            "I'm full. — Estou satisfeito(a). (cheio)",
            "I love it! — Eu adoro!",
            "Do you like it? — Você gostou?",
          ],
          "food"
        ),
        sec(
          "en-m5-l3-s2",
          "Monte frases novas",
          "With, without: ajuste o pedido",
          "Para personalizar, os blocos são with (com) e without (sem): with milk, without sugar. Some com o pedido: I'd like a coffee without sugar, please. E I'm full encerra a refeição com educação quando oferecem mais comida — bem melhor que traduzir «estou cheio» palavra por palavra.",
          [
            "With milk, please. — Com leite, por favor.",
            "Without sugar, please. — Sem açúcar, por favor.",
            "A little spicy is okay. — Um pouco apimentado está bem.",
            "No more, thanks. I'm full. — Não quero mais, obrigado. Estou satisfeito.",
            "I like it very much. — Gosto muito.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Eu gosto de café».",
          "I like coffee.",
          ["I like of coffee.", "Coffee likes me.", "I am like coffee."],
          "I like + coisa, sem «of»: o «de» do português some."
        ),
        q(
          "O garçom oferece mais comida e você já comeu bastante. Resposta educada:",
          "No more, thanks. I'm full.",
          ["I am with full of food.", "No food in me more.", "Full is me thanks no."],
          "I'm full é o bloco «estou satisfeito» depois de comer."
        ),
        q(
          "Complete o bloco: “A coffee _____ sugar, please.” (sem açúcar)",
          "without",
          ["with no of", "no have", "less of"],
          "Without = sem: without sugar."
        ),
        q(
          "Qual frase elogia a comida?",
          "It's delicious!",
          ["It is with delicious.", "Delicious have it.", "Food delicious of me."],
          "It's delicious! é o elogio pronto à comida."
        ),
        q(
          "Na conversa: “Do you like spicy food?” Você não gosta. Resposta:",
          "No, I don't like it.",
          ["No, I not like spicy of.", "No, like don't me.", "No, I am not like it."],
          "I don't like… nega o gosto; it retoma a comida citada."
        ),
        q(
          "Traduza a ideia: «Eu queria um café com leite, sem açúcar».",
          "I'd like a coffee with milk, without sugar.",
          ["I want coffee of milk no sugar.", "Coffee with milk of me without.", "I'd like coffee milk sugar no."],
          "I'd like… + with milk + without sugar: três blocos encaixados."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I _____ like spicy food.” (não gosto)",
          "don't",
          ["not", "no", "am not of"],
          "A negação de I like é I don't like."
        ),
        q(
          "Revisão: «com leite» em inglês é:",
          "With milk",
          ["Of milk", "Milk with of", "In milk"],
          "With = com; without = sem."
        ),
        q(
          "Revisão: o que significa “I love it!” falando da comida?",
          "Eu adoro!",
          ["Eu gosto um pouco", "Estou cheio", "Quero mais açúcar"],
          "I love it! é o gosto forte, acima de I like it."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 6 — Trabalho, obra e serviços
    // ============================================================
    lesson({
      id: "en-m6-l1",
      title: "I work in construction",
      subtitle: "Módulo 6 · Trabalho, obra e serviços",
      icon: "hammer-outline",
      xp: 30,
      moduleTitle: "Trabalho, obra e serviços",
      moduleIndex: 6,
      objective: "Apresentar seu trabalho e suas ferramentas em inglês.",
      sections: [
        sec(
          "en-m6-l1-s1",
          "Bloco de sentido",
          "Seu ramo e sua profissão em blocos",
          "«Trabalho com construção» vira I work in construction — o ramo entra com in. Já a profissão usa o bloco que você já conhece: I'm a painter, I'm an electrician. Quem traduz «sou pintor» sem o a diz «I am painter» e a frase fica faltando peça: profissão em inglês quase sempre vem com a/an na frente.",
          [
            "I work in construction. — Trabalho com construção.",
            "I'm a builder. — Sou construtor/pedreiro.",
            "I'm a painter. — Sou pintor.",
            "I'm an electrician. — Sou eletricista.",
            "I'm a plumber. — Sou encanador.",
            "I have experience. — Tenho experiência.",
          ],
          "work"
        ),
        sec(
          "en-m6-l1-s2",
          "Monte frases novas",
          "Ferramentas e materiais do dia a dia",
          "Na obra, os blocos mais úteis são I need… (preciso de) e We need… (precisamos de) + ferramenta ou material: I need a drill (furadeira), We need more paint (mais tinta). Guarde os nomes junto do bloco: hammer (martelo), ladder (escada), tools (ferramentas), materials (materiais).",
          [
            "I need a drill. — Preciso de uma furadeira.",
            "We need more paint. — Precisamos de mais tinta.",
            "I need my tools. — Preciso das minhas ferramentas.",
            "Where is the ladder? — Onde está a escada?",
            "We need more materials. — Precisamos de mais materiais.",
          ],
          "work"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Trabalho com construção».",
          "I work in construction.",
          ["I work with construction of.", "Construction work is me.", "I am work construction."],
          "Ramo entra com in: I work in construction."
        ),
        q(
          "Alguém pergunta sua profissão e você é pintor. Resposta natural:",
          "I'm a painter.",
          ["I am painter.", "Painter is me.", "I work painter of."],
          "Profissão pede a: I'm a painter."
        ),
        q(
          "Complete o bloco: “We need more _____.” (mais tinta)",
          "paint",
          ["painting of", "paints many", "color water"],
          "Paint é tinta; We need more… pede mais material."
        ),
        q(
          "Qual frase pede a furadeira?",
          "I need a drill, please.",
          ["Drill need me please.", "I am need drill.", "Need of drill is me."],
          "I need… + ferramenta monta o pedido na obra."
        ),
        q(
          "Na conversa: “Do you have experience?” — “Yes, _____.”",
          "I have experience",
          ["experience have me", "I am experience", "yes experience of"],
          "I have experience repete o bloco da pergunta."
        ),
        q(
          "Traduza a ideia: «Onde está a escada?»",
          "Where is the ladder?",
          ["Where ladder is of?", "Ladder where is me?", "The ladder stays where of?"],
          "Where is the…? + ferramenta pergunta a localização."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I'm _____ electrician.”",
          "an",
          ["a", "the of", "— (nada)"],
          "Antes de som de vogal, a vira an: an electrician."
        ),
        q(
          "Revisão: «Precisamos de mais materiais» em inglês:",
          "We need more materials.",
          ["We need materials more of.", "Materials need we more.", "We are need materials."],
          "We need more… é o bloco de pedir material."
        ),
        q(
          "Revisão: hammer significa:",
          "Martelo",
          ["Furadeira", "Escada", "Tinta"],
          "Hammer = martelo; drill = furadeira; ladder = escada."
        ),
      ],
    }),
    lesson({
      id: "en-m6-l2",
      title: "Orçamento e prazo",
      subtitle: "Módulo 6 · Trabalho, obra e serviços",
      icon: "calculator-outline",
      xp: 30,
      moduleTitle: "Trabalho, obra e serviços",
      moduleIndex: 6,
      objective: "Falar de preço, orçamento e prazo com o cliente.",
      sections: [
        sec(
          "en-m6-l2-s1",
          "Bloco de sentido",
          "Quote é o orçamento do serviço",
          "«Vou te passar um orçamento» em inglês é I'll give you a quote — quote (ou estimate) é o orçamento de serviço, diferente de budget, que é o orçamento no sentido de verba. E para perguntar quanto alguém cobra, o bloco é How much do you charge? Guarde essas peças: são as que fecham negócio.",
          [
            "I'll give you a quote. — Vou te passar um orçamento.",
            "How much do you charge? — Quanto você cobra?",
            "The total is five hundred. — O total é quinhentos.",
            "Materials are included. — Os materiais estão incluídos.",
            "Labor is included. — A mão de obra está incluída.",
          ],
          "work"
        ),
        sec(
          "en-m6-l2-s2",
          "Monte frases novas",
          "Prazo: It will take…",
          "Para prazo, o bloco é It will take + tempo: It will take two days (vai levar dois dias). Para começar: We can start on Monday. E para pagamento, um bloco comum é Half now, half when it's finished — metade agora, metade na entrega. Troque só os números e os dias.",
          [
            "It will take two days. — Vai levar dois dias.",
            "It will take a week. — Vai levar uma semana.",
            "We can start on Monday. — Podemos começar na segunda.",
            "Half now, half when it's finished. — Metade agora, metade na entrega.",
            "When can you start? — Quando você pode começar?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase para o cliente: «Vou te passar um orçamento».",
          "I'll give you a quote.",
          ["I will give budget of you.", "Quote I give for you of.", "I pass one budget to you."],
          "Quote é o orçamento de serviço: I'll give you a quote."
        ),
        q(
          "O cliente pergunta: “How much do you charge?” Ele quer saber:",
          "Quanto você cobra",
          ["Quanto tempo leva", "Quando você começa", "Se o material está incluído"],
          "How much do you charge? pergunta o preço do seu serviço."
        ),
        q(
          "Complete o bloco: “It will take two _____.” (dois dias)",
          "days",
          ["day", "days of", "dayes"],
          "It will take + tempo; dois dias = two days, com s."
        ),
        q(
          "Qual frase diz que o material está incluído?",
          "Materials are included.",
          ["Materials included of is.", "Included materials have.", "Material is with included."],
          "Materials are included esclarece o que o preço cobre."
        ),
        q(
          "Na conversa: “When can you start?” Resposta natural:",
          "We can start on Monday.",
          ["Start Monday of we can.", "We start in Monday can.", "Monday start is we."],
          "We can start on + dia responde o prazo de início."
        ),
        q(
          "Traduza a ideia: «Metade agora, metade na entrega».",
          "Half now, half when it's finished.",
          ["Half now, half in the delivery of.", "Middle now, middle finished.", "Half today, half give after."],
          "Half now, half when it's finished é o bloco de pagamento em duas partes."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “It will _____ a week.”",
          "take",
          ["make of", "have", "charge"],
          "It will take + tempo fala do prazo."
        ),
        q(
          "Revisão: labor significa:",
          "Mão de obra",
          ["Material", "Orçamento", "Prazo"],
          "Labor = mão de obra; materials = materiais."
        ),
        q(
          "Revisão: perguntar quando a pessoa pode começar:",
          "When can you start?",
          ["When start you can of?", "Can when you start?", "Start when is you?"],
          "When can you start? é o bloco inteiro da pergunta."
        ),
      ],
    }),
    lesson({
      id: "en-m6-l3",
      title: "Com o cliente na obra",
      subtitle: "Módulo 6 · Trabalho, obra e serviços",
      icon: "construct-outline",
      xp: 30,
      moduleTitle: "Trabalho, obra e serviços",
      moduleIndex: 6,
      objective: "Combinar o serviço, avisar andamento e entregar o trabalho.",
      sections: [
        sec(
          "en-m6-l3-s1",
          "Bloco de sentido",
          "We need to fix, paint, install",
          "Para dizer o que precisa ser feito, o bloco é We need to + ação: We need to fix the door (consertar a porta), We need to paint the wall (pintar a parede). Repare que o to faz parte da peça — sem ele, a frase quebra. E o que o cliente quer entra com The client wants…",
          [
            "We need to fix the door. — Precisamos consertar a porta.",
            "We need to paint the wall. — Precisamos pintar a parede.",
            "We need to install the sink. — Precisamos instalar a pia.",
            "The client wants a new bathroom. — O cliente quer um banheiro novo.",
            "Let me check. — Deixe-me verificar.",
          ],
          "work"
        ),
        sec(
          "en-m6-l3-s2",
          "Monte frases novas",
          "Andamento e entrega",
          "Para atualizar o cliente, três blocos resolvem: We're almost done (estamos quase terminando), It's finished (está pronto/terminado) e I'll send you photos (vou te mandar fotos). Se algo atrasar, o bloco honesto é We need one more day. Troque o número e você negocia qualquer prazo.",
          [
            "We're almost done. — Estamos quase terminando.",
            "It's finished. — Está terminado/pronto.",
            "I'll send you photos. — Vou te mandar fotos.",
            "We need one more day. — Precisamos de mais um dia.",
            "Is it ready? — Está pronto?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Precisamos pintar a parede».",
          "We need to paint the wall.",
          ["We need paint wall of.", "Paint the wall need we.", "We are need to paint wall."],
          "We need to + ação: o to faz parte do bloco."
        ),
        q(
          "O cliente pergunta: “Is it ready?” Ele quer saber:",
          "Se está pronto",
          ["Se está caro", "Se você tem ferramentas", "Quando você começou"],
          "Is it ready? pergunta se o serviço está pronto."
        ),
        q(
          "Complete o bloco: “We're almost _____.” (quase terminando)",
          "done",
          ["finish of", "doing of", "ready of"],
          "We're almost done avisa que falta pouco."
        ),
        q(
          "Qual frase promete fotos ao cliente?",
          "I'll send you photos.",
          ["Photos I send of you.", "I send photos for you of.", "Send you photos is me."],
          "I'll send you + coisa é o bloco de promessa."
        ),
        q(
          "Na conversa, o cliente pede algo e você precisa olhar antes. Resposta natural:",
          "Let me check.",
          ["Check me let please.", "I check of let.", "Let check is me."],
          "Let me check ganha tempo com educação: «deixe-me verificar»."
        ),
        q(
          "Traduza a ideia: «Precisamos de mais um dia».",
          "We need one more day.",
          ["We need one day more of.", "More one day need we.", "We are need day extra of."],
          "We need one more day negocia prazo sem rodeio."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “We need _____ fix the door.”",
          "to",
          ["of", "for the", "— (nada)"],
          "We need to + ação: o to não pode faltar."
        ),
        q(
          "Revisão: «Está terminado» em inglês é:",
          "It's finished.",
          ["It finished of is.", "Finished is with it.", "It have finished."],
          "It's finished entrega o serviço."
        ),
        q(
          "Revisão: o que significa “The client wants a new bathroom”?",
          "O cliente quer um banheiro novo",
          ["O cliente tem um banheiro novo", "Precisamos de um cliente novo", "O banheiro está pronto"],
          "The client wants… diz o que o cliente quer."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 7 — Viagens e direções
    // ============================================================
    lesson({
      id: "en-m7-l1",
      title: "Where is the bathroom?",
      subtitle: "Módulo 7 · Viagens e direções",
      icon: "airplane-outline",
      xp: 25,
      moduleTitle: "Viagens e direções",
      moduleIndex: 7,
      objective: "Perguntar onde ficam os lugares essenciais da viagem.",
      sections: [
        sec(
          "en-m7-l1-s1",
          "Bloco de sentido",
          "Where is…? abre qualquer porta",
          "«Onde fica o banheiro?» é Where is the bathroom? — e esse mesmo molde pergunta qualquer lugar: Where is the airport? Where is the bus stop? Comece com Excuse me para soar educado: Excuse me, where is the bathroom? Quem traduz «onde fica» palavra por palavra trava; quem guarda o molde só troca o lugar.",
          [
            "Excuse me, where is the bathroom? — Com licença, onde fica o banheiro?",
            "Where is the airport? — Onde fica o aeroporto?",
            "Where is the bus stop? — Onde fica o ponto de ônibus?",
            "Where is the hotel? — Onde fica o hotel?",
            "Is it far? — É longe?",
            "Is it near here? — É perto daqui?",
          ],
          "travel"
        ),
        sec(
          "en-m7-l1-s2",
          "Monte frases novas",
          "Troque o lugar, mantenha a pergunta",
          "O molde Where is the + lugar aceita pharmacy (farmácia), bank (banco), station (estação), supermarket (mercado). Para duas ou mais coisas, vira Where are…?: Where are the taxis? E a resposta que você vai ouvir muito: It's over there (é logo ali).",
          [
            "Where is the pharmacy? — Onde fica a farmácia?",
            "Where is the station? — Onde fica a estação?",
            "Where are the taxis? — Onde ficam os táxis?",
            "It's over there. — É logo ali.",
            "It's near here. — É perto daqui.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a pergunta educada: «Com licença, onde fica o banheiro?»",
          "Excuse me, where is the bathroom?",
          ["Licence, bathroom where stays?", "Excuse, where bathroom is of?", "Where is bathroom excuse me of?"],
          "Excuse me + Where is the…? é o molde completo."
        ),
        q(
          "Você pergunta “Is it far?” e respondem “No, it's near here.” Isso quer dizer:",
          "Não é longe, é perto daqui",
          ["É muito longe", "Não existe esse lugar", "É perto do aeroporto"],
          "Far = longe; near here = perto daqui."
        ),
        q(
          "Complete o bloco: “Where _____ the taxis?”",
          "are",
          ["is", "do", "have"],
          "Plural pede Where are…?; singular, Where is…?"
        ),
        q(
          "Qual frase pergunta pelo ponto de ônibus?",
          "Where is the bus stop?",
          ["Where bus stops of?", "Bus stop is where me?", "Where is stop of bus the?"],
          "Where is the bus stop? usa o molde com o lugar trocado."
        ),
        q(
          "Na rua, a pessoa aponta e diz: “It's over there.” Você entende que:",
          "O lugar é logo ali",
          ["O lugar fica longe", "O lugar fechou", "Você precisa de táxi"],
          "It's over there indica algo visível, logo ali."
        ),
        q(
          "Traduza a ideia: «Onde fica a farmácia?»",
          "Where is the pharmacy?",
          ["Pharmacy where stays of?", "Where pharmacy is the?", "The pharmacy is where of me?"],
          "Where is the pharmacy?: mesmo molde, lugar novo."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “Where is the _____?” (aeroporto)",
          "airport",
          ["airplane of", "fly place", "airport of the"],
          "Airport é aeroporto; airplane é o avião."
        ),
        q(
          "Revisão: «É longe?» em inglês é:",
          "Is it far?",
          ["It is far question?", "Far is it of?", "Do it far?"],
          "Is it far? usa o Is da pergunta de estado."
        ),
        q(
          "Revisão: qual pergunta está no plural certo?",
          "Where are the taxis?",
          ["Where is the taxis?", "Where are the taxi one?", "Where do the taxis is?"],
          "Taxis é plural, então Where are…?"
        ),
      ],
    }),
    lesson({
      id: "en-m7-l2",
      title: "Turn left, go straight",
      subtitle: "Módulo 7 · Viagens e direções",
      icon: "navigate-outline",
      xp: 25,
      moduleTitle: "Viagens e direções",
      moduleIndex: 7,
      objective: "Entender e dar direções simples na rua.",
      sections: [
        sec(
          "en-m7-l2-s1",
          "Bloco de sentido",
          "Direções são comandos em bloco",
          "Quando você pede informação na rua, a resposta vem em comandos curtos: Turn left (vire à esquerda), Turn right (vire à direita), Go straight (siga em frente). Não tente traduzir cada palavra na hora — reconheça o bloco pelo som e pelo gesto. Left é esquerda, right é direita; confunda os dois e você anda o dobro.",
          [
            "Turn left. — Vire à esquerda.",
            "Turn right. — Vire à direita.",
            "Go straight. — Siga em frente.",
            "It's on the corner. — É na esquina.",
            "It's next to the bank. — É ao lado do banco.",
            "It's in front of the hotel. — É em frente ao hotel.",
          ],
          "travel"
        ),
        sec(
          "en-m7-l2-s2",
          "Monte frases novas",
          "Next to, in front of, behind",
          "Para localizar um lugar em relação a outro, os blocos são next to (ao lado de), in front of (em frente a) e behind (atrás de): The pharmacy is next to the bank. Troque os dois lugares e você descreve qualquer endereço. E para confirmar: Is it on the left or on the right?",
          [
            "The bank is behind the hotel. — O banco fica atrás do hotel.",
            "It's on the left. — É do lado esquerdo.",
            "It's on the right. — É do lado direito.",
            "Is it on the left or on the right? — É à esquerda ou à direita?",
            "Thank you for your help. — Obrigado pela ajuda.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "A pessoa diz: “Go straight and turn left.” Você deve:",
          "Seguir em frente e virar à esquerda",
          ["Virar à direita e voltar", "Parar na esquina", "Seguir em frente e virar à direita"],
          "Go straight = siga em frente; turn left = vire à esquerda."
        ),
        q(
          "Monte a frase: «É ao lado do banco».",
          "It's next to the bank.",
          ["It's side of bank.", "Next bank is it of.", "It stays in side bank."],
          "Next to é o bloco «ao lado de»."
        ),
        q(
          "Complete o bloco: “It's on the _____.” (na esquina)",
          "corner",
          ["curve of", "angle", "street of"],
          "On the corner = na esquina."
        ),
        q(
          "Qual frase significa «É em frente ao hotel»?",
          "It's in front of the hotel.",
          ["It's front hotel of.", "Hotel front is it.", "It's of front the hotel."],
          "In front of é o bloco «em frente a», inteiro."
        ),
        q(
          "Você quer confirmar o lado. Pergunta natural:",
          "Is it on the left or on the right?",
          ["Left right is it of?", "It is left question right?", "On left of right is?"],
          "On the left / on the right são os blocos de lado."
        ),
        q(
          "Traduza a ideia: «O banco fica atrás do hotel».",
          "The bank is behind the hotel.",
          ["Bank behind hotel of is.", "The bank stays back of hotel.", "Behind hotel bank is of."],
          "Behind = atrás de: The bank is behind the hotel."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “Turn _____.” (à direita)",
          "right",
          ["left", "straight of", "corner"],
          "Right é direita; left é esquerda."
        ),
        q(
          "Revisão: «Siga em frente» em inglês é:",
          "Go straight.",
          ["Go front of.", "Straight go me.", "Walk to front."],
          "Go straight é o comando em bloco."
        ),
        q(
          "Revisão: agradecer a ajuda na rua:",
          "Thank you for your help.",
          ["Thanks of help your.", "Help thank you of me.", "Your help thanks is."],
          "Thank you for your help fecha a conversa com educação."
        ),
      ],
    }),
    lesson({
      id: "en-m7-l3",
      title: "I need a taxi, I'm lost",
      subtitle: "Módulo 7 · Viagens e direções",
      icon: "car-outline",
      xp: 30,
      moduleTitle: "Viagens e direções",
      moduleIndex: 7,
      objective: "Resolver imprevistos de viagem: táxi, reserva e ajuda.",
      sections: [
        sec(
          "en-m7-l3-s1",
          "Bloco de sentido",
          "I need resolve metade da viagem",
          "O bloco I need… que você usou na obra serve para tudo na viagem: I need a taxi, I need a ticket, I need help. E se você se perder, o bloco é I'm lost — repare, de novo estado com I'm, nada de «I am with lost». Some Can you help me, please? e você tem o kit de emergência completo.",
          [
            "I need a taxi. — Preciso de um táxi.",
            "I need a ticket. — Preciso de uma passagem/ingresso.",
            "I'm lost. — Estou perdido(a).",
            "Can you help me, please? — Você pode me ajudar, por favor?",
            "I have a reservation. — Tenho uma reserva.",
            "How long does it take? — Quanto tempo leva?",
          ],
          "travel"
        ),
        sec(
          "en-m7-l3-s2",
          "Monte frases novas",
          "How long does it take to…?",
          "O molde How long does it take? pergunta a duração de qualquer trajeto; acrescente o destino: How long does it take to get to the airport? A resposta vem em bloco também: It takes twenty minutes. E no hotel: I have a reservation under the name… + seu nome resolve o check-in.",
          [
            "How long does it take to get to the airport? — Quanto tempo leva para chegar ao aeroporto?",
            "It takes twenty minutes. — Leva vinte minutos.",
            "I have a reservation under the name Santos. — Tenho uma reserva no nome Santos.",
            "Can you take me to the hotel? — Você pode me levar ao hotel?",
            "Please stop here. — Pare aqui, por favor.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a frase: «Preciso de um táxi».",
          "I need a taxi.",
          ["I am need taxi.", "Taxi need me of.", "Need of taxi is me."],
          "I need… + o que você precisa, igual na obra."
        ),
        q(
          "Você se perdeu numa cidade nova. O que você diz a alguém?",
          "Excuse me, I'm lost. Can you help me?",
          ["Excuse, I am with lost, help of me.", "Lost is me, you help question.", "I have lost, help please of."],
          "I'm lost + Can you help me? é o kit de emergência."
        ),
        q(
          "Complete o bloco: “How long does it _____?” (quanto tempo leva)",
          "take",
          ["make of", "have", "long"],
          "How long does it take? pergunta duração."
        ),
        q(
          "No hotel, como você avisa que tem reserva?",
          "I have a reservation.",
          ["Reservation have me of.", "I am reservation.", "Have I reservation yes."],
          "I have a reservation usa o I have da família e da posse."
        ),
        q(
          "No táxi, você quer descer ali. O que você diz?",
          "Please stop here.",
          ["Stop of here please me.", "Here stop you please of.", "Please here is stop."],
          "Please stop here é o comando educado ao motorista."
        ),
        q(
          "Traduza a ideia: «Leva vinte minutos».",
          "It takes twenty minutes.",
          ["It take twenty minutes of.", "Twenty minutes takes me.", "It is twenty minutes long of."],
          "It takes + tempo responde How long does it take?"
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I _____ a ticket.”",
          "need",
          ["am need", "needs of", "needing me"],
          "I need… abre qualquer pedido de viagem."
        ),
        q(
          "Revisão: «Você pode me levar ao hotel?» em inglês:",
          "Can you take me to the hotel?",
          ["Can take hotel me you?", "You take me hotel question?", "Take me of hotel can you?"],
          "Can you take me to…? é o bloco para o motorista."
        ),
        q(
          "Revisão: o que significa “I'm lost”?",
          "Estou perdido",
          ["Perdi meu táxi", "Estou atrasado", "Preciso de ajuda com a conta"],
          "I'm lost: estado com I'm, como I'm tired e I'm late."
        ),
      ],
    }),

    // ============================================================
    // MÓDULO 8 — Perguntas do dia a dia
    // ============================================================
    lesson({
      id: "en-m8-l1",
      title: "What, where, when",
      subtitle: "Módulo 8 · Perguntas do dia a dia",
      icon: "chatbubbles-outline",
      xp: 25,
      moduleTitle: "Perguntas do dia a dia",
      moduleIndex: 8,
      objective: "Fazer as perguntas mais comuns sem travar no do/does.",
      sections: [
        sec(
          "en-m8-l1-s1",
          "Bloco de sentido",
          "O do/does não se traduz: ele abre a pergunta",
          "«Onde você mora?» é Where do you live? — esse do não significa nada sozinho, ele só abre a pergunta, como uma chave. Quem procura tradução para ele trava. Guarde a pergunta inteira como bloco: What is this? Where do you live? When does it start? Repare que com it/he/she a chave vira does.",
          [
            "What is this? — O que é isto?",
            "Where do you live? — Onde você mora?",
            "When does it start? — Quando começa?",
            "What do you do? — O que você faz? (profissão)",
            "Where do you work? — Onde você trabalha?",
            "When do you finish? — Quando você termina?",
          ],
          "question"
        ),
        sec(
          "en-m8-l1-s2",
          "Monte frases novas",
          "Troque a palavra da frente",
          "O molde é palavra de pergunta + do/does + pessoa + verbo: Where do you work? When do you start? What do you need? Troque só a primeira peça e a pergunta muda de sentido sem mudar de estrutura. Com he/she/it, troque do por does e o verbo volta ao normal: Where does she work?",
          [
            "What do you need? — Do que você precisa?",
            "When do you start? — Quando você começa?",
            "Where does she work? — Onde ela trabalha?",
            "What does he do? — O que ele faz?",
            "When does the bus leave? — Quando o ônibus sai?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a pergunta: «Onde você mora?»",
          "Where do you live?",
          ["Where you live question?", "Where live you of?", "Where are you live?"],
          "Where do you live?: o do só abre a pergunta."
        ),
        q(
          "Alguém pergunta: “When does it start?” A pessoa quer saber:",
          "Quando começa",
          ["Onde começa", "O que é isso", "Quanto custa"],
          "When = quando; does acompanha it."
        ),
        q(
          "Complete o bloco: “Where _____ she work?”",
          "does",
          ["do", "is of", "have"],
          "Com she/he/it a chave é does: Where does she work?"
        ),
        q(
          "Qual pergunta significa «O que é isto?»",
          "What is this?",
          ["What this is of?", "This is what question?", "What do this is?"],
          "What is this? é o bloco para identificar algo."
        ),
        q(
          "Na conversa: “Where do you work?” Resposta natural:",
          "I work in construction.",
          ["Work where of me construction.", "I am work where.", "Construction works me."],
          "A resposta usa o bloco I work in… que você já conhece."
        ),
        q(
          "Traduza a ideia: «Do que você precisa?»",
          "What do you need?",
          ["What need you of?", "Need what is you?", "What are you need?"],
          "What do you need?: molde de pergunta + need da obra e da viagem."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “What _____ you do?” (profissão)",
          "do",
          ["does", "are of", "have"],
          "Com you a chave é do: What do you do?"
        ),
        q(
          "Revisão: «Quando o ônibus sai?» em inglês:",
          "When does the bus leave?",
          ["When bus leave does?", "When do bus leaves?", "Bus when leave of?"],
          "When does…? + sujeito + verbo monta a pergunta."
        ),
        q(
          "Revisão: para que serve o do em Where do you live?",
          "Ele só abre a pergunta, não se traduz",
          ["Significa «fazer» na frase", "Significa «onde»", "É o verbo morar"],
          "Do/does são chaves da pergunta: guarde a pergunta inteira."
        ),
      ],
    }),
    lesson({
      id: "en-m8-l2",
      title: "Can you speak slowly?",
      subtitle: "Módulo 8 · Perguntas do dia a dia",
      icon: "ear-outline",
      xp: 25,
      moduleTitle: "Perguntas do dia a dia",
      moduleIndex: 8,
      objective: "Pedir ajuda na conversa e não travar quando não entender.",
      sections: [
        sec(
          "en-m8-l2-s1",
          "Bloco de sentido",
          "Não entendeu? O bloco salva você",
          "O maior medo de quem aprende é não entender a resposta. A saída é ter blocos prontos para isso: I don't understand (não entendi), Can you repeat that, please? (pode repetir?), Can you speak slowly? (pode falar devagar?). Com esses três, nenhuma conversa morre — e ninguém acha ruim, pelo contrário.",
          [
            "I don't understand. — Não entendi / não entendo.",
            "Can you repeat that, please? — Pode repetir, por favor?",
            "Can you speak slowly? — Pode falar devagar?",
            "How do you say this in English? — Como se diz isto em inglês?",
            "What does this mean? — O que isto significa?",
            "Just a moment, please. — Só um momento, por favor.",
          ],
          "chat"
        ),
        sec(
          "en-m8-l2-s2",
          "Monte frases novas",
          "Can you…? pede qualquer ajuda",
          "O molde Can you + ação + please? pede qualquer coisa com educação: Can you help me? Can you show me? Can you write it down? (pode escrever?). Troque só a ação. E How do you say… in English? transforma qualquer pessoa num dicionário ambulante a seu favor.",
          [
            "Can you help me, please? — Você pode me ajudar, por favor?",
            "Can you show me, please? — Pode me mostrar, por favor?",
            "Can you write it down? — Pode escrever para mim?",
            "How do you say “parede” in English? — Como se diz “parede” em inglês?",
            "I understand now. — Agora entendi.",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "A pessoa falou rápido e você não entendeu. O que você diz?",
          "Sorry, I don't understand. Can you speak slowly?",
          ["Sorry, understand no, speak slow of.", "I not understand, slow speak you.", "Understand is no me, slowly please."],
          "I don't understand + Can you speak slowly? salva a conversa."
        ),
        q(
          "Monte o pedido: «Pode repetir, por favor?»",
          "Can you repeat that, please?",
          ["Repeat that can you of please?", "You repeat please question?", "Can repeat that you please?"],
          "Can you + ação + please? monta o pedido educado."
        ),
        q(
          "Complete o bloco: “How do you say this _____ English?”",
          "in",
          ["of", "with", "at of"],
          "In English é o bloco «em inglês»."
        ),
        q(
          "Qual frase pergunta o significado de algo?",
          "What does this mean?",
          ["What mean this of?", "This means what question?", "Mean of this is what?"],
          "What does this mean? é o bloco do significado."
        ),
        q(
          "Na conversa, você precisa de um tempinho. O que você diz?",
          "Just a moment, please.",
          ["Moment just of me please.", "One moment is me please.", "Please moment just have."],
          "Just a moment, please ganha tempo com educação."
        ),
        q(
          "Traduza a ideia: «Pode escrever para mim?»",
          "Can you write it down?",
          ["Write down can you of me?", "You write it question please?", "Can write down you it?"],
          "Can you write it down?: write it down é o bloco «anotar/escrever»."
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “I don't _____.” (não entendi)",
          "understand",
          ["understands of", "understanding me", "understand of"],
          "I don't understand é o bloco completo."
        ),
        q(
          "Revisão: «Pode me mostrar, por favor?» em inglês:",
          "Can you show me, please?",
          ["Show me can you of please?", "You show me question please?", "Can show you me please?"],
          "Can you show me, please? troca só a ação do molde."
        ),
        q(
          "Revisão: depois da explicação, você diz:",
          "I understand now, thanks.",
          ["Understand now is me thanks.", "Now understand of thanks.", "I am understand now."],
          "I understand now fecha o ciclo da ajuda."
        ),
      ],
    }),
    lesson({
      id: "en-m8-l3",
      title: "Why, how much, how many, how long",
      subtitle: "Módulo 8 · Perguntas do dia a dia",
      icon: "help-outline",
      xp: 30,
      moduleTitle: "Perguntas do dia a dia",
      moduleIndex: 8,
      objective: "Perguntar motivo, quantidade, preço e duração sem confundir.",
      sections: [
        sec(
          "en-m8-l3-s1",
          "Bloco de sentido",
          "How much e how many não são intercambiáveis",
          "«Quantos?» em inglês se divide em dois blocos: How many…? para o que se conta um a um (people, days, children) e How much…? para preço e o que não se conta (money, time, water). Quem usa um só para tudo diz «How many money?» e soa estranho. Guarde pares: How many people? How much time?",
          [
            "How many people? — Quantas pessoas?",
            "How many days? — Quantos dias?",
            "How much time? — Quanto tempo?",
            "How much money? — Quanto dinheiro?",
            "How long does it take? — Quanto tempo leva?",
            "Why? Because… — Por quê? Porque…",
          ],
          "question"
        ),
        sec(
          "en-m8-l3-s2",
          "Monte frases novas",
          "Why pergunta, because responde",
          "Why…? pergunta o motivo e because… responde: Why are you late? Because of the traffic (por causa do trânsito). Monte suas combinações: How many tools do you need? How much does it cost? — repare, cost entra no bloco de preço junto do How much is it? que você já sabe.",
          [
            "Why are you late? — Por que você está atrasado?",
            "Because of the traffic. — Por causa do trânsito.",
            "How many tools do you need? — De quantas ferramentas você precisa?",
            "How much does it cost? — Quanto custa?",
            "How long have you worked here? — Há quanto tempo você trabalha aqui?",
          ],
          "chunks"
        ),
      ],
      questions: [
        q(
          "Monte a pergunta: «Quantas pessoas?»",
          "How many people?",
          ["How much people?", "How people many?", "Many how people of?"],
          "People se conta um a um: How many people?"
        ),
        q(
          "Alguém pergunta: “How much time do we have?” A pessoa quer saber:",
          "Quanto tempo vocês têm",
          ["Que horas são", "Quantas pessoas vêm", "Quanto custa"],
          "Time não se conta em unidades: How much time?"
        ),
        q(
          "Complete o bloco: “Why are you late?” — “_____ of the traffic.”",
          "Because",
          ["Why", "How", "Much"],
          "Why pergunta o motivo; because responde."
        ),
        q(
          "Qual pergunta fala de duração do trajeto?",
          "How long does it take?",
          ["How many does it take?", "How much long it is?", "Long how take it?"],
          "How long…? é o bloco de duração."
        ),
        q(
          "Na obra: “How many tools do you need?” Resposta natural:",
          "I need three tools.",
          ["Tools need many of me.", "I need tools much.", "Many tools is me need."],
          "How many…? pede número; a resposta usa I need…"
        ),
        q(
          "Traduza a ideia: «Quanto custa?» (outra forma natural)",
          "How much does it cost?",
          ["How many cost it?", "Cost how much of it?", "How much cost does?"],
          "How much does it cost? é o par do How much is it?"
        ),
      ],
      finalExam: [
        q(
          "Revisão: complete — “How _____ days?”",
          "many",
          ["much", "long of", "old"],
          "Days se conta: How many days?"
        ),
        q(
          "Revisão: «Quanto dinheiro?» em inglês é:",
          "How much money?",
          ["How many money?", "Money how much of?", "How money many?"],
          "Money não se conta em unidades: How much money?"
        ),
        q(
          "Revisão: because serve para:",
          "Responder o porquê",
          ["Perguntar o preço", "Pedir licença", "Dizer a hora"],
          "Why…? pergunta; because… explica o motivo."
        ),
      ],
    }),
  ];
};
