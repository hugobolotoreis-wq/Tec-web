// JOGO EM REDE (contra outro jogador, através do servidor)

// O servidor usa "Blue" e "Red"; aqui as cores são "azul" e "vermelha"
function corDoServidor(cor) {
  if (cor === "Blue") {
    return COR_HUMANO;
  } else {
    return COR_IA;
  }
}

function posicoesDoServidor(lista) {
  const posicoes = [];
  for (let i = 0; i < lista.length; i++) {
    posicoes.push(new Position(lista[i].row, lista[i].column));
  }
  return posicoes;
}

// As peças capturadas são as casas do meio entre casas seguidas do caminho
function casasDoMeio(caminho) {
  const meios = [];
  for (let i = 1; i < caminho.length; i++) {
    meios.push(new Position((caminho[i - 1].linha + caminho[i].linha) / 2, (caminho[i - 1].coluna + caminho[i].coluna) / 2));
  }
  return meios;
}

class OnlineGame {
  constructor() {
    this.tabuleiro = new Board();  // o que se desenha: a peça que captura já no destino
    this.pecas = new Board();      // o tabuleiro do servidor (só muda no fim de cada jogada)
    this.fila = [];                // mensagens do update à espera que acabe uma animação
    this.aAnimar = false;
    this.aTerminar = false;        // já pedi o fim da captura (repetir a última casa)
    this.caminhoFeito = [];        // a última jogada acabada, para o tracejado
    this.modo = "fimDeJogo";
    this.jogoId = null;
    this.fonte = null;
    this.cores = {};
    this.adversario = null;
    this.vez = null;
    this.jogadorAtual = null;
    this.ultimoCaminho = [];
    this.empateProposto = false;
    this.sopro = null;            // peça soprada nesta vez (o servidor só a tira no fim da jogada)
    this.sopraveis = [];          // peças do adversário que posso soprar nesta vez
    this.podiamCapturar = [];     // as minhas peças que podem capturar
    this.tabuleiroJogada = new Board();
  }

  iniciar() {
    this.modo = "esperaAdversario";
    mostrarVez("À procura de adversário...");
    desenharTabuleiro();
    const self = this;
    pedido("join", { group: GRUPO, nick: nomeJogador, password: senhaJogador })
      .then(function (resposta) {
        self.jogoId = resposta.game;
        self.abrirUpdate();
      })
      .catch(function (erro) {
        self.modo = "fimDeJogo";
        mostrarMensagem("Erro do servidor: " + erro.message);
        desenharTabuleiro();
      });
  }

  abrirUpdate() {
    const url = SERVIDOR + "update?nick=" + encodeURIComponent(nomeJogador)
      + "&game=" + encodeURIComponent(this.jogoId);
    this.fonte = new EventSource(url);
    const self = this;
    this.fonte.onmessage = function (evento) {
      self.receber(JSON.parse(evento.data));
    };
    this.fonte.onerror = function () {
      if (self.fonte.readyState === EventSource.CLOSED && self.modo !== "fimDeJogo") {
        self.modo = "fimDeJogo";
        mostrarMensagem("Perdeu-se a ligação ao servidor.");
        desenharTabuleiro();
      }
    };
  }

  // As mensagens aplicam-se por ordem; um passo da jogada desliza antes de se aplicar
  receber(dados) {
    this.fila.push(dados);
    this.processarFila();
  }

  processarFila() {
    while (this.fila.length > 0 && !this.aAnimar) {
      const dados = this.fila.shift();
      const passo = this.passoAAnimar(dados);
      if (passo === null) {
        this.aplicar(dados);
      } else {
        this.aAnimar = true;
        animarPeca(passo[0], passo[1]);
        const self = this;
        setTimeout(function () {
          self.aAnimar = false;
          self.aplicar(dados);
          self.processarFila();
        }, ANIMACAO);
      }
    }
  }

  // [origem, destino] do passo que esta mensagem acrescenta à jogada em curso, ou null:
  // um salto (o selected cresce uma casa) ou o fim de um movimento simples ([origem, fim])
  passoAAnimar(dados) {
    if (dados.selected === undefined || dados.turn === undefined) {
      return null;
    }
    const novo = posicoesDoServidor(dados.selected);
    const caminho = this.jogadaEmCurso();
    const n = novo.length;
    if (dados.turn === this.vez && n >= 2 && caminho.length === n - 1 && caminho[0].igual(novo[0])) {
      return [novo[n - 2], novo[n - 1]];
    }
    if (dados.turn !== this.vez && n === 2 && caminho.length === 1 && caminho[0].igual(novo[0])) {
      return [novo[0], novo[1]];
    }
    return null;
  }

  aplicar(dados) {
    if (dados.error !== undefined) {
      mostrarMensagem("Erro do servidor: " + dados.error);
      return;
    }
    const tabuleiroAnterior = this.pecas;
    const caminhoAnterior = this.ultimoCaminho;
    if (dados.players !== undefined) {
      this.cores = dados.players;
      for (const nick in dados.players) {
        if (nick !== nomeJogador) {
          this.adversario = nick;
        }
      }
    }
    if (dados.pieces !== undefined) {
      this.lerPecas(dados.pieces);
    }
    if (dados.selected !== undefined) {
      this.ultimoCaminho = posicoesDoServidor(dados.selected);
    }
    if (dados.acceptedDraw !== undefined) {
      this.empateProposto = dados.acceptedDraw.includes(this.adversario) && !dados.acceptedDraw.includes(nomeJogador);
    }
    if (dados.winner !== undefined) {
      this.terminar(dados.winner);
      return;
    }
    if (dados.turn !== undefined) {
      if (dados.turn !== this.vez) {
        this.mudarVez(tabuleiroAnterior, caminhoAnterior, this.vez, dados.turn);
      }
      this.modo = "rede";
      this.vez = dados.turn;
      this.jogadorAtual = corDoServidor(this.cores[dados.turn]);
      this.lerJogadaEmCurso();
      this.mostrarVez();
    }
    desenharTabuleiro();
    this.terminarCapturaSemSaltos();
  }

  // Como contra o computador: se a captura já não pode continuar, termina-a (o protocolo
  // pede que se repita a última casa)
  terminarCapturaSemSaltos() {
    if (this.modo !== "rede" || this.vez !== nomeJogador || this.aTerminar) {
      return;
    }
    const caminho = this.jogadaEmCurso();
    if (caminho.length >= 2 && this.destinos().length === 0) {
      this.aTerminar = true;
      const fim = caminho[caminho.length - 1];
      this.enviarClique(fim.linha, fim.coluna);
    }
  }

  // Fim de uma jogada. Se quem jogou foi o adversário, calcula as peças que posso soprar
  // com a mesma regra do servidor (acabarJogada), no tabuleiro de antes da jogada dele
  mudarVez(anterior, caminhoAnterior, quemJogou, novaVez) {
    const sopraveis = [];
    if (novaVez === nomeJogador && quemJogou !== null) {
      const cor = corDoServidor(this.cores[quemJogou]);
      const antes = anterior.copiar();
      if (this.sopro !== null) {
        antes.removerPeca(this.sopro);
      }
      if (this.ultimoCaminho.length === 0) {
        // Capturou: o caminho é o último selected da vez dele; sopra-se se ainda podia continuar
        if (caminhoAnterior.length >= 2) {
          const fim = caminhoAnterior[caminhoAnterior.length - 1];
          if (antes.saltosPossiveis(fim, cor, caminhoAnterior, casasDoMeio(caminhoAnterior)).length > 0) {
            sopraveis.push(fim);
          }
        }
      } else {
        // Não capturou: as peças que podiam capturar (a que jogou está agora no destino)
        const origem = this.ultimoCaminho[0];
        const fim = this.ultimoCaminho[this.ultimoCaminho.length - 1];
        const podiam = antes.pecasQuePodemCapturar(cor);
        for (let i = 0; i < podiam.length; i++) {
          if (podiam[i].igual(origem)) {
            sopraveis.push(fim);
          } else {
            sopraveis.push(podiam[i]);
          }
        }
      }
    }
    this.sopraveis = sopraveis;
    this.sopro = null;
    this.aTerminar = false;
    // A jogada que acabou: [origem, fim] num movimento; numa captura o servidor manda
    // selected [] e o caminho é o da vez anterior
    if (this.ultimoCaminho.length >= 2) {
      this.caminhoFeito = this.ultimoCaminho;
    } else if (caminhoAnterior.length >= 2) {
      this.caminhoFeito = caminhoAnterior;
    } else {
      this.caminhoFeito = [];
    }
  }

  // O selected a meio de uma vez: [peça do adversário] é um sopro; se começa numa peça
  // de quem joga, é a jogada em curso (as capturadas ainda estão no tabuleiro)
  lerJogadaEmCurso() {
    if (this.ultimoCaminho.length === 1) {
      const peca = this.pecas.obterPeca(this.ultimoCaminho[0]);
      if (peca !== null && peca.cor !== this.jogadorAtual) {
        this.sopro = this.ultimoCaminho[0];
      }
    }
    // O tabuleiro da jogada, já sem a peça soprada (como pecasDaJogada no servidor)
    this.tabuleiroJogada = this.pecas.copiar();
    if (this.sopro !== null) {
      this.tabuleiroJogada.removerPeca(this.sopro);
    }
    // O que se desenha, como contra o computador: soprada e capturadas a cinzento e a
    // peça que captura já na casa onde está
    const visivel = this.pecas.copiar();
    if (this.sopro !== null) {
      visivel.obterPeca(this.sopro).capturada = true;
    }
    const caminho = this.jogadaEmCurso();
    const capturadas = casasDoMeio(caminho);
    for (let i = 0; i < capturadas.length; i++) {
      visivel.obterPeca(capturadas[i]).capturada = true;
    }
    if (caminho.length >= 2) {
      visivel.moverPeca(caminho[0], caminho[caminho.length - 1]);
    }
    this.tabuleiro = visivel;
    if (this.vez === nomeJogador) {
      this.podiamCapturar = this.tabuleiroJogada.pecasQuePodemCapturar(this.minhaCor());
    } else {
      this.podiamCapturar = [];
    }
  }

  minhaCor() {
    return corDoServidor(this.cores[nomeJogador]);
  }

  // O caminho da jogada em curso de quem tem a vez, ou [] se ainda não escolheu peça
  jogadaEmCurso() {
    if (this.ultimoCaminho.length === 0) {
      return [];
    }
    const peca = this.pecas.obterPeca(this.ultimoCaminho[0]);
    if (peca !== null && peca.cor === this.jogadorAtual) {
      return this.ultimoCaminho;
    }
    return [];
  }

  // Movimentos e primeiros saltos de uma peça minha, para os destaques
  jogadasDaPeca(pos) {
    const peca = this.tabuleiroJogada.obterPeca(pos);
    if (peca === null || peca.cor !== this.minhaCor()) {
      return [];
    }
    return this.tabuleiroJogada.movimentosSimples(pos).concat(this.tabuleiroJogada.saltosPossiveis(pos, peca.cor, [pos], []));
  }

  // Casas para onde a jogada em curso pode seguir: com só a origem, movimentos simples e
  // primeiros saltos; depois de um salto, só os saltos seguintes
  destinos() {
    const caminho = this.jogadaEmCurso();
    if (caminho.length === 0) {
      return [];
    }
    const atual = caminho[caminho.length - 1];
    const lista = [];
    if (caminho.length === 1) {
      const movimentos = this.tabuleiroJogada.movimentosSimples(atual);
      for (let i = 0; i < movimentos.length; i++) {
        lista.push(movimentos[i].caminho[1]);
      }
    }
    const saltos = this.tabuleiroJogada.saltosPossiveis(atual, this.minhaCor(), caminho, casasDoMeio(caminho));
    for (let i = 0; i < saltos.length; i++) {
      lista.push(saltos[i].destino);
    }
    return lista;
  }

  lerPecas(pieces) {
    this.pecas = new Board();
    for (let l = 0; l < TAMANHO; l++) {
      for (let c = 0; c < TAMANHO; c++) {
        if (pieces[l][c] !== null) {
          this.pecas.casas[l][c] = new Piece(corDoServidor(pieces[l][c]));
        }
      }
    }
  }

  mostrarVez() {
    let texto;
    if (this.vez === nomeJogador) {
      texto = "É a tua vez (jogas com as " + this.nomeCor(nomeJogador) + ").";
      if (this.jogadaEmCurso().length >= 2) {
        texto = texto + " Continua a captura, ou clica outra vez na última casa para terminar.";
      }
    } else {
      texto = "Vez de " + this.vez + " (" + this.nomeCor(this.vez) + "). Jogas com as " + this.nomeCor(nomeJogador) + ".";
    }
    if (this.empateProposto) {
      texto = texto + " " + this.adversario + " propôs empate: carrega em Aceitar empate.";
    }
    mostrarVez(texto);
  }

  nomeCor(nick) {
    if (this.cores[nick] === "Blue") {
      return "azuis";
    } else {
      return "vermelhas";
    }
  }

  terminar(vencedor) {
    this.modo = "fimDeJogo";
    this.fonte.close();
    if (vencedor === nomeJogador) {
      mostrarMensagem("Ganhaste!");
    } else if (vencedor !== null) {
      mostrarMensagem(vencedor + " ganhou.");
    } else if (this.adversario === null) {
      mostrarMensagem("Saíste da espera. Não houve jogo.");
    } else {
      mostrarMensagem("O jogo terminou empatado.");
    }
    desenharTabuleiro();
  }

  // Cada clique é um notify; o tabuleiro só muda quando chega o update
  cliqueCasa(linha, coluna) {
    if (this.modo !== "rede" || this.aAnimar) {
      return;
    }
    if (this.vez !== nomeJogador) {
      mostrarMensagem("Não é a tua vez.");
      return;
    }
    this.enviarClique(linha, coluna);
  }

  enviarClique(linha, coluna) {
    pedido("notify", {
      nick: nomeJogador,
      password: senhaJogador,
      game: this.jogoId,
      position: { row: linha, column: coluna }
    }).catch(function (erro) {
      mostrarMensagem("Jogada inválida: " + erro.message);
    });
  }

  // Como contra o computador: a jogada em curso, ou a última que se fez (capturas incluídas)
  caminhoParaDesenhar() {
    const emCurso = this.jogadaEmCurso();
    if (emCurso.length > 1) {
      return emCurso;
    }
    return this.caminhoFeito;
  }

  proporEmpate() {
    if (this.modo !== "rede") {
      mostrarMensagem("Não há nenhum jogo a decorrer.");
      return;
    }
    const aceitar = this.empateProposto;
    pedido("draw", { nick: nomeJogador, password: senhaJogador, game: this.jogoId })
      .then(function () {
        if (!aceitar) {
          mostrarMensagem("Propuseste empate. Espera pela resposta do adversário.");
        }
      })
      .catch(function (erro) {
        mostrarMensagem("Erro do servidor: " + erro.message);
      });
  }

  desistir() {
    if (this.modo === "fimDeJogo") {
      mostrarMensagem("Não há nenhum jogo a decorrer.");
      return;
    }
    if (this.jogoId === null) {
      return;
    }
    pedido("leave", { nick: nomeJogador, password: senhaJogador, game: this.jogoId })
      .catch(function (erro) {
        mostrarMensagem("Erro do servidor: " + erro.message);
      });
  }
}
