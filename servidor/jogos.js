// JOGOS A DECORRER
const crypto = require("crypto");
const regras = require("./regras");
const dados = require("./dados");

const TEMPO_LIMITE = 2 * 60 * 1000;

// Sem protótipo: um game "constructor" ou "__proto__" não encontra nada herdado de Object
const jogos = Object.create(null);     // id do jogo -> jogo
const aEspera = Object.create(null);   // grupo -> id do jogo à espera de adversário

function existe(id, nick) {
  return jogos[id] !== undefined && jogos[id].jogadores.includes(nick);
}

// O jogo (a decorrer ou à espera) em que o nick já está, ou undefined
function jogoDe(nick) {
  for (const id in jogos) {
    if (jogos[id].jogadores.includes(nick)) {
      return id;
    }
  }
  return undefined;
}

function adversario(jogo, nick) {
  if (jogo.jogadores[0] === nick) {
    return jogo.jogadores[1];
  } else {
    return jogo.jogadores[0];
  }
}

// Quem já está num jogo recebe esse jogo (ex.: recarregou a página): nunca fica em dois
function join(grupo, nick) {
  const atual = jogoDe(nick);
  if (atual !== undefined) {
    return atual;
  }
  const id = aEspera[grupo];
  if (id !== undefined) {
    const jogo = jogos[id];
    delete aEspera[grupo];
    jogo.jogadores.push(nick);
    comecar(jogo);
    return id;
  }
  const novo = crypto.createHash("md5").update(grupo + nick + Date.now()).digest("hex");
  jogos[novo] = {
    id: novo,
    grupo: grupo,
    jogadores: [nick],
    respostas: {},
    vez: null
  };
  aEspera[grupo] = novo;
  return novo;
}

// O primeiro a entrar é o jogador inicial e fica com as azuis
function comecar(jogo) {
  jogo.cores = {};
  jogo.cores[jogo.jogadores[0]] = "Blue";
  jogo.cores[jogo.jogadores[1]] = "Red";
  jogo.pecas = regras.tabuleiroInicial();
  jogo.vez = jogo.jogadores[0];
  jogo.caminho = [];
  jogo.capturadas = [];
  jogo.sopro = null;
  jogo.sopraveis = [];
  jogo.selecionadas = [];
  jogo.posicao = null;
  jogo.empate = [];
  enviar(jogo, estado(jogo));
  contarTempo(jogo);
}

function estado(jogo) {
  const mensagem = {
    pieces: jogo.pecas,
    initial: jogo.jogadores[0],
    turn: jogo.vez,
    players: jogo.cores,
    selected: jogo.selecionadas
  };
  if (jogo.posicao !== null) {
    mensagem.position = jogo.posicao;
  }
  if (jogo.empate.length > 0) {
    mensagem.acceptedDraw = jogo.empate;
  }
  return mensagem;
}

function enviar(jogo, mensagem) {
  for (const nick in jogo.respostas) {
    jogo.respostas[nick].write("data: " + JSON.stringify(mensagem) + "\n\n");
  }
}

function update(id, nick, res) {
  const jogo = jogos[id];
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "Access-Control-Allow-Origin": "*"
  });
  jogo.respostas[nick] = res;
  res.on("close", function () {
    if (jogo.respostas[nick] === res) {
      delete jogo.respostas[nick];
      // Fechou a página à espera de adversário: deixa de estar à espera
      if (jogo.vez === null && jogos[id] === jogo) {
        delete aEspera[jogo.grupo];
        delete jogos[id];
      }
    }
  });
  if (jogo.vez !== null) {
    res.write("data: " + JSON.stringify(estado(jogo)) + "\n\n");
  }
}

function contarTempo(jogo) {
  clearTimeout(jogo.temporizador);
  jogo.temporizador = setTimeout(function () {
    terminar(jogo, adversario(jogo, jogo.vez));
  }, TEMPO_LIMITE);
}

function terminar(jogo, vencedor) {
  clearTimeout(jogo.temporizador);
  let mensagem = { winner: vencedor };
  if (jogo.vez !== null) {
    dados.registarJogo(jogo.grupo, jogo.jogadores, vencedor);
    mensagem = estado(jogo);
    mensagem.winner = vencedor;
  }
  enviar(jogo, mensagem);
  for (const nick in jogo.respostas) {
    jogo.respostas[nick].end();
  }
  delete jogos[jogo.id];
}

function leave(id, nick) {
  const jogo = jogos[id];
  if (jogo.vez === null) {
    delete aEspera[jogo.grupo];
    terminar(jogo, null);
  } else {
    terminar(jogo, adversario(jogo, nick));
  }
}

function draw(id, nick) {
  const jogo = jogos[id];
  if (jogo.vez === null) {
    return "game has not started";
  }
  if (!jogo.empate.includes(nick)) {
    jogo.empate.push(nick);
  }
  if (jogo.empate.length === 2) {
    terminar(jogo, null);
  } else {
    enviar(jogo, estado(jogo));
  }
  return null;
}

// O tabuleiro da jogada em curso, já sem a peça soprada
function pecasDaJogada(jogo) {
  const pecas = regras.copiar(jogo.pecas);
  if (jogo.sopro !== null) {
    pecas[jogo.sopro.row][jogo.sopro.column] = null;
  }
  return pecas;
}

// Cada clique numa casa é um notify. Devolve a mensagem de erro, ou null se correu bem
function notify(id, nick, pos) {
  const jogo = jogos[id];
  if (jogo.vez === null) {
    return "game has not started";
  }
  if (jogo.vez !== nick) {
    return "not your turn to play";
  }
  const cor = jogo.cores[nick];
  const pecas = pecasDaJogada(jogo);
  const peca = regras.obter(pecas, pos);

  if (jogo.caminho.length === 0) {
    return escolherPeca(jogo, pecas, pos, peca, cor);
  }

  const atual = jogo.caminho[jogo.caminho.length - 1];
  if (regras.igual(pos, atual)) {
    if (jogo.caminho.length === 1) {
      jogo.caminho = [];
      mostrar(jogo, [], pos);
    } else {
      acabarJogada(jogo);
    }
    return null;
  }
  if (peca !== null) {
    return "final position already occupied";
  }
  if (jogo.caminho.length === 1 && regras.contem(regras.movimentos(pecas, atual), pos)) {
    jogo.caminho.push(pos);
    acabarJogada(jogo);
    return null;
  }
  const saltos = regras.saltos(pecas, atual, cor, jogo.caminho, jogo.capturadas);
  for (let i = 0; i < saltos.length; i++) {
    if (regras.igual(saltos[i].destino, pos)) {
      jogo.caminho.push(pos);
      jogo.capturadas.push(saltos[i].saltada);
      mostrar(jogo, jogo.caminho.slice(), pos);
      return null;
    }
  }
  return "invalid move";
}

// Primeiro clique da vez: soprar uma peça do adversário ou escolher a peça a mover
function escolherPeca(jogo, pecas, pos, peca, cor) {
  if (peca === null) {
    return "select one of your pieces";
  }
  if (peca !== cor) {
    if (jogo.sopro !== null) {
      return "only one piece can be blown";
    }
    if (!regras.contem(jogo.sopraveis, pos)) {
      return "this piece cannot be blown";
    }
    pecas[pos.row][pos.column] = null;
    if (!regras.podeJogar(pecas, cor)) {
      return "after blowing this piece you could not play";
    }
    jogo.sopro = pos;
    mostrar(jogo, [pos], pos);
    return null;
  }
  if (!regras.temJogadas(pecas, pos)) {
    return "this piece cannot move";
  }
  jogo.caminho = [pos];
  mostrar(jogo, [pos], pos);
  return null;
}

function mostrar(jogo, selecionadas, pos) {
  jogo.selecionadas = selecionadas;
  jogo.posicao = pos;
  enviar(jogo, estado(jogo));
}

function acabarJogada(jogo) {
  const cor = jogo.cores[jogo.vez];
  const pecas = pecasDaJogada(jogo);
  const origem = jogo.caminho[0];
  const fim = jogo.caminho[jogo.caminho.length - 1];

  // Peças que o adversário vai poder soprar
  const sopraveis = [];
  if (jogo.capturadas.length > 0) {
    if (regras.saltos(pecas, fim, cor, jogo.caminho, jogo.capturadas).length > 0) {
      sopraveis.push(fim);
    }
  } else {
    const podiam = regras.pecasQuePodemCapturar(pecas, cor);
    for (let i = 0; i < podiam.length; i++) {
      if (regras.igual(podiam[i], origem)) {
        sopraveis.push(fim);
      } else {
        sopraveis.push(podiam[i]);
      }
    }
  }

  pecas[origem.row][origem.column] = null;
  pecas[fim.row][fim.column] = cor;
  for (let i = 0; i < jogo.capturadas.length; i++) {
    pecas[jogo.capturadas[i].row][jogo.capturadas[i].column] = null;
  }

  if (jogo.capturadas.length > 0) {
    jogo.selecionadas = [];
  } else {
    jogo.selecionadas = [origem, fim];
  }
  jogo.pecas = pecas;
  jogo.posicao = fim;
  jogo.caminho = [];
  jogo.capturadas = [];
  jogo.sopro = null;
  jogo.sopraveis = sopraveis;

  const jogou = jogo.vez;
  jogo.vez = adversario(jogo, jogou);
  if (!regras.podeJogar(pecas, regras.corAdversaria(cor))) {
    terminar(jogo, jogou);
    return;
  }
  enviar(jogo, estado(jogo));
  contarTempo(jogo);
}

module.exports = { existe, join, leave, draw, notify, update };
