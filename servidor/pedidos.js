// PEDIDOS: verificar os argumentos e responder
const dados = require("./dados");
const jogos = require("./jogos");
const regras = require("./regras");

function responder(res, codigo, objeto) {
  res.writeHead(codigo, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(objeto));
}

function verificarTexto(valor, nome) {
  if (valor === undefined) {
    return nome + " is undefined";
  }
  if (typeof valor !== "string") {
    return nome + " is not a string";
  }
  return null;
}

function verificarGrupo(grupo) {
  if (grupo === undefined) {
    return "Undefined group";
  }
  if (!Number.isInteger(grupo) || grupo <= 0) {
    return "Invalid group '" + grupo + "'";
  }
  return null;
}

function verificarCoordenada(valor, nome) {
  if (valor === undefined) {
    return "position is missing " + nome;
  }
  if (!Number.isInteger(valor)) {
    return nome + " position is not an integer";
  }
  if (valor < 0) {
    return nome + " position is negative";
  }
  if (valor >= regras.TAMANHO) {
    return nome + " position is too large";
  }
  return null;
}

function verificarPosicao(pos) {
  if (pos === undefined) {
    return "position is undefined";
  }
  if (typeof pos !== "object" || pos === null) {
    return "position is not an object";
  }
  return verificarCoordenada(pos.row, "row") || verificarCoordenada(pos.column, "column");
}

// Verifica nick e password; se falhar já responde com o erro
function autenticado(pedido, res) {
  const erro = verificarTexto(pedido.nick, "nick") || verificarTexto(pedido.password, "password");
  if (erro !== null) {
    responder(res, 400, { error: erro });
    return false;
  }
  if (!dados.autenticar(pedido.nick, pedido.password)) {
    responder(res, 401, { error: "Invalid nick or password" });
    return false;
  }
  return true;
}

// Verifica o jogo e que o jogador faz parte dele; se falhar já responde com o erro
function jogoValido(game, nick, res) {
  const erro = verificarTexto(game, "game");
  if (erro !== null) {
    responder(res, 400, { error: erro });
    return false;
  }
  if (!jogos.existe(game, nick)) {
    responder(res, 400, { error: "Invalid game reference" });
    return false;
  }
  return true;
}

function register(pedido, res) {
  const erro = verificarTexto(pedido.nick, "nick") || verificarTexto(pedido.password, "password");
  if (erro !== null) {
    responder(res, 400, { error: erro });
  } else if (pedido.nick === "" || pedido.password === "") {
    responder(res, 400, { error: "nick and password cannot be empty" });
  } else if (!dados.registar(pedido.nick, pedido.password)) {
    responder(res, 401, { error: "User registered with a different password" });
  } else {
    responder(res, 200, {});
  }
}

function ranking(pedido, res) {
  const erro = verificarGrupo(pedido.group);
  if (erro !== null) {
    responder(res, 400, { error: erro });
  } else {
    responder(res, 200, { ranking: dados.ranking(pedido.group) });
  }
}

function join(pedido, res) {
  const erro = verificarGrupo(pedido.group);
  if (erro !== null) {
    responder(res, 400, { error: erro });
    return;
  }
  if (!autenticado(pedido, res)) {
    return;
  }
  responder(res, 200, { game: jogos.join(pedido.group, pedido.nick) });
}

function leave(pedido, res) {
  if (!autenticado(pedido, res) || !jogoValido(pedido.game, pedido.nick, res)) {
    return;
  }
  jogos.leave(pedido.game, pedido.nick);
  responder(res, 200, {});
}

function draw(pedido, res) {
  if (!autenticado(pedido, res) || !jogoValido(pedido.game, pedido.nick, res)) {
    return;
  }
  const erro = jogos.draw(pedido.game, pedido.nick);
  if (erro !== null) {
    responder(res, 400, { error: erro });
  } else {
    responder(res, 200, {});
  }
}

function notify(pedido, res) {
  if (!autenticado(pedido, res) || !jogoValido(pedido.game, pedido.nick, res)) {
    return;
  }
  const erroPosicao = verificarPosicao(pedido.position);
  if (erroPosicao !== null) {
    responder(res, 400, { error: erroPosicao });
    return;
  }
  const pos = { row: pedido.position.row, column: pedido.position.column };
  const erro = jogos.notify(pedido.game, pedido.nick, pos);
  if (erro !== null) {
    responder(res, 400, { error: erro });
  } else {
    responder(res, 200, {});
  }
}

// GET com os argumentos na query string; a resposta fica aberta (server-sent events)
function update(argumentos, res) {
  const nick = argumentos.get("nick");
  const game = argumentos.get("game");
  if (nick === null) {
    responder(res, 400, { error: "nick is undefined" });
    return;
  }
  if (game === null || !jogos.existe(game, nick)) {
    responder(res, 400, { error: "Invalid game reference" });
    return;
  }
  jogos.update(game, nick, res);
}

const funcoes = { register, ranking, join, leave, draw, notify };

module.exports = { responder, funcoes, update };
