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

class OnlineGame {
  constructor() {
    this.tabuleiro = new Board();
    this.modo = "fimDeJogo";
    this.jogoId = null;
    this.fonte = null;
    this.cores = {};
    this.adversario = null;
    this.vez = null;
    this.jogadorAtual = null;
    this.ultimoCaminho = [];
    this.empateProposto = false;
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

  receber(dados) {
    if (dados.error !== undefined) {
      mostrarMensagem("Erro do servidor: " + dados.error);
      return;
    }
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
      this.modo = "rede";
      this.vez = dados.turn;
      this.jogadorAtual = corDoServidor(this.cores[dados.turn]);
      this.mostrarVez();
    }
    desenharTabuleiro();
  }

  lerPecas(pieces) {
    this.tabuleiro = new Board();
    for (let l = 0; l < TAMANHO; l++) {
      for (let c = 0; c < TAMANHO; c++) {
        if (pieces[l][c] !== null) {
          this.tabuleiro.casas[l][c] = new Piece(corDoServidor(pieces[l][c]));
        }
      }
    }
  }

  mostrarVez() {
    let texto;
    if (this.vez === nomeJogador) {
      texto = "É a tua vez (jogas com as " + this.nomeCor(nomeJogador) + ").";
      if (this.emCaptura()) {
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

  // Numa captura a peça ainda está na casa de partida; depois de uma jogada simples do adversário essa casa fica vazia
  emCaptura() {
    if (this.ultimoCaminho.length < 2) {
      return false;
    }
    const peca = this.tabuleiro.obterPeca(this.ultimoCaminho[0]);
    return peca !== null && peca.cor === corDoServidor(this.cores[nomeJogador]);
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
    if (this.modo !== "rede") {
      return;
    }
    if (this.vez !== nomeJogador) {
      mostrarMensagem("Não é a tua vez.");
      return;
    }
    pedido("notify", {
      nick: nomeJogador,
      password: senhaJogador,
      game: this.jogoId,
      position: { row: linha, column: coluna }
    }).catch(function (erro) {
      mostrarMensagem("Jogada inválida: " + erro.message);
    });
  }

  caminhoParaDesenhar() {
    return this.ultimoCaminho;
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
